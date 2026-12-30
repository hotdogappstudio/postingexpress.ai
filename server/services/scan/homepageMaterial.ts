import { parse, type HTMLElement } from 'node-html-parser'

/**
 * What the short sample writer on /scan gets to read from a homepage: the part of the page that is about what the
 * business sells, the labels of its menu, and the keywords it gives search engines.
 *
 * The homepage's whole text often starts with the parts that run the website (menu, sign-in pop-up, cookie notice),
 * and the writer took its topic from them: the first sample for a shoe shop explained how to reset a password,
 * because that shop's page is drawn by JavaScript and the hidden password pop-up was all the text it held.
 * Those parts are left out here. Used by the sample only: the text a scan reads and scores is not changed (crawl.ts).
 */
export interface HomepageMaterial {
  /** The page's text without pop-ups, header, menu, footer and forms. See `homepageMaterial` for when more is kept. */
  text: string
  headings: string[]
  /** Short labels of links to the website's own pages, menu first: they name the product categories. */
  menu: string[]
  /** The page's keywords tag. Often the only place a page drawn by JavaScript names what it sells. */
  keywords: string
}

const clean = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim()
const any = (words: string[]) => words.join('|')

// The lists below are also what a scan uses to cut a landing page into passages (passages.ts), so both read a page alike.

/** Never text a visitor reads. */
export const NOT_TEXT = 'head, script, style, noscript, svg, template, iframe'

/** Not on the page until something is pressed: pop-ups and anything switched off. */
export const HIDDEN = [
  'dialog', '[hidden]', '[aria-hidden="true"]', '[aria-modal="true"]', '[role="dialog"]', '[role="alertdialog"]',
  '[style*="display:none"]', '[style*="display: none"]'
].join(', ')
/** Parts of a page that run the website instead of selling something. */
export const HOUSEKEEPING = [
  'nav', 'form', 'aside', 'select', 'button',
  '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', '[role="search"]', '[role="menu"]', '[role="menubar"]'
].join(', ')

/** Class and id names for the same parts, on websites that build them from plain blocks ("login-modal", "site-header"). */
const around = (words: string) => new RegExp(`^(?:[a-z0-9]+[-_]+){0,2}(?:${words})(?:[-_]+[a-z0-9]+){0,2}$`, 'i')
export const POPUP_NAME = around('modal|popup|popover|dialog|drawer|offcanvas|cookies?|consent')
export const ACCOUNT_NAME = around('login|signin|signup|register|newsletter|subscribe|account|member|cart|minicart|search')
export const FRAME_NAME = /^(?:(?:site|main|global|top|app)[-_]+)?(?:header|footer|nav|navbar|navigation|menu|megamenu|breadcrumbs?|sidebar)$/i
export const named = (el: HTMLElement, ...names: RegExp[]) =>
  !/^(html|body|main)$/i.test(el.tagName ?? '') &&
  `${el.getAttribute('class') ?? ''} ${el.getAttribute('id') ?? ''}`.split(/\s+/).some(name => names.some(n => n.test(name)))

/** A link to a page that runs the website, by the first part of its address (after a language such as /en-hk/). */
export const HOUSEKEEPING_PATH = new RegExp(`^/(?:[a-z]{2}(?:[-_][a-z]{2,4})?/)?(?:${any([
  'log-?in', 'sign-?in', 'sign-?up', 'register', 'my-?account', 'account', 'profile', 'member[a-z]*', 'favou?rites', 'wish-?list',
  '(?:shopping-?)?cart', 'checkout', 'help', 'faqs?', 'support', 'contact(?:-us)?', 'privacy(?:-[a-z-]+)?', 'terms(?:-[a-z-]+)?', 'policy',
  'policies', 'legal', 'cookies?', 'careers?', 'jobs', 'stores?', 'store-?locator', 'orders?', 'tracking', 'returns?', 'refunds?', 'shipping',
  'delivery', 'payment', 'sitemap', 'search', 'about(?:-us)?', 'news', 'press', 'bulletin', 'investors?', 'blog'
  // The whole first part only: /delivery is a help page, /delivery-gifts and /flower-delivery are things on sale.
])})(?:[/.?]|$)`, 'i')
/** The same by its label: a whole label in English, or a word anywhere in a label written without spaces. */
const HOUSEKEEPING_LABEL = new RegExp(`^(?:${any([
  'log ?in', 'log ?out', 'sign ?in', 'sign ?up', 'register', 'join( us| now)?', '(my )?account', '(view )?(cart|bag)', 'checkout', 'wish ?list',
  'help', 'faqs?', 'support', 'customer (service|care)', 'contact( us)?', 'privacy.*', 'terms.*', 'cookie.*', 'careers?', 'find a store',
  'store locator', 'track.*', '(my )?orders?', 'order status', 'returns?.*', 'shipping.*', 'delivery.*', 'payment.*', 'search', 'home',
  'about( us)?', 'news', 'blog', 'sitemap', 'skip to.*', 'close', 'subscribe', 'read more', 'learn more', 'view all', 'see all', 'shop now'
])})$|${any([
  '登入', '登錄', '登录', '登出', '註冊', '注册', '加入', '會員', '会员', '帳戶', '帳號', '账户', '账号', '密碼', '密码', '購物車', '购物车', '購物袋', '結算', '結帳', '结算', '结账',
  '心愿', '願望', '收藏', '幫助', '帮助', '常見問題', '常见问题', '聯絡', '联系', '聯繫', '私隱', '隱私', '隐私', '條款', '条款', '關於', '关于', '首頁', '首页', '主頁',
  '搜尋', '搜索', '訂單', '订单', '退貨', '退换', '退換', '退货', '送貨', '配送', '付款', '客戶服務', '客户服务', '顧客服務', '客服', '附近商店', '店舖位置', '門市', '门店',
  '訊息中心', '消息中心', '訂閱', '订阅', '關閉', '关闭', '查看所有', '查看全部',
  'ログイン', '会員登録', 'マイページ', 'カート', 'お問い合わせ', 'ヘルプ', 'ホーム', 'よくある', 'ご利用ガイド', '로그인', '회원가입', '마이페이지', '장바구니', '고객센터', '문의'
])}`, 'i')

