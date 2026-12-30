import { parse, type HTMLElement } from 'node-html-parser'
import type { SafeResponse } from '../../utils/safe-fetch'
import { pagePassages, type PagePassages } from './passages'
import { detectPlatform } from './platform'
import { detectPlatformByDns } from './platformDns'

export interface PageData {
  url: string
  path: string
  status: number
  depth: number
  redirects: string[]
  loadMs: number
  bytes: number
  title: string | null
  metaDescription: string | null
  canonical: string | null
  lang: string | null
  hreflang: string[]
  robotsMeta: string | null
  viewport: boolean
  ogSiteName: string | null
  headings: { level: number; text: string }[]
  images: { src: string; file: string; alt: string | null }[]
  internalLinks: { href: string; text: string }[]
  externalLinks: number
  schemaTypes: string[]
  hasFaq: boolean
  hasToc: boolean
  tables: number
  lists: number
  words: number
  longParagraphs: number
  modified: string | null
  hasRating: boolean
  hasAddress: boolean
  hasPhone: boolean
  text: string
}

export interface CrawlResult {
  host: string
  origin: string
  pages: PageData[]
  facts: SiteFacts
  /** Newest <lastmod> in the sitemap, used for the fresh-content check. */
  sitemapLatest: string | null
  /**
   * Each page cut into the passages an AI assistant would take from it, by the page's `url` (see passages.ts). Only
   * filled when the crawl was asked for them, and kept apart from `pages` on purpose: a scan saves every PageData
   * to the database, and the passages are only needed while the scan runs.
   */
  passages: Map<string, PagePassages>
}

const SKIP_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|mp4|mp3|webm|css|js|json|xml|txt|woff2?)$/i

const clean = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim()

function normalize(href: string, base: string): URL | null {
  try {
    const u = new URL(href, base)
    if (!['http:', 'https:'].includes(u.protocol)) return null
    u.hash = ''
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(p)) u.searchParams.delete(p)
    return u
  } catch {
    return null
  }
}

const sameSite = (a: string, b: string) => a.replace(/^www\./, '') === b.replace(/^www\./, '')

function schemaInfo(root: HTMLElement) {
  const types = new Set<string>()
  let modified: string | null = null
  let rating = false, address = false, phone = false, faq = false
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    const o = node as Record<string, unknown>
    const t = o['@type']
    for (const type of Array.isArray(t) ? t : t ? [t] : []) types.add(String(type))
    if (typeof o.dateModified === 'string') modified = o.dateModified
    if (o.aggregateRating) rating = true
    if (o.address) address = true
    if (o.telephone) phone = true
    if (t === 'FAQPage') faq = true
    Object.values(o).forEach(visit)
  }
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try { visit(JSON.parse(s.textContent)) } catch { /* invalid JSON-LD is reported as missing */ }
  }
  if (root.querySelector('[itemtype]')) {
    for (const el of root.querySelectorAll('[itemtype]')) types.add(el.getAttribute('itemtype')!.split('/').pop()!)
  }
  return { types: [...types], modified, rating, address, phone, faq }
}

