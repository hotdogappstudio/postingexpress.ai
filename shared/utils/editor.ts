import { slugify, wordCount } from './articleText'

/**
 * Editor articles: PostingExpress.ai's own guides on the Learn hub, managed by staff in the admin area.
 * (The "AI articles" are something else: the articles written for paying customers' websites.)
 * Everything here is plain logic with no database or AI in it, so it can be tested on its own.
 */

export const EDITOR_STATUSES = ['idea', 'writing', 'draft', 'published', 'failed'] as const
export type EditorStatus = typeof EDITOR_STATUSES[number]
export const EDITOR_LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export type EditorLevel = typeof EDITOR_LEVELS[number]
export const EDITOR_TOPICS = ['basics', 'geo', 'technical', 'content', 'local', 'ecommerce', 'asia', 'measurement'] as const
export type EditorTopic = typeof EDITOR_TOPICS[number]

/** The address of a guide: /learn/<slug>. */
export const editorSlug = (text: string) => slugify(text, 80)

/** After this long "writing", the job has died and the guide can be started again. */
export const EDITOR_WRITING_TIMEOUT_MS = 15 * 60_000

// ---------- Is this topic already covered? ----------

const STOP = new Set(('a an and are as at be best by can do does for from guide how in into is it its not of on or our should that the their them this to up '
  + 'what when where which who why will with without you your explained complete ultimate simple easy step steps tips ways '
  + 'beginner beginners introduction intro basics plain english 2024 2025 2026 2027').split(' '))

/** Words that mean the same thing for our purposes, folded to one spelling. */
const SAME: Record<string, string> = {
  optimisation: 'optimization', optimise: 'optimization', optimize: 'optimization', optimising: 'optimization', optimizing: 'optimization',
  ecommerce: 'commerce', backlinks: 'backlink', links: 'link', keywords: 'keyword', assistants: 'assistant',
  chatbots: 'assistant', chatbot: 'assistant', websites: 'site', website: 'site', sites: 'site', stores: 'store', shops: 'store', shop: 'store',
  businesses: 'business', crawlers: 'crawler', bots: 'crawler', bot: 'crawler', rankings: 'rank', ranking: 'rank', ranked: 'rank', ranks: 'rank',
  reviews: 'review', pages: 'page', searches: 'search', engines: 'engine', articles: 'article', guides: 'article', mistakes: 'mistake',
  cites: 'cite', cited: 'cite', citation: 'cite', citations: 'cite', sources: 'source', terms: 'term', tactics: 'tactic', measuring: 'measure',
  recommends: 'recommend', recommended: 'recommend', recommendations: 'recommend', choosing: 'choose', chooses: 'choose',
  versus: 'vs', works: 'work', working: 'work'
}

/** Words nearly every one of our guides has. Sharing them says little about whether two guides are the same. */
const COMMON = new Set(['seo', 'geo', 'ai', 'google', 'search', 'site', 'business', 'small', 'local', 'online', 'content', 'page', 'work', 'get', 'need', 'use', 'make', 'new'])
const weight = (w: string) => (COMMON.has(w) ? 0.25 : 1)

/** The words of a title that carry its meaning, lower-cased and without filler. */
export function topicWords(text: string): Set<string> {
  const plain = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    // The long names and the short ones are the same subject.
    .replace(/search engine optimi[sz]ation/g, 'seo').replace(/generative engine optimi[sz]ation/g, 'geo')
    .replace(/[^\p{L}\p{N}.\s-]/gu, ' ')
  const out = new Set<string>()
  for (const raw of plain.split(/\s+/)) {
    const token = raw.replace(/^[.-]+|[.-]+$/g, '')
    if (!token) continue
    // "link-building" is two words; "e-e-a-t" and "e-commerce" are one.
    const parts = token.split('-').filter(Boolean)
    for (const w of parts.some(part => part.length === 1) ? [parts.join('')] : parts) {
      const word = SAME[w] ?? w
      if (!STOP.has(w) && !STOP.has(word)) out.add(word)
    }
  }
  return out
}

/**
 * How far a new title is already covered by an existing one, from 0 (not at all) to 1 (the same words).
 * Words every guide has count for little.
 */
