import type { CrawlResult } from './crawl'
import { checkStatus, geoCriteria, scoreOutOf100, SCORE_RULES, seoCriteria, type ScanCriterion } from '../../../shared/utils/criteria'
import { fillPhrase, phrase, type Say } from '../../../shared/utils/phrases'
import { builderBlockedBots } from '../../../shared/utils/aiPlatforms'
import type { FixWhere, ScanFix } from '../../../shared/utils/analysisSchema'
import type { BacklinkData, CheckResult, ScanScores, VisibilityResult, PerformanceResult } from '../../../shared/types/scan'

interface Inputs {
  crawl: CrawlResult
  mobile: PerformanceResult | null
  backlinks: BacklinkData
  visibility: VisibilityResult | null
}

const clamp = (n: number) => Math.max(0, Math.min(10, Math.round(n)))
const pct = (n: number, d: number) => (d ? n / d : 0)

function result(id: string, score: number, detail: string): Omit<CheckResult, keyof ScanCriterion> & { id: string } {
  const s = clamp(score)
  return { id, score: s, status: checkStatus(s), detail }
}

/**
 * Scores the 16 checks from measured data. `say` puts each detail into the reader's language (the panel hands over
 * sayIn(language)); left out, the details stay in English. The AI analysis always gets the English run, so its input
 * stays clear; the report stores the language run.
 */
