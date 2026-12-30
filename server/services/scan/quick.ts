import type { SafeResponse } from '../../utils/safe-fetch'
import { QUICK_RANK_CANDIDATES, cleanKeywords, quickRanks, rulePick } from '../../../shared/utils/quickKeyword'
import { detectMarketFromHost, parsePage, robotsAllows } from './crawl'
import { getQuickRankedKeywords } from './dataforseo'
import { homepageMaterial } from './homepageMaterial'
import { runPageSpeed } from './pagespeed'
import { detectPlatform } from './platform'
import { pickRankKeywords } from './rankPick'

/**
 * The free homepage check shown before sign-up (/scan). It downloads a handful of small things from the website the
 * visitor typed: the homepage, the old http:// address (to see whether it forwards), robots.txt, llms.txt and the
 * sitemap (with at most three of its parts). No AI model and nothing saved. Ranking is a separate paid lookup with
 * a small AI pick (quickRank below). The homepage is read by the same reader as the full scan (parsePage), and
 * shared/utils/quickCheck.ts turns the facts into sentences.
 *
 * It is kept short on purpose: the visitor is waiting. A website that does not answer in time gives null, and the
 * page then shows the check list without results, as it did before this existed.
 *
 * Page speed is asked for separately (quickSpeed below): Google's free speed test answers a light homepage in about
 * ten seconds, but a heavy one can take a minute or more, so the page shows the rest first and adds the score when
 * it arrives. A test that has not answered after a minute is given up: the page says the scan measures it.
 */

const DEADLINE_MS = 14_000
/** Parts of a split sitemap are only opened while this much of the time is left, so a slow one never costs the result. */
const SITEMAP_PARTS_UNTIL_MS = 8_000
const SITEMAP_PARTS = 3
const SITEMAP_BYTES = 500_000

/** A small text file, or '' when it is missing, slow, or really a web page (many sites answer 200 with their 404 page). */
async function smallFile(url: string): Promise<string> {
  try {
    const r = await safeFetch(url, { timeoutMs: 5000, maxBytes: 300_000 })
    return r.status === 200 && !/^\s*<(!doctype|html)/i.test(r.body) ? r.body : ''
  } catch {
    return ''
  }
}

async function openHome(host: string): Promise<SafeResponse | null> {
  for (const address of [`https://${host}/`, `https://www.${host}/`, `http://${host}/`]) {
    if (address.includes('www.www.')) continue
    try {
      const r = await safeFetch(address, { timeoutMs: 7000, maxBytes: 2_000_000 })
      if (r.status < 400 && (r.headers.get('content-type') ?? '').includes('html') && r.body.trim()) return r
      // The website answered, only not with a page we may read (it turns robots away): the other spellings of the
      // address will not do better. A server error may be this address only, so the next one is tried.
      if (r.status >= 400 && r.status < 500) return null
    } catch (err) {
      // A private or made-up address is refused for every spelling of it.
      if ((err as Error).message.includes('not a public website')) return null
    }
  }
  return null
}

