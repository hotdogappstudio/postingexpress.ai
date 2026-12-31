import { parse } from 'node-html-parser'

/**
 * The words on a brand's own website, for the AI to read: the home page and the few pages that say most about a
 * business. Only public pages, only of that website, and only where its robots.txt lets our reader in.
 */

export interface WebsitePage { url: string; title: string; text: string }

/** Pages read at most, the home page included. */
export const READ_PAGES = 8
/** The most letters taken from one page. */
const PAGE_LETTERS = 6000
/** With less than this on the whole website there is nothing to learn from (a page that is drawn by a script, a login). */
const FEWEST_LETTERS = 200

const SKIP = /\.(jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|mp4|mp3|css|js|json|xml|txt)$|\/(cart|checkout|account|login|signin|register|search|privacy|terms|policies|cdn-cgi|wp-admin)(\/|$)/i
/** What a page is about, from its address and the words of the link, the most useful first. */
const TOPICS: { points: number; words: RegExp }[] = [
  { points: 6, words: /about|our-?story|who-we-are|關於|关于|品牌故事|会社概要|私たち|について|회사소개|브랜드|เกี่ยวกับ|tentang|giới thiệu|gioi-thieu|tungkol/i },
  { points: 5, words: /product|shop|store|collection|catalog|menu|service|pricing|price|產品|产品|商品|服務|服务|菜單|製品|サービス|メニュー|料金|제품|상품|서비스|메뉴|สินค้า|บริการ|เมนู|produk|layanan|perkhidmatan|harga|sản phẩm|san-pham|dịch vụ|dich-vu|serbisyo/i },
  { points: 4, words: /faq|help|question|常見問題|常见问题|よくある|質問|자주|คำถาม|soalan|pertanyaan|câu hỏi/i },
  { points: 3, words: /shipping|delivery|returns?|contact|visit|location|運送|送貨|配送|聯絡|联系|お問い合わせ|アクセス|배송|문의|จัดส่ง|ติดต่อ|hubungi|liên hệ|lien-he|makipag/i },
  { points: 1, words: /blog|news|journal|最新|ブログ|블로그/i }
]

const sameSite = (a: string, b: string) => a.replace(/^www\./, '') === b.replace(/^www\./, '')

/** May our reader open this path? The longest rule that fits wins, as search engines read robots.txt. */
export function mayRead(robots: string, path: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = []
  let naming = false
  for (const raw of robots.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').trim().match(/^([a-z-]+)\s*:\s*(.*)$/i)
    if (!m) continue
    const key = m[1]!.toLowerCase()
    if (key === 'user-agent') {
      if (!naming) groups.push({ agents: [], rules: [] })
      groups.at(-1)!.agents.push(m[2]!.trim().toLowerCase())
      naming = true
    } else {
      naming = false
      if ((key === 'allow' || key === 'disallow') && m[2]!.trim()) groups.at(-1)?.rules.push({ allow: key === 'allow', path: m[2]!.trim() })
    }
  }
  const group = groups.find(g => g.agents.includes('postingexpressbot')) ?? groups.find(g => g.agents.includes('*'))
  const fits = (rule: string) => {
    const parts = rule.replace(/\$$/, '').split('*')
    let at = 0
    for (const [i, part] of parts.entries()) {
      const found = path.indexOf(part, at)
      if (found < 0 || (i === 0 && found !== 0)) return false
      at = found + part.length
    }
    return !rule.endsWith('$') || at === path.length
  }
  const best = group?.rules.filter(r => fits(r.path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0]
  return best?.allow ?? true
}

/** The words of a page as a person sees them, one block of text per line, without its menus. */
export function pageText(html: string, home = false): { title: string; text: string } {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: false } })
  const title = (root.querySelector('title')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const about = root.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? ''
  // The end of the home page often holds the address and the opening hours. On every other page it is a repeat.
  for (const el of root.querySelectorAll(`script, style, noscript, svg, nav, template, iframe${home ? '' : ', header, footer'}`)) el.remove()
  const body = (home ? null : root.querySelector('main')) ?? root.querySelector('body') ?? root
  const lines = body.structuredText.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return { title, text: [...new Set([about, ...lines])].filter(Boolean).join('\n').slice(0, PAGE_LETTERS) }
}

