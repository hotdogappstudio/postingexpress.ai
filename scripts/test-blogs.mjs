// Checks publishing to Shopify, SHOPLINE, Wix and Cafe24 without touching a real store. Run: npm run test:blogs
//
// Part 1 checks the small rules that need no network (store addresses, languages, cutting a long article up).
// Part 2 runs the real connect and publish code against a stand-in for each platform: it answers the way the
// platform's documentation says it does, and the test checks what we sent. This catches mistakes in our own code.
// It cannot prove a platform really behaves as documented: that needs one article published to a real store.
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const work = join(process.cwd(), 'node_modules', '.cache', 'blogs-test')
mkdirSync(work, { recursive: true })
const here = p => join(process.cwd(), p).replace(/\\/g, '/')
const stamp = Date.now()

// The server code uses these without importing them (Nuxt hands them out). Here the first two lead to the stand-in.
writeFileSync(join(work, 'globals.ts'), `
export { phrase } from '${here('shared/utils/phrases.ts')}'
export const isPublicHost = async () => true
export const loggedFetch = (service, url, init) => globalThis.__platform(service, url, init)
export const publicFetch = (url, init) => globalThis.fetch(url, init)
export const CRAWLER_UA = 'PostingExpressBot-test'
`)
await build({
  stdin: {
    contents: ['shared/utils/blogPlatforms.ts', 'shared/utils/schemas.ts', 'server/services/content/blog.ts', 'server/services/content/shopify.ts', 'server/services/content/shopline.ts', 'server/services/content/wix.ts', 'server/services/content/wordpress.ts', 'server/services/content/cafe24.ts']
      .map(f => `export * from '${here(f)}'`).join('\n'),
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'bundle.mjs'), logLevel: 'error', inject: [join(work, 'globals.ts')]
})
const {
  BLOG_PLATFORM_LIVE, blogPlatformsSentence, cleanShopifyStore, shopifyCanWriteBlog, shoplineLocale, splitHtmlBlocks, wixPageUrl,
  blogPageOf, linksToBlog, homeLinksToBlog, blogMenuHelp, wordpressBlogPage,
  shopifyConnectSchema, shoplineConnectSchema, wixConnectSchema,
  BlogError, connectShopify, publishShopify, connectShopline, publishShopline, connectWix, publishWix,
  cleanCafe24Mall, cafe24BoardUrl, cafe24PostUrl, cafe24StartQuerySchema, cafe24BoardSchema,
  Cafe24Lapsed, cafe24ApproveUrl, cafe24FirstKeys, cafe24NextKeys, cafe24KeysDue, cafe24Shop, cafe24Boards, publishCafe24, cafe24Signed
} = await import(`${pathToFileURL(join(work, 'bundle.mjs')).href}?${stamp}`)

// ====================== Part 1: the rules ======================

// ---------- Which platforms customers can connect ----------
assert.equal(BLOG_PLATFORM_LIVE.wordpress, true)
// Shopify published a real article to a real store on 9 December 2026.
assert.equal(BLOG_PLATFORM_LIVE.shopify, true)
// Wix published a real article to a real site on 13 December 2026.
assert.equal(BLOG_PLATFORM_LIVE.wix, true)
// SHOPLINE has not published to a real shop yet.
assert.equal(BLOG_PLATFORM_LIVE.shopline, false)
// Cafe24 published real articles to a real shop on 23 and 24 December 2026 (the second after its keys had been renewed).
assert.equal(BLOG_PLATFORM_LIVE.cafe24, true)
assert.equal(blogPlatformsSentence(), 'WordPress, Shopify, Wix and Cafe24 work today; SHOPLINE is on the way.')
assert.equal(blogPlatformsSentence({ wordpress: true, shopify: false, wix: false, shopline: false, cafe24: false }), 'WordPress works today; Shopify, Wix, SHOPLINE and Cafe24 are on the way.')
assert.equal(blogPlatformsSentence({ wordpress: true, shopify: true, wix: false, shopline: false, cafe24: true }), 'WordPress, Shopify and Cafe24 work today; Wix and SHOPLINE are on the way.')
assert.equal(blogPlatformsSentence({ wordpress: true, shopify: true, wix: false, shopline: true, cafe24: true }), 'WordPress, Shopify, SHOPLINE and Cafe24 work today; Wix is on the way.')
assert.equal(blogPlatformsSentence({ wordpress: true, shopify: true, wix: true, shopline: true, cafe24: true }), 'WordPress, Shopify, Wix, SHOPLINE and Cafe24 work today.')
console.log('✓ the list of platforms reads right')

// ---------- Shopify store addresses ----------
assert.equal(cleanShopifyStore('my-shop.myshopify.com'), 'my-shop.myshopify.com')
assert.equal(cleanShopifyStore('  https://My-Shop.myshopify.com/admin/products?x=1 '), 'my-shop.myshopify.com')
assert.equal(cleanShopifyStore('my-shop'), 'my-shop.myshopify.com')
assert.equal(cleanShopifyStore('https://admin.shopify.com/store/my-shop/settings'), 'my-shop.myshopify.com')
// Whatever is typed, the only place a key can ever be sent is a myshopify.com address.
for (const bad of ['', 'yourshop.com', 'https://www.yourshop.com', 'my shop', 'evil.com/x.myshopify.com', 'x.myshopify.com.evil.com', 'x.myshopify.com@evil.com', '-x.myshopify.com', '127.0.0.1']) {
  assert.equal(cleanShopifyStore(bad), '', bad)
}
assert.equal(shopifyCanWriteBlog('read_products,write_content'), true)
assert.equal(shopifyCanWriteBlog('write_online_store_pages'), true)
assert.equal(shopifyCanWriteBlog('read_content, read_products'), false)
assert.equal(shopifyCanWriteBlog(''), false)
assert.equal(shopifyCanWriteBlog(undefined), false)
console.log('✓ Shopify addresses and permissions are read correctly')

// ---------- Cafe24 shop IDs ----------
assert.equal(cleanCafe24Mall('bloomco'), 'bloomco')
assert.equal(cleanCafe24Mall('  BloomCo '), 'bloomco')
assert.equal(cleanCafe24Mall('bloomco.cafe24.com'), 'bloomco')
assert.equal(cleanCafe24Mall('https://bloomco.cafe24.com/board/news/8/?page=2'), 'bloomco')
assert.equal(cleanCafe24Mall('https://bloomco.cafe24api.com/api/v2/admin/store'), 'bloomco')
// Our app's own secret is sent to https://{ID}.cafe24api.com, so an ID is only ever letters and digits.
for (const bad of ['', 'ab', 'bloomco.co.kr', 'https://www.bloomco.co.kr', 'my shop', 'my-shop', 'evil.com/bloomco.cafe24.com', 'bloomco.cafe24.com.evil.com', 'bloomco.cafe24.com@evil.com', 'evil.com#', 'evil.com/', 'a.b.cafe24.com', '127.0.0.1', 'x'.repeat(21)]) {
  assert.equal(cleanCafe24Mall(bad), '', bad)
}
assert.equal(cafe24BoardUrl('https://www.bloomco.co.kr/', '뉴스 소식', 8), `https://www.bloomco.co.kr/board/${encodeURIComponent('뉴스-소식')}/8/`)
assert.equal(cafe24PostUrl('https://www.bloomco.co.kr', 'News/Events?', 8, 31), 'https://www.bloomco.co.kr/article/News-Events/8/31/')
assert.equal(cafe24BoardUrl('https://www.bloomco.co.kr', null, 8), 'https://www.bloomco.co.kr/board/board/8/')
console.log('✓ Cafe24 shop IDs and board addresses are read correctly')

