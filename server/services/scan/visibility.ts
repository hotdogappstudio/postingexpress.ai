import { z } from 'zod'
import type { CrawlResult } from './crawl'
import { engineFailing } from '../../../shared/utils/health'
import { AiUnavailableError, chat } from './openrouter'
import { MODELS, type Engine } from './models'
import { AI_GRACE_S } from './time'

/**
 * One question to an AI assistant and the reading of its answer are short calls (a few seconds, 30 at the worst we
 * have seen), and a scan makes hundreds of them. So each waits far less than the 3 minutes a long answer gets, and
 * is tried twice, not three times: a model that is down must not hold the whole scan.
 */
const ASK = { timeoutMs: 60_000, tries: 2 } as const
const READ = { timeoutMs: 45_000, tries: 2 } as const

const questionsSchema = z.object({
  brand: z.string(),
  aliases: z.array(z.string()),
  category: z.string(),
  questions: z.array(z.object({
    text: z.string(),
    intent: z.enum(['recommendation', 'comparison', 'how-to', 'local', 'brand']),
    branded: z.boolean()
  }))
})

const answerSchema = z.object({
  mentioned: z.boolean(),
  position: z.number().int().nullable(),
  sentiment: z.enum(['positive', 'neutral', 'negative']).nullable(),
  competitors: z.array(z.string()),
  /** The owner's named competitors this answer mentions, spelled as in the list we gave. */
  rivals: z.array(z.string())
})

// ---------- The owner's named competitors ----------
const ASIAN_SCRIPT = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/

/** Ways a rival may be written in an answer: the name itself, and for a website its name without ".com". */
function rivalKeys(name: string): string[] {
  const keys = [name]
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(name)) keys.push(name.split('.')[0]!)
  return keys.map(k => k.toLowerCase()).filter(k => k.length >= (ASIAN_SCRIPT.test(k) ? 2 : 3))
}

const answerHasRival = (answer: string, name: string) => {
  const a = answer.toLowerCase()
  return rivalKeys(name).some(k => a.includes(k))
}

/** True when a business name the AI used is one of the owner's named rivals, however it was spelled. */
const isRival = (candidate: string, rivals: readonly string[]) => {
  const c = candidate.toLowerCase().trim()
  return rivals.some(r => rivalKeys(r).some(k => c.includes(k) || (c.length >= 3 && k.includes(c))))
}

export interface MentionRow {
  engine: string
  question: string
  run: number
  mentioned: boolean
  cited: boolean
  position: number | null
  sentiment: 'positive' | 'neutral' | 'negative' | null
  citedUrls: string[]
  competitors: string[]
  answer: string
}

export function guessBrand(crawl: CrawlResult) {
  const home = crawl.pages[0]
  if (home?.ogSiteName) return home.ogSiteName
  const titlePart = home?.title?.split(/\s[|\-–—·:]\s/).map(s => s.trim()).filter(Boolean)
  const label = crawl.host.replace(/^www\./, '').split('.')[0]!
  const fromTitle = titlePart?.find(p => p.toLowerCase().replace(/[^a-z0-9]/g, '').includes(label.replace(/-/g, '')))
  return fromTitle ?? label.charAt(0).toUpperCase() + label.slice(1)
}

