import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { z } from 'zod'
import type { ContentReadingState, ReadingPage, WritingAnalysis } from '../../../shared/types/content'
import type { KeywordData } from '../../../shared/types/scan'
import { seoAnalysisSchema } from '../../../shared/utils/analysisSchema'
import {
  READING_COST_CEILING, READING_FAILED, READING_MONTH_CEILING, READING_PAGES, READING_RUNNING, READING_SITE_DOWN,
  READING_TIME_LIMIT_S, READING_TRIED_ENOUGH, READINGS_PER_ROUND, SITE_COVER_COLUMNS,
  contentReadingSiteIds, readingDue, readingMonth, readingMonthSpent, readingStatus, readingStuck, type ReadingAccount, type ReadingMode
} from '../../../shared/utils/contentReading'
import { isModuleAccount, sizeOr, type SiteCoverRow } from '../../../shared/utils/entitlements'
import { isSiteProblem } from '../../../shared/utils/health'
import { scanMarket } from '../../../shared/utils/keywordMarkets'
import { KEYWORD_LIMITS, type PlanId } from '../../../shared/utils/plans'
import { STANDING_COLUMNS } from '../../utils/standing'
import type { Workspace } from '../../utils/workspace'
import { AI_OFF_MESSAGE, buildProfile, loadSetup } from '../contentSetup.service'
import { crawlSite, type CrawlResult } from '../scan/crawl'
import { getKeywords } from '../scan/dataforseo'
import { MODELS } from '../scan/models'
import { AiUnavailableError, chat } from '../scan/openrouter'
import { guessBrand } from '../scan/visibility'
import { siteByDomain } from '../sites.service'
import { READING_HEAD, readingAccountOf, readingState, siteReading, type ReadingHead, type SiteReading } from './readingStore'

/**
 * The content reading itself: reads a website for AI Content when SEO & GEO Scan does not work on it.
 * Who gets one, when, and where it stops spending is in shared/utils/contentReading.ts; what the readers take from
 * it is in readingStore.ts.
 *
 * One run, in order:
 * 1. The pages, with the scan's own crawler. Free.
 * 2. The keyword numbers from DataForSEO, as many as the size of AI Content measures (KEYWORD_LIMITS). About $0.03.
 * 3. ONE request to an AI model, which writes only what the article writer, the topic ideas and the keyword picker
 *    read of a full scan's report: the keyword plan, the search intents, the writing guide, customer questions.
 * 4. Brand DNA, through the same function as everywhere else, when the website has none (every month after that).
 * A weekly run stops after step 2.
 *
 * Every paid call is recorded in `ai_usage` as "Content reading", for the account and the website, with the run's
 * id. Brand DNA is recorded as "Website profile", like every other time it is written.
 * A run never throws: how it ended is saved on the website's row.
 */

/** The longest text kept of what really went wrong. */
const DETAIL_MAX = 600
const DAY_MS = 86400_000

const iso = (ms = Date.now()) => new Date(ms).toISOString()
const round4 = (n: number) => Math.round(n * 10000) / 10000

// ---------- The AI part ----------

/** What the one AI request answers with. */
const aiPartSchema = z.object({
  keywords: seoAnalysisSchema.shape.keywords,
  contentIntent: seoAnalysisSchema.shape.contentIntent,
  contentGuidelines: z.object({ tone: z.string(), structure: z.array(z.string()), mustInclude: z.array(z.string()) }),
  questions: z.array(z.string()),
  localKeywords: z.array(z.string())
})

const SYSTEM = `You are a senior SEO and GEO (generative engine optimisation) consultant for small businesses in Asia.
Base every statement on the measured data you are given. Never invent numbers, rankings or traffic. Refer to real page paths from the data.
Write the explanations in English, in plain words. Write keywords, questions and phrases in the language customers in this market use.`