// ---------- Is the blog in the website's menu? ----------
const saved = { blogId: 'gid://shopify/Blog/1', blogHandle: 'news', blogTitle: 'News', shopUrl: 'https://www.bloomco.hk/', author: 'Bloom' }
assert.deepEqual(blogPageOf('shopify', 'https://bloom-co.myshopify.com', saved), {
  blogUrl: 'https://www.bloomco.hk/blogs/news', blogName: 'News', menusUrl: 'https://admin.shopify.com/store/bloom-co/content/menus'
})
// A connection saved without its blog, and platforms whose addresses are not checked yet: nothing is made up.
assert.deepEqual(blogPageOf('shopify', 'https://bloom-co.myshopify.com', {}), { blogUrl: null, blogName: null, menusUrl: 'https://admin.shopify.com/store/bloom-co/content/menus' })
assert.deepEqual(blogPageOf('shopify', 'https://www.bloomco.hk', null), { blogUrl: null, blogName: null, menusUrl: null })
// SHOPLINE's blog is always at /blog/posts. Wix's can be renamed and WordPress's is the owner's choice: not guessed.
assert.deepEqual(blogPageOf('shopline', 'https://bloomco.shoplineapp.com', { shopUrl: 'https://www.bloomco.hk/' }), { blogUrl: 'https://www.bloomco.hk/blog/posts', blogName: null, menusUrl: null })
assert.deepEqual(blogPageOf('shopline', 'https://bloomco.shoplineapp.com/', null), { blogUrl: 'https://bloomco.shoplineapp.com/blog/posts', blogName: null, menusUrl: null })
for (const other of ['wordpress', 'wix']) {
  assert.deepEqual(blogPageOf(other, 'https://www.bloomco.hk', saved), { blogUrl: null, blogName: null, menusUrl: null })
}
// Cafe24: the board's page, once a board is chosen. Before that nothing is known.
const cafe24Saved = { shopUrl: 'https://www.bloomco.co.kr', shopName: 'Bloom', shopNo: 1, boardNo: 8, boardName: 'News' }
assert.deepEqual(blogPageOf('cafe24', 'https://bloomco.cafe24api.com', cafe24Saved), { blogUrl: 'https://www.bloomco.co.kr/board/News/8/', blogName: 'News', menusUrl: null })
assert.deepEqual(blogPageOf('cafe24', 'https://bloomco.cafe24api.com', { shopUrl: 'https://www.bloomco.co.kr', shopNo: 1 }), { blogUrl: null, blogName: null, menusUrl: null })
assert.deepEqual(blogPageOf('cafe24', 'https://bloomco.cafe24api.com', null), { blogUrl: null, blogName: null, menusUrl: null })

const blogUrl = 'https://www.bloomco.hk/blogs/news'
const page = links => `<html><head><link rel="alternate" href="/blogs/news.atom"></head><body><nav>${links.map(h => `<a class="x" href="${h}">x</a>`).join('')}</nav></body></html>`
for (const href of [
  '/blogs/news', '/blogs/news/', '/Blogs/News', 'https://www.bloomco.hk/blogs/news', 'https://bloomco.hk/blogs/news?page=2', '//www.bloomco.hk/blogs/news#top',
  // A post inside the blog can be clicked to as well, and so can the blog in another language of the shop.
  '/blogs/news/my-first-post', '/zh-hk/blogs/news', '/en/blogs/news/my-first-post'
]) {
  assert.equal(linksToBlog(page(['/', '/collections/all', href]), blogUrl), true, href)
}
for (const href of [
  '/blogs/tips', '/blogs/newsletter', '/blogs', '/pages/blogs/news', 'https://other.com/blogs/news', 'https://bloomco.hk.evil.com/blogs/news',
  'mailto:hi@bloomco.hk?subject=/blogs/news', '#/blogs/news', '/search?q=/blogs/news'
]) {
  assert.equal(linksToBlog(page(['/', '/collections/all', href]), blogUrl), false, href)
}
// The feed in the page's head is not something a visitor can click, and neither is plain text.
assert.equal(linksToBlog(page([]) + 'Read /blogs/news', blogUrl), false)
assert.equal(linksToBlog('<A HREF=\'/blogs/news\'>Blog</A>', blogUrl), true)
assert.equal(linksToBlog('<a data-x="1" href=/blogs/news>Blog</a>', blogUrl), true)
assert.equal(linksToBlog('<a href="/blogs/%E6%96%B0%E8%81%9E">Blog</a>', 'https://www.bloomco.hk/blogs/新聞'), true)
assert.equal(linksToBlog('<a href="/blogs/news">Blog</a>', 'not an address'), false)