export function scoreChecks({ crawl, mobile, backlinks, visibility }: Inputs, say: Say = fillPhrase) {
  const pages = crawl.pages.filter(p => p.status < 400)
  const n = Math.max(1, pages.length)
  const f = crawl.facts

  const seo = [
    (() => {
      const titles = pages.map(p => p.title ?? '')
      const dupes = titles.length - new Set(titles).size
      const goodTitles = pages.filter(p => p.title && p.title.length >= 10 && p.title.length <= 65).length
      const goodDesc = pages.filter(p => p.metaDescription && p.metaDescription.length >= 50 && p.metaDescription.length <= 160).length
      const detail = dupes
        ? say(phrase('{good} of {total} pages have a good title, {desc} of {total} a good description, {dupes} duplicate titles'), { good: goodTitles, total: n, desc: goodDesc, dupes })
        : say(phrase('{good} of {total} pages have a good title, {desc} of {total} a good description'), { good: goodTitles, total: n, desc: goodDesc })
      return result('titles', 10 * (0.5 * pct(goodTitles, n) + 0.5 * pct(goodDesc, n)) - Math.min(3, dupes), detail)
    })(),
    (() => {
      if (mobile?.performance != null) {
        const detail = mobile.lcpMs
          ? say(phrase('Phone speed score {score}/100, main content shows after {seconds}s'), { score: mobile.performance, seconds: (mobile.lcpMs / 1000).toFixed(1) })
          : say(phrase('Phone speed score {score}/100'), { score: mobile.performance })
        return result('speed', mobile.performance / 10, detail)
      }
      const ms = crawl.pages[0]?.loadMs ?? 9999
      return result('speed', ms < 800 ? 8 : ms < 1500 ? 6 : ms < 3000 ? 4 : 2,
        say(phrase('Homepage answered in {seconds}s (Google speed test unavailable)'), { seconds: (ms / 1000).toFixed(1) }))
    })(),
    (() => {
      const vp = pct(pages.filter(p => p.viewport).length, n)
      const psi = mobile?.seo ?? mobile?.accessibility
      const share = Math.round(vp * 100)
      const detail = psi != null
        ? say(phrase('{pct}% of pages are set up for phones, Google mobile check {psi}/100'), { pct: share, psi })
        : say(phrase('{pct}% of pages are set up for phones'), { pct: share })
      return result('mobile', vp * 5 + (psi != null ? psi / 20 : 3), detail)
    })(),
    (() => {
      const broken = f.brokenLinks.length
      return result('errors', broken === 0 ? 10 : 10 - Math.min(8, broken * 1.5), broken
        ? say(phrase('{broken} broken links or missing pages found (of {checked} checked)'), { broken, checked: f.checkedLinks })
        : say(phrase('No broken links in {checked} checked'), { checked: f.checkedLinks }))
    })(),
    result('https', (f.https ? 7 : 0) + (f.httpToHttps ? 3 : 0),
      f.https
        ? (f.httpToHttps
          ? say(phrase('Secure, and the http:// address forwards to https://'))
          : say(phrase('Secure, but http:// does not forward to https://')))
        : say(phrase('Not secure: no padlock in the browser'))),
    (() => {
      const oneH1 = pages.filter(p => p.headings.filter(h => h.level === 1).length === 1).length
      const tidy = pages.filter((p) => {
        let prev = 1
        return p.headings.some(h => h.level === 2) && p.headings.every((h) => { const ok = h.level <= prev + 1; prev = h.level; return ok })
      }).length
      return result('headings', 10 * (0.6 * pct(oneH1, n) + 0.4 * pct(tidy, n)),
        say(phrase('{count} of {total} pages have exactly one main heading (H1)'), { count: oneH1, total: n }))
    })(),
    (() => {
      const imgs = pages.flatMap(p => p.images)
      if (!imgs.length) return result('images', 7, say(phrase('No photos found to check')))
      const withAlt = imgs.filter(i => i.alt && i.alt.length >= 3).length
      const named = imgs.filter(i => i.file && !/^(img|image|dsc|photo|screenshot)?[-_]?\d+|^[a-f0-9-]{16,}|^untitled/i.test(i.file)).length
      return result('images', 10 * (0.75 * pct(withAlt, imgs.length) + 0.25 * pct(named, imgs.length)),
        say(phrase('{alt} of {total} photos have a description (alt text), {named} of {total} have a descriptive file name'), { alt: withAlt, total: imgs.length, named }))
    })(),
    (() => {
      const indexable = pages.filter(p => !/noindex/i.test(p.robotsMeta ?? '')).length
      const canon = pages.filter(p => p.canonical).length
      const sitemapPoints = f.sitemap.urls ? 3 : f.sitemap.found ? 1 : 0
      const sitemapText = f.sitemap.urls
        ? say(phrase('Sitemap with {count} pages'), { count: f.sitemap.urls })
        : f.sitemap.found
          ? say(phrase('Sitemap found but it lists no pages'))
          : say(phrase('No sitemap found'))
      const robotsText = f.robotsTxt ? say(phrase('robots.txt found')) : say(phrase('no robots.txt'))
      return result('indexing', sitemapPoints + (f.robotsTxt ? 2 : 0) + 3 * pct(indexable, n) + 2 * pct(canon, n),
        say(phrase('{sitemap}, {robots}, {count} of {total} pages can be listed on Google'), { sitemap: sitemapText, robots: robotsText, count: indexable, total: n }))
    })()
  ]

  // Crawlers the website's builder keeps out itself (Imweb) are not the owner's to let in: they cost no points.
  const keptOut = builderBlockedBots(f.platform)
  const blocked = f.aiBots.filter(b => !b.allowed && !keptOut.includes(b.bot)).map(b => b.bot)
  const schemaTypes = new Set(pages.flatMap(p => p.schemaTypes))
  const businessSchema = [...schemaTypes].some(t => /Organization|LocalBusiness|Store|Restaurant|Product|Service|Offer/i.test(t))
  const home = crawl.pages[0]

  const geo = [
    visibility
      ? result('mentions', visibility.mentionRate / 10 + (visibility.citationRate > 0 ? 1 : 0),
        say(phrase('Recommended in {rate}% of answers to customer questions ({engines})'), {
          rate: visibility.mentionRate,
          engines: visibility.engines.map(e => `${e.name} ${e.mentionRate}%`).join(', ')
        }))
      : { ...result('mentions', 0, say(phrase('Not measured this time, so it is left out of your score'))), unmeasured: true },
    // An llms.txt file is not part of this check (SCORE_RULES 2): Google Search does not use it, and no AI assistant
    // has said it does. The report still says whether one was found, as an optional extra.
    result('crawlers', 10 - blocked.length * 2,
      blocked.length
        ? say(phrase('robots.txt blocks {bots}'), { bots: blocked.join(', ') })
        : keptOut.length
          ? say(phrase('Your robots.txt blocks no AI crawler. {platform} itself keeps out {bots}, which you cannot change'), { platform: f.platform ?? '', bots: keptOut.join(', ') })
          : say(phrase('All AI crawlers are allowed'))),
    // Marked out of 10 like every check, but it counts half towards the score (see CHECK_WEIGHT).
    result('schema', (schemaTypes.size ? 3 : 0) + (businessSchema ? 4 : 0) + Math.min(3, schemaTypes.size / 2),
      schemaTypes.size
        ? say(phrase('Structured data found: {types}'), { types: [...schemaTypes].slice(0, 6).join(', ') })
        : say(phrase('No structured data (schema) found'))),
    (() => {
      const faq = pages.filter(p => p.hasFaq).length
      const structured = pages.filter(p => p.tables || p.lists >= 2 || p.hasToc).length
      const deep = pages.filter(p => p.words >= 300).length
      return result('answers', 4 * Math.min(1, faq / 2) + 3 * pct(structured, n) + 3 * pct(deep, n),
        say(phrase('{faq} pages with FAQs, {structured} of {total} with lists, tables or a table of contents, {deep} of {total} with 300+ words'), { faq, structured, total: n, deep }))
    })(),
    result('details', (home?.hasAddress || pages.some(p => p.hasAddress) ? 4 : 0) + (pages.some(p => p.hasPhone) ? 3 : 0) + ([...schemaTypes].some(t => /LocalBusiness|Organization/i.test(t)) ? 3 : 0),
      pages.some(p => p.hasAddress)
        ? (pages.some(p => p.hasPhone)
          ? say(phrase('Address found, phone found'))
          : say(phrase('Address found, no phone number')))
        : (pages.some(p => p.hasPhone)
          ? say(phrase('No address found, phone found'))
          : say(phrase('No address found, no phone number')))),
    (() => {
      const rating = pages.some(p => p.hasRating)
      if (backlinks.available && backlinks.referringDomains != null) {
        const rd = backlinks.referringDomains
        return result('reviews', (rd >= 200 ? 7 : rd >= 50 ? 5 : rd >= 10 ? 3 : 1) + (rating ? 3 : 0),
          rating
            ? say(phrase('{count} websites link to you, star ratings found'), { count: rd })
            : say(phrase('{count} websites link to you'), { count: rd }))
      }
      if (visibility) {
        return result('reviews', (rating ? 4 : 1) + Math.min(5, visibility.citationRate / 10),
          rating
            ? say(phrase('Star ratings found, AI cites your website in {rate}% of answers'), { rate: visibility.citationRate })
            : say(phrase('No star ratings on your pages, AI cites your website in {rate}% of answers'), { rate: visibility.citationRate }))
      }
      return result('reviews', rating ? 4 : 1,
        rating ? say(phrase('Star ratings found')) : say(phrase('No star ratings on your pages')))
    })(),
    (() => {
      const dates = [crawl.sitemapLatest, ...pages.map(p => p.modified)].filter(Boolean).map(d => new Date(d!).getTime()).filter(t => !Number.isNaN(t))
      if (!dates.length) return result('freshness', 3, say(phrase('No publish or update dates found')))
      const days = Math.round((Date.now() - Math.max(...dates)) / 86400_000)
      return result('freshness', days <= 14 ? 10 : days <= 30 ? 8 : days <= 90 ? 6 : days <= 180 ? 4 : 2,
        days <= 0
          ? say(phrase('Last update today'))
          : say(phrase('Last update {days} days ago'), { days }))
    })(),
    (() => {
      const langs = new Set(pages.flatMap(p => p.hreflang).map(l => l.toLowerCase()).filter(l => l !== 'x-default'))
      const hasLang = pages.filter(p => p.lang).length
      const langPart = langs.size >= 2
        ? say(phrase('Available in {count} languages'), { count: langs.size })
        : say(phrase('One language only'))
      const pagePart = hasLang
        ? say(phrase('page language set ({lang})'), { lang: home?.lang ?? '?' })
        : say(phrase('page language not set'))
      return result('languages', 4 * pct(hasLang, n) + (langs.size >= 2 ? 6 : langs.size === 1 ? 3 : 0),
        say(phrase('{langs}, {page}'), { langs: langPart, page: pagePart }))
    })()
  ]

  const withMeta = <T extends { id: string }>(list: T[], criteria: ScanCriterion[]) =>
    criteria.map(c => ({ ...c, ...list.find(r => r.id === c.id)! })) as unknown as CheckResult[]

  const seoChecks = withMeta(seo, seoCriteria)
  const geoChecks = withMeta(geo, geoCriteria)
  // An unmeasured check would read as a 0, so it doesn't count toward the score.
  const counted = [...seoChecks, ...geoChecks].filter(c => !c.unmeasured)

  return {
    checks: { seo: seoChecks, geo: geoChecks },
    scores: {
      seo: scoreOutOf100(seoChecks),
      geo: scoreOutOf100(counted.filter(c => geoChecks.includes(c))),
      issues: counted.reduce((s, c) => s + (10 - c.score), 0),
      pagesCrawled: crawl.pages.length,
      aiMeasured: !!visibility,
      rules: SCORE_RULES
    } satisfies ScanScores
  }
}

