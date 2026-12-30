import type { GeoAnalysis, ScanFix, SeoAnalysis } from '../../../shared/utils/analysisSchema'

/**
 * Free-trial reports: about 50% of every section stays real, the rest is swapped for filler text and
 * made-up numbers before the report leaves the server, so the hidden 50% can never be read from the
 * browser. The report page blurs the same items (it uses the same `visibleCount` rule).
 *
 * Each list keeps its length and order, so the blurred part looks like the real thing.
 */

const WORDS = ['lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit', 'sed', 'eiusmod', 'tempor', 'incididunt', 'labore', 'dolore', 'magna', 'aliqua']

/** Filler text about as long as `s`. */
function fill(s: string, seed = 0): string {
  if (!s) return s
  let out = ''
  for (let i = seed; out.length < s.length; i++) out += (out ? ' ' : '') + WORDS[i % WORDS.length]
  return out.slice(0, s.length).trimEnd()
}

/** A made-up number in place of a real one; `null` stays `null`. */
const fake = (value: number | null, to: number) => (value == null ? null : to)

/** Keeps the first 50% of a list as it is and masks the rest. */
function cut<T>(list: T[], mask: (item: T, index: number) => T): T[] {
  const keep = visibleCount(list.length)
  return list.map((item, i) => (i < keep ? item : mask(item, i)))
}
const cutText = (list: string[]) => cut(list, fill)

// The level stays (Level 1, 2 or 3 says nothing about the fix itself), so the blurred card sits in the level it belongs to.
const maskFix = (f: ScanFix, i: number): ScanFix => ({ title: fill(f.title, i), why: fill(f.why, i + 1), how: fill(f.how, i + 2), impact: 'medium', effort: 'medium', area: 'seo', ...(f.where ? { where: f.where } : {}) })

const maskCheck = (area: string) => (c: CheckResult, i: number): CheckResult => ({
  id: `locked-${area}-${i}`, name: fill(c.name, i), checks: fill(c.checks, i + 1), icon: 'lock', detail: fill(c.detail, i + 2), score: 5, status: 'fair'
})

function lockFacts(f: SiteFacts): SiteFacts {
  // The "Site settings" list on the report shows these six in this order.
  const order = ['https', 'httpToHttps', 'robotsTxt', 'sitemap', 'llmsTxt', 'lang']
  const keep = visibleCount(order.length)
  const hidden = (key: string) => order.indexOf(key) >= keep
  return {
    ...f,
    httpToHttps: hidden('httpToHttps') ? true : f.httpToHttps,
    robotsTxt: hidden('robotsTxt') ? true : f.robotsTxt,
    sitemap: hidden('sitemap') ? { found: true, urls: 24 } : f.sitemap,
    llmsTxt: hidden('llmsTxt') ? true : f.llmsTxt,
    lang: hidden('lang') ? 'en' : f.lang,
    aiBots: cut(f.aiBots, (b, i) => ({ bot: fill(b.bot, i), allowed: true })),
    brokenLinks: cut(f.brokenLinks, (b, i) => ({ from: fill(b.from, i), to: fill(b.to, i + 1), status: 404 }))
  }
}

function lockPerformance(list: PerformanceResult[]): PerformanceResult[] {
  const maskOpps = (p: PerformanceResult) => cut(p.opportunities, (o, i) => ({ title: fill(o.title, i), savingsMs: 900 }))
  const keep = visibleCount(list.length)
  return list.map((p, i) => i < keep
    ? { ...p, opportunities: maskOpps(p) }
    : {
        ...p, url: fill(p.url, i), performance: fake(p.performance, 58), accessibility: fake(p.accessibility, 74), bestPractices: fake(p.bestPractices, 82),
        seo: fake(p.seo, 79), lcpMs: fake(p.lcpMs, 3200), cls: fake(p.cls, 0.14), tbtMs: fake(p.tbtMs, 260), fcpMs: fake(p.fcpMs, 1900),
        speedIndexMs: fake(p.speedIndexMs, 3400), opportunities: p.opportunities.map((o, j) => ({ title: fill(o.title, j), savingsMs: 900 }))
      })
}