export function parsePage(html: string, url: string, status: number, depth: number, extra: { redirects: string[]; ms: number; bytes: number }): PageData {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: false } })
  const u = new URL(url)
  const meta = (sel: string) => root.querySelector(sel)?.getAttribute('content')?.trim() || null
  const schema = schemaInfo(root)

  const headings = root.querySelectorAll('h1, h2, h3, h4, h5, h6')
    .map(h => ({ level: Number(h.tagName[1]), text: clean(h.textContent).slice(0, 160) }))

  const images = root.querySelectorAll('img').slice(0, 200).map((img) => {
    const src = img.getAttribute('src') || img.getAttribute('data-src') || ''
    const file = decodeURIComponent(src.split('?')[0]!.split('/').pop() || '')
    const alt = img.getAttribute('alt')
    return { src: src.slice(0, 300), file: file.slice(0, 120), alt: alt === undefined ? null : clean(alt) }
  }).filter(i => i.src && !i.src.startsWith('data:'))

  const internalLinks: PageData['internalLinks'] = []
  let externalLinks = 0
  for (const a of root.querySelectorAll('a[href]')) {
    const target = normalize(a.getAttribute('href')!, url)
    if (!target) continue
    if (sameSite(target.hostname, u.hostname)) internalLinks.push({ href: target.toString(), text: clean(a.textContent).slice(0, 80) })
    else externalLinks++
  }

  for (const el of root.querySelectorAll('script, style, noscript, svg')) el.remove()
  const body = root.querySelector('main') ?? root.querySelector('body') ?? root
  const text = clean(body.textContent)
  const paragraphs = body.querySelectorAll('p').map(p => clean(p.textContent))
  const questionHeadings = headings.filter(h => h.level > 1 && /[?？]$/.test(h.text)).length

  return {
    url,
    path: u.pathname + u.search,
    status,
    depth,
    redirects: extra.redirects,
    loadMs: extra.ms,
    bytes: extra.bytes,
    title: clean(root.querySelector('title')?.textContent) || null,
    metaDescription: meta('meta[name="description"]'),
    canonical: root.querySelector('link[rel="canonical"]')?.getAttribute('href') || null,
    lang: root.querySelector('html')?.getAttribute('lang') || null,
    hreflang: root.querySelectorAll('link[rel="alternate"][hreflang]').map(l => l.getAttribute('hreflang')!).slice(0, 30),
    robotsMeta: meta('meta[name="robots"]'),
    viewport: !!root.querySelector('meta[name="viewport"]'),
    ogSiteName: meta('meta[property="og:site_name"]'),
    headings,
    images,
    internalLinks: internalLinks.slice(0, 300),
    externalLinks,
    schemaTypes: schema.types,
    hasFaq: schema.faq || questionHeadings >= 2 || root.querySelectorAll('details summary').length >= 2,
    hasToc: root.querySelectorAll('a[href^="#"]').length >= 3 && /contents|目錄|目录|目次|on this page/i.test(text),
    tables: root.querySelectorAll('table').length,
    lists: root.querySelectorAll('ul, ol').length,
    words: text ? (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu)?.length ?? 0) + text.split(/\s+/).length : 0,
    longParagraphs: paragraphs.filter(p => p.length > 600).length,
    modified: meta('meta[property="article:modified_time"]') ?? schema.modified,
    hasRating: schema.rating,
    hasAddress: schema.address || /\baddress\b|地址|住所/i.test(root.querySelector('footer')?.textContent ?? ''),
    hasPhone: schema.phone || !!root.querySelector('a[href^="tel:"]'),
    text: text.slice(0, 1500)
  }
}

/** Is `bot` allowed to read the homepage according to robots.txt? */
export function robotsAllows(robots: string, bot: string) {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = []
  let current: (typeof groups)[number] | null = null
  let lastWasAgent = false
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i)
    if (!m) continue
    const key = m[1]!.toLowerCase()
    const value = m[2]!.trim()
    if (key === 'user-agent') {
      if (!lastWasAgent || !current) groups.push(current = { agents: [], rules: [] })
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
    } else {
      lastWasAgent = false
      if (current && (key === 'disallow' || key === 'allow')) current.rules.push({ allow: key === 'allow', path: value })
    }
  }
  const pick = groups.find(g => g.agents.includes(bot.toLowerCase())) ?? groups.find(g => g.agents.includes('*'))
  if (!pick) return true
  const matching = pick.rules.filter(r => r.path && '/'.startsWith(r.path.replace(/\*$/, '')))
  if (!matching.length) return true
  matching.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))
  return matching[0]!.allow
}

const MARKETS: Record<string, { country: string; language: string }> = {
  hk: { country: 'HK', language: 'zh-TW' }, tw: { country: 'TW', language: 'zh-TW' }, jp: { country: 'JP', language: 'ja' },
  kr: { country: 'KR', language: 'ko' }, sg: { country: 'SG', language: 'en' }, my: { country: 'MY', language: 'en' },
  th: { country: 'TH', language: 'th' }, vn: { country: 'VN', language: 'vi' }, id: { country: 'ID', language: 'id' },
  ph: { country: 'PH', language: 'en' }, uk: { country: 'GB', language: 'en' }, au: { country: 'AU', language: 'en' },
  cn: { country: 'HK', language: 'zh-TW' }
}

/** Language of a page with no lang attribute: a non-English hreflang, or the script its title and text are written in. */
function guessLang(page: PageData) {
  const alt = page.hreflang.map(h => h.toLowerCase()).find(h => h !== 'x-default' && !h.startsWith('en'))
  if (alt) return alt
  const sample = `${page.title ?? ''} ${page.text.slice(0, 600)}`
  const count = (re: RegExp) => sample.match(re)?.length ?? 0
  if (count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu) > 5) return 'ja'
  if (count(/\p{Script=Hangul}/gu) > 5) return 'ko'
  if (count(/\p{Script=Thai}/gu) > 5) return 'th'
  if (count(/\p{Script=Han}/gu) > 5) return /[們這個來說時會對]/.test(sample) ? 'zh-hant' : 'zh'
  return null
}