/** What the model is shown of the website: the same kind of digest as a full scan's written analysis, without the parts it does not need here. */
function digest(crawl: CrawlResult, brand: string, keywords: KeywordData, size: PlanId): string {
  return JSON.stringify({
    site: crawl.host,
    brand,
    market: crawl.facts.market,
    platform: crawl.facts.platform,
    homepageText: crawl.pages[0]?.text.slice(0, 1200),
    pages: crawl.pages.slice(0, READING_PAGES).map(p => ({
      path: p.path,
      title: p.title,
      description: p.metaDescription,
      h1: p.headings.filter(h => h.level === 1).map(h => h.text).slice(0, 3),
      h2: p.headings.filter(h => h.level === 2).map(h => h.text).slice(0, 8),
      words: p.words
    })),
    keywords: keywords.available ? { ranked: keywords.ranked.slice(0, KEYWORD_LIMITS[size].ranked), ideas: keywords.ideas.slice(0, 30) } : { unavailable: keywords.reason }
  })
}

/**
 * The one AI request of a reading. Two tries at most: the answer is short (about a minute), and a third try of a
 * failing request only costs more. The keyword plan is cut to the size's limit here, so it does not depend on the
 * model keeping to it.
 */
async function writeAiPart(crawl: CrawlResult, brand: string, keywords: KeywordData, size: PlanId, deadline: number): Promise<WritingAnalysis> {
  const limits = KEYWORD_LIMITS[size]
  const res = await chat({
    model: MODELS.contentReading, schema: aiPartSchema, schemaName: 'content_reading', system: SYSTEM,
    // Short thinking, so it does not use up the room kept for the answer (see scan/analyze.ts).
    temperature: 0, maxTokens: 6000, reasoning: 'low', timeoutMs: 180_000, tries: 2, deadline,
    prompt: `Measured data:\n${digest(crawl, brand, keywords, size)}

An article writer will plan and write blog articles for this website from your answer. Write:
- keywords: ${limits.planAsk} keywords, the most valuable first, and never more than ${limits.planMax}. Prefer the measured keywords with volumes; you may add local-language ones with volume null. For each: intent, language, the existing page path it should map to (or a new page to create), and the action.
- contentIntent: the main search intents and what content satisfies each.
- contentGuidelines: tone, structure and must-include elements for new articles on this site.
- questions: 6–8 questions customers of this business ask. The questions only, without answers.
- localKeywords: local-language conversational phrases people ask AI assistants in this market.`,
    usage: { section: 'content', step: 'reading_plan' }
  })
  const d = res.data
  const clean = (list: string[]) => list.map(s => s.trim()).filter(Boolean)
  return {
    seo: {
      keywords: d.keywords.filter(k => k.keyword.trim()).slice(0, limits.planMax),
      contentIntent: d.contentIntent,
      contentGuidelines: { tone: d.contentGuidelines.tone.trim(), structure: clean(d.contentGuidelines.structure), mustInclude: clean(d.contentGuidelines.mustInclude) }
    },
    geo: { faqs: clean(d.questions).map(question => ({ question })), localKeywords: clean(d.localKeywords).map(keyword => ({ keyword })) }
  }
}

/** The pages as the row keeps them: what the writer links to, and as much of each as Brand DNA reads. */
const readingPages = (crawl: CrawlResult): ReadingPage[] => crawl.pages.filter(p => p.status < 400).slice(0, READING_PAGES).map((p, i) => ({
  url: p.url,
  title: p.title,
  description: p.metaDescription,
  headings: p.headings.filter(h => h.level <= 3).slice(0, 10),
  text: p.text.slice(0, i === 0 ? 1500 : 500)
}))

// ---------- One run ----------

export interface ReadingRun {
  /** A run was started here. False: nothing was due, another run has the website, or it does not get a reading. */
  ran: boolean
  mode: ReadingMode | null
  /** The run ended well. */
  ok: boolean
  /** What it cost, in USD. */
  cost: number
  /** Why nothing ran, or what went wrong, in plain words for staff. */
  note: string | null
}

export interface ReadingOptions {
  /** Who started it: the person (opening a Content page, "Try again") or the hourly round. */
  trigger?: 'customer' | 'system'
  /** "Try again": the wait between two tries does not apply, and the count of failed tries starts again. */
  force?: boolean
  /** Only start a run of this kind. A request only ever starts a first reading; the refreshes are the hourly round's. */
  only?: ReadingMode
}

const skipped = (note: string): ReadingRun => ({ ran: false, mode: null, ok: false, cost: 0, note })