const steps = blogMenuHelp('shopify', 'News')
assert.equal(steps.steps.length, 4)
assert.match(steps.steps.join(' '), /Content, then Menus.*Main menu.*Blogs, then "News".*Footer menu/)
assert.match(blogMenuHelp('shopify', null).steps.join(' '), /Blogs, then your blog/)
assert.match(steps.guideUrl, /^https:\/\/help\.shopify\.com\//)
// Every platform has its own steps and its own guide. Only Shopify has a button to its menus screen.
for (const [id, words, guide] of [
  ['shopline', /Online Store Design.*Menu Navigation.*Page \(分頁\).*部落格首頁/, 'support.shoplineapp.com'],
  ['wix', /Wix editor.*Manage Menu.*Blog page.*Publish/, 'support.wix.com'],
  ['cafe24', /Boards \(게시판\).*Board management \(게시판 관리\).*click your board.*Menu \(메뉴\).*Add top menu \(상위 메뉴 추가\).*Board \(게시판\) tab.*Apply \(적용\)/, 'support.cafe24.com'],
  ['wordpress', /Settings, then Reading.*Posts page.*Appearance has Menus.*Add to Menu.*Appearance has Editor.*Navigation/, 'wordpress.org']
]) {
  const help = blogMenuHelp(id, null)
  assert.match(help.steps.join(' '), words, id)
  assert.equal(new URL(help.guideUrl).host, guide)
  assert.equal(help.openLabel, undefined)
}

// The shop forwards bloomco.com to www.bloomco.hk, and its links point at the second one.
const home = 'https://www.bloomco.hk/'
assert.equal(linksToBlog(page(['https://www.bloomco.hk/blogs/news']), 'https://bloomco.com/blogs/news', home), true)
assert.equal(linksToBlog(page(['/blogs/news']), 'https://bloomco.com/blogs/news', home), true)
assert.equal(linksToBlog(page(['https://other.com/blogs/news']), 'https://bloomco.com/blogs/news', home), false)

// Shopify and SHOPLINE: the blog's address is fixed, so the answer is yes or no.
assert.equal(homeLinksToBlog('shopify', page(['/blogs/news']), home, { blogUrl }), true)
assert.equal(homeLinksToBlog('shopify', page(['/collections/all']), home, { blogUrl }), false)
assert.equal(homeLinksToBlog('shopify', page(['/blogs/news']), home, {}), null)
const shoplineBlog = 'https://www.bloomco.hk/blog/posts'
for (const href of ['/blog/posts', 'https://www.bloomco.hk/blog/posts', '/blog/posts/my-first-post', '/blog/posts?page=2']) {
  assert.equal(homeLinksToBlog('shopline', page(['/', href]), home, { blogUrl: shoplineBlog }), true, href)
}
for (const href of ['/blog', '/pages/blog', '/blog/postscript', 'https://blog.shopline.hk/blog/posts']) {
  assert.equal(homeLinksToBlog('shopline', page(['/', href]), home, { blogUrl: shoplineBlog }), false, href)
}

// Cafe24: a link to the chosen board or to a post in it, whatever name the address gives the board. A shop can also
// link to a board the older way, which we cannot read, so finding nothing is "cannot tell", never "no".
assert.match(blogMenuHelp('cafe24', 'News').steps[0], /click "News"/)
const krHome = 'https://www.bloomco.co.kr/'
const board = { blogUrl: 'https://www.bloomco.co.kr/board/News/8/' }
for (const href of ['/board/News/8/', '/board/news/8', 'https://www.bloomco.co.kr/board/%EB%89%B4%EC%8A%A4/8/', '/board/News/8/?page=2', '/article/News/8/31/', 'https://bloomco.co.kr/article/x/8/31']) {
  assert.equal(homeLinksToBlog('cafe24', page(['/', href]), krHome, board), true, href)
}
for (const href of ['/board/News/9/', '/board/News/80/', '/article/News/18/8/', '/board/free/list.html?board_no=8', '/product/list.html?cate_no=8', 'https://other.co.kr/board/News/8/']) {
  assert.equal(homeLinksToBlog('cafe24', page(['/', href]), krHome, board), null, href)
}
assert.equal(homeLinksToBlog('cafe24', page(['/board/News/8/']), krHome, {}), null)

// Wix: /blog and /post/… count. The blog page can be renamed, so finding neither is "cannot tell", never "no".
const wixHome = 'https://user.wixsite.com/my-site'
for (const href of ['https://user.wixsite.com/my-site/blog', '/my-site/blog/categories/news', 'https://user.wixsite.com/my-site/post/my-first-post', '/blog']) {
  assert.equal(homeLinksToBlog('wix', page(['https://user.wixsite.com/my-site', href]), wixHome), true, href)
}
for (const href of ['https://user.wixsite.com/my-site/news', '/my-site/blogger', '/my-site/post', '/my-site/postcards/x', 'https://other.com/blog']) {
  assert.equal(homeLinksToBlog('wix', page(['https://user.wixsite.com/my-site', href]), wixHome), null, href)
}

// WordPress: the home page may be the blog itself; otherwise the posts page or any recent post counts.
const wpHome = 'https://www.bloomco.hk/'
const wpPosts = ['https://www.bloomco.hk/2026/12/my-first-post/', 'https://www.bloomco.hk/%E6%96%B0%E8%81%9E/']
assert.equal(homeLinksToBlog('wordpress', page([]), wpHome, { homeIsBlog: true }), true)
assert.equal(homeLinksToBlog('wordpress', page(['/journal/']), wpHome, { homeIsBlog: false, blogUrl: 'https://www.bloomco.hk/journal/' }), true)
assert.equal(homeLinksToBlog('wordpress', page(['/about/', '/2026/12/my-first-post']), wpHome, { homeIsBlog: false, blogUrl: 'https://www.bloomco.hk/journal/', postUrls: wpPosts }), true)
assert.equal(homeLinksToBlog('wordpress', page(['/新聞/']), wpHome, { postUrls: wpPosts }), true)
// The posts page is known and nothing leads to it, or there is no posts page at all: that is a "no".
assert.equal(homeLinksToBlog('wordpress', page(['/about/']), wpHome, { homeIsBlog: false, blogUrl: 'https://www.bloomco.hk/journal/', postUrls: wpPosts }), false)
assert.equal(homeLinksToBlog('wordpress', page(['/about/']), wpHome, { homeIsBlog: false, noBlogPage: true, postUrls: wpPosts }), false)
assert.equal(homeLinksToBlog('wordpress', page(['/about/', '/2026/12/my-first-post/']), wpHome, { homeIsBlog: false, noBlogPage: true, postUrls: wpPosts }), true)
// WordPress would not say how the site is set up (the user is not an Administrator): we cannot tell.
assert.equal(homeLinksToBlog('wordpress', page(['/about/']), wpHome, { homeIsBlog: null, postUrls: wpPosts }), null)
assert.equal(homeLinksToBlog('wordpress', page(['/about/']), wpHome), null)
assert.equal(homeLinksToBlog('wordpress', page(['/about/']), 'not an address', { blogUrl: 'https://www.bloomco.hk/journal/' }), null)
console.log('✓ a blog that is missing from the website\'s menu is noticed, and the steps are the platform\'s own')

// ---------- SHOPLINE languages ----------
assert.equal(shoplineLocale('Traditional Chinese', ['en', 'zh-hant'], 'en'), 'zh-hant')
assert.equal(shoplineLocale('Cantonese', ['en', 'zh-hant'], 'en'), 'zh-hant')
assert.equal(shoplineLocale('English', ['en', 'zh-hant'], 'zh-hant'), 'en')
// The shop does not show the article's language: its main language is used, so the post is never empty.
assert.equal(shoplineLocale('English', ['zh-hant'], 'zh-hant'), 'zh-hant')
assert.equal(shoplineLocale('Japanese', ['en', 'zh-hant'], 'en'), 'en')
assert.equal(shoplineLocale('Chinese', ['zh-cn'], 'zh-cn'), 'zh-cn')
assert.equal(shoplineLocale('Simplified Chinese', ['zh-hant', 'zh-cn'], 'zh-hant'), 'zh-cn')
assert.equal(shoplineLocale('Klingon', ['ZH-HANT'], null), 'zh-hant')
// Nothing is known about the shop: the article's own language.
assert.equal(shoplineLocale('Traditional Chinese', [], null), 'zh-hant')
assert.equal(shoplineLocale('Thai', [], undefined), 'th')
assert.equal(shoplineLocale('Klingon', [], null), 'en')
console.log('✓ SHOPLINE posts are saved under a language the shop shows')

// ---------- Cutting a long article up for Wix ----------
const article = '<h2>One</h2><p>First <strong>bold</strong> and <a href="https://x.com">a link</a>.</p>\n<ul><li>a</li><li>b <em>c</em></li></ul><hr><table><thead><tr><th>h</th></tr></thead><tbody><tr><td>d<br>e</td></tr></tbody></table><blockquote><p>q</p></blockquote><p>Last</p>'
for (const max of [10, 25, 60, 120, 10_000]) {
  const pieces = splitHtmlBlocks(article, max)
  assert.equal(pieces.join(''), article, `nothing is lost or reordered at ${max}`)
  for (const piece of pieces) {
    // Every piece is whole blocks: each tag that opens also closes inside the same piece.
    for (const tag of ['h2', 'p', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'blockquote', 'strong', 'em', 'a']) {
      const opens = (piece.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length
      assert.equal(opens, (piece.match(new RegExp(`</${tag}>`, 'g')) ?? []).length, `${tag} is not cut in two at ${max}`)
    }
  }
}
assert.equal(splitHtmlBlocks(article, 10_000).length, 1)
assert.deepEqual(splitHtmlBlocks('<p>aaaa</p><p>bbbb</p><p>cccc</p>', 22), ['<p>aaaa</p><p>bbbb</p>', '<p>cccc</p>'])
// A single block longer than the limit comes back whole, so the caller can refuse it rather than break it.
assert.deepEqual(splitHtmlBlocks('<p>short</p><p>' + 'x'.repeat(50) + '</p>', 20).map(p => p.length), [12, 57])
assert.deepEqual(splitHtmlBlocks('', 100), [])
assert.deepEqual(splitHtmlBlocks('just words', 100), ['just words'])
assert.deepEqual(splitHtmlBlocks('loose<p>a</p>tail', 5), ['loose', '<p>a</p>', 'tail'])
console.log('✓ a long article is only ever cut between its blocks')

assert.equal(wixPageUrl({ base: 'https://www.shop.com', path: '/post/my-post' }), 'https://www.shop.com/post/my-post')
assert.equal(wixPageUrl({ base: 'user.wixsite.com/mysite/', path: 'post/my-post' }), 'https://user.wixsite.com/mysite/post/my-post')
assert.equal(wixPageUrl({ base: '', path: '/post/x' }), null)
assert.equal(wixPageUrl(undefined), null)
console.log('✓ Wix page addresses are put together correctly')

// ---------- What the browser may send ----------
const shopifyForm = { domain: 'shop.com', store: 'https://My-Shop.myshopify.com/', clientId: 'abcdef123456', clientSecret: 'shpss_abcdef123456' }
assert.equal(shopifyConnectSchema.parse(shopifyForm).store, 'my-shop.myshopify.com')
assert.equal(shopifyConnectSchema.safeParse({ ...shopifyForm, store: 'www.shop.com' }).success, false)
assert.equal(shopifyConnectSchema.safeParse({ ...shopifyForm, blogId: 'gid://shopify/Blog/123' }).success, true)
assert.equal(shopifyConnectSchema.safeParse({ ...shopifyForm, blogId: 'gid://shopify/Product/123' }).success, false)
assert.equal(shoplineConnectSchema.parse({ domain: 'shop.com', token: ' abc def\nghi jkl mno pqr stu ' }).token, 'abcdefghijklmnopqrstu')
assert.equal(shoplineConnectSchema.safeParse({ domain: 'shop.com', token: 'short' }).success, false)
const siteId = '1a2b3c4d-1234-1234-1234-1a2b3c4d5e6f'
assert.equal(wixConnectSchema.parse({ domain: 'shop.com', apiKey: 'IST.' + 'k'.repeat(40), siteId: ` ${siteId.toUpperCase()} ` }).siteId, siteId)
assert.equal(wixConnectSchema.safeParse({ domain: 'shop.com', apiKey: 'IST.' + 'k'.repeat(40), siteId: 'my-site' }).success, false)
assert.equal(cafe24StartQuerySchema.parse({ domain: 'shop.co.kr', mall: ' https://BloomCo.cafe24.com/ ' }).mall, 'bloomco')
assert.equal(cafe24StartQuerySchema.safeParse({ domain: 'shop.co.kr', mall: 'www.shop.co.kr' }).success, false)
// "Connect again" sends no shop ID: the one on file is used.
assert.equal(cafe24StartQuerySchema.parse({ domain: 'shop.co.kr' }).mall, undefined)
assert.equal(cafe24BoardSchema.parse({ domain: 'shop.co.kr' }).boardNo, undefined)
assert.equal(cafe24BoardSchema.parse({ domain: 'shop.co.kr', boardNo: 8 }).boardNo, 8)
for (const bad of [0, -1, 1.5, '8']) assert.equal(cafe24BoardSchema.safeParse({ domain: 'shop.co.kr', boardNo: bad }).success, false, String(bad))
console.log('✓ the connect forms are checked')

// ====================== Part 2: against a stand-in platform ======================

/** Answers each call from `script` (in order) and keeps what was sent. */
function standIn(script) {
  const calls = []
  globalThis.__platform = async (service, url, init = {}) => {
    const step = script.shift()
    assert.ok(step, `an unexpected call was made: ${init.method ?? 'GET'} ${url}`)
    const call = { service, url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body, json: null }
    try { call.json = JSON.parse(init.body) } catch { /* a form or no body */ }
    calls.push(call)
    assert.equal(init.redirect, 'manual', 'redirects are never followed with a key')
    const [status, answer] = step
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } })
  }
  return { calls, done: () => assert.equal(script.length, 0, 'every expected call was made') }
}
/** The message of something the person has to fix. */
async function refused(run) {
  try { await run() } catch (err) { assert.ok(err instanceof BlogError, `expected a message for the person, got: ${err.stack}`); return err.message }
  assert.fail('this should have been refused')
}