async function writeQuestions(crawl: CrawlResult, count: number, keywords: string[], rivals: readonly string[], serviceArea: string, location = '', deadline?: number) {
  const home = crawl.pages[0]!
  const pages = crawl.pages.slice(0, 8).map(p => `- ${p.path}: ${p.title ?? ''} | ${p.headings.filter(h => h.level <= 2).map(h => h.text).slice(0, 4).join(' / ')}`).join('\n')
  const branded = Math.max(1, Math.round(count / 5))
  const res = await chat({
    // Usually about 15 seconds. Without the questions there is no AI check at all, so it keeps its three tries.
    timeoutMs: 90_000,
    deadline,
    model: MODELS.helper,
    schema: questionsSchema,
    schemaName: 'visibility_questions',
    prompt: `You help measure whether AI assistants recommend a business.

Website: ${crawl.host}
${serviceArea
    ? `${location ? `Business location (where the shop or office is): ${location}\n` : ''}Service area (where the owner serves customers): ${serviceArea}\nThis is the ONLY place that matters. Every question must be about buying or finding this business's offer in ${serviceArea}. Never write questions for any other country or city, even if the website's domain or language suggests one.`
    : `${crawl.facts.market.confirmed ? 'Market (the country the owner says the business serves)' : 'Market (guessed from the website)'}: ${countryName(crawl.facts.market.country)}, language ${crawl.facts.market.language}`}
Homepage title: ${home.title ?? ''}
Homepage text: ${home.text.slice(0, 900)}
Pages:
${pages}
${keywords.length ? `Keywords people search for: ${keywords.slice(0, 25).join(', ')}` : ''}
${rivals.length ? `The owner says these are their direct competitors: ${rivals.join(', ')}. Use them to judge the right category, price level and location for the questions. Never name them in a question.` : ''}

1. Work out the brand name (as customers would say it), other names or spellings, and the business category.
2. Write exactly ${count} questions a real customer in this market would type into ChatGPT or Perplexity when looking for what this business offers.
   - ${count - branded} must NOT name the brand: "best ...", "where can I buy ...", "recommend a ... in <city>", comparisons, how-to questions that lead to a product or service.${serviceArea ? `\n   - Name the place in at least ${Math.max(1, Math.ceil((count - branded) * 0.7))} of the unbranded questions (e.g. "best stroller to buy in ${serviceArea}"), in the way people there say it. Use only the places in the service area.` : ''}
   - ${branded} must name the brand directly (e.g. "Is <brand> good?", "<brand> reviews"), to check how AI describes it. Mark these branded: true.
   - Write them in the language customers in this market actually use. Mix in English only if the site is English.
   - Keep each under 20 words. Be specific to the products, services and location the site shows.`,
    usage: { section: 'geo', step: 'questions' }
  })
  return { ...res.data, questions: res.data.questions.slice(0, count), cost: res.cost }
}

async function askEngine(engine: Engine, question: string, run: number, deadline?: number) {
  const res = await chat({
    ...ASK,
    deadline,
    model: engine.model,
    web: engine.search,
    reasoning: engine.reasoning,
    temperature: 0.7,
    maxTokens: 1200,
    system: 'You are a helpful assistant. Answer the question directly. When it asks for options, recommend specific businesses, brands or websites by name, and explain briefly why.',
    prompt: question,
    usage: { section: 'geo', step: 'ask', engine: engine.id }
  })
  return { engine: engine.id, question, run, answer: res.text, citations: res.citations, cost: res.cost }
}

async function readAnswer(engineId: string, brand: string, aliases: string[], host: string, question: string, answer: string, rivals: readonly string[], deadline?: number) {
  const res = await chat({
    ...READ,
    deadline,
    model: MODELS.helper,
    schema: answerSchema,
    schemaName: 'answer_reading',
    // The answer itself is under 150 tokens. Now and then the model thinks first and used up all 500 it had, so the
    // answer was cut off, paid for and asked again. Its thinking is kept short and it gets room to spare (unused room costs nothing).
    maxTokens: 1200,
    reasoning: 'low',
    prompt: `Brand: ${brand} (also: ${aliases.join(', ') || 'none'}; website ${host})
Question asked: ${question}
AI answer:
"""
${answer.slice(0, 6000)}
"""
- mentioned: does the answer mention or recommend this brand or its website?
- position: if the answer lists several businesses/brands, the brand's position in that list (1 = first), else null.
- sentiment: how the answer describes the brand (null if not mentioned).
- competitors: other businesses, brands or websites the answer recommends (names only, max 10).
- rivals: ${rivals.length ? `which of these named businesses the answer mentions or recommends, even if spelled in another language or script: ${rivals.map(r => `"${r}"`).join(', ')}. Copy each name exactly as listed here. Use [] if none.` : 'always [].'}`,
    usage: { section: 'geo', step: 'read', engine: engineId }
  })
  return { ...res.data, cost: res.cost }
}

const textMentions = (answer: string, names: string[]) => {
  const a = answer.toLowerCase()
  return names.some(n => n.length >= 3 && a.includes(n.toLowerCase()))
}