/** One sitemap file: how many pages it lists, the parts it points to, its newest date, and whether it was cut short. */
async function sitemapFile(url: string, timeoutMs: number) {
  try {
    const r = await safeFetch(url, { timeoutMs, maxBytes: SITEMAP_BYTES })
    if (r.status !== 200 || !/<(urlset|sitemapindex)/i.test(r.body)) return null
    const index = /<sitemapindex/i.test(r.body)
    const dates = [...r.body.matchAll(/<lastmod>\s*([^<\s]+)/gi)].map(m => Date.parse(m[1]!)).filter(t => !Number.isNaN(t))
    return {
      pages: index ? 0 : (r.body.match(/<url[\s>]/gi) ?? []).length,
      parts: index ? [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(m => m[1]!.replace(/&amp;/g, '&')) : [],
      latest: dates.length ? Math.max(...dates) : null,
      cut: r.bytes > SITEMAP_BYTES
    }
  } catch {
    return null
  }
}

/** The sitemap as far as a quick look goes: a split one is counted from its first few parts, and says so. */
async function readSitemap(address: string, started: number) {
  const main = await sitemapFile(address, 5000)
  if (!main) return { sitemap: false, sitemapPages: 0, sitemapMore: false, sitemapLatest: null as string | null }
  const open = Date.now() - started < SITEMAP_PARTS_UNTIL_MS ? main.parts.slice(0, SITEMAP_PARTS) : []
  const parts = await Promise.all(open.map(p => sitemapFile(p, 3000)))
  const read = parts.filter((p): p is NonNullable<typeof p> => !!p)
  const latest = [main.latest, ...read.map(p => p.latest)].filter((t): t is number => t !== null && t <= Date.now() + 86400_000)
  return {
    sitemap: true,
    sitemapPages: main.pages + read.reduce((sum, p) => sum + p.pages, 0),
    sitemapMore: main.cut || read.length < main.parts.length || read.some(p => p.cut),
    sitemapLatest: latest.length ? new Date(Math.max(...latest)).toISOString() : null
  }
}

// The same rule as the full scan's photo check (score.ts): a name a camera or a website builder gave says nothing.
const namelessFile = /^(img|image|dsc|photo|screenshot)?[-_]?\d+|^[a-f0-9-]{16,}|^untitled/i

async function read(host: string): Promise<QuickFacts | null> {
  const started = Date.now()
  const home = await openHome(host)
  if (!home) return null
  const origin = new URL(home.url).origin
  const finalHost = new URL(home.url).hostname
  const https = origin.startsWith('https:')

  const forwards = async () => {
    if (!https) return false
    try {
      const r = await safeFetch(`http://${finalHost}/`, { readBody: false, timeoutMs: 5000 })
      return r.redirects.length > 0 && r.url.startsWith('https:')
    } catch {
      return false // http not served at all also counts as not forwarding, as in the full scan
    }
  }
  const sitemapAndRobots = async () => {
    const robots = await smallFile(`${origin}/robots.txt`)
    const declared = robots.match(/^\s*sitemap\s*:\s*(\S+)/im)?.[1]
    return { robots, ...await readSitemap(declared ?? `${origin}/sitemap.xml`, started) }
  }
  const [httpToHttps, { robots, ...sitemap }, llms] = await Promise.all([forwards(), sitemapAndRobots(), smallFile(`${origin}/llms.txt`)])

  const page = parsePage(home.body, home.url, home.status, 0, { redirects: home.redirects, ms: home.ms, bytes: home.bytes })
  const platform = detectPlatform(home.body, home.headers)
  // Crawlers the website's builder keeps out itself (Imweb) are not the owner's to let in, so they are not listed
  // as blocked by the owner's robots.txt. The page names them on their own line.
  const keptOut = builderBlockedBots(platform)
  const blocked = robots ? AI_BOTS.filter(bot => !keptOut.includes(bot) && !robotsAllows(robots, bot)) : []
  return {
    host: finalHost.replace(/^www\./, ''),
    home: `${origin}/`,
    https,
    httpToHttps,
    title: (page.title ?? '').slice(0, 200),
    description: (page.metaDescription ?? '').slice(0, 320),
    titleLength: page.title?.length ?? 0,
    descriptionLength: page.metaDescription?.length ?? 0,
    viewport: page.viewport,
    h1: page.headings.filter(h => h.level === 1).length,
    images: page.images.length,
    imagesBare: page.images.filter(i => !i.alt || i.alt.length < 3).length,
    imagesNamed: page.images.filter(i => i.file && !namelessFile.test(i.file)).length,
    ...sitemap,
    noindex: /noindex/i.test(page.robotsMeta ?? ''),
    botsBlocked: blocked.length,
    botsBlockedNames: blocked,
    botsChecked: AI_BOTS.length,
    llmsTxt: llms.trim().length > 20,
    schema: page.schemaTypes.length > 0,
    schemaTypes: page.schemaTypes.map(t => t.slice(0, 40)).slice(0, 6),
    address: page.hasAddress,
    phone: page.hasPhone,
    lang: !!page.lang,
    langCode: page.lang ? page.lang.slice(0, 24) : null,
    platform,
    words: page.words,
    faq: page.hasFaq,
    rating: page.hasRating
  }
}

/**
 * What the short sample writer may use: the homepage's own title, description and keywords, its menu labels, and the
 * headings and opening text of the part that is about what it sells (see homepageMaterial.ts).
 */
export interface QuickBrief {
  host: string
  title: string
  description: string
  keywords: string
  menu: string[]
  headings: string[]
  text: string
}

/** Reads the homepage only, for the short sample on /scan. Null when the website does not answer in time. */
export async function quickBrief(host: string): Promise<QuickBrief | null> {
  try {
    let timer: ReturnType<typeof setTimeout> | undefined
    const home = await Promise.race([
      openHome(host),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 10_000) })
    ]).finally(() => clearTimeout(timer))
    if (!home) return null
    const page = parsePage(home.body, home.url, home.status, 0, { redirects: home.redirects, ms: home.ms, bytes: home.bytes })
    const finalHost = new URL(home.url).hostname.replace(/^www\./, '')
    // Not page.text: a homepage's whole text can start with its sign-in pop-up, and the sample was then about that.
    const material = homepageMaterial(home.body, home.url)
    return {
      host: finalHost,
      title: (page.title ?? '').slice(0, 200),
      description: (page.metaDescription ?? '').slice(0, 320),
      keywords: material.keywords.slice(0, 300),
      menu: material.menu,
      headings: material.headings.slice(0, 12),
      text: material.text.slice(0, 1200)
    }
  } catch (err) {
    console.warn('[quick-brief]', host, (err as Error).message)
    return null
  }
}

