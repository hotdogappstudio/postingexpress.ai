// The small rules of publishing to a blog that need no network and no database, so they can be tested on their
// own (npm run test:blogs). The calls themselves are in server/services/content/{wordpress,shopify,shopline,wix,cafe24}.ts.
import type { BlogPlatform } from '../types/content'
import { fillPhrase, phrase, type PhraseValues } from './phrases'

/**
 * Puts a sentence into words. The sentences for customers below take one as `say`: left out, they are in English;
 * a page hands over tx(), so they are in the reader's language. That is why each one is a whole sentence, with a
 * {name} where a value goes.
 */
type Say = (english: string, values?: PhraseValues) => string

export const BLOG_PLATFORM_NAMES: Record<BlogPlatform, string> = { wordpress: 'WordPress', shopify: 'Shopify', wix: 'Wix', shopline: 'SHOPLINE', cafe24: 'Cafe24' }

/**
 * Which platforms customers can connect. A platform is switched on here only after one real article has been
 * published to a real store on it. Until then the Integrations page says "Coming soon" and the server refuses
 * to connect it.
 *
 * Cafe24 was a little different while it was off, and would be again: it cannot be tried on a developer's machine
 * (Cafe24 only sends the person back to an https address it has on file), so on the live website the testing accounts
 * can connect it whatever this says (see cafe24Allowed in server/services/connections.service.ts).
 */
export const BLOG_PLATFORM_LIVE: Record<BlogPlatform, boolean> = { wordpress: true, shopify: true, wix: true, shopline: false, cafe24: true }

/**
 * Platforms switched on lately, which few shops have used yet: their card says "Beta" (the public Integrations page,
 * its table, and the dashboard's Integrations page). Take a platform out of the list once it has proven itself.
 * Cafe24 was switched on on 24 December 2026.
 */
export const BLOG_PLATFORM_BETA: BlogPlatform[] = ['cafe24']

/** On a developer's own machine (npm run dev) every platform can be connected, so it can be tried on a test store. */
export const blogPlatformReady = (platform: BlogPlatform): boolean => BLOG_PLATFORM_LIVE[platform] || !!import.meta.dev

const listOf = (names: string[], say: Say) => names.length < 2
  ? names.join('')
  : say(phrase('{names} and {last}'), { names: names.slice(0, -1).join(', '), last: names[names.length - 1]! })

/**
 * One sentence for customers on which platforms work, e.g. "WordPress works today; Shopify, Wix and SHOPLINE are on the way."
 * A page calls it with tx() as `say` (blogPlatformsSentence(undefined, tx)) to get it in the reader's language.
 */
export function blogPlatformsSentence(live: Record<BlogPlatform, boolean> = BLOG_PLATFORM_LIVE, say: Say = fillPhrase): string {
  const ids = Object.keys(BLOG_PLATFORM_NAMES) as BlogPlatform[]
  const working = ids.filter(p => live[p]).map(p => BLOG_PLATFORM_NAMES[p])
  const coming = ids.filter(p => !live[p]).map(p => BLOG_PLATFORM_NAMES[p])
  const on = listOf(working, say)
  const off = listOf(coming, say)
  // English says "works" and "is" for one platform, "work" and "are" for several, so each case is its own sentence.
  if (!coming.length) return working.length === 1 ? say(phrase('{on} works today.'), { on }) : say(phrase('{on} work today.'), { on })
  if (!working.length) return coming.length === 1 ? say(phrase('{off} is on the way.'), { off }) : say(phrase('{off} are on the way.'), { off })
  if (working.length === 1) {
    return coming.length === 1
      ? say(phrase('{on} works today; {off} is on the way.'), { on, off })
      : say(phrase('{on} works today; {off} are on the way.'), { on, off })
  }
  return coming.length === 1
    ? say(phrase('{on} work today; {off} is on the way.'), { on, off })
    : say(phrase('{on} work today; {off} are on the way.'), { on, off })
}

// ---------- Is the blog in the website's menu? ----------
// A platform makes the blog's own page by itself, but whether the website's menu links to it is up to the owner.
// A blog nobody can click to is not found by visitors, so after publishing we look and, if needed, show how.

/** Where a connected blog's own page is, what the platform calls it, and where the website's menus are edited. */
export interface BlogPage { blogUrl: string | null; blogName: string | null; menusUrl: string | null }

/**
 * Worked out from what is saved with the connection (see site_connections). An address is only given when the
 * platform fixes it. Wix's blog page is usually /blog but the owner can rename it, and WordPress's is whatever page
 * the owner chose (asked from the site when needed, see wordpressBlogPage), so neither is guessed here.
 */