// Plain-language fixes used when the AI analysis can't run, so a report always has next steps.
function fixOf(id: string, say: Say): Omit<ScanFix, 'impact'> {
  switch (id) {
    case 'titles': return { title: say(phrase('Write a clear title and description for every page')), why: say(phrase('Google shows them in search results; missing or repeated ones get fewer clicks.')), how: say(phrase('Give each page a unique title under 60 characters and a 1–2 sentence description under 155.')), effort: 'easy', area: 'seo' }
    case 'speed': return { title: say(phrase('Make your pages load faster on phones')), why: say(phrase('Slow pages rank lower and lose visitors before they see anything.')), how: say(phrase('Compress large photos (WebP), remove unused apps or scripts, and use lazy loading for images.')), effort: 'medium', area: 'seo' }
    case 'mobile': return { title: say(phrase('Fix your site for phone screens')), why: say(phrase('Most of your customers browse on a phone, and Google ranks the phone version.')), how: say(phrase('Add a viewport tag, use readable font sizes and make buttons big enough to tap.')), effort: 'medium', area: 'seo' }
    case 'errors': return { title: say(phrase('Fix broken links and missing pages')), why: say(phrase('Dead links frustrate visitors and waste Google’s time on your site.')), how: say(phrase('Update or remove links to missing pages, or redirect old addresses to the right new page.')), effort: 'easy', area: 'seo' }
    case 'https': return { title: say(phrase('Turn on HTTPS for the whole site')), why: say(phrase('Browsers warn visitors about insecure sites, and Google prefers secure ones.')), how: say(phrase('Enable SSL in your hosting or shop settings and forward http:// to https://.')), effort: 'easy', area: 'seo' }
    case 'headings': return { title: say(phrase('Give each page one main heading and clear sections')), why: say(phrase('Headings tell Google and AI what each page is about.')), how: say(phrase('Use one H1 per page with your main topic, then H2s for each section.')), effort: 'easy', area: 'seo' }
    case 'images': return { title: say(phrase('Describe your photos')), why: say(phrase('Google and AI can’t see images; the description (alt text) and file name tell them what’s shown.')), how: say(phrase('Add a short alt text to every product and content photo, and rename files like "red-rose-bouquet.jpg".')), effort: 'easy', area: 'seo' }
    case 'indexing': return { title: say(phrase('Help Google find all your pages')), why: say(phrase('Pages Google can’t find never show up in search.')), how: say(phrase('Publish a sitemap.xml, add it to robots.txt and Google Search Console, and remove accidental noindex tags.')), effort: 'easy', area: 'seo' }
    case 'mentions': return { title: say(phrase('Get recommended by AI assistants')), why: say(phrase('Customers increasingly ask ChatGPT and Perplexity for recommendations instead of searching.')), how: say(phrase('Publish answer-style pages for the questions customers ask, and get mentioned on trusted local sites and directories.')), effort: 'hard', area: 'geo' }
    case 'crawlers': return { title: say(phrase('Let AI assistants read your website')), why: say(phrase('If robots.txt blocks AI crawlers, those assistants can’t recommend or cite you.')), how: say(phrase('Allow GPTBot, OAI-SearchBot, ClaudeBot and PerplexityBot in robots.txt.')), effort: 'easy', area: 'geo' }
    case 'schema': return { title: say(phrase('Label your business, products and prices for Google and AI')), why: say(phrase('Structured data (schema) helps Google show your details in its results, and gives AI clear facts to read.')), how: say(phrase('Add Organization or LocalBusiness schema on the homepage and Product schema on product pages.')), effort: 'medium', area: 'geo' }
    case 'answers': return { title: say(phrase('Add answer-ready content and FAQs')), why: say(phrase('AI quotes pages that answer questions clearly and directly.')), how: say(phrase('Add an FAQ section, short paragraphs, lists and comparison tables to your main pages.')), effort: 'medium', area: 'geo' }
    case 'details': return { title: say(phrase('Show your business details clearly')), why: say(phrase('AI and Google trust businesses with a consistent name, address and phone number.')), how: say(phrase('Put your address, phone and opening hours in the footer and in LocalBusiness schema.')), effort: 'easy', area: 'geo' }
    case 'reviews': return { title: say(phrase('Earn reviews and mentions on trusted websites')), why: say(phrase('AI recommends businesses that other sites talk about.')), how: say(phrase('Ask customers for Google reviews, and get listed on local directories, blogs and news sites.')), effort: 'hard', area: 'geo' }
    case 'freshness': return { title: say(phrase('Publish fresh content regularly')), why: say(phrase('Google and AI favour sites that stay up to date.')), how: say(phrase('Publish at least 2 helpful articles a month and update key pages with current info.')), effort: 'medium', area: 'geo' }
    case 'languages': return { title: say(phrase('Offer content in your customers’ languages')), why: say(phrase('People search and ask AI in their own language.')), how: say(phrase('Set the page language, add hreflang tags, and translate key pages into the local language.')), effort: 'medium', area: 'geo' }
    default: return { title: id, why: '', how: '', effort: 'medium', area: 'seo' }
  }
}