/** The run the website is due. Asked for by the person, a failed one does not have to wait for its next try. */
function dueMode(head: ReadingHead | null, now: number, paid: boolean, force: boolean): ReadingMode | null {
  if (!force || !head) return readingDue(head, now, paid)
  if (head.status === 'running' && !readingStuck(head, now)) return null
  return readingDue({ ...head, status: 'done' }, now, paid)
}

interface Claim { runId: string; startedAt: number; attempts: number; monthSpent: number }

/**
 * Takes the website for one run, or answers null when another run has it. Only one can: a website that was never
 * read gets its row here (the second to try finds it taken), and a website with a row is taken by changing the
 * row's `run_id`, which only works while it still is the one that was read.
 */
async function claimReading(db: SupabaseClient, site: { id: string; user_id: string }, head: ReadingHead | null, mode: ReadingMode, now: number, force: boolean): Promise<Claim | null> {
  const runId = randomUUID()
  const start = { status: 'running', mode, run_id: runId, started_at: iso(now), month: readingMonth(now), updated_at: iso(now) }
  if (!head) {
    const { error } = await db.from('content_readings').insert({ site_id: site.id, user_id: site.user_id, ...start })
    // 23505: the row is there already. Another run made it a moment ago.
    if (error?.code === '23505') return null
    if (error) dbError(error, 'start content reading')
    return { runId, startedAt: now, attempts: 0, monthSpent: 0 }
  }
  // A run that was cut off counts as a failed try.
  const attempts = force ? 0 : head.attempts + (head.status === 'running' ? 1 : 0)
  const monthSpent = readingMonthSpent(head, now)
  const { data, error } = await db.from('content_readings')
    .update({ ...start, attempts, month_cost_usd: monthSpent, finished_at: null, error: null, error_detail: null })
    .eq('site_id', site.id).eq('run_id', head.run_id).select('site_id')
  if (error) dbError(error, 'start content reading')
  return data?.length ? { runId, startedAt: now, attempts, monthSpent } : null
}

/** Saves on the row, as long as this run still holds it. False when a later run has taken the website over. */
async function saveReading(db: SupabaseClient, siteId: string, runId: string, values: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await db.from('content_readings').update({ ...values, updated_at: iso() }).eq('site_id', siteId).eq('run_id', runId).select('site_id')
  if (error) throw new Error(`save content reading: ${error.message}`)
  return !!data?.length
}

/**
 * Reads one website, when it gets a reading and one is due. Never throws.
 * Safe to call at any time and from several places at once: who gets one is asked again here, and only the run
 * that takes the website's row (see claimReading) does any work.
 */
export async function runContentReading(siteId: string, opts: ReadingOptions = {}): Promise<ReadingRun> {
  const db = useAdminSupabase()
  const now = Date.now()
  try {
    const { data: site, error } = await db.from('sites').select('id, user_id, domain').eq('id', siteId).maybeSingle()
    if (error) throw new Error(`load website: ${error.message}`)
    if (!site) return skipped('The website is not there any more.')
    const reading = await siteReading(db, site.user_id as string, siteId, now)
    if (!reading?.needed) return skipped('This website does not get a content reading: it works from its full scans, or the account may not use AI Content right now.')
    const mode = dueMode(reading.head, now, reading.account.paid, !!opts.force)
    if (!mode || (opts.only && mode !== opts.only)) return skipped('No reading is due.')
    if (readingMonthSpent(reading.head, now) >= READING_MONTH_CEILING) return skipped(`The website's readings have reached this month's spending stop of $${READING_MONTH_CEILING}.`)
    const claim = await claimReading(db, site as { id: string; user_id: string }, reading.head, mode, now, !!opts.force)
    if (!claim) return skipped('Another run is reading this website.')
    return await withUsage({
      accountId: site.user_id as string, siteId, feature: 'content_reading', refKind: 'reading', refId: claim.runId,
      trigger: opts.trigger ?? 'system', paidWith: reading.account.paid ? 'plan' : 'trial'
    }, usage => readingJob(db, usage, site as { id: string; user_id: string; domain: string }, reading.account, reading.head, mode, claim))
  } catch (err) {
    console.error('[reading]', siteId, (err as Error).message)
    return skipped((err as Error).message)
  }
}