export function blogPageOf(platform: BlogPlatform, apiRoot: string, settings: Record<string, unknown> | null | undefined): BlogPage {
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  if (platform === 'shopify') {
    const shopUrl = text(settings?.shopUrl)?.replace(/\/+$/, '')
    const handle = text(settings?.blogHandle)
    const store = cleanShopifyStore(apiRoot).replace(/\.myshopify\.com$/, '')
    return {
      blogUrl: shopUrl && handle ? `${shopUrl}/blogs/${handle}` : null,
      blogName: text(settings?.blogTitle),
      menusUrl: store ? `https://admin.shopify.com/store/${store}/content/menus` : null
    }
  }
  if (platform === 'shopline') {
    // A SHOPLINE shop has one blog, always at /blog/posts.
    const shopUrl = (text(settings?.shopUrl) ?? text(apiRoot))?.replace(/\/+$/, '')
    return { blogUrl: shopUrl ? `${shopUrl}/blog/posts` : null, blogName: null, menusUrl: null }
  }
  if (platform === 'cafe24') {
    // A Cafe24 shop has no blog: articles go in one of its boards, chosen after connecting. Nothing is known before that.
    const shopUrl = text(settings?.shopUrl)?.replace(/\/+$/, '')
    const boardNo = Number(settings?.boardNo)
    const boardName = text(settings?.boardName)
    if (!shopUrl || !Number.isInteger(boardNo) || boardNo < 1) return { blogUrl: null, blogName: null, menusUrl: null }
    return { blogUrl: cafe24BoardUrl(shopUrl, boardName, boardNo), blogName: boardName, menusUrl: null }
  }
  return { blogUrl: null, blogName: null, menusUrl: null }
}

const hostOf = (h: string) => h.toLowerCase().replace(/^www\./, '')
const pathOf = (p: string) => {
  try { p = decodeURIComponent(p) } catch { /* kept as it is */ }
  return p.toLowerCase().replace(/\/+$/, '')
}
/** A shop in several languages puts the language first: /zh-hk/blogs/news. */
const withoutLanguage = (p: string) => p.replace(/^\/[a-z]{2,3}(-[a-z0-9]{2,4})?(?=\/)/, '')

/**
 * The paths of the links on a page that a visitor can click and that stay on the website. `sites` are the addresses
 * that count as the website: links are read relative to `base`, the page as it loaded.
 */
function ownLinks(html: string, base: URL, sites: URL[]): string[] {
  const hosts = new Set(sites.map(s => hostOf(s.hostname)))
  const paths: string[] = []
  const link = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi
  for (let m = link.exec(html); m; m = link.exec(html)) {
    const href = (m[1] ?? m[2] ?? m[3] ?? '').replace(/&amp;/g, '&').trim()
    if (!href || href.startsWith('#')) continue
    let to: URL
    try { to = new URL(href, base) } catch { continue }
    if (/^https?:$/.test(to.protocol) && hosts.has(hostOf(to.hostname))) paths.push(pathOf(to.pathname))
  }
  return paths
}

/**
 * Whether a page (its HTML) has a link a visitor can click to reach the blog: the blog's own page, or any post in
 * it. `homeUrl` is the address the page loaded from, when that is not the blog's own website address: a shop that
 * forwards shop.com to shop.com.hk links to the second one.
 */
export function linksToBlog(html: string, blogUrl: string, homeUrl?: string): boolean {
  let blog: URL
  try { blog = new URL(blogUrl) } catch { return false }
  let home = blog
  if (homeUrl) try { home = new URL(homeUrl) } catch { /* the blog's own address is used */ }
  const want = pathOf(blog.pathname)
  if (!want) return false
  const inBlog = (p: string) => p === want || p.startsWith(`${want}/`)
  return ownLinks(html, home, [home, blog]).some(p => inBlog(p) || inBlog(withoutLanguage(p)))
}

/** What is known about a website's blog page before its home page is looked at. */
export interface BlogPageFacts {
  /** The page that lists the posts, when known. */
  blogUrl?: string | null
  /** WordPress: the home page itself lists the posts. */
  homeIsBlog?: boolean | null
  /** WordPress: the site has a fixed home page and no page was chosen to list the posts. */
  noBlogPage?: boolean
  /** WordPress: where the latest posts are. A link to any of them counts. */
  postUrls?: string[]
}