export function detectMarket(host: string, page: PageData) {
  return detectMarketFromHost(host, page.lang ?? guessLang(page))
}

/** Same market guess as detectMarket, when only the host and an optional page `lang` are known (free-check rank lookup). */
export function detectMarketFromHost(host: string, pageLang?: string | null) {
  const tld = host.replace(/^www\./, '').split('.').pop()!
  if (MARKETS[tld]) return MARKETS[tld]!
  const l = (pageLang ?? '').toLowerCase()
  if (l.startsWith('zh-hk') || l === 'zh-hant-hk') return MARKETS.hk!
  if (l.startsWith('zh')) return MARKETS.tw!
  for (const [code, m] of Object.entries({ ja: 'jp', ko: 'kr', th: 'th', vi: 'vn', id: 'id' })) if (l.startsWith(code)) return MARKETS[m]!
  return { country: 'US', language: 'en' }
}

async function fetchText(url: string) {
  try {
    const r = await safeFetch(url, { timeoutMs: 8000, maxBytes: 1_000_000 })
    return r.status === 200 ? r : null
  } catch {
    return null
  }
}

async function readSitemap(origin: string, robots: string) {
  const declared = [...robots.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map(m => m[1]!)
  const candidates = declared.length ? declared : [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`]
  const urls: { loc: string; lastmod: string | null }[] = []
  let found = false
  const visited = new Set<string>()

  const read = async (url: string, nested: number) => {
    if (visited.has(url) || visited.size > 12 || urls.length > 2000) return
    visited.add(url)
    const r = await fetchText(url)
    if (!r || !/<(urlset|sitemapindex)/i.test(r.body)) return
    found = true
    if (/<sitemapindex/i.test(r.body) && nested < 1) {
      const children = [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(m => m[1]!).slice(0, 10)
      for (const c of children) await read(c, nested + 1)
      return
    }
    for (const m of r.body.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
      const loc = m[1]!.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1]
      if (loc) urls.push({ loc: loc.replace(/&amp;/g, '&'), lastmod: m[1]!.match(/<lastmod>\s*([^<\s]+)/i)?.[1] ?? null })
    }
  }
  for (const c of candidates.slice(0, 3)) await read(c, 0)
  return { found, urls }
}

/** What a website answers when it is there but will not let our reader in: a login, a block, or "too many requests". */
const REFUSED_STATUS = [401, 403, 429]

/** `passages`: also cut every page into passages (see CrawlResult.passages). Only a full scan asks for it. */
export async function crawlSite(host: string, opts: { maxPages: number; maxLinkChecks: number; passages?: boolean; onPage?: (p: PageData, count: number) => void }): Promise<CrawlResult> {
  // Find the working origin: https first, then http. Only a homepage that answers with a page counts. One that
  // answers an error (the website is not set up or is down, or its host turns readers away) is not a website to
  // report on: everything after this would describe the error page, and be paid for. The sentence is for the
  // customer; why it could not be opened goes with it for staff (the health log, see run.ts).
  let home: SafeResponse | null = null
  let answered: SafeResponse | null = null
  let unreachable = ''
  for (const origin of [`https://${host}/`, `https://www.${host}/`, `http://${host}/`]) {
    if (origin.includes('www.www.')) continue
    try {
      const answer = await safeFetch(origin)
      if (answer.status < 400) {
        home = answer
        break
      }
      answered = answer
    } catch (err) {
      if ((err as Error).message.includes('not a public website')) throw err
      unreachable = `${origin} did not answer: ${(err as Error).message}`
    }
  }
  if (!home) {
    // A website that is online but turns our reader away is told so: "check that it is online" would send its owner looking in the wrong place.
    const refused = !!answered && REFUSED_STATUS.includes(answered.status)
    throw new Error(refused
      ? `We couldn't open ${host}: the website refused our request (error ${answered!.status}). Its security settings or web host may be blocking automated visitors.`
      : `We couldn't open ${host}. Please check the address and that the website is online.`,
    { cause: answered ? `Its homepage ${answered.url} answered ${answered.status}.` : unreachable })
  }

  const origin = new URL(home.url).origin
  const finalHost = new URL(home.url).hostname
  const https = origin.startsWith('https:')

  let httpToHttps = false
  if (https) {
    try {
      const r = await safeFetch(`http://${finalHost}/`, { readBody: false, timeoutMs: 6000 })
      httpToHttps = r.redirects.length > 0 && r.url.startsWith('https:')
    } catch { /* http not served at all also counts as not redirecting */ }
  }

  const [robotsRes, llmsRes] = await Promise.all([fetchText(`${origin}/robots.txt`), fetchText(`${origin}/llms.txt`)])
  const robots = robotsRes && !/<html/i.test(robotsRes.body.slice(0, 500)) ? robotsRes.body : ''
  const sitemap = await readSitemap(origin, robots)

  const pages: PageData[] = []
  const seen = new Set<string>()
  const queue: { url: string; depth: number }[] = [{ url: home.url, depth: 0 }]
  seen.add(home.url)

  // A page that cannot be cut into passages is still a page of the crawl: it only has none.
  const passages = new Map<string, PagePassages>()
  const passagesOf = (page: PageData, html: string) => {
    if (!opts.passages || page.status >= 400) return null
    try { return pagePassages(html) } catch { return null }
  }

  const homePage = parsePage(home.body, home.url, home.status, 0, { redirects: home.redirects, ms: home.ms, bytes: home.bytes })
  pages.push(homePage)
  const homePassages = passagesOf(homePage, home.body)
  if (homePassages) passages.set(homePage.url, homePassages)
  opts.onPage?.(homePage, 1)

  const enqueue = (href: string, depth: number) => {
    const u = normalize(href, origin)
    if (!u || !sameSite(u.hostname, finalHost) || SKIP_EXT.test(u.pathname)) return
    const key = u.toString()
    if (seen.has(key)) return
    seen.add(key)
    queue.push({ url: key, depth })
  }
  homePage.internalLinks.forEach(l => enqueue(l.href, 1))
  sitemap.urls.slice(0, 200).forEach(s => enqueue(s.loc, 2))
  queue.shift()

  const limit = createLimit(4)
  while (pages.length < opts.maxPages && queue.length) {
    const batch = queue.splice(0, Math.min(queue.length, opts.maxPages - pages.length))
    const results = await Promise.all(batch.map(item => limit(async () => {
      try {
        const r = await safeFetch(item.url)
        const type = r.headers.get('content-type') ?? ''
        if (!type.includes('html')) return null
        const page = parsePage(r.body, r.url, r.status, item.depth, { redirects: r.redirects, ms: r.ms, bytes: r.bytes })
        return { page, cut: passagesOf(page, r.body) }
      } catch {
        return null
      }
    })))
    for (const result of results) {
      if (!result || pages.length >= opts.maxPages) continue
      const p = result.page
      pages.push(p)
      if (result.cut) passages.set(p.url, result.cut)
      opts.onPage?.(p, pages.length)
      if (p.status < 400) p.internalLinks.forEach(l => enqueue(l.href, p.depth + 1))
    }
  }

  // Broken links: crawled pages that errored, plus a sample of linked pages we did not open.
  const crawled = new Map(pages.map(p => [p.url, p.status]))
  const linkSources = new Map<string, string>()
  for (const p of pages) for (const l of p.internalLinks) if (!linkSources.has(l.href)) linkSources.set(l.href, p.url)
  const unchecked = [...linkSources.keys()].filter(h => !crawled.has(h) && !SKIP_EXT.test(new URL(h).pathname)).slice(0, opts.maxLinkChecks)
  const checked = await Promise.all(unchecked.map(h => limit(async () => {
    try {
      const r = await safeFetch(h, { method: 'HEAD', timeoutMs: 6000 })
      return [h, r.status === 405 ? 200 : r.status] as const
    } catch {
      return [h, 0] as const
    }
  })))
  const statuses = new Map([...crawled, ...checked])
  const brokenLinks = [...statuses].filter(([, s]) => s >= 400 || s === 0)
    .map(([to, status]) => ({ from: linkSources.get(to) ?? origin, to, status })).slice(0, 50)

  const lastmods = sitemap.urls.map(u => u.lastmod).filter(Boolean).sort() as string[]

  return {
    host: finalHost,
    origin,
    pages,
    passages,
    sitemapLatest: lastmods.at(-1) ?? null,
    facts: {
      https,
      httpToHttps,
      robotsTxt: !!robots,
      aiBots: AI_BOTS.map(bot => ({ bot, allowed: robots ? robotsAllows(robots, bot) : true })),
      sitemap: { found: sitemap.found, urls: sitemap.urls.length },
      llmsTxt: !!llmsRes && !/<html/i.test(llmsRes.body.slice(0, 500)) && llmsRes.body.trim().length > 20,
      brokenLinks,
      checkedLinks: statuses.size,
      lang: homePage.lang,
      // A homepage whose code does not name its builder: fall back to where the domain points.
      platform: detectPlatform(home.body, home.headers) ?? await detectPlatformByDns(finalHost),
      market: detectMarket(finalHost, homePage)
    }
  }
}