async function readingJob(
  db: SupabaseClient, usage: UsageScope, site: { id: string; user_id: string; domain: string },
  account: ReadingAccount, old: ReadingHead | null, mode: ReadingMode, claim: Claim
): Promise<ReadingRun> {
  const size = sizeOr(account.content)
  const ceiling = READING_COST_CEILING[mode]
  const deadline = claim.startedAt + READING_TIME_LIMIT_S * 1000
  const cost = () => round4(usage.spent)
  /** The spending stop: no paid step starts once the run has cost this much. */
  const stopSpending = () => usage.spent >= ceiling
  // What has been read so far. Saved however the run ends: pages that were read stay read.
  const found: Record<string, unknown> = {}
  let problem: unknown = null
  try {
    // 1. The pages. Free.
    const crawl = await crawlSite(site.domain, { maxPages: READING_PAGES, maxLinkChecks: 0 })
    // The market is the country the owner chose for the website, as in a scan. The guess from its address is only used when nobody was asked.
    const where = scanMarket((await loadSetup(db, site.id)).business?.country ?? '', crawl.facts.market, crawl.pages[0]?.lang)
    crawl.facts.market = where.market
    const brand = guessBrand(crawl)
    Object.assign(found, { host: crawl.host, brand, market: where.market, pages: readingPages(crawl), pages_read_at: iso(), size })

    // 2. The keyword numbers. Numbers measured less than a day ago (by a run that failed later on) are not bought twice.
    let keywords: KeywordData | null = null
    if (mode !== 'weekly' && old?.keywords_at && claim.startedAt - new Date(old.keywords_at).getTime() < DAY_MS) {
      const kept = await db.from('content_readings').select('keywords').eq('site_id', site.id).maybeSingle()
      keywords = (kept.data?.keywords as KeywordData | null | undefined)?.available ? kept.data!.keywords as KeywordData : null
    }
    if (!keywords) {
      if (stopSpending()) throw new Error(`The reading reached its spending stop of $${ceiling} before the keyword numbers.`)
      keywords = (await getKeywords(crawl.host, where.keywords, KEYWORD_LIMITS[size].ranked, { section: 'content', step: 'reading_keywords' })).data
      // Numbers that could not be measured never replace the ones the website already has.
      if (keywords.available) Object.assign(found, { keywords, keywords_at: iso() })
      else if (!old?.keywords_at) found.keywords = keywords
    }
    if (mode === 'weekly') {
      if (!keywords.available) throw new Error(`Keyword data: ${keywords.reason ?? 'not available'}`)
    } else {
      // 3. The AI part: one request. Without keyword numbers it is still written, from the pages alone, as a full scan does.
      if (stopSpending()) throw new Error(`The reading reached its spending stop of $${ceiling} before the AI part.`)
      const analysis = await writeAiPart(crawl, brand, keywords, size, deadline)
      Object.assign(found, { analysis, ai_at: iso() })
      // Saved now, so the writer can work from it while Brand DNA is still being written.
      if (!await saveReading(db, site.id, claim.runId, { ...found, cost_usd: cost(), month_cost_usd: round4(claim.monthSpent + usage.spent) })) {
        return { ran: true, mode, ok: false, cost: cost(), note: 'A later run took this website over.' }
      }
      for (const key of Object.keys(found)) delete found[key]
      // 4. Brand DNA: when the website has none, and again with every monthly run. It reads the pages saved just now.
      // Failing here does not fail the reading: the writer makes Brand DNA itself when it is missing.
      if (mode === 'monthly' || !(await loadSetup(db, site.id)).profile) {
        if (stopSpending()) console.warn(`[reading] ${site.domain}: Brand DNA skipped at the spending stop of $${ceiling}`)
        else await buildProfile(db, site.user_id, site.id, site.domain, deadline).catch(err => console.warn('[reading] Brand DNA', site.domain, (err as Error).message))
      }
    }
  } catch (err) {
    problem = err
  }

  const spent = { cost_usd: cost(), month_cost_usd: round4(claim.monthSpent + usage.spent), finished_at: iso() }
  const detail = problem ? String((problem as Error)?.message ?? problem) : null
  // The customer is told in our own words. What really went wrong stays beside it, for staff.
  const sentence = !detail ? null : isSiteProblem(detail) ? READING_SITE_DOWN : problem instanceof AiUnavailableError ? AI_OFF_MESSAGE : READING_FAILED
  try {
    await saveReading(db, site.id, claim.runId, detail
      ? { ...found, ...spent, status: 'failed', attempts: claim.attempts + 1, error: sentence, error_detail: detail.slice(0, DETAIL_MAX) }
      : { ...found, ...spent, status: 'done', attempts: 0, error: null, error_detail: null })
  } catch (err) {
    console.error('[reading] save', site.domain, (err as Error).message)
  }
  if (detail) console.warn(`[reading] ${site.domain} (${mode}) failed after $${cost()}: ${detail}`)
  else console.info(`[reading] ${site.domain} (${mode}) done, $${cost()}`)
  return { ran: true, mode, ok: !detail, cost: cost(), note: detail }
}

