import { z } from 'zod'
import type { CrawlResult, PageData } from './crawl'
import type { PagePassages, Passage } from './passages'
import type { MentionRow } from './visibility'
import { HOUSEKEEPING_PATH } from './homepageMaterial'
import { AiUnavailableError, chat } from './openrouter'
import { MODELS } from './models'
import { languageLabel, systemFor } from './analyze'
import { RAG_PAGES, RAG_WORDS, type PlanId } from '../../../shared/utils/plans'
import { UI_LANGUAGE_DEFAULT, type UiLanguageCode } from '../../../shared/utils/uiLanguages'
import type {
  KeywordData, RagDiagnosis, RagIssue, RagPage, RagPageReason, RagPassage, RagQuestion, VisibilityResult
} from '../../../shared/types/scan'

/**
 * How an AI assistant reads the landing pages: the "RAG" part of a full scan.
 *
 * An assistant that answers from the web (retrieval-augmented generation) cuts a page into passages and quotes the
 * few that answer the question by themselves. The AI visibility check says whether the business was mentioned; this
 * says why a page was or was not usable. It has two parts:
 *
 * 1. Fixed rules on every passage of the landing pages (no AI, no cost). The rating comes from these alone, so the
 *    same page always gets the same number and two scans can be compared.
 * 2. One request to the helper model, which holds the passages against the customer questions the scan already asked
 *    the assistants, and writes the weak passages the report lists again. When it cannot run, the report keeps part 1.
 *
 * The rating is not part of the SEO or GEO score.
 */

/** How many weak passages a page lists in the report. */
const WEAK_PASSAGES = 3
/** How much of a weak passage the report shows. */
const EXCERPT_CHARS = 320
/** A passage shorter than this has too little in it to be written again, or to answer a question. */
const REWRITE_MIN_WORDS = 15
const MATCH_MIN_WORDS = 8
/** What the helper model is given, so the request stays small: the longest passages of each page, and the start of each. */
const MATCH_PASSAGES_PER_PAGE = 12
const MATCH_PASSAGE_CHARS = 700
/**
 * It writes again every weak passage the report lists that has enough text (REWRITE_MIN_WORDS): at most
 * WEAK_PASSAGES a page, so 15 on the biggest plan. Until 26 December 2026 it was 2 a page and 6 a scan, which left
 * listed passages without a rewrite and no word on why.
 */
const REWRITE_CHARS = 1200
/**
 * Two addresses that differ only after the "?" and say nothing about being one page (no canonical address) are one
 * page when this share of the words of one is, passage for passage, in the other: a sort order or a filter.
 */
const SAME_PAGE_SHARE = 0.8

// ---------- Which pages ----------