export function topicOverlap(candidate: string, existing: string): number {
  const x = topicWords(candidate)
  const y = topicWords(existing)
  if (!x.size || !y.size) return 0
  const sum = (s: Iterable<string>) => { let n = 0; for (const w of s) n += weight(w); return n }
  const shared = sum([...x].filter(w => y.has(w)))
  if (!shared) return 0
  const wx = sum(x)
  const wy = sum(y)
  const telling = (s: Set<string>) => [...s].filter(w => !COMMON.has(w)).length
  const same = shared / (wx + wy - shared)
  // A new title whose words are all in an existing one says nothing new: "Wix SEO guide" next to "Wix SEO and GEO
  // guide: set up your blog". With only everyday words ("What is SEO?") that holds only against a title as plain.
  const insideExisting = telling(x) >= 1 || telling(y) === 0 ? shared / wx : 0
  // The other way round, an existing title inside a longer new one, only counts when the existing title is telling
  // enough. "llms.txt for Shopify stores" is not the same guide as "llms.txt explained"; the AI reads those closer.
  const existingInside = telling(y) >= 2 ? shared / wy : 0
  return Math.max(same, insideExisting * 0.85, existingInside * 0.85)
}

/** Two titles this close are the same subject. */
export const EDITOR_DUPLICATE_AT = 0.7

export interface EditorKnown { slug: string; title: string; keyword?: string | null }

/**
 * The existing guide (written, planned or in the site's code) that already covers this subject, if there is one.
 * A new guide is compared by its title and by the search phrase it is written for.
 */
export function findDuplicate<T extends EditorKnown>(candidate: { title: string; keyword?: string | null; slug?: string }, existing: readonly T[]): T | null {
  const slug = candidate.slug || editorSlug(candidate.title)
  let best: T | null = null
  let bestScore = 0
  for (const e of existing) {
    if (slug && e.slug === slug) return e
    const scores = [topicOverlap(candidate.title, e.title)]
    if (candidate.keyword && e.keyword) scores.push(topicOverlap(candidate.keyword, e.keyword))
    if (candidate.keyword) scores.push(topicOverlap(candidate.keyword, e.title) * 0.95)
    const score = Math.max(...scores)
    if (score > bestScore) { best = e; bestScore = score }
  }
  return bestScore >= EDITOR_DUPLICATE_AT ? best : null
}

// ---------- Reading a guide's Markdown ----------

/** Without code blocks, so examples inside them are not mistaken for the guide's own headings, links or blocks. */
const withoutCode = (md: string) => md.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '')
/** Without the settings of blocks such as ::checklist, which are data and not text to read. */
const withoutBlockData = (md: string) => md.replace(/^---[ \t]*\n[\s\S]*?^---[ \t]*$/gm, '')