const MENU_LABELS = 40
/** Under this much text, a page keeps too little to write from: the next, less strict reading is used. */
export const ENOUGH_TEXT = 200
/** Under this much, the page shows a visitor nothing at all yet. */
export const SOME_TEXT = 40

const site = (host: string) => host.replace(/^www\./, '')

function menuLabels(root: HTMLElement, url: string): string[] {
  const home = new URL(url)
  const seen = new Set<string>()
  const labels: string[] = []
  // The menu first: on a long page the product categories would otherwise come after forty other links.
  const links = [...root.querySelectorAll('header a[href], nav a[href], [role="navigation"] a[href]'), ...root.querySelectorAll('a[href]')]
  for (const a of links) {
    if (labels.length >= MENU_LABELS) break
    const label = clean(a.textContent)
    const href = (a.getAttribute('href') ?? '').trim()
    const key = label.toLowerCase()
    if (!href || href.startsWith('#') || label.length < 2 || label.length > 30 || seen.has(key)) continue
    if (/^[\d\s\p{P}\p{S}]+$/u.test(label) || HOUSEKEEPING_LABEL.test(label)) continue
    let target: URL
    try { target = new URL(href, home) } catch { continue }
    if (!/^https?:$/.test(target.protocol) || site(target.hostname) !== site(home.hostname) || HOUSEKEEPING_PATH.test(target.pathname)) continue
    seen.add(key)
    labels.push(label)
  }
  return labels
}

/**
 * Three readings of the page, the strictest that still leaves enough to write from:
 * 1. without pop-ups, header, menu, footer, forms and the account, cart and search boxes: what the page sells;
 * 2. without pop-ups and switched-off parts only, for a page that keeps its content inside a part taken out in 1
 *    (an old page wrapped in one form, a headline inside the header);
 * 3. everything, as a scan reads it, for a page that stays switched off until its JavaScript has run.
 */
export function homepageMaterial(html: string, url: string): HomepageMaterial {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: false } })
  const keywords = clean(root.querySelector('meta[name="keywords"]')?.getAttribute('content'))
  for (const el of root.querySelectorAll(NOT_TEXT)) el.remove()
  const menu = menuLabels(root, url)
  // Not <body>: a badly closed page can hold two of them, the first with nothing but a pop-up in it.
  const reading = () => {
    const part = root.querySelector('main') ?? root
    return {
      text: clean(part.textContent.replace(/<!doctype[^>]*>/i, ' ')),
      headings: part.querySelectorAll('h1, h2, h3, h4, h5, h6').map(h => clean(h.textContent).slice(0, 160)).filter(Boolean)
    }
  }
  const everything = reading()

  for (const el of root.querySelectorAll(HIDDEN)) el.remove()
  for (const el of root.querySelectorAll('[class], [id]')) if (named(el, POPUP_NAME)) el.remove()
  const visible = reading()

  for (const el of root.querySelectorAll(HOUSEKEEPING)) el.remove()
  // A <header> or <footer> inside the page's content belongs to one section or article, and holds its heading.
  for (const el of root.querySelectorAll('header, footer')) if (!el.closest('main, article')) el.remove()
  for (const el of root.querySelectorAll('[class], [id]')) if (named(el, ACCOUNT_NAME, FRAME_NAME)) el.remove()
  const selling = reading()

  // A page with little to read keeps what a visitor sees. Pop-up text comes back only when nothing else is there.
  const best = [selling, visible].find(r => r.text.length >= ENOUGH_TEXT) ?? (visible.text.length >= SOME_TEXT ? visible : everything)
  return { text: best.text, headings: best.headings, menu, keywords }
}
