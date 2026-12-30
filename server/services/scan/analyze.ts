import type { CrawlResult } from './crawl'
import { chat } from './openrouter'
import { MODELS } from './models'
import { fallbackAnalysis } from './score'
import {
  freeAnalysisSchema, geoAnalysisSchema, geoAnalysisSchemaNoBacklinks, seoAnalysisSchema, seoAnalysisSchemaNoUx
} from '../../../shared/utils/analysisSchema'
import { KEYWORD_LIMITS, planIncludes, type PlanId } from '../../../shared/utils/plans'
import { fillPhrase, type Say } from '../../../shared/utils/phrases'
import { UI_LANGUAGE_DEFAULT, uiLanguage, type UiLanguageCode } from '../../../shared/utils/uiLanguages'
import { LANGUAGE_NOTES } from '../../../shared/utils/uiTranslate'
import type {
  BacklinkData, CheckResult, KeywordData, PerformanceResult, ScanLevel, ScanReport, ScanScores, VisibilityResult
} from '../../../shared/types/scan'

interface Inputs {
  /** The account has paid. Without it no AI model is called and the rule-based summary and fixes are used (see runScan). */
  allowAi: boolean
  level: ScanLevel
  /** The plan the scan runs on. It decides which parts are written at all (see PLAN_EXTRAS). */
  plan: PlanId
  /** The account owner's dashboard language. The written analysis is in this language. */
  language: UiLanguageCode
  /**
   * Puts fallback fixes into `language`. The panel hands over sayIn(language); left out, they stay in English.
   */
  say?: Say
  crawl: CrawlResult
  brand: string
  checks: { seo: CheckResult[]; geo: CheckResult[] }
  scores: ScanScores
  performance: PerformanceResult[]
  keywords: KeywordData
  backlinks: BacklinkData
  visibility: VisibilityResult | null
  /**
   * The moment (as Date.now()) the scan stops waiting, so it finishes with a report inside the server's time limit.
   * An analysis that is not written by then is replaced by our standard advice, with a notice. Left out: no limit.
   */
  deadline?: number
}

const BASE = `You are a senior SEO and GEO (generative engine optimisation) consultant for small businesses in Asia.
Write for a busy shop owner: plain words, short sentences, no jargon without a quick explanation.
Base every statement on the measured data you are given. Never invent numbers, rankings, traffic or backlinks.
When data is missing, say what to check instead of guessing. Refer to real page paths from the data.`

/**
 * How long each part of a full report is waited for. They are long answers: on GPT-6.3 Astra the GEO part takes 1 to
 * 2 minutes and the SEO part 2.5 to 3 (measured December 2026), and now and then longer. The usual wait of 3 minutes
 * sat right on top of that, so half the tries were given up just before the answer came. A try now waits 5 minutes.
 * There are two tries, not three: a third wait of that length never fits in a scan's time (see scan/time.ts).
 */
const WRITE = { timeoutMs: 300_000, tries: 2 } as const

const MARKET_LANG = 'Write keywords, FAQs, example titles, meta titles/descriptions and image alt text in the language customers in this market use (they are pasted onto the customer\'s website).'

/** Plain name for prompts, e.g. "Traditional Chinese (zh-TW)". */
export function languageLabel(language: UiLanguageCode): string {
  const lang = uiLanguage(language)
  return `${lang?.name ?? language} (${lang?.tag ?? language})`
}

/** Reminder appended to every user prompt so the model does not drift back to English. */
export function languageReminder(language: UiLanguageCode): string {
  if (language === UI_LANGUAGE_DEFAULT) return ''
  return `\n\nIMPORTANT: Write every summary, fix title, why, how, and recommendation in ${languageLabel(language)}. Do not write those explanations in English.`
}