/**
 * Whether the website's home page (its HTML, and the address it loaded from) lets a visitor click to the blog:
 * true, false, or null when that cannot be told. Each platform has its own rule:
 * - Shopify and SHOPLINE: the blog's address is fixed, so a link to it (or to a post in it) is there or it is not.
 * - Wix: the blog page is /blog and posts are at /post/…, but the owner can rename the blog page. So finding
 *   neither is "cannot tell", never "no".
 * - Cafe24: a link to the chosen board, or to a post in it, is a "yes". Not finding one is "cannot tell".
 * - WordPress: a home page that lists the posts is the blog. Otherwise a link to the posts page or to one of the
 *   latest posts counts. "No" is only said when the posts page is known (or known not to exist).
 */
export function homeLinksToBlog(platform: BlogPlatform, html: string, homeUrl: string, facts: BlogPageFacts = {}): boolean | null {
  let home: URL
  try { home = new URL(homeUrl) } catch { return null }
  if (platform === 'shopify' || platform === 'shopline') return facts.blogUrl ? linksToBlog(html, facts.blogUrl, homeUrl) : null
  if (platform === 'cafe24') {
    // Only the board's number counts: the name in the address is for show. A shop can also link to a board the older
    // way (/board/free/list.html?board_no=5), which cannot be told apart here, so finding nothing is never a "no".
    let no: string | undefined
    try { no = pathOf(new URL(facts.blogUrl ?? '').pathname).match(/\/board\/[^/]+\/(\d+)$/)?.[1] } catch { /* the board is not known */ }
    if (!no) return null
    const toBoard = new RegExp(`(^|/)(board|article)/[^/]+/${no}($|/)`)
    return ownLinks(html, home, [home]).some(p => toBoard.test(p)) ? true : null
  }
  if (platform === 'wix') {
    return ownLinks(html, home, [home]).some(p => /(^|\/)blog($|\/)/.test(p) || /(^|\/)post\/[^/]/.test(p)) ? true : null
  }
  if (facts.homeIsBlog) return true
  if (facts.blogUrl && linksToBlog(html, facts.blogUrl, homeUrl)) return true
  const posts = new Set((facts.postUrls ?? []).map((u) => { try { return pathOf(new URL(u).pathname) } catch { return '' } }).filter(Boolean))
  if (posts.size && ownLinks(html, home, [home]).some(p => posts.has(p))) return true
  return facts.blogUrl || facts.noBlogPage ? false : null
}

/** How to add the blog to the website's menus, in the platform's own words. `openLabel` names the button to its menus screen, when we know where that is. */
export interface BlogMenuHelp { steps: string[]; openLabel?: string; guideUrl: string; guideLabel: string }

/**
 * The steps are each platform's own, from its help centre:
 * - Shopify: https://help.shopify.com/en/manual/online-store/menus-and-links/editing-menus
 * - SHOPLINE: https://support.shoplineapp.com/hc/en-us/articles/27667122582809 ("Add blog to Menu Navigation").
 *   Hong Kong and Taiwan shops mostly use the Chinese admin, so its names are given too.
 * - Wix: https://support.wix.com/en/article/wix-blog-troubleshooting-issues-on-your-live-site
 * - WordPress: Settings > Reading, then the menu screen of the theme (classic themes have Appearance > Menus,
 *   block themes have Appearance > Editor > Navigation).
 * - Cafe24: https://support.cafe24.com/hc/ko/articles/9131391411865 ("메뉴 링크는 어떻게 수정하나요?") and, for
 *   showing the board at all, https://support.cafe24.com/hc/ko/articles/7751500478233 ("게시판 관리"). Cafe24's admin
 *   is in Korean for most shops, so its names are given too.
 *
 * `say` puts the steps and labels into words: left out they are in English, a page hands over tx().
 */