function lockKeywords(k: KeywordData): KeywordData {
  const mask = (r: KeywordRow, i: number): KeywordRow => ({
    keyword: fill(r.keyword, i), volume: fake(r.volume, 1300), difficulty: fake(r.difficulty, 42),
    intent: r.intent && 'informational', rank: fake(r.rank, 8), url: r.url && fill(r.url, i)
  })
  // `ideas` is never shown on the report, so a locked report does not carry it at all.
  return { ...k, ranked: cut(k.ranked, mask), ideas: [] }
}

function lockBacklinks(b: BacklinkData): BacklinkData {
  if (!b.available) return b
  // The four tiles on the report: backlinks, linking websites, domain rank, nofollow share.
  const hidden = (i: number) => i >= visibleCount(4)
  return {
    ...b,
    rank: hidden(2) ? fake(b.rank, 46) : b.rank,
    nofollowShare: hidden(3) ? fake(b.nofollowShare, 31) : b.nofollowShare,
    brokenBacklinks: null,
    anchors: cut(b.anchors, (a, i) => ({ anchor: fill(a.anchor, i), backlinks: 12 })),
    topDomains: cut(b.topDomains, (d, i) => ({ domain: fill(d.domain, i), backlinks: 12, rank: fake(d.rank, 40) }))
  }
}

/** Competitor gap: the first half of the keywords stays real. Which rivals were compared is the owner's own answer, so it stays. */
function lockRivalGap(g: RivalGapData): RivalGapData {
  return {
    ...g,
    rows: cut(g.rows, (r, i) => ({
      keyword: fill(r.keyword, i), volume: fake(r.volume, 1300), intent: r.intent && 'informational', rival: r.rival, rank: 8, url: r.url && fill(r.url, i)
    }))
  }
}

function lockVisibility(v: VisibilityResult): VisibilityResult {
  // The five tiles on the report: mentions, share of voice, cited, AI impressions, sentiment.
  const hidden = (i: number) => i >= visibleCount(5)
  return {
    ...v,
    citationRate: hidden(2) ? 31 : v.citationRate,
    appearances: hidden(3) ? 14 : v.appearances,
    totalAnswers: hidden(3) ? 48 : v.totalAnswers,
    sentiment: hidden(4) ? { positive: 6, neutral: 3, negative: 1 } : v.sentiment,
    engines: cut(v.engines, (e, i) => ({
      id: `locked-${i}`, name: fill(e.name, i), model: '', answers: 0, mentionRate: 40, citationRate: 20, avgPosition: fake(e.avgPosition, 3),
      sentiment: { positive: 6, neutral: 3, negative: 1 }
    })),
    questions: cut(v.questions, (q, i) => ({ text: fill(q.text, i), intent: 'informational', branded: false, mentionRate: 30 })),
    competitors: cut(v.competitors, (c, i) => ({ name: fill(c.name, i), mentions: 2, ...(c.chosen ? { chosen: true } : {}) }))
  }
}