/** One page, however its address is written: without "www.", a closing slash or tracking words ("?utm_source=chatgpt.com"). */
function pageKey(url: string): string | null {
  try {
    const u = new URL(url)
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(p)) u.searchParams.delete(p)
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`
  } catch {
    return null
  }
}

/** The same, without what follows the "?": the page a filter or a sort order is shown on. */
const pathKey = (url: string) => pageKey(url)?.split('?')[0] ?? null

/**
 * `page` is `other` again under another address. Only asked of two addresses that differ after the "?" alone, since
 * on some websites that part is the page ("/product.html?product_no=12"). The page says so itself when it names the
 * other as its canonical address ("/learn?level=advanced" names "/learn"). One that names itself, or a third page,
 * is its own page. One that names nothing is the other page when it says the same thing (SAME_PAGE_SHARE).
 */
function samePage(page: PageData, other: PageData, crawl: CrawlResult): boolean {
  if (page.canonical) {
    try { return pageKey(new URL(page.canonical, page.url).href) === pageKey(other.url) } catch { return false }
  }
  const mine = crawl.passages.get(page.url)?.passages ?? []
  const theirs = new Set((crawl.passages.get(other.url)?.passages ?? []).map(p => p.text))
  const words = (list: Passage[]) => list.reduce((n, p) => n + p.words, 0)
  const total = words(mine)
  return total > 0 && words(mine.filter(p => theirs.has(p.text))) / total >= SAME_PAGE_SHARE
}

/**
 * The landing pages a scan reads, at most `limit`: the homepage, then the pages AI assistants linked to in this scan
 * (most linked first), the pages that rank on Google (biggest keyword first), and the pages the homepage links to
 * most. Only pages the crawl opened and cut into passages, and for the last group not the ones that run the website
 * (login, cart, privacy). A page is read once, whatever follows the "?" in the addresses it is found under (samePage).
 */
export function pickLandingPages(crawl: CrawlResult, opts: {
  keywords: Pick<KeywordData, 'ranked'>
  mentions: readonly Pick<MentionRow, 'citedUrls'>[]
  limit: number
}): { page: PageData; reason: RagPageReason }[] {
  const read = (p: PageData) => p.status < 400 && crawl.passages.has(p.url)
  const byKey = new Map<string, PageData>()
  for (const p of crawl.pages) {
    const key = read(p) ? pageKey(p.url) : null
    if (key && !byKey.has(key)) byKey.set(key, p)
  }
  // Addresses of one path, the one without a "?" first: each later one that is an earlier page again stands for it.
  const again = new Map<PageData, PageData>()
  const paths = new Map<string, PageData[]>()
  for (const p of byKey.values()) {
    const path = pathKey(p.url)!
    paths.set(path, [...(paths.get(path) ?? []), p])
  }
  for (const [path, group] of paths) {
    const own: PageData[] = []
    for (const p of [...group].sort((a, b) => Number(pageKey(b.url) === path) - Number(pageKey(a.url) === path))) {
      const first = own.find(o => samePage(p, o, crawl))
      if (first) again.set(p, first)
      else own.push(p)
    }
  }
  const picked = new Map<PageData, RagPageReason>()
  const add = (found: PageData | undefined, reason: RagPageReason) => {
    const page = found && (again.get(found) ?? found)
    if (page && picked.size < opts.limit && !picked.has(page)) picked.set(page, reason)
  }
  /** The crawled pages these addresses lead to, the most named first. */
  const pagesOf = (urls: readonly string[]) => {
    const counts = new Map<PageData, number>()
    for (const url of urls) {
      const page = byKey.get(pageKey(url) ?? '')
      if (page) counts.set(page, (counts.get(page) ?? 0) + 1)
    }
    return [...counts].sort((a, b) => b[1] - a[1]).map(([page]) => page)
  }

  const home = crawl.pages[0]
  if (home && read(home)) add(home, 'home')
  for (const page of pagesOf(opts.mentions.flatMap(m => m.citedUrls))) add(page, 'cited')
  for (const row of opts.keywords.ranked) if (row.url) add(byKey.get(pageKey(row.url) ?? ''), 'ranked')
  for (const page of pagesOf((home?.internalLinks ?? []).map(l => l.href))) {
    if (!HOUSEKEEPING_PATH.test(new URL(page.url).pathname)) add(page, 'linked')
  }
  return [...picked].map(([page, reason]) => ({ page, reason }))
}

// ---------- The fixed rules ----------

/** Scripts written without spaces between words. Their words are found as short runs of letters instead. */
const UNSPACED = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}'
const RUNS: [RegExp, number][] = [
  [/\p{Script=Han}+/gu, 2], [/\p{Script=Katakana}+/gu, 2], [/\p{Script=Hangul}+/gu, 2], [/\p{Script=Thai}+/gu, 3]
]
const SPACED_WORD = new RegExp(`(?:(?![${UNSPACED}])[\\p{L}\\p{N}])+`, 'gu')
/** Words that say nothing about the subject: a passage that only shares these with its heading does not name it. */
const EMPTY_WORDS = new Set([
  'with', 'your', 'from', 'that', 'this', 'have', 'about', 'what', 'more', 'will', 'they', 'their', 'them', 'into', 'also', 'here', 'when', 'which', 'were', 'been', 'welcome', 'home', 'page', 'website',
  '我們', '我们', '你的', '您的', '可以', '以及', '這個', '这个', '什麼', '什么', '如何', '우리', '입니', '습니', '니다', '합니'
])

/**
 * The words of a text that can name its subject, so two texts can be held against each other in any language.
 * Words of 4 letters or more, cut to their first 5 so "flowers" and "flower" are one word. Chinese, Japanese kanji
 * and katakana, and Korean are read as pairs of letters, Thai as threes. Japanese hiragana is left out: it is mostly
 * grammar.
 */
export function terms(text: string): Set<string> {
  const out = new Set<string>()
  const lower = text.toLowerCase()
  for (const [run, size] of RUNS) {
    for (const [stretch] of lower.matchAll(run)) {
      for (let i = 0; i + size <= stretch.length; i++) out.add(stretch.slice(i, i + size))
    }
  }
  for (const [word] of lower.matchAll(SPACED_WORD)) {
    if (word.length >= 4 && !/^\p{N}+$/u.test(word) && !EMPTY_WORDS.has(word)) out.add(word.slice(0, 5))
  }
  for (const empty of EMPTY_WORDS) out.delete(empty)
  return out
}

/** The two texts have a subject word in common. A four-letter word also counts when the other text has it with an ending ("rose", "roses"). */
function shares(a: Set<string>, b: Set<string>) {
  for (const t of a) if (b.has(t)) return true
  const short = (set: Set<string>) => [...set].filter(t => t.length === 4 && /^[\p{L}\p{N}]+$/u.test(t) && !new RegExp(`[${UNSPACED}]`, 'u').test(t))
  const within = (words: string[], set: Set<string>) => words.some(w => [...set].some(t => t.length === 5 && t.startsWith(w)))
  return within(short(a), b) || within(short(b), a)
}
const hasAny = (text: string, names: readonly string[]) => { const t = text.toLowerCase(); return names.some(n => t.includes(n)) }
/** Names worth looking for in a text: 3 letters or more, or 2 in a script written without spaces. */
const usable = (names: readonly string[]) =>
  [...new Set(names.map(n => n.toLowerCase().trim()))].filter(n => n.length >= (new RegExp(`[${UNSPACED}]`, 'u').test(n) ? 2 : 3))

/** The first sentence of a passage, or its first 200 characters in a language that does not end sentences with a mark. */
const openingOf = (text: string) => text.slice(0, 200).split(/(?<=[.!?。！？])/u)[0] ?? ''

/** A number in any script's digits, a percentage or a price. */
const FACT = /\p{Nd}|[$€£¥₩฿₫₱₹%％]/u

/** Headings that say nothing about what follows. */
const EMPTY_HEADINGS = new Set([
  'welcome', 'home', 'homepage', 'hello', 'about', 'about us', 'more', 'read more', 'learn more', 'overview', 'introduction', 'intro', 'details', 'information', 'info', 'untitled',
  '歡迎', '欢迎', '歡迎光臨', '欢迎光临', '首頁', '首页', '關於我們', '关于我们', '簡介', '简介', '介紹', '介绍', '更多', '了解更多', '詳情', '详情',
  'ようこそ', 'ホーム', '私たちについて', '概要', '詳細', 'もっと見る', '환영합니다', '홈', '소개', '회사소개', '더 보기',
  'ยินดีต้อนรับ', 'หน้าแรก', 'เกี่ยวกับเรา', 'selamat datang', 'tentang kami', 'beranda', 'laman utama', 'chào mừng', 'trang chủ', 'giới thiệu', 'về chúng tôi'
])
const clearHeading = (heading: string) => {
  const plain = heading.toLowerCase().replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim()
  return plain.length >= 2 && heading.length <= 90 && !EMPTY_HEADINGS.has(plain)
}

/** How many rules a passage is held to: an issue is one of them not met. "short" and "long" are the same rule. */
const RULES = 5

/**
 * What keeps one passage from being used by itself. `names` are the ways the business is written (brand, domain),
 * `places` where it is and where it serves customers: a place counts as a concrete fact, like a number.
 */
export function passageIssues(p: Passage, names: readonly string[], places: readonly string[] = []): RagIssue[] {
  const heading = p.trail.at(-1) ?? ''
  const subject = terms(heading)
  const issues: RagIssue[] = []
  if (!hasAny(`${heading} ${p.text}`, names) && !shares(subject, terms(p.text))) issues.push('context')
  const opening = openingOf(p.text)
  if (!hasAny(opening, names) && !shares(subject, terms(opening))) issues.push('opening')
  if (!FACT.test(p.text) && !hasAny(p.text, places)) issues.push('fact')
  if (p.words < RAG_WORDS.min) issues.push('short')
  else if (p.words > RAG_WORDS.max) issues.push('long')
  if (!clearHeading(heading)) issues.push('heading')
  return issues
}

interface Rated { passage: Passage; issues: RagIssue[] }

/**
 * A page's rating, 0 to 100: how much of its text sits in passages an assistant can use. Each passage counts by its
 * length (a two-word product card weighs little, a long section no more than a full passage), and a page with
 * under RAG_WORDS.page words in its raw HTML is marked down for having little to read at all.
 */
export function ratePage(cut: PagePassages | undefined, names: readonly string[], places: readonly string[] = []): { rating: number; words: number; rated: Rated[] } {
  const rated = (cut?.passages ?? []).map(passage => ({ passage, issues: passageIssues(passage, names, places) }))
  const words = cut?.words ?? 0
  const weight = (p: Passage) => Math.max(10, Math.min(p.words, RAG_WORDS.max))
  const total = rated.reduce((n, r) => n + weight(r.passage), 0)
  const quality = total ? rated.reduce((n, r) => n + weight(r.passage) * (1 - r.issues.length / RULES), 0) / total : 0
  return { rating: Math.round(100 * quality * Math.min(1, words / RAG_WORDS.page)), words, rated }
}

/** The passages with something wrong, the ones with enough text to write again first, then the most wrong, then the longest. */
const weakest = (rated: Rated[]) => rated.filter(r => r.issues.length)
  .sort((a, b) => Number(b.passage.words >= REWRITE_MIN_WORDS) - Number(a.passage.words >= REWRITE_MIN_WORDS) || b.issues.length - a.issues.length || b.passage.words - a.passage.words)
  .slice(0, WEAK_PASSAGES)

// ---------- Holding the passages against the questions (the one AI request) ----------

const matchSchema = z.object({
  questions: z.array(z.object({
    number: z.number().int(),
    passage: z.string().nullable(),
    verdict: z.enum(['answers', 'partly', 'missing']),
    reason: z.string()
  })),
  rewrites: z.array(z.object({ passage: z.string(), text: z.string() }))
})

interface Sent { id: string; page: RagPage; passage: Passage; target: RagPassage | null }

function matchPrompt(host: string, brand: string, sent: Sent[], questions: { text: string }[], language: UiLanguageCode) {
  const passages = sent.map(s => `[${s.id}] page ${s.page.path} | ${s.passage.trail.length ? `heading: ${s.passage.trail.join(' > ')}` : 'no heading'}\n${s.passage.text.slice(0, MATCH_PASSAGE_CHARS)}`).join('\n\n')
  const rewrites = sent.filter(s => s.target).map(s => s.id)
  return `You check whether a website's landing pages give an AI assistant something it can quote.
An assistant that answers from the web does not read a whole page. It cuts the page into passages and uses the few that answer the question by themselves. A passage that only makes sense next to the rest of its page is not used.

Website: ${host} (brand: ${brand})

Passages of its landing pages:
${passages}

Questions customers ask AI assistants:
${questions.map((q, n) => `${n + 1}. ${q.text}`).join('\n')}

For every question, in the same order:
- number: the question's number.
- passage: the id of the one passage that best answers it (for example "P1.3"), or null when no passage is about what was asked.
- verdict: "answers" when that passage alone gives a customer the answer. "partly" when it is about the topic but leaves out what was asked (no price, no place, no clear statement), or only makes sense with the rest of the page. "missing" when nothing here is about it.
- reason: one short sentence for the shop owner: what the passage gives, or what is missing. Name the thing itself (the price, the delivery area). Never write a passage id.

${rewrites.length
    ? `rewrites: write each of these passages again so it stands alone: ${rewrites.join(', ')}. Name the business or the product in the first sentence, give the answer first, keep every fact, and stay under 90 words. Use only facts that are in the passages above: never add a price, place, number or claim that is not there. Write each one in the language its passage is written in.`
    : 'rewrites: always [].'}${language === UI_LANGUAGE_DEFAULT ? '' : `\n\nIMPORTANT: Write every reason in ${languageLabel(language)}. A rewrite is not an explanation: it stays in the language of its passage.`}`
}

export interface RagInputs {
  crawl: CrawlResult
  brand: string
  /** The plan the scan runs on: it decides how many landing pages are read (see RAG_PAGES). */
  plan: PlanId
  /** The account owner's dashboard language. The reasons are written in it; a rewrite stays in its page's language. */
  language: UiLanguageCode
  keywords: Pick<KeywordData, 'ranked'>
  /** The questions the scan asked the AI assistants, and their answers. Null or empty when they were not asked. */
  visibility: Pick<VisibilityResult, 'questions'> | null
  mentions: readonly Pick<MentionRow, 'question' | 'cited' | 'citedUrls'>[]
  /** Where the business is and where it serves customers, when the owner said. */
  place?: { location: string; serviceArea: string }
  /** The moment (as Date.now()) the scan stops waiting (see scan/time.ts). */
  deadline?: number
  /** What the scan has spent so far, and what it may have spent before a new AI question starts (see aiQuestionBudget). */
  spent: () => number
  budget: number
}

/**
 * Reads the landing pages as an AI assistant does. It never throws: `rag` is null when no page could be read, and
 * when the passages could not be held against the questions it carries the rule checks alone (`matched: false`) and
 * `error` says why, for the health log. `paused`: OpenRouter refused our account, which every scan is hit by.
 */
export async function diagnoseRag(i: RagInputs): Promise<{ rag: RagDiagnosis | null; error: string | null; paused: boolean }> {
  const picked = pickLandingPages(i.crawl, { keywords: i.keywords, mentions: i.mentions, limit: RAG_PAGES[i.plan] })
  if (!picked.length) return { rag: null, error: null, paused: false }

  const domain = i.crawl.host.replace(/^www\./, '')
  const names = usable([i.brand, domain, domain.split('.')[0]!])
  const places = usable([i.place?.location ?? '', i.place?.serviceArea ?? ''].flatMap(p => p.split(/[,，、;/()]+/)))

  const sent: Sent[] = []
  const pages = picked.map(({ page, reason }, n): RagPage => {
    const { rating, words, rated } = ratePage(i.crawl.passages.get(page.url), names, places)
    const counts: Partial<Record<RagIssue, number>> = {}
    for (const r of rated) for (const issue of r.issues) counts[issue] = (counts[issue] ?? 0) + 1
    const weak = new Map(weakest(rated).map(r => [r, {
      heading: r.passage.trail.at(-1) ?? '', text: r.passage.text.slice(0, EXCERPT_CHARS), words: r.passage.words, issues: r.issues
    } satisfies RagPassage]))
    const row: RagPage = { url: page.url, path: page.path, reason, rating, words, passages: rated.length, issues: counts, weak: [...weak.values()] }

    // What the helper model reads of this page: its longest passages and the ones to write again, in the page's order.
    const toRewrite = new Set([...weak.keys()].filter(r => r.passage.words >= REWRITE_MIN_WORDS))
    const longest = new Set([...rated].filter(r => r.passage.words >= MATCH_MIN_WORDS).sort((a, b) => b.passage.words - a.passage.words).slice(0, MATCH_PASSAGES_PER_PAGE))
    rated.filter(r => longest.has(r) || toRewrite.has(r)).forEach((r, k) => {
      sent.push({ id: `P${n + 1}.${k + 1}`, page: row, passage: r.passage, target: toRewrite.has(r) ? weak.get(r)! : null })
    })
    return row
  })

  const rag: RagDiagnosis = {
    rating: Math.round(pages.reduce((n, p) => n + p.rating, 0) / pages.length),
    pages, matched: false, questions: []
  }
  const asked = i.visibility?.questions ?? []
  if (!asked.length) return { rag, error: null, paused: false }
  const cited = (question: string) => i.mentions.some(m => m.question === question && m.cited)
  // Pages with nothing to read answer nothing: that needs no AI to say.
  if (!sent.length) {
    rag.matched = true
    rag.questions = asked.map(q => ({ text: q.text, verdict: 'missing', page: null, heading: null, reason: '', cited: cited(q.text) }))
    return { rag, error: null, paused: false }
  }
  // The same stop as the AI questions: past it, what is left of the scan's ceiling belongs to the written analysis.
  if (i.spent() >= i.budget) {
    return { rag, error: `The scan had spent $${i.spent().toFixed(2)}, which is all it may spend before the written analysis ($${i.budget.toFixed(2)}), so the passages were not held against the questions.`, paused: false }
  }

  try {
    const res = await chat({
      // One answer of a few hundred words. Two tries: the report is complete without it.
      timeoutMs: 120_000, tries: 2, deadline: i.deadline,
      model: MODELS.helper, schema: matchSchema, schemaName: 'passage_matching', system: systemFor(i.language), temperature: 0,
      // The answer is about 5,000 tokens at its biggest (the questions, and up to 15 rewrites of under 90 words). Its
      // thinking is kept short and it gets room to spare (unused room costs nothing).
      maxTokens: 10_000, reasoning: 'low',
      prompt: matchPrompt(i.crawl.host, i.brand, sent, asked, i.language),
      usage: { section: 'geo', step: 'rag_match' }
    })
    const byId = new Map(sent.map(s => [s.id.toLowerCase(), s]))
    const find = (id: string) => byId.get(id.replace(/[[\]\s]/g, '').toLowerCase())
    const answers = new Map<number, RagQuestion>()
    for (const a of res.data.questions) {
      const q = asked[a.number - 1]
      if (!q || answers.has(a.number)) continue
      const hit = a.verdict === 'missing' || !a.passage ? undefined : find(a.passage)
      // "Answers it" with no passage we can point to is not shown: the question is left out instead of guessed.
      if (a.verdict !== 'missing' && !hit) continue
      answers.set(a.number, {
        text: q.text, verdict: a.verdict, page: hit?.page.path ?? null, heading: hit?.passage.trail.at(-1) ?? null,
        reason: a.reason.trim().slice(0, 400), cited: cited(q.text)
      })
    }
    for (const r of res.data.rewrites) {
      const target = find(r.passage)?.target
      if (target && r.text.trim().length >= 20) target.rewrite = r.text.trim().slice(0, REWRITE_CHARS)
    }
    rag.questions = [...answers].sort((a, b) => a[0] - b[0]).map(([, q]) => q)
    rag.matched = true
    return { rag, error: null, paused: false }
  } catch (err) {
    const message = (err as Error).message
    console.warn('[rag]', message)
    return { rag, error: message, paused: err instanceof AiUnavailableError }
  }
}