export function blogMenuHelp(platform: BlogPlatform, blogName: string | null, say: Say = fillPhrase): BlogMenuHelp {
  if (platform === 'shopify') {
    return {
      steps: [
        say(phrase('In your Shopify admin, go to Content, then Menus.')),
        say(phrase('Click Main menu, then Add menu item.')),
        blogName
          ? say(phrase('Click the Link box, choose Blogs, then "{blog}". Click Add, then Save.'), { blog: blogName })
          : say(phrase('Click the Link box, choose Blogs, then your blog. Click Add, then Save.')),
        say(phrase('Do the same in Footer menu.'))
      ],
      openLabel: say(phrase('Open my Shopify menus')),
      guideUrl: 'https://help.shopify.com/en/manual/online-store/menus-and-links/editing-menus',
      guideLabel: say(phrase('Shopify\'s own guide'))
    }
  }
  if (platform === 'shopline') {
    return {
      steps: [
        say(phrase('In SHOPLINE Admin, go to Online Store Design (網店設計), then Menu Navigation (網店目錄).')),
        say(phrase('Click Add (增加).')),
        say(phrase('For the menu item type choose Page (分頁), then choose the blog\'s main page (部落格首頁) in the list under it.')),
        say(phrase('Click Add (增加). You can drag it to where you want it in the menu.'))
      ],
      guideUrl: 'https://support.shoplineapp.com/hc/en-us/articles/27667122582809',
      guideLabel: say(phrase('SHOPLINE\'s own guide'))
    }
  }
  if (platform === 'cafe24') {
    return {
      steps: [
        blogName
          ? say(phrase('In your Cafe24 admin, go to Boards (게시판), then Board management (게시판 관리), and click "{blog}". Check it is set to Use (사용) and Show (표시), then save.'), { blog: blogName })
          : say(phrase('In your Cafe24 admin, go to Boards (게시판), then Board management (게시판 관리), and click your board. Check it is set to Use (사용) and Show (표시), then save.')),
        say(phrase('Open your shop\'s design in SmartDesign Easy and choose Menu (메뉴) in its panel.')),
        say(phrase('Press Add top menu (상위 메뉴 추가), open the Board (게시판) tab and choose the board.')),
        say(phrase('Press Apply (적용).'))
      ],
      guideUrl: 'https://support.cafe24.com/hc/ko/articles/9131391411865',
      guideLabel: say(phrase('Cafe24\'s own guide'))
    }
  }
  if (platform === 'wix') {
    return {
      steps: [
        say(phrase('Open your site in the Wix editor.')),
        say(phrase('Click your site\'s menu, then Manage Menu.')),
        say(phrase('Add your Blog page to the menu.')),
        say(phrase('Click Publish.'))
      ],
      guideUrl: 'https://support.wix.com/en/article/wix-blog-troubleshooting-issues-on-your-live-site',
      guideLabel: say(phrase('Wix\'s own guide'))
    }
  }
  return {
    steps: [
      say(phrase('In your WordPress admin, go to Settings, then Reading. If your homepage is set to a static page, choose a Posts page there (add an empty page called Blog first if you have none) and save.')),
      say(phrase('If Appearance has Menus: open it, tick your Posts page under Pages, click Add to Menu, then Save Menu.')),
      say(phrase('If Appearance has Editor instead: open it, choose Navigation, add a Page Link to your Posts page, then Save.'))
    ],
    guideUrl: 'https://wordpress.org/documentation/article/appearance-menus-screen/',
    guideLabel: say(phrase('WordPress\'s own guide'))
  }
}

// ---------- Shopify ----------

/**
 * The store's own Shopify address, e.g. "my-shop.myshopify.com", from whatever was pasted: the bare name, the
 * address with https://, or the admin address (admin.shopify.com/store/my-shop). Returns '' when it is not one.
 * A custom domain (yourshop.com) is refused on purpose: Shopify's API only answers on the myshopify.com address.
 */
export function cleanShopifyStore(input: string): string {
  const text = input.trim().toLowerCase()
  const admin = text.match(/admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/)
  const host = admin ? `${admin[1]}.myshopify.com` : text.replace(/^https?:\/\//, '').replace(/[/?#].*$/, '')
  const name = host.includes('.') ? host : `${host}.myshopify.com`
  return /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(name) ? name : ''
}

/** Whether a Shopify token may write blog articles. `scope` is the comma-separated list Shopify sends with the token. */
export const shopifyCanWriteBlog = (scope: string | null | undefined) =>
  (scope ?? '').split(',').map(s => s.trim()).some(s => s === 'write_content' || s === 'write_online_store_pages')

// ---------- Cafe24 ----------

/**
 * A Cafe24 shop's ID, e.g. "myshop", from whatever was typed: the ID itself, the shop's Cafe24 address
 * (myshop.cafe24.com, with or without https:// and a page after it) or its API address (myshop.cafe24api.com).
 * Returns '' when it is not one. The shop's own domain (myshop.co.kr) is refused on purpose: Cafe24's API only answers
 * on the address made from the ID, and our app's own secret is sent there, so it is only ever letters and digits.
 */
export function cleanCafe24Mall(input: string): string {
  const host = input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '')
  const id = host.match(/^([^.]+)\.cafe24(api)?\.com$/)?.[1] ?? host
  return /^[a-z0-9]{3,20}$/.test(id) ? id : ''
}