function lockSeo(s: SeoAnalysis, topFixes: ScanFix[]): SeoAnalysis {
  return {
    ...s,
    topFixes,
    technicalIssues: cut(s.technicalIssues, (t, i) => ({ title: fill(t.title, i), detail: fill(t.detail, i + 1), severity: 'medium', pages: [] })),
    siteSettings: cutText(s.siteSettings),
    siteStructure: cutText(s.siteStructure),
    architecture: { suggestions: cutText(s.architecture.suggestions), internalLinking: cutText(s.architecture.internalLinking) },
    performance: { ...s.performance, actions: cutText(s.performance.actions) },
    keywords: cut(s.keywords, (k, i) => ({
      keyword: fill(k.keyword, i), volume: fake(k.volume, 1300), intent: 'informational', language: fill(k.language, i),
      landingPage: fill(k.landingPage, i + 1), action: fill(k.action, i + 2)
    })),
    contentIntent: cut(s.contentIntent, (c, i) => ({ intent: fill(c.intent, i), whatUsersWant: fill(c.whatUsersWant, i + 1), contentToCreate: fill(c.contentToCreate, i + 2) })),
    contentGuidelines: { ...s.contentGuidelines, structure: cutText(s.contentGuidelines.structure), mustInclude: cutText(s.contentGuidelines.mustInclude) },
    contentEnhancements: cut(s.contentEnhancements, (c, i) => ({ page: fill(c.page, i), suggestions: c.suggestions.map((x, j) => fill(x, i + j)) })),
    metaTags: cut(s.metaTags, (m, i) => ({ page: fill(m.page, i), suggestedTitle: fill(m.suggestedTitle, i + 1), suggestedDescription: fill(m.suggestedDescription, i + 2), reason: fill(m.reason, i + 3) })),
    headerTags: cut(s.headerTags, (h, i) => ({ page: fill(h.page, i), issue: fill(h.issue, i + 1), suggestion: fill(h.suggestion, i + 2) })),
    // A hidden picture's address is left out: the address would show the picture.
    imageAlt: cut(s.imageAlt, (a, i) => ({ page: fill(a.page, i), image: fill(a.image, i + 1), suggestedAlt: fill(a.suggestedAlt, i + 2) })),
    // Missing when the plan has no UX suggestions (see PLAN_EXTRAS).
    ...(s.ux ? { ux: cutText(s.ux) } : {})
  }
}

function lockGeo(g: GeoAnalysis): GeoAnalysis {
  return {
    foundation: cutText(g.foundation),
    contentStructure: cutText(g.contentStructure),
    schemaMarkup: cut(g.schemaMarkup, (s, i) => ({ type: fill(s.type, i), page: fill(s.page, i + 1), why: fill(s.why, i + 2) })),
    faqs: cut(g.faqs, (f, i) => ({ question: fill(f.question, i), answer: fill(f.answer, i + 1) })),
    comparisonTable: { ...g.comparisonTable, rows: cut(g.comparisonTable.rows, (row, i) => row.map((cell, j) => fill(cell, i + j))) },
    localKeywords: cut(g.localKeywords, (k, i) => ({ keyword: fill(k.keyword, i), language: fill(k.language, i + 1), note: fill(k.note, i + 2) })),
    // Missing when the plan has no backlink analysis.
    ...(g.backlinks ? { backlinks: { ...g.backlinks, anchorText: cutText(g.backlinks.anchorText), linkBuilding: cutText(g.backlinks.linkBuilding) } } : {}),
    visibility: { ...g.visibility, actions: cutText(g.visibility.actions) }
  }
}

/**
 * How AI reads the landing pages: the first half of the pages, and of each page's weak passages, stay real. A question
 * stays real only while it is in the first half of this list and is itself still readable in the AI visibility section
 * (`readable`), so a question hidden there cannot be read here. The rating is a number about the whole website, like
 * the scores, and stays.
 */
export function lockRag(rag: RagDiagnosis, readable: Set<string>): RagDiagnosis {
  const maskPassage = (p: RagPassage, i: number): RagPassage => ({
    heading: fill(p.heading, i), text: fill(p.text, i + 1), words: 60, issues: ['context'], ...(p.rewrite ? { rewrite: fill(p.rewrite, i + 2) } : {})
  })
  const keep = visibleCount(rag.questions.length)
  const real = rag.questions.filter(q => readable.has(q.text)).slice(0, keep)
  const used = new Set(real)
  const masked = rag.questions.filter(q => !used.has(q)).map((q, i): RagQuestion => ({
    text: fill(q.text, i), verdict: 'partly', page: null, heading: null, reason: fill(q.reason, i + 1), cited: false, locked: true
  }))
  return {
    ...rag,
    pages: cut(rag.pages.map(p => ({ ...p, weak: cut(p.weak, maskPassage) })), (p, i) => ({
      url: fill(p.url, i), path: fill(p.path, i), reason: 'linked', rating: 50, words: 420, passages: 6, issues: { context: 2, fact: 3 },
      weak: p.weak.map((w, j) => maskPassage(w, i + j))
    })),
    questions: [...real, ...masked]
  }
}