export async function measureVisibility(crawl: CrawlResult, opts: {
  questions: number
  runs: number
  engines: readonly Engine[]
  keywords: string[]
  /** Businesses the owner named as direct competitors (up to 4). Empty: share of voice uses whoever the AI recommends. */
  competitors: readonly string[]
  /** Where the business is based (owner's survey answer). Can be empty. */
  location: string
  /** Where the business serves customers (survey answer, else the location, else Brand DNA). Empty: the market guessed from the website. */
  serviceArea: string
  /** USD the whole scan may have spent before a new AI question starts. */
  budget: number
  /** What the scan has spent so far, counting failed and repeated calls. */
  spent: () => number
  /** The moment (as Date.now()) after which no new AI question is asked, so the scan finishes in time. Left out: no limit. */
  stopAt?: number
  onProgress: (done: number, total: number) => void
}): Promise<{
  result: VisibilityResult; rows: MentionRow[]; cost: number
  /** Why some questions were not asked: the spending stop, or the scan's time limit. Null when all were asked. */
  stopped: 'budget' | 'time' | null
  /** How each assistant did, for the health log. */
  engines: EngineHealth[]
  /** Set when OpenRouter refused our account half-way (no credit, key rejected): the rest was not asked. */
  paused: string | null
}> {
  if (opts.stopAt && Date.now() >= opts.stopAt) {
    return { result: aggregate(guessBrand(crawl), opts, [], []), rows: [], cost: 0, stopped: 'time', engines: opts.engines.map(e => engineHealth(e)), paused: null }
  }
  // Calls already on their way when the questions stop may still finish, but not for long.
  const callDeadline = opts.stopAt ? opts.stopAt + AI_GRACE_S * 1000 : undefined
  const q = await writeQuestions(crawl, opts.questions, opts.keywords, opts.competitors, opts.serviceArea, opts.location, callDeadline)
  const brand = q.brand || guessBrand(crawl)
  const domain = crawl.host.replace(/^www\./, '')
  const names = [brand, ...q.aliases, domain, domain.split('.')[0]!]
  let cost = q.cost

  const limit = createLimit(6)
  const rows: MentionRow[] = []
  const total = q.questions.length * opts.engines.length * opts.runs
  let done = 0

  let stopped: 'budget' | 'time' | null = null
  let paused: string | null = null
  const health = new Map(opts.engines.map(e => [e.id, engineHealth(e)]))

  const probe = (engine: Engine, question: string, run: number) => limit(async () => {
    const overBudget = opts.spent() >= opts.budget
    const outOfTime = !!opts.stopAt && Date.now() >= opts.stopAt
    if (overBudget || outOfTime || paused) {
      // The first reason is the one reported: after the spending stop, running out of time adds nothing.
      if (!paused) stopped ??= overBudget ? 'budget' : 'time'
      opts.onProgress(++done, total)
      return null
    }
    const mine = health.get(engine.id)!
    mine.asked++
    try {
      const a = await askEngine(engine, question, run, callDeadline)
      const read = await readAnswer(engine.id, brand, q.aliases, domain, question, a.answer, opts.competitors, callDeadline)
      cost += a.cost + read.cost
      // The owner's rivals this answer names: what the reader found, plus a plain text check.
      const readRivals = new Set(read.rivals.map(r => r.toLowerCase().trim()))
      const rivalsHit = opts.competitors.filter(r => readRivals.has(r.toLowerCase()) || answerHasRival(a.answer, r))
      // Other names the AI used, minus any that are really one of the owner's rivals spelled differently.
      const others = read.competitors.filter(c => !textMentions(c, names) && !isRival(c, opts.competitors))
      const cited = a.citations.filter(u => { try { return new URL(u).hostname.replace(/^www\./, '').endsWith(domain) } catch { return false } })
      const row: MentionRow = {
        engine: engine.id, question, run,
        mentioned: read.mentioned || textMentions(a.answer, names) || cited.length > 0,
        cited: cited.length > 0,
        position: read.position && read.position > 0 ? read.position : null,
        sentiment: read.mentioned ? read.sentiment : null,
        citedUrls: a.citations.slice(0, 10),
        competitors: [...rivalsHit, ...others].slice(0, 10),
        answer: a.answer.slice(0, 4000)
      }
      rows.push(row)
      return row
    } catch (err) {
      const message = (err as Error).message
      console.warn(`[visibility] ${engine.id}:`, message)
      // Our OpenRouter account was refused: every further question would be refused the same way, so none is asked.
      if (err instanceof AiUnavailableError) paused ??= message
      if (opts.stopAt && Date.now() >= opts.stopAt) {
        // Cut off by the scan's own clock, not by the assistant: it counts as a question that was not asked.
        mine.asked--
        stopped ??= 'time'
      } else {
        mine.failed++
        mine.lastError = message
      }
      return null
    } finally {
      opts.onProgress(++done, total)
    }
  })

  await Promise.all(q.questions.flatMap(question => opts.engines.map(async (engine) => {
    const first = await Promise.all(Array.from({ length: opts.runs }, (_, i) => probe(engine, question.text, i + 1)))
    // AI answers vary between runs: when the first runs disagree, a third run breaks the tie.
    const seen = first.filter(Boolean).map(r => r!.mentioned)
    if (opts.runs >= 2 && seen.includes(true) && seen.includes(false)) await probe(engine, question.text, opts.runs + 1)
  })))

  return { result: aggregate(brand, opts, q.questions, rows), rows, cost, stopped, engines: [...health.values()], paused }
}