/** A board's name as Cafe24 puts it in an address: spaces become dashes, and nothing that would end the address is kept. */
const cafe24Name = (name: string | null | undefined) => encodeURIComponent((name ?? '').trim().replace(/[\s/?#%]+/g, '-').replace(/^-+|-+$/g, '') || 'board')

/** The page that lists a board's posts: https://shop.com/board/{board name}/{board number}/. */
export const cafe24BoardUrl = (shopUrl: string, boardName: string | null | undefined, boardNo: number) =>
  `${shopUrl.replace(/\/+$/, '')}/board/${cafe24Name(boardName)}/${boardNo}/`

/** One post of a board: https://shop.com/article/{board name}/{board number}/{post number}/. */
export const cafe24PostUrl = (shopUrl: string, boardName: string | null | undefined, boardNo: number, postNo: number) =>
  `${shopUrl.replace(/\/+$/, '')}/article/${cafe24Name(boardName)}/${boardNo}/${postNo}/`

// ---------- SHOPLINE ----------

/** SHOPLINE's language codes for the language an article is written in (our own names, e.g. "Traditional Chinese"). */
function shoplineCodes(language: string): string[] {
  const l = language.trim().toLowerCase()
  if (/traditional|cantonese|taiwan|hong kong|繁/.test(l)) return ['zh-hant', 'zh-hk', 'zh-tw']
  if (/simplified|mandarin|简|簡/.test(l)) return ['zh-cn', 'zh-hans']
  if (/chinese|中文/.test(l)) return ['zh-hant', 'zh-hk', 'zh-tw', 'zh-cn']
  if (/english/.test(l)) return ['en']
  if (/japanese/.test(l)) return ['ja']
  if (/korean/.test(l)) return ['ko']
  if (/thai/.test(l)) return ['th']
  if (/vietnamese/.test(l)) return ['vi']
  if (/indonesia/.test(l)) return ['id']
  if (/malay|bahasa/.test(l)) return ['ms', 'id']
  if (/french/.test(l)) return ['fr']
  if (/german/.test(l)) return ['de']
  if (/spanish/.test(l)) return ['es']
  return []
}

/**
 * The language code a SHOPLINE post is saved under. SHOPLINE keeps each title and text per language and only shows
 * the ones the shop has switched on, so the article's own language is used when the shop has it, and the shop's
 * main language otherwise (a post saved under a language the shop does not show would look empty).
 */
export function shoplineLocale(language: string, supported: string[], fallback?: string | null): string {
  const wanted = shoplineCodes(language)
  const has = supported.map(s => s.toLowerCase())
  const match = wanted.find(w => has.includes(w))
  if (match) return match
  if (fallback) return fallback.toLowerCase()
  return has[0] ?? wanted[0] ?? 'en'
}

// ---------- Wix ----------

/** Tags that never have a closing tag in an article. */
const VOID_TAGS = new Set(['br', 'hr', 'img'])

/**
 * Cuts an article into pieces of at most `max` characters, only ever between its top-level blocks (paragraphs,
 * headings, lists, tables), never inside one. Wix converts at most 30,000 characters per request. A single block
 * longer than `max` comes back as a piece of its own, longer than `max`: the caller decides what to do with it.
 */
export function splitHtmlBlocks(html: string, max: number): string[] {
  const blocks: string[] = []
  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g
  let depth = 0
  let start = 0
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    const name = m[2]!.toLowerCase()
    const selfClosed = m[0].endsWith('/>')
    if (VOID_TAGS.has(name) || selfClosed) {
      if (depth > 0) continue
    } else if (m[1]) {
      depth = Math.max(0, depth - 1)
      if (depth > 0) continue
    } else {
      // Loose text between two blocks is a block of its own.
      if (depth === 0 && m.index > start && html.slice(start, m.index).trim()) { blocks.push(html.slice(start, m.index)); start = m.index }
      depth++
      continue
    }
    blocks.push(html.slice(start, tag.lastIndex))
    start = tag.lastIndex
  }
  if (html.slice(start).trim()) blocks.push(html.slice(start))

  const pieces: string[] = []
  let piece = ''
  for (const block of blocks) {
    if (piece && piece.length + block.length > max) { pieces.push(piece); piece = '' }
    piece += block
  }
  if (piece.trim()) pieces.push(piece)
  return pieces
}

/** A Wix page address ({ base, path }) as one https address. Wix sends the base with or without "https://". */
export function wixPageUrl(url: { base?: string; path?: string } | null | undefined): string | null {
  const base = url?.base?.trim().replace(/\/+$/, '')
  if (!base) return null
  const path = url?.path?.trim() ?? ''
  return `${/^https?:\/\//i.test(base) ? base : `https://${base}`}${path && !path.startsWith('/') ? '/' : ''}${path}`
}