const picture = { data: Buffer.from('x'), contentType: 'image/webp', filename: 'my-post.webp', alt: 'A "nice" bouquet', url: 'https://files.example.com/article-images/abc.webp' }
const post = { title: 'My post', html: '<h2>Hello</h2><p>World</p>', excerpt: 'Short & sweet', slug: 'my-post', language: 'Traditional Chinese', image: picture }

// ---------- Shopify ----------
const token = [200, { access_token: 'tok-1', scope: 'write_content,read_products', expires_in: 86399 }]
const shop = { name: 'Bloom & Co.', primaryDomain: { url: 'https://www.bloomco.hk' } }
const news = { id: 'gid://shopify/Blog/1', title: 'News', handle: 'news' }
const tips = { id: 'gid://shopify/Blog/2', title: 'Tips', handle: 'tips' }

let p = standIn([token, [200, { data: { shop, blogs: { nodes: [news] } } }]])
let found = await connectShopify('bloom.myshopify.com', 'client-id', 'client-secret')
p.done()
assert.equal(p.calls[0].url, 'https://bloom.myshopify.com/admin/oauth/access_token')
assert.equal(p.calls[0].method, 'POST')
assert.equal(p.calls[0].headers['content-type'], 'application/x-www-form-urlencoded')
assert.deepEqual(Object.fromEntries(new URLSearchParams(p.calls[0].body)), { grant_type: 'client_credentials', client_id: 'client-id', client_secret: 'client-secret' })
assert.match(p.calls[1].url, /^https:\/\/bloom\.myshopify\.com\/admin\/api\/\d{4}-\d{2}\/graphql\.json$/)
assert.equal(p.calls[1].headers['x-shopify-access-token'], 'tok-1')
assert.deepEqual(found, { ok: true, store: 'bloom.myshopify.com', shopName: 'Bloom & Co.', settings: { blogId: news.id, blogHandle: 'news', blogTitle: 'News', shopUrl: 'https://www.bloomco.hk', author: 'Bloom & Co.' } })

// Several blogs: nothing is chosen for the person.
p = standIn([token, [200, { data: { shop, blogs: { nodes: [news, tips] } } }]])
assert.deepEqual(await connectShopify('bloom.myshopify.com', 'a', 'b'), { ok: false, blogs: [news, tips] })
p = standIn([token, [200, { data: { shop, blogs: { nodes: [news, tips] } } }]])
found = await connectShopify('bloom.myshopify.com', 'a', 'b', tips.id)
assert.equal(found.ok && found.settings.blogHandle, 'tips')
p = standIn([token, [200, { data: { shop, blogs: { nodes: [news, tips] } } }]])
assert.match(await refused(() => connectShopify('bloom.myshopify.com', 'a', 'b', 'gid://shopify/Blog/9')), /choose again/)
p = standIn([token, [200, { data: { shop: { name: 'Bare', primaryDomain: null }, blogs: { nodes: [] } } }]])
assert.match(await refused(() => connectShopify('bloom.myshopify.com', 'a', 'b')), /no blog yet/)

// What can go wrong when signing in. The store is never asked anything once the token is not good enough.
p = standIn([[200, { access_token: 'tok-1', scope: 'read_products' }]])
assert.match(await refused(() => connectShopify('bloom.myshopify.com', 'a', 'b')), /write_content/)
p.done()
p = standIn([[400, 'Oauth error shop_not_permitted: Client credentials cannot be performed on this shop.']])
assert.match(await refused(() => connectShopify('bloom.myshopify.com', 'a', 'b')), /same Shopify organization/)
p = standIn([[401, { error: 'invalid_client' }]])
assert.match(await refused(() => connectShopify('bloom.myshopify.com', 'a', 'b')), /client ID and client secret/)
p = standIn([[404, '<html>Not found</html>']])
assert.match(await refused(() => connectShopify('nobody.myshopify.com', 'a', 'b')), /could not find a Shopify store at nobody\.myshopify\.com/)
p = standIn([token, [200, { errors: [{ message: 'Access denied for blogs field.', extensions: { code: 'ACCESS_DENIED' } }] }]])
assert.match(await refused(() => connectShopify('bloom.myshopify.com', 'a', 'b')), /not allowed to manage blog posts/)
console.log('✓ Shopify: connecting signs in, checks the permission and finds the blog')

const shopifyLogin = { platform: 'shopify', apiRoot: 'https://bloom.myshopify.com', username: 'client-id', password: 'client-secret', settings: { blogId: news.id, blogHandle: 'news', blogTitle: 'News', shopUrl: 'https://www.bloomco.hk', author: 'Bloom & Co.' } }
p = standIn([token, [200, { data: { articleCreate: { article: { id: 'gid://shopify/Article/5', handle: 'my-post', blog: { handle: 'news' } }, userErrors: [] } } }]])
assert.equal(await publishShopify(shopifyLogin, post), 'https://www.bloomco.hk/blogs/news/my-post')
p.done()
assert.match(p.calls[1].json.query, /articleCreate\(article: \$article\)/)
assert.deepEqual(p.calls[1].json.variables.article, {
  blogId: news.id, title: 'My post', author: { name: 'Bloom & Co.' }, body: post.html, summary: '<p>Short &amp; sweet</p>', handle: 'my-post', isPublished: true,
  image: { url: picture.url, altText: 'A "nice" bouquet' }
})