// ---------- In a request ----------

/** What the page is told the moment a first reading is started for it. */
const justStarted = (event: H3Event, now: number): ContentReadingState =>
  ({ status: 'reading', message: st(event, READING_RUNNING), canRetry: false, startedAt: iso(now), readAt: null })

/** Starts a first reading behind the request: the answer goes out now, and the server keeps working on the reading. */
function startBehind(event: H3Event, siteId: string, force: boolean) {
  const job = runContentReading(siteId, { trigger: 'customer', only: 'first', force }).then(() => undefined, err => console.error('[reading] job', err))
  event.waitUntil?.(job)
}

/**
 * Where a website's content reading stands, for a Content page that is being loaded. Null for a website that works
 * from its full scans. The first time the Content pages of a website that needs a reading are opened, the reading
 * is started here, right away, and the page is told "We are reading your website". Opening them again while it
 * runs starts nothing (see claimReading), and a failed one is started again no sooner than the hourly round would.
 *
 * `state` is what the page is told. `reading` is how the website stands, for a caller that goes on to read the
 * reading itself (see readingToUse): null for an account that never has one.
 */
export async function openReading(event: H3Event, accountId: string, siteId: string): Promise<{ state: ContentReadingState | null; reading: SiteReading | null }> {
  const now = Date.now()
  const reading = await siteReading(useAdminSupabase(event), accountId, siteId, now)
  if (reading?.needed && readingDue(reading.head, now, reading.account.paid) === 'first' && readingMonthSpent(reading.head, now) < READING_MONTH_CEILING) {
    startBehind(event, siteId, false)
    return { state: justStarted(event, now), reading }
  }
  return { state: readingState(event, reading, now), reading }
}

/** The same by the website's address, for a page that loads nothing else that knows the website. */
export async function openReadingFor(event: H3Event, ws: Workspace, domain: string): Promise<ContentReadingState | null> {
  return (await openReading(event, ws.accountId, (await siteByDomain(event, ws.accountId, domain)).id)).state
}

/**
 * "Try again" after a first reading failed. Answers with where the reading stands now. Asked while one is running,
 * or for a website that has its reading, it starts nothing. Null for a website that works from its full scans.
 */
export async function retryReading(event: H3Event, ws: Workspace, domain: string): Promise<ContentReadingState | null> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const now = Date.now()
  const reading = await siteReading(useAdminSupabase(event), ws.accountId, site.id, now)
  if (!reading?.needed) return null
  // A website that was never read is started here too: the answer is the same as for one that is being read.
  if (reading.head && readingStatus(reading.head, now) !== 'failed') return readingState(event, reading, now)
  if (readingMonthSpent(reading.head, now) >= READING_MONTH_CEILING) throw createError({ statusCode: 429, message: READING_TRIED_ENOUGH })
  startBehind(event, site.id, true)
  return justStarted(event, now)
}

// ---------- The hourly round ----------

export interface ReadingRoundResult {
  dryRun: boolean
  /** Module accounts with AI Content that pay or are in a running trial, and their websites that get a reading. */
  accounts: number
  sites: number
  /** The runs that are due now, by kind. */
  due: Record<ReadingMode, number>
  /** The runs this round started (in a trial run: would have started). The rest wait for the next round. */
  started: { domain: string; mode: ReadingMode }[]
  done: number
  failed: number
  /** What the round's runs cost, in USD. */
  cost: number
}

/** How many accounts are read in one question. */
const ACCOUNTS_PER_PAGE = 500
const ORDER: ReadingMode[] = ['first', 'monthly', 'weekly']