/** The pages worth reading next, the best first. Pages about the same thing take turns, so ten products do not push out "About". */
export function pagesToRead(html: string, home: string): string[] {
  const at = new URL(home)
  const found = new Map<string, number>()
  for (const a of parse(html).querySelectorAll('a[href]')) {
    let url: URL
    try { url = new URL(a.getAttribute('href')!, home) } catch { continue }
    if (!/^https?:$/.test(url.protocol) || !sameSite(url.hostname, at.hostname)) continue
    url.hash = ''
    url.search = ''
    if (url.pathname === at.pathname || url.pathname === '/' || SKIP.test(url.pathname) || found.has(url.href)) continue
    let path = url.pathname
    try { path = decodeURIComponent(path) } catch { /* an address that is written wrongly is read as it is */ }
    const topic = TOPICS.findIndex(t => t.words.test(`${path} ${a.textContent}`))
    found.set(url.href, topic < 0 ? TOPICS.length : topic)
  }
  const turns = new Map<number, number>()
  return [...found].map(([url, topic]) => {
    const turn = turns.get(topic) ?? 0
    turns.set(topic, turn + 1)
    // Each further page of the same topic is worth a little less than the one before.
    return { url, points: (TOPICS[topic]?.points ?? 0.5) - turn * 1.5 }
  }).sort((a, b) => b.points - a.points).map(p => p.url)
}

/** Why a website could not be read. The sentence is for the customer; `cause` says what happened, for the log. */
export class WebsiteUnreadable extends Error {}

/** Reads the website. Throws WebsiteUnreadable when there is nothing to work with. */
export async function readWebsite(host: string): Promise<WebsitePage[]> {
  let home: Awaited<ReturnType<typeof safeFetch>> | null = null
  let why = ''
  for (const address of [`https://${host}/`, `https://www.${host}/`, `http://${host}/`]) {
    try {
      const answer = await safeFetch(address)
      if (answer.status < 400) { home = answer; break }
      why = `${address} answered ${answer.status}`
    } catch (err) {
      why = `${address}: ${(err as Error).message}`
    }
  }
  if (!home) throw new WebsiteUnreadable(phrase('We could not open your website. Check the address in Basics, and that the website is online.'), { cause: why })

  const origin = new URL(home.url).origin
  const robotsAnswer = await safeFetch(`${origin}/robots.txt`, { timeoutMs: 6000, maxBytes: 200_000 }).catch(() => null)
  const robots = robotsAnswer?.status === 200 && !/<html/i.test(robotsAnswer.body.slice(0, 500)) ? robotsAnswer.body : ''
  if (!mayRead(robots, new URL(home.url).pathname)) throw new WebsiteUnreadable(phrase('Your website asks automatic readers to stay out (its robots.txt file), so we did not read it.'), { cause: 'robots.txt' })

  const pages: WebsitePage[] = [{ url: home.url, ...pageText(home.body, true) }]
  const next = pagesToRead(home.body, home.url).filter(url => mayRead(robots, new URL(url).pathname)).slice(0, READ_PAGES - 1)
  const limit = createLimit(3)
  const read = await Promise.all(next.map(url => limit(async (): Promise<WebsitePage | null> => {
    try {
      const page = await safeFetch(url)
      if (page.status >= 400 || !(page.headers.get('content-type') ?? '').includes('html') || !sameSite(new URL(page.url).hostname, new URL(origin).hostname)) return null
      return { url: page.url, ...pageText(page.body) }
    } catch { return null } // One page that does not open is left out; the others still count.
  })))
  for (const page of read) if (page?.text && !pages.some(p => p.url === page.url)) pages.push(page)
  if (pages.reduce((n, p) => n + p.text.length, 0) < FEWEST_LETTERS) throw new WebsiteUnreadable(phrase('We found too little text on your website to learn from. You can fill in the parts by hand.'), { cause: 'too little text' })
  return pages
}