/** The questions of the AI visibility section that a locked report still shows as they are. */
const readableQuestions = (r: ScanReport) => {
  const questions = r.visibility?.questions ?? []
  return new Set(questions.slice(0, visibleCount(questions.length)).map(q => q.text))
}

export function lockReport(r: ScanReport): ScanReport {
  const a = r.analysis
  const topFixes = cut(a.topFixes, maskFix)
  return {
    ...r,
    ...(r.rag ? { rag: lockRag(r.rag, readableQuestions(r)) } : {}),
    checks: { seo: cut(r.checks.seo, maskCheck('seo')), geo: cut(r.checks.geo, maskCheck('geo')) },
    facts: lockFacts(r.facts),
    performance: lockPerformance(r.performance),
    keywords: lockKeywords(r.keywords),
    backlinks: lockBacklinks(r.backlinks),
    ...(r.rivalGap ? { rivalGap: lockRivalGap(r.rivalGap) } : {}),
    visibility: r.visibility && lockVisibility(r.visibility),
    analysis: { ...a, topFixes, seo: a.seo && lockSeo(a.seo, topFixes), geo: a.geo && lockGeo(a.geo) },
    platforms: cut(r.platforms, (p, i) => ({
      name: fill(p.name, i), owner: fill(p.owner, i + 1), engine: null, sources: fill(p.sources, i + 2),
      crawlers: p.crawlers.map((c, j) => fill(c, i + j)), fees: fill(p.fees, i + 3), tip: fill(p.tip, i + 4)
    }))
  }
}

export function lockPages(pages: ScanPageSummary[]): ScanPageSummary[] {
  return cut(pages, (p, i) => ({
    url: fill(p.url, i), status: 200, depth: p.depth && 1, title: p.title && fill(p.title, i + 1), description: p.description && fill(p.description, i + 2), h1: 1, words: 420, imagesMissingAlt: 0, internalLinks: 12
  }))
}

/**
 * The answers list shows rows in the order we stored them. A row stays real only if it is within the
 * first 50% and belongs to a question that is itself still readable; every other row becomes filler.
 */
export function lockMentions(rows: ScanMention[], readableQuestions: Set<string>): ScanMention[] {
  const keep = visibleCount(rows.length)
  const real = rows.filter(m => readableQuestions.has(m.question)).slice(0, keep)
  const used = new Set(real)
  const masked = rows.filter(m => !used.has(m)).map((m, i): ScanMention => ({
    engine: m.engine, question: fill(m.question, i), run: m.run, mentioned: false, cited: false, position: null, sentiment: null, citedUrls: [], competitors: [], locked: true
  }))
  return [...real, ...masked]
}

/** Applies the lock to a scan view in place of the real content. */
export function lockView(view: ScanView): ScanView {
  const report = view.report && lockReport(view.report)
  // Only the first 50% of the AI questions stay readable, and the rest of the report is built from them.
  const readable = view.report ? readableQuestions(view.report) : new Set<string>()
  return {
    ...view,
    locked: true,
    report,
    // The live crawl feed lists real page paths, and a finished report no longer needs it.
    live: view.status === 'done' ? null : view.live,
    pages: view.pages && lockPages(view.pages),
    mentions: view.mentions && lockMentions(view.mentions, readable)
  }
}