// Which level of the report each of these fixes belongs to (see FixWhere): the usual place on most website builders.
const FIX_WHERE: Record<string, FixWhere> = {
  titles: 'dashboard', speed: 'code', mobile: 'code', errors: 'dashboard', https: 'dashboard', headings: 'dashboard', images: 'dashboard', indexing: 'dashboard',
  mentions: 'ongoing', crawlers: 'dashboard', schema: 'code', answers: 'dashboard', details: 'dashboard', reviews: 'ongoing', freshness: 'ongoing', languages: 'ongoing'
}

export function fallbackAnalysis(host: string, checks: { seo: CheckResult[]; geo: CheckResult[] }, scores: ScanScores, say: Say = fillPhrase) {
  const worst = [...checks.seo, ...checks.geo].filter(c => c.score < 8 && !c.unmeasured).sort((a, b) => a.score - b.score).slice(0, 5)
  const areas = worst.slice(0, 3).map(c => say(c.name).toLowerCase()).join(', ') || say(phrase('keeping things up to date'))
  const geoLabel = scores.aiMeasured ? say(phrase('AI assistants (GEO)')) : say(phrase('AI readiness'))
  return {
    summary: say(phrase('{host} scores {seo}/100 for Google (SEO) and {geo}/100 for {geoLabel}. The biggest gains are in {areas}.'), {
      host, seo: scores.seo, geo: scores.geo, geoLabel, areas
    }),
    topFixes: worst.map(c => ({ ...fixOf(c.id, say), impact: c.score <= 3 ? 'high' : c.score <= 6 ? 'medium' : 'low', ...(FIX_WHERE[c.id] ? { where: FIX_WHERE[c.id] } : {}) } as ScanFix))
  }
}