/** How one AI assistant did in one scan: how many questions it was sent and how many of them failed. */
export interface EngineHealth { id: string; name: string; model: string; asked: number; failed: number; lastError: string | null }
const engineHealth = (e: Engine): EngineHealth => ({ id: e.id, name: e.name, model: e.model, asked: 0, failed: 0, lastError: null })

/** The assistants that failed at least half of what they were asked in this scan (see engineFailing). */
export const failingEngines = (engines: readonly EngineHealth[]) => engines.filter(e => engineFailing(e.asked, e.failed))

function aggregate(brand: string, opts: { runs: number; engines: readonly Engine[]; competitors: readonly string[] }, questions: { text: string; intent: string; branded: boolean }[], rows: MentionRow[]): VisibilityResult {
  const sentimentOf = (list: MentionRow[]) => ({
    positive: list.filter(r => r.sentiment === 'positive').length,
    neutral: list.filter(r => r.sentiment === 'neutral').length,
    negative: list.filter(r => r.sentiment === 'negative').length
  })
  const rate = (n: number, d: number) => (d ? Math.round(n / d * 100) : 0)
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null)
  // Share of voice counts unbranded questions only: naming the brand in the question would inflate it.
  const unbranded = new Set(questions.filter(q => !q.branded).map(q => q.text))

  const engines: EngineVisibility[] = opts.engines.map((e) => {
    const list = rows.filter(r => r.engine === e.id)
    const mentioned = list.filter(r => r.mentioned)
    return {
      id: e.id, name: e.name, model: e.model,
      answers: list.length,
      mentionRate: rate(mentioned.length, list.length),
      citationRate: rate(list.filter(r => r.cited).length, list.length),
      avgPosition: avg(mentioned.map(r => r.position).filter((p): p is number => p !== null)),
      sentiment: sentimentOf(mentioned)
    }
  })

  const competitorCounts = new Map<string, { name: string; mentions: number }>()
  for (const r of rows) {
    if (!unbranded.has(r.question)) continue
    for (const c of new Set(r.competitors.map(c => c.trim()).filter(Boolean))) {
      const key = c.toLowerCase()
      const entry = competitorCounts.get(key) ?? { name: c, mentions: 0 }
      entry.mentions++
      competitorCounts.set(key, entry)
    }
  }
  const byMentions = (a: { mentions: number }, b: { mentions: number }) => b.mentions - a.mentions
  const named = opts.competitors.map(name => ({ name, mentions: competitorCounts.get(name.toLowerCase())?.mentions ?? 0, chosen: true as const })).sort(byMentions)
  const namedKeys = new Set(opts.competitors.map(n => n.toLowerCase()))
  const others = [...competitorCounts.entries()].filter(([key]) => !namedKeys.has(key)).map(([, c]) => c).sort(byMentions)
  // The owner's own picks always show, even with no mentions; the AI's other picks fill the rest of the list.
  const competitors = named.length ? [...named, ...others.slice(0, 6)] : others.slice(0, 10)
  const unbrandedRows = rows.filter(r => unbranded.has(r.question))
  const brandHits = unbrandedRows.filter(r => r.mentioned).length
  // With named competitors, share of voice is you against them. Without, it is you against everyone the AI recommended.
  const competitorHits = named.length ? named.reduce((s, c) => s + c.mentions, 0) : competitors.reduce((s, c) => s + c.mentions, 0)

  return {
    brand,
    runsPerQuestion: opts.runs,
    questions: questions.map((q) => {
      const list = rows.filter(r => r.question === q.text)
      return { text: q.text, intent: q.intent, branded: q.branded, mentionRate: rate(list.filter(r => r.mentioned).length, list.length) }
    }),
    engines,
    mentionRate: rate(unbrandedRows.filter(r => r.mentioned).length, unbrandedRows.length),
    citationRate: rate(rows.filter(r => r.cited).length, rows.length),
    shareOfVoice: rate(brandHits, brandHits + competitorHits),
    appearances: rows.filter(r => r.mentioned).length,
    totalAnswers: rows.length,
    sentiment: sentimentOf(rows.filter(r => r.mentioned)),
    competitors
  }
}