/**
 * One round of the task content:read. Finds every website that gets a content reading and is due one, and starts
 * them: the first readings that are missing, then the monthly ones, then the weekly ones, no more than
 * READINGS_PER_ROUND of them. They run side by side and the round waits for them.
 * `dryRun`: nothing is read, nothing is spent, nothing is written. The answer lists what would have been started.
 *
 * An account on a plan sold before the modules is passed over after its `subscriptions` row: its websites are
 * not looked at and the table `content_readings` is not asked.
 */
export async function runContentReadings(opts: { dryRun?: boolean } = {}): Promise<ReadingRoundResult> {
  const db = useAdminSupabase()
  const now = Date.now()
  const result: ReadingRoundResult = { dryRun: !!opts.dryRun, accounts: 0, sites: 0, due: { first: 0, weekly: 0, monthly: 0 }, started: [], done: 0, failed: 0, cost: 0 }
  const due: { siteId: string; domain: string; mode: ReadingMode }[] = []

  for (let from = 0; ; from += ACCOUNTS_PER_PAGE) {
    const { data, error } = await db.from('subscriptions').select(`user_id, ${STANDING_COLUMNS}`).order('user_id').range(from, from + ACCOUNTS_PER_PAGE - 1)
    if (error) dbError(error, 'load accounts for the content readings')
    const rows = (data ?? []) as unknown as { user_id: string; billing_model?: unknown; [column: string]: unknown }[]
    const holders = rows.filter(r => isModuleAccount(r)).map(r => ({ id: r.user_id, account: readingAccountOf(r, now) }))
      .filter(h => h.account.content && (h.account.paid || h.account.trial))
    if (holders.length) {
      const sites = await db.from('sites').select(`user_id, domain, ${SITE_COVER_COLUMNS}`).in('user_id', holders.map(h => h.id))
      if (sites.error) dbError(sites.error, 'load websites for the content readings')
      const siteRows = (sites.data ?? []) as unknown as (SiteCoverRow & { user_id: string; domain: string })[]
      const wanted: { site: SiteCoverRow & { domain: string }; paid: boolean }[] = []
      for (const h of holders) {
        const own = siteRows.filter(s => s.user_id === h.id)
        const ids = contentReadingSiteIds(h.account, own, await isUnlimitedAccount(h.id))
        if (!ids.size) continue
        result.accounts++
        for (const s of own) if (ids.has(s.id)) wanted.push({ site: s, paid: h.account.paid })
      }
      result.sites += wanted.length
      if (wanted.length) {
        const heads = await db.from('content_readings').select(READING_HEAD).in('site_id', wanted.map(w => w.site.id))
        if (heads.error) dbError(heads.error, 'load content readings')
        const bySite = new Map(((heads.data ?? []) as unknown as ReadingHead[]).map(h => [h.site_id, h]))
        for (const w of wanted) {
          const head = bySite.get(w.site.id) ?? null
          const mode = readingDue(head, now, w.paid)
          if (!mode || readingMonthSpent(head, now) >= READING_MONTH_CEILING) continue
          result.due[mode]++
          due.push({ siteId: w.site.id, domain: w.site.domain, mode })
        }
      }
    }
    if (rows.length < ACCOUNTS_PER_PAGE) break
  }

  // First readings before refreshes: a website without one cannot be written for at all.
  due.sort((a, b) => ORDER.indexOf(a.mode) - ORDER.indexOf(b.mode))
  const full = due.filter(d => d.mode !== 'weekly').slice(0, READINGS_PER_ROUND.full)
  const weekly = due.filter(d => d.mode === 'weekly').slice(0, READINGS_PER_ROUND.weekly)
  const picked = [...full, ...weekly]
  result.started = picked.map(p => ({ domain: p.domain, mode: p.mode }))
  if (opts.dryRun || !picked.length) return result

  const runs = await Promise.all(picked.map(p => runContentReading(p.siteId, { trigger: 'system' })))
  // A website another run took in the meantime was not started here after all.
  result.started = picked.filter((_, i) => runs[i]!.ran).map(p => ({ domain: p.domain, mode: p.mode }))
  for (const run of runs) {
    if (!run.ran) continue
    if (run.ok) result.done++
    else result.failed++
    result.cost = round4(result.cost + run.cost)
  }
  return result
}