/** The facts of the homepage check, or null when the website could not be read in time. Never throws. */
export async function quickCheck(host: string): Promise<QuickFacts | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      read(host),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), DEADLINE_MS) })
    ])
  } catch (err) {
    console.warn('[quick-check]', host, (err as Error).message)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Google's speed test of the homepage on a phone, for the check before sign-up: the speed score only, and a shorter
 * wait than a scan allows. Free (Google PageSpeed Insights, no AI). Null when Google could not test the page in time.
 */
export async function quickSpeed(home: string): Promise<QuickSpeed | null> {
  const { result, error } = await runPageSpeed(home, 'mobile', { waitMs: 60_000, categories: ['performance'] })
  if (result?.performance == null) {
    console.warn('[quick-speed]', home, error ?? 'Google sent no speed score')
    return null
  }
  return { score: result.performance, lcpMs: result.lcpMs === null ? null : Math.round(result.lcpMs) }
}

/**
 * The free-check Google positions: up to three keywords about what the business sells, with where the website
 * ranks for each. How they are chosen is explained in shared/utils/quickKeyword.ts: one DataForSEO Labs call for the
 * website's most searched ranked keywords, the rules there, then a small AI model's pick (rankPick.ts). When the
 * model cannot answer the rules pick, and when nothing about what it sells ranks, the business's own name is shown.
 *
 * Market is guessed from the host and optional homepage lang (same idea as a full scan before the customer picks a
 * country). Cost is recorded under the feature `quick_rank`: the lookup as step `quick_rank`, the pick as
 * `quick_rank_pick`. An empty list when nothing ranked or the provider failed.
 */
export async function quickRank(host: string, pageLang?: string | null): Promise<QuickRank[]> {
  const market = scanMarket('', detectMarketFromHost(host, pageLang), pageLang).keywords
  return withUsage({ feature: 'quick_rank', trigger: 'system', paidWith: 'internal' }, async () => {
    // Together: the visitor is waiting, and the homepage is only needed to judge the keywords.
    const [{ rows }, brief] = await Promise.all([getQuickRankedKeywords(host, market), quickBrief(host)])
    if (!rows.length) return []
    // A homepage that did not answer this time: the model still has the address and the keywords to judge by.
    const page: QuickBrief = brief ?? { host, title: '', description: '', keywords: '', menu: [], headings: [], text: '' }
    const { candidates, brand } = cleanKeywords(rows, page)
    const picked = candidates.length
      ? await pickRankKeywords(page, candidates.slice(0, QUICK_RANK_CANDIDATES)) ?? rulePick(candidates, page)
      : []
    return picked.length ? quickRanks(picked) : brand ? quickRanks([brand], true) : []
  })
}