/** System prompt for the written analysis. English keeps the historic wording; other languages get a product-style note. */
export function systemFor(language: UiLanguageCode): string {
  if (language === UI_LANGUAGE_DEFAULT) {
    return `${BASE}
Write in English, but write keywords, FAQs and example titles in the language customers in this market use.`
  }
  const note = LANGUAGE_NOTES[language] ?? 'Natural, friendly and clear.'
  return `${BASE}
Write every explanation, summary, fix title, why, how, and recommendation in ${languageLabel(language)}.
How that language should sound for this product report (short, clear and polite; not marketing slang): ${note}
${MARKET_LANG}
Do not mix English into the explanations except for proper nouns, brand names, file names, path names, schema type names and technical tokens the shop owner must copy as they are.`
}

/**
 * How the model sorts its advice into the report's three levels (see FixWhere), and writes each "how" for the tool
 * the website is built with. It costs no extra call: the platform is already in the measured data.
 */
export function whereNote(platform: string | null | undefined): string {
  const admin = platform ? `the ${platform} admin` : 'their website builder'
  return `

Where each fix is made. ${platform ? `This website is built with ${platform}.` : 'The data does not say what this website is built with.'}
- Give every top fix and every technical issue a "where": "dashboard" when the owner can do it in the settings of ${admin} without touching code; "code" when it means editing a theme, a template, HTML, CSS or JavaScript, or pasting code into the page source; "ongoing" when it is work that takes weeks to show (writing content, earning links and reviews, getting listed on other websites).
- When unsure between "dashboard" and "code", choose "code".
- Write each "how" for ${platform ?? 'a website builder in general'}. Name the menu to open only when you are sure of it, and never invent a menu name: otherwise describe the setting to look for.`
}

/** Compact, factual digest of what we measured. This is all the model sees. */
function digest(i: Inputs, pageLimit: number) {
  const { crawl } = i
  const pages = crawl.pages.slice(0, pageLimit).map(p => ({
    path: p.path,
    status: p.status,
    depth: p.depth,
    title: p.title,
    description: p.metaDescription,
    h1: p.headings.filter(h => h.level === 1).map(h => h.text),
    h2: p.headings.filter(h => h.level === 2).map(h => h.text).slice(0, 8),
    words: p.words,
    imagesMissingAlt: p.images.filter(img => !img.alt).slice(0, 5).map(img => img.file),
    images: p.images.length,
    internalLinks: p.internalLinks.length,
    schema: p.schemaTypes,
    faq: p.hasFaq,
    tables: p.tables,
    toc: p.hasToc,
    longParagraphs: p.longParagraphs,
    lang: p.lang,
    canonical: p.canonical,
    noindex: /noindex/i.test(p.robotsMeta ?? '')
  }))
  const anchorCounts = new Map<string, number>()
  for (const p of crawl.pages) for (const l of p.internalLinks) if (l.text) anchorCounts.set(l.text, (anchorCounts.get(l.text) ?? 0) + 1)

  return JSON.stringify({
    site: crawl.host,
    brand: i.brand,
    market: crawl.facts.market,
    homepageText: crawl.pages[0]?.text.slice(0, 1200),
    facts: crawl.facts,
    scores: i.scores,
    checks: [...i.checks.seo, ...i.checks.geo].map(c => ({ check: c.name, score: c.score, detail: c.detail })),
    performance: i.performance.map(p => ({ strategy: p.strategy, performance: p.performance, lcpMs: p.lcpMs, cls: p.cls, tbtMs: p.tbtMs, opportunities: p.opportunities })),
    pages,
    topInternalAnchors: [...anchorCounts].sort((a, b) => b[1] - a[1]).slice(0, 15),
    // Every ranked keyword the plan measures is read, so a bigger plan's longer list also makes its keyword plan better.
    keywords: i.keywords.available ? { ranked: i.keywords.ranked.slice(0, KEYWORD_LIMITS[i.plan].ranked), ideas: i.keywords.ideas.slice(0, 30) } : { unavailable: i.keywords.reason },
    // Left out altogether on a plan without backlink analysis, so the model writes nothing about it.
    ...(planIncludes(i.plan, 'backlinks') ? { backlinks: i.backlinks.available ? i.backlinks : { unavailable: i.backlinks.reason } } : {}),
    aiVisibility: i.visibility && {
      mentionRate: i.visibility.mentionRate, shareOfVoice: i.visibility.shareOfVoice, citationRate: i.visibility.citationRate,
      engines: i.visibility.engines.map(e => ({ engine: e.name, mentionRate: e.mentionRate, avgPosition: e.avgPosition })),
      questions: i.visibility.questions, competitors: i.visibility.competitors.slice(0, 8), sentiment: i.visibility.sentiment
    }
  })
}