// The address is taken: Shopify makes its own, and that is the one we save.
p = standIn([
  token,
  [200, { data: { articleCreate: { article: null, userErrors: [{ code: 'TAKEN', field: ['article', 'handle'], message: 'Handle has already been taken' }] } } }],
  [200, { data: { articleCreate: { article: { id: 'gid://shopify/Article/6', handle: 'my-post-1', blog: { handle: 'news' } }, userErrors: [] } } }]
])
assert.equal(await publishShopify(shopifyLogin, { ...post, image: null, excerpt: '' }), 'https://www.bloomco.hk/blogs/news/my-post-1')
p.done()
assert.equal('handle' in p.calls[2].json.variables.article, false)
assert.equal('image' in p.calls[2].json.variables.article, false)
assert.equal('summary' in p.calls[2].json.variables.article, false)
p = standIn([token, [200, { data: { articleCreate: { article: null, userErrors: [{ field: ['article', 'title'], message: 'Title can\'t be blank' }] } } }]])
assert.match(await refused(() => publishShopify(shopifyLogin, post)), /Shopify said: Title can't be blank/)
p = standIn([])
assert.match(await refused(() => publishShopify({ ...shopifyLogin, settings: {} }, post)), /connect Shopify again/)
console.log('✓ Shopify: an article is published with its picture, and its address is saved')

// ---------- SHOPLINE ----------
const tokenInfo = [200, { staff: { _id: 's1', locale_code: 'en' }, merchant: { _id: 'm1', handle: 'bloomco', name: 'Bloom' } }]
const merchant = [200, { name: 'Bloom & Co.', handle: 'bloomco', custom_domain: 'www.bloomco.hk', brand_home_url: 'https://bloomco.shoplineapp.com', default_language_code: 'zh-hant', supported_languages: ['zh-hant', 'en'] }]

p = standIn([tokenInfo, [200, { items: [] }], merchant])
let sl = await connectShopline('sl-token')
p.done()
assert.deepEqual(p.calls.map(c => c.url), ['https://open.shopline.io/v1/token/info', 'https://open.shopline.io/v1/posts?per_page=1', 'https://open.shopline.io/v1/merchants/m1'])
assert.ok(p.calls.every(c => c.headers.authorization === 'Bearer sl-token' && c.method === 'GET'))
// SHOPLINE wants the shop's handle as the User-Agent, once we know it.
assert.deepEqual(p.calls.map(c => c.headers['user-agent']), ['PostingExpress', 'bloomco', 'bloomco'])
assert.deepEqual(sl, { shopName: 'Bloom & Co.', settings: { handle: 'bloomco', shopUrl: 'https://www.bloomco.hk', locales: ['zh-hant', 'en'], defaultLocale: 'zh-hant' } })

// A token that may not read the shop's details still connects, on the shop's SHOPLINE address.
p = standIn([tokenInfo, [200, { items: [] }], [403, { message: 'Forbidden' }]])
sl = await connectShopline('sl-token')
assert.deepEqual(sl, { shopName: 'Bloom', settings: { handle: 'bloomco', shopUrl: 'https://bloomco.shoplineapp.com', locales: [], defaultLocale: null } })
p = standIn([[401, { message: 'Unauthorized' }]])
assert.match(await refused(() => connectShopline('bad')), /turned down this access token/)
p = standIn([tokenInfo, [403, { message: 'Forbidden' }]])
assert.match(await refused(() => connectShopline('sl-token')), /not allowed to manage blog posts/)
console.log('✓ SHOPLINE: connecting checks the token and reads the shop\'s languages')

const shoplineLogin = { platform: 'shopline', apiRoot: 'https://www.bloomco.hk', username: '', password: 'sl-token', settings: { handle: 'bloomco', shopUrl: 'https://www.bloomco.hk', locales: ['zh-hant', 'en'], defaultLocale: 'en' } }
p = standIn([[201, { id: 'post-1', link: { url_link: 'my-post' } }]])
assert.equal(await publishShopline(shoplineLogin, post), 'https://www.bloomco.hk/blog/posts/my-post')
p.done()
assert.equal(p.calls[0].url, 'https://open.shopline.io/v1/posts')
assert.equal(p.calls[0].method, 'POST')
assert.equal(p.calls[0].headers['user-agent'], 'bloomco')
assert.deepEqual(p.calls[0].json, {
  post: {
    status: 'publish',
    title_translations: { 'zh-hant': 'My post' },
    // No cover picture field exists, so the picture leads the article.
    content_translations: { 'zh-hant': '<p><img src="https://files.example.com/article-images/abc.webp" alt="A &quot;nice&quot; bouquet"></p><h2>Hello</h2><p>World</p>' },
    link: { url_link: 'my-post' },
    seo_metadatas: [{ key: 'seo_title', value_translations: { 'zh-hant': 'My post' } }, { key: 'seo_meta_description', value_translations: { 'zh-hant': 'Short & sweet' } }]
  }
})

// The address is taken: SHOPLINE makes its own.
p = standIn([[422, { message: 'url link already taken' }], [201, { id: 'post-2', link: { url_link: '我的文章' } }]])
assert.equal(await publishShopline(shoplineLogin, { ...post, image: null, language: 'English' }), `https://www.bloomco.hk/blog/posts/${encodeURIComponent('我的文章')}`)
p.done()
assert.equal('link' in p.calls[1].json.post, false)
assert.deepEqual(p.calls[1].json.post.content_translations, { en: post.html })
p = standIn([[422, { message: 'plan quantity exceeded' }], [422, { message: 'plan quantity exceeded' }]])
assert.match(await refused(() => publishShopline(shoplineLogin, post)), /SHOPLINE said: plan quantity exceeded/)
p = standIn([[503, {}]])
assert.match(await refused(() => publishShopline(shoplineLogin, { ...post, slug: '' })), /not answering/)
p = standIn([[201, { id: 'post-3', link: null }]])
assert.equal(await publishShopline(shoplineLogin, post), 'https://www.bloomco.hk/blog/posts')
console.log('✓ SHOPLINE: an article is published under the right language, and its address is saved')

// ---------- Wix ----------
const key = 'IST.wix-key'
const member = '11111111-2222-3333-4444-555555555555'

p = standIn([[200, { draftPosts: [{ id: 'd0', memberId: member }] }], [200, { member: { id: member, profile: { nickname: 'Bloom Team' } } }]])
let wix = await connectWix(key, siteId)
p.done()
assert.deepEqual(p.calls.map(c => c.url), ['https://www.wixapis.com/blog/v3/draft-posts?paging.limit=1', `https://www.wixapis.com/members/v1/members/${member}?fieldsets=PUBLIC`])
assert.ok(p.calls.every(c => c.headers.authorization === key && c.headers['wix-site-id'] === siteId))
assert.deepEqual(wix, { authorName: 'Bloom Team', settings: { memberId: member } })
// The owner's only post is already published: Wix no longer lists it as a draft, so the published posts are asked.
p = standIn([[200, { draftPosts: [] }], [200, { posts: [{ id: 'p0', memberId: member }] }], [200, { member: { id: member, profile: { nickname: 'Bloom Team' } } }]])
assert.deepEqual(await connectWix(key, siteId), { authorName: 'Bloom Team', settings: { memberId: member } })
p.done()
assert.deepEqual(p.calls.map(c => c.url), [
  'https://www.wixapis.com/blog/v3/draft-posts?paging.limit=1',
  'https://www.wixapis.com/blog/v3/posts?paging.limit=1&sort=PUBLISHED_DATE_DESC',
  `https://www.wixapis.com/members/v1/members/${member}?fieldsets=PUBLIC`
])
assert.ok(p.calls.every(c => c.method === 'GET' && c.headers.authorization === key && c.headers['wix-site-id'] === siteId))
// An empty blog, a key that may not read the published posts, and one that may not read members, all still connect.
p = standIn([[200, { draftPosts: [] }], [200, { posts: [] }]])
assert.deepEqual(await connectWix(key, siteId), { authorName: null, settings: { memberId: null } })
p.done()
p = standIn([[200, { draftPosts: [] }], [403, { message: 'no' }]])
assert.deepEqual(await connectWix(key, siteId), { authorName: null, settings: { memberId: null } })
p.done()
p = standIn([[200, { draftPosts: [{ memberId: member }] }], [403, { message: 'no' }]])
assert.deepEqual(await connectWix(key, siteId), { authorName: null, settings: { memberId: member } })
p = standIn([[428, { message: 'Blog app is not installed', details: { applicationError: { code: 'BLOG_NOT_INSTALLED' } } }]])
assert.match(await refused(() => connectWix(key, siteId)), /has no blog yet/)
p = standIn([[401, {}]])
assert.match(await refused(() => connectWix('bad', siteId)), /turned down this API key/)
p = standIn([[403, { message: 'Permission denied' }]])
assert.match(await refused(() => connectWix(key, siteId)), /permission for your site's blog and media/)
console.log('✓ Wix: connecting checks the key and finds the author')

const wixLogin = { platform: 'wix', apiRoot: 'https://bloomco.hk', username: siteId, password: key, settings: { memberId: member } }
const node = text => ({ type: 'PARAGRAPH', id: '', nodes: [{ type: 'TEXT', textData: { text } }] })
p = standIn([
  [200, { document: { nodes: [node('Hello'), node('World')], metadata: { version: 1 } } }],
  [200, { file: { id: 'abc_def~mv2.webp', operationStatus: 'PENDING' } }],
  [200, { draftPost: { id: 'd1', seoSlug: 'my-post', status: 'UNPUBLISHED', url: { base: 'https://www.bloomco.hk', path: '/post/my-post' } } }]
])
assert.equal(await publishWix(wixLogin, post), 'https://www.bloomco.hk/post/my-post')
p.done()
assert.equal(p.calls[0].url, 'https://www.wixapis.com/ricos/v1/ricos-document/convert/to-ricos')
assert.equal(p.calls[0].json.html, post.html)
assert.ok(p.calls[0].json.options.plugins.includes('HEADING') && p.calls[0].json.options.plugins.includes('LINK'))
assert.equal(p.calls[1].url, 'https://www.wixapis.com/site-media/v1/files/import')
assert.deepEqual(p.calls[1].json, { url: picture.url, mediaType: 'IMAGE', displayName: 'my-post.webp', mimeType: 'image/webp' })
assert.equal(p.calls[2].url, 'https://www.wixapis.com/blog/v3/draft-posts')
assert.deepEqual(p.calls[2].json, {
  draftPost: {
    title: 'My post', memberId: member, excerpt: 'Short & sweet', seoSlug: 'my-post',
    richContent: { nodes: [node('Hello'), node('World')], metadata: { version: 1 } },
    media: { wixMedia: { image: { id: 'abc_def~mv2.webp' } }, displayed: true, custom: true, altText: 'A "nice" bouquet' }
  },
  publish: true, fieldsets: ['URL']
})

// A long article is converted in pieces, in order, and joined. No picture: nothing is imported.
const block = `<p>${'字'.repeat(9_990)}</p>`
const long = block.repeat(7)
p = standIn([
  [200, { document: { nodes: [node('1'), node('2')], metadata: { version: 1 } } }],
  [200, { document: { nodes: [node('3')], metadata: { version: 1 } } }],
  [200, { document: { nodes: [node('4')], metadata: { version: 1 } } }],
  [200, { document: { nodes: [node('5')], metadata: { version: 1 } } }],
  [200, { draftPost: { id: 'd2', seoSlug: 'my-post' } }]
])
// Wix did not send the address: its usual /post/ page on the connected website.
assert.equal(await publishWix(wixLogin, { ...post, html: long, image: null }), 'https://bloomco.hk/post/my-post')
p.done()
// Seven blocks of about 10,000 characters: two fit in a piece, so four pieces.
const sent = p.calls.slice(0, 4).map(c => c.json.html)
assert.equal(sent.join(''), long)
assert.deepEqual(sent.map(h => h.length), [19_994, 19_994, 19_994, 9_997])
assert.ok(p.calls.slice(0, 4).every(c => c.url.endsWith('/convert/to-ricos')))
assert.deepEqual(p.calls[4].json.draftPost.richContent.nodes.map(n => n.nodes[0].textData.text), ['1', '2', '3', '4', '5'])
assert.equal('media' in p.calls[4].json.draftPost, false)

// One block that is too long on its own is refused before anything is sent.
p = standIn([])
assert.match(await refused(() => publishWix(wixLogin, { ...post, html: `<p>${'x'.repeat(31_000)}</p>` })), /too long for Wix/)
// No author was saved (the blog was empty when it was connected): it is looked up again, then Wix's refusal is explained.
p = standIn([
  [200, { draftPosts: [] }],
  [200, { posts: [] }],
  [200, { document: { nodes: [node('Hello')] } }],
  [400, { message: 'Missing post owner information: UserId not available' }]
])
assert.match(await refused(() => publishWix({ ...wixLogin, settings: { memberId: null } }, { ...post, image: null })), /Write one post in your Wix blog yourself/)
p.done()
assert.equal('memberId' in p.calls[3].json.draftPost, false)
// The blog was empty when it was connected and the owner has published a post since: its author is used.
p = standIn([
  [200, { draftPosts: [] }],
  [200, { posts: [{ id: 'p0', memberId: member }] }],
  [200, { document: { nodes: [node('Hello')] } }],
  [200, { draftPost: { id: 'd3', seoSlug: 'my-post', url: { base: 'https://www.bloomco.hk', path: '/post/my-post' } } }]
])
assert.equal(await publishWix({ ...wixLogin, settings: { memberId: null } }, { ...post, image: null }), 'https://www.bloomco.hk/post/my-post')
p.done()
assert.equal(p.calls[3].json.draftPost.memberId, member)
p = standIn([[200, { document: { nodes: [node('Hello')] } }], [400, { message: 'Site quota has been exceeded.', details: { applicationError: { code: 'SITE_QUOTA_EXCEEDED' } } }]])
assert.match(await refused(() => publishWix(wixLogin, post)), /could not add the picture to your Wix site\. Wix said: Site quota/)
console.log('✓ Wix: an article is converted, given its cover and published, and its address is saved')

// ---------- Cafe24 ----------
const cafe24App = { clientId: 'app-id', clientSecret: 'app-secret' }
const callback = 'https://www.postingexpress.ai/api/connections/cafe24/callback'
const approve = new URL(cafe24ApproveUrl('bloomco', cafe24App, callback, 'state-1'))
assert.equal(approve.origin + approve.pathname, 'https://bloomco.cafe24api.com/api/v2/oauth/authorize')
assert.deepEqual(Object.fromEntries(approve.searchParams), {
  response_type: 'code', client_id: 'app-id', state: 'state-1', redirect_uri: callback, scope: 'mall.read_store,mall.read_community,mall.write_community'
})
assert.ok(!approve.href.includes('app-secret'), 'our app\'s secret never goes through the browser')

// The code is swapped for the shop's two keys, signed with our app's ID and secret.
const pair = n => [200, { access_token: `access-${n}`, expires_at: '2026-12-23T14:00:00.000', refresh_token: `refresh-${n}`, refresh_token_expires_at: '2027-01-06T12:00:00.000', client_id: 'app-id', mall_id: 'bloomco', user_id: 'bloomco', scopes: ['mall.read_store'], issued_at: '2026-12-23T12:00:00.000', shop_no: '1' }]
let before = Date.now()
p = standIn([pair(1)])
let cafeKeys = await cafe24FirstKeys('bloomco', cafe24App, 'code-1', callback)
p.done()
assert.equal(p.calls[0].url, 'https://bloomco.cafe24api.com/api/v2/oauth/token')
assert.equal(p.calls[0].method, 'POST')
assert.equal(p.calls[0].headers.authorization, `Basic ${Buffer.from('app-id:app-secret').toString('base64')}`)
assert.equal(p.calls[0].headers['content-type'], 'application/x-www-form-urlencoded')
assert.deepEqual(Object.fromEntries(new URLSearchParams(p.calls[0].body)), { grant_type: 'authorization_code', code: 'code-1', redirect_uri: callback })
assert.deepEqual({ access: cafeKeys.access, refresh: cafeKeys.refresh, shopNo: cafeKeys.shopNo }, { access: 'access-1', refresh: 'refresh-1', shopNo: 1 })
// How long the keys last is counted on our own clock, from before the call: 2 hours and 14 days.
const within = (iso, ms) => Date.parse(iso) >= before + ms && Date.parse(iso) <= Date.now() + ms
assert.ok(within(cafeKeys.accessExpires, 2 * 3_600_000), cafeKeys.accessExpires)
assert.ok(within(cafeKeys.refreshExpires, 14 * 86_400_000), cafeKeys.refreshExpires)

// Renewing sends the refresh key, and what comes back replaces both keys.
p = standIn([pair(2)])
const renewed = await cafe24NextKeys('bloomco', cafe24App, 'refresh-1')
p.done()
assert.deepEqual(Object.fromEntries(new URLSearchParams(p.calls[0].body)), { grant_type: 'refresh_token', refresh_token: 'refresh-1' })
assert.deepEqual(Object.keys(renewed).sort(), ['access', 'accessExpires', 'refresh', 'refreshExpires'])
assert.deepEqual([renewed.access, renewed.refresh], ['access-2', 'refresh-2'])
// A refresh key that is spent or too old: only the owner approving again helps, and we say so.
p = standIn([[400, { error: 'invalid_grant', error_description: 'Invalid refresh_token' }]])
const lapsed = await cafe24NextKeys('bloomco', cafe24App, 'refresh-1').catch(err => err)
assert.ok(lapsed instanceof Cafe24Lapsed && lapsed instanceof BlogError)
assert.match(lapsed.message, /Connect Cafe24 again/)
// Anything else says nothing about the shop's keys (our own secret is wrong, Cafe24 is down, too many requests):
// it is not a message for the person, and the connection is not given up.
for (const answer of [[401, { error: 'invalid_client' }], [429, { error: 'too_many_requests' }], [503, '<html>down</html>'], [200, { access_token: 'only-half' }], [400, { error: 'invalid_request' }]]) {
  p = standIn([answer])
  const err = await cafe24NextKeys('bloomco', cafe24App, 'refresh-1').catch(e => e)
  assert.ok(err instanceof Error && !(err instanceof BlogError), JSON.stringify(answer))
}
// Keys for another shop than the one asked are never kept.
p = standIn([[200, { ...pair(3)[1], mall_id: 'someoneelse' }]])
assert.ok(!((await cafe24FirstKeys('bloomco', cafe24App, 'code', callback).catch(e => e)) instanceof BlogError))

// When saved keys are used as they are, renewed, or given up.
const now = Date.parse('2026-12-23T12:00:00Z')
const at = (accessMinutes, refreshDays) => ({ access: 'a', accessExpires: new Date(now + accessMinutes * 60_000).toISOString(), refresh: 'r', refreshExpires: new Date(now + refreshDays * 86_400_000).toISOString() })
assert.equal(cafe24KeysDue(at(120, 14), now), 'use')
assert.equal(cafe24KeysDue(at(6, 14), now), 'use')
assert.equal(cafe24KeysDue(at(4, 14), now), 'renew')
assert.equal(cafe24KeysDue(at(-30, 3), now), 'renew')
assert.equal(cafe24KeysDue(at(-30, 0), now), 'lapsed')
assert.equal(cafe24KeysDue(at(60, -1), now), 'lapsed')
assert.equal(cafe24KeysDue(null, now), 'lapsed')
assert.equal(cafe24KeysDue({ access: 'a', accessExpires: 'x', refresh: 'r', refreshExpires: 'y' }, now), 'lapsed')
assert.equal(cafe24KeysDue({ ...at(60, 10), accessExpires: 'x' }, now), 'renew')
// The daily job also renews a refresh key that is over a week old, and leaves a newer one alone.
assert.equal(cafe24KeysDue(at(60, 6.9), now, true), 'renew')
assert.equal(cafe24KeysDue(at(60, 7.1), now, true), 'use')
assert.equal(cafe24KeysDue(at(60, 6.9), now), 'use')
console.log('✓ Cafe24: the keys are swapped, renewed in time, and given up only when Cafe24 says so')

// The shop's name and address, and the boards an article can go in.
p = standIn([[200, { store: { shop_no: 1, shop_name: 'Bloom & Co.', mall_id: 'bloomco', base_domain: 'bloomco.cafe24.com', primary_domain: 'www.bloomco.co.kr' } }]])
assert.deepEqual(await cafe24Shop('bloomco', 'access-1', 1), { shopName: 'Bloom & Co.', shopUrl: 'https://www.bloomco.co.kr' })
p.done()
assert.equal(p.calls[0].url, 'https://bloomco.cafe24api.com/api/v2/admin/store?shop_no=1')
assert.equal(p.calls[0].method, 'GET')
assert.equal(p.calls[0].headers.authorization, 'Bearer access-1')
assert.match(p.calls[0].headers['x-cafe24-api-version'], /^\d{4}-\d{2}-\d{2}$/)
// No domain of its own: the shop's Cafe24 address. Nothing useful at all: the address made from the shop ID.
p = standIn([[200, { store: { shop_name: 'Bloom', base_domain: 'bloomco.cafe24.com', primary_domain: '' } }]])
assert.deepEqual(await cafe24Shop('bloomco', 'access-1', 1), { shopName: 'Bloom', shopUrl: 'https://bloomco.cafe24.com' })
p = standIn([[200, { store: { shop_name: ' ', primary_domain: 'javascript:alert(1)' } }]])
assert.deepEqual(await cafe24Shop('bloomco', 'access-1', 1), { shopName: 'bloomco', shopUrl: 'https://bloomco.cafe24.com' })
p = standIn([[403, { error: { code: 403, message: 'insufficient_scope' } }]])
assert.match(await refused(() => cafe24Shop('bloomco', 'access-1', 1)), /approve everything it asks for/)

const row = (board_no, board_type, board_name, more = {}) => ({ shop_no: 1, board_no, board_type, board_name, use_board: 'T', use_display: 'T', secret_only: 'F', ...more })
p = standIn([[200, { boards: [
  row(1, 1, '공지사항'), row(8, 2, ' News '), row(5, 3, ''),
  // Not for articles: product reviews, private questions, one-line notes, and boards that are off, hidden or private.
  row(4, 5, '상품 사용후기'), row(9, 7, '1:1 맞춤상담'), row(1002, 11, '한줄메모'),
  row(20, 2, 'Off', { use_board: 'F' }), row(21, 2, 'Hidden', { use_display: 'F' }), row(22, 2, 'Private', { secret_only: 'T' }), { board_name: 'No number' }
] }]])
assert.deepEqual(await cafe24Boards('bloomco', 'access-1', 2), [{ no: 1, name: '공지사항' }, { no: 8, name: 'News' }, { no: 5, name: '#5' }])
assert.equal(p.calls[0].url, 'https://bloomco.cafe24api.com/api/v2/admin/boards?shop_no=2')
p = standIn([[200, {}]])
assert.deepEqual(await cafe24Boards('bloomco', 'access-1', 1), [])
p = standIn([[401, { error: { code: 401, message: 'Invalid access_token' } }]])
assert.match(await refused(() => cafe24Boards('bloomco', 'access-1', 1)), /turned down our connection/)
console.log('✓ Cafe24: the shop\'s address and the boards an article can go in are read')

const cafe24Login = { platform: 'cafe24', apiRoot: 'https://bloomco.cafe24api.com', username: 'bloomco', password: 'access-1', settings: { shopUrl: 'https://www.bloomco.co.kr', shopName: 'Bloom & Co.', shopNo: 1, boardNo: 8, boardName: 'News' } }
p = standIn([[201, { articles: [{ shop_no: 1, board_no: 8, article_no: 31, title: 'My post' }] }]])
assert.equal(await publishCafe24(cafe24Login, post), 'https://www.bloomco.co.kr/article/News/8/31/')
p.done()
assert.equal(p.calls[0].url, 'https://bloomco.cafe24api.com/api/v2/admin/boards/8/articles')
assert.equal(p.calls[0].method, 'POST')
assert.equal(p.calls[0].headers.authorization, 'Bearer access-1')
assert.equal(p.calls[0].headers['content-type'], 'application/json')
assert.deepEqual(p.calls[0].json, {
  shop_no: 1,
  requests: [{
    member_id: 'bloomco', writer: 'Bloom & Co.', title: 'My post',
    // A board post has no cover picture field, so the picture leads the article.
    content: '<p><img src="https://files.example.com/article-images/abc.webp" alt="A &quot;nice&quot; bouquet"></p><h2>Hello</h2><p>World</p>',
    client_ip: '127.0.0.1'
  }]
})
// Cafe24's limits: 256 characters for a title, 100 for the writer. No picture: the article as it is.
p = standIn([[201, { article: { article_no: '32' } }]])
assert.equal(await publishCafe24({ ...cafe24Login, settings: { ...cafe24Login.settings, shopName: 'B'.repeat(150), shopNo: 2 } }, { ...post, title: '가'.repeat(300), image: null }), 'https://www.bloomco.co.kr/article/News/8/32/')
assert.equal(p.calls[0].json.shop_no, 2)
assert.deepEqual([p.calls[0].json.requests[0].title.length, p.calls[0].json.requests[0].writer.length, p.calls[0].json.requests[0].content], [256, 100, post.html])
// Cafe24 did not send the post's number: the board's page is where it can be found.
p = standIn([[201, {}]])
assert.equal(await publishCafe24(cafe24Login, post), 'https://www.bloomco.co.kr/board/News/8/')
// No board chosen yet: nothing is sent.
p = standIn([])
assert.match(await refused(() => publishCafe24({ ...cafe24Login, settings: { shopUrl: 'https://www.bloomco.co.kr', shopNo: 1 } }, post)), /Choose the Cafe24 board/)
p = standIn([[404, { error: { code: 404, message: 'No API found' } }]])
assert.match(await refused(() => publishCafe24(cafe24Login, post)), /could not find the board/)
p = standIn([[401, { error: { code: 401, message: 'Invalid access_token' } }]])
assert.match(await refused(() => publishCafe24(cafe24Login, post)), /Connect Cafe24 again/)
p = standIn([[429, { error: { code: 429, message: 'Too Many Requests' } }]])
assert.match(await refused(() => publishCafe24(cafe24Login, post)), /busy right now/)
p = standIn([[503, '']])
assert.match(await refused(() => publishCafe24(cafe24Login, post)), /not answering/)
p = standIn([[422, { error: { code: 422, message: 'Invalid <b>client_ip</b> parameter.' } }]])
assert.equal(await refused(() => publishCafe24(cafe24Login, post)), 'We could not publish the post. Cafe24 said: Invalid client_ip parameter.')

// A board that lists its posts as pictures (a gallery board, kind 6) shows the first file attached to each post and
// a blank square without one, so there the picture is attached. Such a board takes jpg, gif and png.
// Cafe24 shows the attached picture at the top of the post too (seen on the test shop: with the picture inside the
// article as well, it showed twice), so the article goes without it.
const jpg = { ...post, image: { ...picture, contentType: 'image/jpeg', filename: 'my-post.jpg', url: 'https://files.example.com/article-images/abc.jpg' } }
const inArticle = /^<p><img src="https:\/\/files\.example\.com\/article-images\/abc\.jpg"/
p = standIn([[200, { board: { board_no: 8, board_type: 6, image_display: 'T' } }], [201, { articles: [{ article_no: 40 }] }]])
assert.equal(await publishCafe24(cafe24Login, jpg), 'https://www.bloomco.co.kr/article/News/8/40/')
p.done()
assert.deepEqual([p.calls[0].method, p.calls[0].url], ['GET', 'https://bloomco.cafe24api.com/api/v2/admin/boards/8?shop_no=1'])
assert.deepEqual(p.calls[1].json.requests[0].attach_file_urls, [{ name: 'my-post.jpg', url: 'https://files.example.com/article-images/abc.jpg' }])
assert.equal(p.calls[1].json.requests[0].content, post.html, 'the picture is not in the article a second time')
// The board is set not to show attached pictures in a post: the list still gets it, and the article keeps its own.
p = standIn([[200, { board: { board_no: 8, board_type: 6, image_display: 'F' } }], [201, { articles: [{ article_no: 45 }] }]])
await publishCafe24(cafe24Login, jpg)
assert.equal(p.calls[1].json.requests[0].attach_file_urls.length, 1)
assert.match(p.calls[1].json.requests[0].content, inArticle)
// An ordinary board: nothing is attached (the file would show as a download under the article).
p = standIn([[200, { board: { board_no: 8, board_type: 2 } }], [201, { articles: [{ article_no: 41 }] }]])
await publishCafe24(cafe24Login, jpg)
p.done()
assert.equal('attach_file_urls' in p.calls[1].json.requests[0], false)
assert.match(p.calls[1].json.requests[0].content, inArticle, 'the picture leads the article')
// Cafe24 does not say what kind of board it is: the article is published as on any board.
p = standIn([[500, ''], [201, { articles: [{ article_no: 42 }] }]])
assert.equal(await publishCafe24(cafe24Login, jpg), 'https://www.bloomco.co.kr/article/News/8/42/')
assert.equal('attach_file_urls' in p.calls[1].json.requests[0], false)
// A kind of picture a gallery board does not take (the webp of the cases above): the board is not even asked.
p = standIn([[201, { articles: [{ article_no: 43 }] }]])
await publishCafe24(cafe24Login, post)
p.done()
// Cafe24 refuses the post because of the file: it is published without it rather than not at all.
p = standIn([[200, { board: { board_type: 6 } }], [422, { error: { code: 422, message: 'Invalid attach_file_urls parameter.' } }], [201, { articles: [{ article_no: 44 }] }]])
assert.equal(await publishCafe24(cafe24Login, jpg), 'https://www.bloomco.co.kr/article/News/8/44/')
p.done()
assert.deepEqual(['attach_file_urls' in p.calls[1].json.requests[0], 'attach_file_urls' in p.calls[2].json.requests[0]], [true, false])
assert.match(p.calls[2].json.requests[0].content, inArticle, 'without the file, the picture is back inside the article')
console.log('✓ Cafe24: an article is published in the chosen board, and its address is saved')
console.log('✓ Cafe24: on a board that lists posts as pictures, the picture is attached for the list')

// The address Cafe24 opens our app with is signed with our app's secret, over everything but the signature itself.
{
  const { createHmac } = await import('node:crypto')
  const query = 'is_multi_shop=F&lang=ko_KR&mall_id=bloomco&shop_no=1&timestamp=1766491200&user_id=bloomco&user_name=%EA%B9%80%EB%B8%94%EB%A3%B8&user_type=P'
  const hmac = encodeURIComponent(createHmac('sha256', 'app-secret').update(query).digest('base64'))
  assert.equal(cafe24Signed(`${query}&hmac=${hmac}`, cafe24App), true)
  assert.equal(cafe24Signed(`?${query}&hmac=${hmac}`, cafe24App), true)
  // Anything changed, another secret, or no signature at all.
  assert.equal(cafe24Signed(`${query.replace('bloomco', 'someoneelse')}&hmac=${hmac}`, cafe24App), false)
  assert.equal(cafe24Signed(`${query}&extra=1&hmac=${hmac}`, cafe24App), false)
  assert.equal(cafe24Signed(`${query}&hmac=${hmac}`, { clientId: 'app-id', clientSecret: 'other' }), false)
  assert.equal(cafe24Signed(`${query}&hmac=${hmac}`, { clientId: 'app-id', clientSecret: '' }), false)
  assert.equal(cafe24Signed(query, cafe24App), false)
  assert.equal(cafe24Signed(`${query}&hmac=`, cafe24App), false)
  assert.equal(cafe24Signed(`${query}&hmac=%E0%A4%A`, cafe24App), false)
  assert.equal(cafe24Signed('', cafe24App), false)
}
console.log('✓ Cafe24: only an address signed by Cafe24 fills in the shop\'s ID')

// ---------- WordPress: where the posts are listed ----------
// WordPress is called with publicFetch (not the logged one), which here is the ordinary fetch, so the stand-in takes its place.
const realFetch = globalThis.fetch
globalThis.fetch = (url, init) => globalThis.__platform('wordpress', url, init)
try {
  const wpLogin = { apiRoot: 'https://www.bloomco.hk/wp-json', username: 'bloom', password: 'abcd efgh' }
  const latest = [200, [{ link: 'https://www.bloomco.hk/my-first-post/' }, { link: 'https://www.bloomco.hk/second/' }]]

  // The home page lists the posts: nothing else needs asking.
  p = standIn([[200, { show_on_front: 'posts', page_for_posts: 0 }]])
  assert.deepEqual(await wordpressBlogPage(wpLogin), { homeIsBlog: true, blogUrl: null, noBlogPage: false, postUrls: [] })
  p.done()
  assert.equal(p.calls[0].url, 'https://www.bloomco.hk/wp-json/wp/v2/settings')
  assert.equal(p.calls[0].headers.authorization, `Basic ${Buffer.from('bloom:abcd efgh').toString('base64')}`)

  // A fixed home page with a posts page chosen.
  p = standIn([[200, { show_on_front: 'page', page_on_front: 2, page_for_posts: 7 }], [200, { link: 'https://www.bloomco.hk/journal/' }], latest])
  assert.deepEqual(await wordpressBlogPage(wpLogin), {
    homeIsBlog: false, blogUrl: 'https://www.bloomco.hk/journal/', noBlogPage: false, postUrls: ['https://www.bloomco.hk/my-first-post/', 'https://www.bloomco.hk/second/']
  })
  p.done()
  assert.deepEqual(p.calls.map(c => c.url), [
    'https://www.bloomco.hk/wp-json/wp/v2/settings', 'https://www.bloomco.hk/wp-json/wp/v2/pages/7?_fields=link', 'https://www.bloomco.hk/wp-json/wp/v2/posts?per_page=5&_fields=link'
  ])
  assert.ok(p.calls.every(c => c.method === 'GET'), 'only ever reads')

  // The blog is the customer's own server: an address that is not a web address is never kept, since it becomes a link.
  p = standIn([[200, { show_on_front: 'page', page_for_posts: 7 }], [200, { link: 'javascript:alert(document.cookie)' }], [200, [{ link: 'javascript:alert(1)' }, { link: 'https://www.bloomco.hk/second/' }]]])
  assert.deepEqual(await wordpressBlogPage(wpLogin), { homeIsBlog: false, blogUrl: null, noBlogPage: false, postUrls: ['https://www.bloomco.hk/second/'] })
  p.done()

  // A fixed home page and no posts page chosen.
  p = standIn([[200, { show_on_front: 'page', page_on_front: 2, page_for_posts: 0 }], latest])
  assert.deepEqual(await wordpressBlogPage(wpLogin), { homeIsBlog: false, blogUrl: null, noBlogPage: true, postUrls: ['https://www.bloomco.hk/my-first-post/', 'https://www.bloomco.hk/second/'] })
  p.done()
  // The posts page was chosen but cannot be read: unknown, not "there is none".
  p = standIn([[200, { show_on_front: 'page', page_for_posts: 7 }], [404, { code: 'rest_post_invalid_id' }], [200, []]])
  assert.deepEqual(await wordpressBlogPage(wpLogin), { homeIsBlog: false, blogUrl: null, noBlogPage: false, postUrls: [] })

  // Only an Administrator may read the settings. An Author or Editor still gets the latest posts.
  p = standIn([[403, { code: 'rest_forbidden' }], latest])
  assert.deepEqual(await wordpressBlogPage(wpLogin), { homeIsBlog: null, blogUrl: null, noBlogPage: false, postUrls: ['https://www.bloomco.hk/my-first-post/', 'https://www.bloomco.hk/second/'] })
  p.done()
  // A site without pretty links, and one that answers nothing useful: never an error.
  p = standIn([[401, {}], [500, 'oops']])
  assert.deepEqual(await wordpressBlogPage({ ...wpLogin, apiRoot: 'https://www.bloomco.hk/?rest_route=' }), { homeIsBlog: null, blogUrl: null, noBlogPage: false, postUrls: [] })
  assert.equal(p.calls[1].url, 'https://www.bloomco.hk/?rest_route=/wp/v2/posts&per_page=5&_fields=link')
  p = standIn([[301, ''], [301, '']])
  assert.deepEqual(await wordpressBlogPage(wpLogin), { homeIsBlog: null, blogUrl: null, noBlogPage: false, postUrls: [] })
} finally {
  globalThis.fetch = realFetch
}
console.log('✓ WordPress: the site is asked where its posts are listed, and a refusal is "unknown"')

console.log('\nAll blog publishing checks passed.')