/** The guide's section headings (## ...), in order. */
export const guideOutline = (md: string) =>
  [...withoutCode(md).matchAll(/^##[ \t]+(.+?)[ \t]*$/gm)].map(m => m[1]!.replace(/[*_`]/g, '').trim()).filter(Boolean)

/** Words a person reads: the text, plus the wording inside checklists and tables. */
export const guideWords = (md: string) => wordCount(md.replace(/^(```|~~~)[^\n]*$/gm, '').replace(/[#*_`|>:[\]()-]+/g, ' '))

/** Reading time the way the existing guides state it. */
export const readMinutesFor = (md: string) => Math.max(2, Math.round(guideWords(md) / 260))

/** How long a guide should be, in words. Shorter than `min` is not published. */
export const EDITOR_LENGTH = { min: 700, ideal: 1500 } as const

/** The blocks the Learn pages can show (see app/components/content). */
export const EDITOR_BLOCKS = ['callout', 'checklist', 'process-steps', 'ranking-table', 'stat-row', 'bar-chart'] as const

/** Pages a guide may link to besides other guides. Keep in step with scripts/check-learn-links.mjs. */
export const LEARN_LINKABLE = [
  '/', '/learn', '/learn/how-we-test', '/tools', '/tools/robots-checker', '/tools/schema-generator', '/tools/llms-txt-generator', '/tools/internal-link-tools',
  '/changelog', '/free-check', '/pricing', '/how-it-works', '/results', '/languages', '/integrations', '/customer-stories',
  '/about', '/contact', '/privacy', '/terms', '/careers', '/cancellation-policy', '/data-deletion'
] as const

/** Addresses under /learn that are pages of their own, so no guide may take them. */
export const EDITOR_RESERVED_SLUGS = ['how-we-test'] as const
export const isReservedSlug = (slug: string) => (EDITOR_RESERVED_SLUGS as readonly string[]).includes(slug)

export interface GuideCheck {
  /** The text with what could be mended already mended (dead internal links unlinked, a stray main heading demoted). */
  body: string
  /** Reasons the guide must not be published as it is. */
  problems: string[]
  /** Things a person should look at before publishing. They do not block it. */
  notes: string[]
}

const INTERNAL_LINK = /\[([^\]\n]*)\]\((\/[^)\s#]*)(#[^)\s]*)?\)/g
const UNSAFE_HTML = /<\s*\/?\s*(script|iframe|object|embed|style|link|meta|base|form|input|button|textarea|select|svg|math)\b|\son[a-z]+\s*=|javascript:|data:text\/html/i

/**
 * Checks a guide the way `npm run check:learn` checks the files: links must lead somewhere, every statistic must
 * name its source, and only blocks the pages know how to show are allowed. `slugs` are the guides that are live.
 */
export function checkGuide(markdown: string, slugs: ReadonlySet<string>): GuideCheck {
  const problems: string[] = []
  const notes: string[] = []
  let body = markdown.replace(/\r\n/g, '\n').trim()

  // The page already shows the title, so a guide has no main heading of its own.
  body = body.replace(/^#[ \t]+(.+)$/gm, (line, text: string, at: number) => (insideCode(body, at) ? line : `## ${text}`))

  const dead: string[] = []
  body = body.replace(INTERNAL_LINK, (whole, text: string, path: string, _hash: string | undefined, at: number) => {
    if (insideCode(body, at)) return whole
    const clean = path.replace(/\/$/, '') || '/'
    const ok = (LEARN_LINKABLE as readonly string[]).includes(clean) || (clean.startsWith('/learn/') && slugs.has(clean.slice(7)))
    if (ok) return whole
    dead.push(path)
    return text
  })
  if (dead.length) notes.push(`Removed ${dead.length === 1 ? 'a link' : `${dead.length} links`} to ${dead.length === 1 ? 'a page' : 'pages'} that do not exist: ${[...new Set(dead)].join(', ')}. The words were kept.`)

  const prose = withoutCode(body)
  if (UNSAFE_HTML.test(prose)) problems.push('The text contains HTML that is not allowed in a guide (scripts, frames, forms or event handlers). Remove it.')

  // Blocks: ::name ... ::
  const opened = [...prose.matchAll(/^::([a-z][a-z0-9-]*)(\{[^\n]*\})?[ \t]*$/gm)]
  const closed = prose.match(/^::[ \t]*$/gm)?.length ?? 0
  for (const m of opened) {
    if (!(EDITOR_BLOCKS as readonly string[]).includes(m[1]!)) problems.push(`"::${m[1]}" is not a block the Learn pages can show. Use one of: ${EDITOR_BLOCKS.join(', ')}.`)
  }
  if (opened.length !== closed) problems.push(`${opened.length} block(s) are opened but ${closed} are closed. Every block that starts with "::name" must end with a line holding only "::".`)

  // Same rule as the files: a statistic without a named source is not published.
  for (const s of prose.matchAll(/- value: "([^"]+)"\n\s+label: "[^"]*"(\n\s+source: "[^"\n]+")?/g)) {
    if (!s[2]) problems.push(`The statistic "${s[1]}" has no source. Name where it comes from, or take it out.`)
  }
  for (const c of prose.matchAll(/^::bar-chart[^\n]*\n---\n([\s\S]*?)\n---/gm)) {
    if (!/^source: "[^"\n]+"/m.test(c[1]!)) problems.push('A bar chart has no source. Name where its numbers come from, or take it out.')
  }

  const words = guideWords(body)
  if (words < EDITOR_LENGTH.min) problems.push(`The guide is too short to publish: ${words} words. Aim for about ${EDITOR_LENGTH.ideal}.`)
  if (guideOutline(body).length < 3) problems.push('The guide needs at least 3 sections (lines that start with "## ").')

  const text = withoutBlockData(prose)
  const figures = [...new Set([...text.matchAll(/(?:\d[\d.,]*\s?%|\b\d[\d.,]*\s?(?:percent|million|billion)\b)/gi)].map(m => m[0]))]
  if (figures.length) notes.push(`Check that each figure names its source: ${figures.slice(0, 8).join(', ')}${figures.length > 8 ? '…' : ''}.`)
  // A picture is not a link to check: it comes from our own library (Website → Files) and shows in the preview.
  const pictures = new Set([...prose.matchAll(/!\[[^\]\n]*\]\((https?:\/\/[^)\s]+)\)/g)].map(m => m[1]!))
  const outside = [...new Set([...prose.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map(m => m[1]!))].filter(u => !pictures.has(u))
  if (outside.length) notes.push(`Open ${outside.length === 1 ? 'this outside link' : `these ${outside.length} outside links`} to make sure ${outside.length === 1 ? 'it works' : 'they work'}: ${outside.slice(0, 6).join(', ')}${outside.length > 6 ? '…' : ''}.`)

  return { body, problems, notes }
}

/** Whether a position falls inside a ``` code block. */
function insideCode(md: string, at: number) {
  const fences = md.slice(0, at).match(/^(```|~~~)/gm)?.length ?? 0
  return fences % 2 === 1
}