/** `missing` says which written part could not be made, when `aiError` is set: one part of a full report, or all of it. */
export async function analyze(i: Inputs): Promise<{ analysis: ScanReport['analysis']; cost: number; aiError: string | null; missing: 'seo' | 'geo' | 'both' | null }> {
  const say = i.say ?? fillPhrase
  const system = systemFor(i.language)
  const fallback = fallbackAnalysis(i.crawl.host, i.checks, i.scores, say)
  // Not a failure: before payment this is the intended report, so there is no "could not run" notice.
  if (!i.allowAi) return { analysis: { ...fallback, seo: null, geo: null }, cost: 0, aiError: null, missing: null }
  try {
    if (i.level === 'lite') {
      const res = await chat({
        // Short thinking, so Astra's thinking does not use up the 2,500 tokens kept for the summary.
        model: MODELS.freeAnalysis, schema: freeAnalysisSchema, schemaName: 'quick_report', system, temperature: 0, maxTokens: 2500, reasoning: 'low', deadline: i.deadline,
        prompt: `Measured data:\n${digest(i, 15)}\n\nWrite a 2–3 sentence summary of how this site does on Google and how ready it is for AI assistants (this scan did not ask the AI assistants, so say nothing about whether they mention or recommend it), then exactly 5 top fixes ordered by impact. Each fix: what to do, why it matters for this site (use the numbers), and how to do it in 1–2 steps.${whereNote(i.crawl.facts.platform)}${languageReminder(i.language)}`,
        usage: { section: 'seo', step: 'analysis_quick' }
      })
      return { analysis: { summary: res.data.summary, topFixes: res.data.topFixes.slice(0, 5), seo: null, geo: null }, cost: res.cost, aiError: null, missing: null }
    }

    const data = digest(i, 40)
    // A part the plan leaves out is not asked for: it is taken out of the instructions and out of the answer's shape.
    const withUx = planIncludes(i.plan, 'ux')
    const withBacklinks = planIncludes(i.plan, 'backlinks')
    // Both parts are long answers from a model that thinks before it writes. Its thinking is kept short, because it
    // comes out of the same room as the answer: left alone it took 6,000 to 8,000 tokens and the answer was cut off,
    // which is paid for and thrown away. Room that is not used costs nothing, so the SEO part starts with all of it.
    const [seoPart, geoPart] = await Promise.allSettled([
      chat({
        ...WRITE,
        model: MODELS.fullAnalysis, schema: withUx ? seoAnalysisSchema : seoAnalysisSchemaNoUx, schemaName: 'seo_report', system, temperature: 0, maxTokens: 16000, reasoning: 'low', deadline: i.deadline,
        prompt: `Measured data:\n${data}

Write the SEO part of the full report:
- summary (3–4 sentences) and topFixes (8, ordered by impact, mix of seo and geo).
- technicalIssues: site audit findings with severity and the affected page paths.
- siteSettings (robots, sitemap, canonical, hreflang, HTTPS, redirects) and siteStructure suggestions.
- architecture: how pages should be grouped and linked; internalLinking: specific links to add (from page → to page, with anchor text).
- performance: summary of the speed test and the actions that would help most.
- keywords: ${KEYWORD_LIMITS[i.plan].planAsk} keywords, the most valuable first, and never more than ${KEYWORD_LIMITS[i.plan].planMax}. Prefer the measured keywords with volumes; you may add local-language ones with volume null. For each: intent, language, the existing page path it should map to (or a new page to create), and the action.
- contentIntent: the main search intents and what content satisfies each.
- contentGuidelines: tone, word count range, structure, must-include elements for new articles on this site.
- contentEnhancements: for the main pages, concrete improvements.
- metaTags: improved title (≤60 chars) and description (≤155 chars) for pages whose current ones are weak.
- headerTags: heading problems and the fix. imageAlt: for images missing alt text, suggestedAlt is the alt text itself, ready to paste: what the picture shows, in at most 125 characters, worked out from its file name and the page it is on. It is never an instruction or a comment. Where the file name and the page do not tell you what the picture shows, leave suggestedAlt empty.${withUx ? '\n- ux: UX/UI improvements based on the data (speed, mobile, structure, calls to action).' : ''}${whereNote(i.crawl.facts.platform)}${languageReminder(i.language)}`,
        usage: { section: 'seo', step: 'analysis_seo' }
      }),
      chat({
        ...WRITE,
        model: MODELS.fullAnalysis, schema: withBacklinks ? geoAnalysisSchema : geoAnalysisSchemaNoBacklinks, schemaName: 'geo_report', system, temperature: 0, maxTokens: 10000, reasoning: 'low', deadline: i.deadline,
        prompt: `Measured data:\n${data}

Write the GEO (AI visibility) part of the full report:
- foundation: the SEO foundations this site needs before AI assistants will recommend it.
- contentStructure: how to restructure pages for AI (table of contents, short paragraphs, question headings, lists, summaries).
- schemaMarkup: schema types to add, on which page, and why.
- faqs: 6–8 FAQs customers of this business ask, with short answers based only on what the site says (leave out facts you don't have).
- comparisonTable: one comparison table this site should publish (title, columns, 3–5 rows) using only facts from the site or generic criteria.
- localKeywords: local-language conversational phrases people ask AI in this market.${withBacklinks ? '\n- backlinks: assessment of the backlink data (or what to check if unavailable), anchor text advice, and link-building ideas including non-contextual links (directories, profiles, citations, partners).' : ''}
- visibility: summary of the AI visibility results (share of voice, which engines mention the brand, competitors) and the actions to improve it.${languageReminder(i.language)}`,
        usage: { section: 'geo', step: 'analysis_geo' }
      })
    ])
    // One part failing no longer throws away the other, which was paid for and is good.
    // The keyword plan is cut to the plan's size here, so the limit does not depend on the model keeping to it.
    const seo = seoPart.status === 'fulfilled'
      ? { ...seoPart.value, data: { ...seoPart.value.data, keywords: seoPart.value.data.keywords.slice(0, KEYWORD_LIMITS[i.plan].planMax) } }
      : null
    const geo = geoPart.status === 'fulfilled' ? geoPart.value : null
    const failed = [seoPart, geoPart].find((p): p is PromiseRejectedResult => p.status === 'rejected')
    if (!seo && !geo) throw failed!.reason
    if (failed) console.warn('[analyze]', seo ? 'GEO part:' : 'SEO part:', (failed.reason as Error).message)
    return {
      analysis: {
        summary: seo?.data.summary ?? fallback.summary, topFixes: seo ? seo.data.topFixes.slice(0, 8) : fallback.topFixes,
        seo: seo?.data ?? null, geo: geo?.data ?? null
      },
      cost: (seo?.cost ?? 0) + (geo?.cost ?? 0),
      aiError: failed ? (failed.reason as Error).message : null,
      missing: !failed ? null : seo ? 'geo' : 'seo'
    }
  } catch (err) {
    console.warn('[analyze]', (err as Error).message)
    return { analysis: { ...fallback, seo: null, geo: null }, cost: 0, aiError: (err as Error).message, missing: 'both' }
  }
}
