// Locks the "Show me how on Google" search: it must name the website's platform, even when the homepage was blocked.
// Run: node scripts/test-fix-search.mjs   (npm run test:fixes)
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'fixes-')), 'bundle.mjs')
await build({
  stdin: { contents: "export * from './app/utils/fixes.ts'; export * from './server/services/scan/platform.ts'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const { howToSearchUrl, detectPlatform, platformFromHostnames } = await import(pathToFileURL(out).href)

const query = (url) => new URL(url).searchParams.get('q')
const noHeaders = { get: () => null }

// The exact search from the real report: the title becomes the question, with the platform on the end.
assert.equal(query(howToSearchUrl('Find out why the homepage returns 403 (refused)', '91APP')), 'how to find out why the homepage returns 403 (refused) on 91APP')
assert.equal(query(howToSearchUrl('Give each page one main heading.', 'Shopify')), 'how to give each page one main heading on Shopify')
assert.equal(query(howToSearchUrl('Add robots.txt and an XML sitemap')), 'how to add robots.txt and an XML sitemap', 'no platform, no "on ..."')
assert.ok(howToSearchUrl('Add schema', '91APP').startsWith('https://www.google.com/search?q='))

// Reading the homepage's code.
assert.equal(detectPlatform('<script src="https://cdn.91app.com/x.js"></script>', noHeaders), '91APP')
assert.equal(detectPlatform('<link href="https://cdn.shopify.com/s/a.css">', noHeaders), 'Shopify')
assert.equal(detectPlatform('<html>Forbidden</html>', noHeaders), null, 'a block page tells us nothing')
// Cafe24 (Korea): its own files and its CAFE24 object, as found on real shops (chuu.co.kr, gabissium.cafe24.com).
assert.equal(detectPlatform('<img src="//img.echosting.cafe24.com/design/skin/admin/ko_KR/btn_prd_zoom.gif">', noHeaders), 'Cafe24')
assert.equal(detectPlatform('<img src="https://cafe24img.poxo.com/myshop/web/product/medium/a.jpg">', noHeaders), 'Cafe24')
assert.equal(detectPlatform('<script>window.CAFE24 = window.CAFE24 || {};CAFE24.ROUTE = {};</script>', noHeaders), 'Cafe24')
assert.equal(detectPlatform('<script>CAFE24.GLOBAL_INFO = (function() {})();</script>', noHeaders), 'Cafe24')
assert.equal(detectPlatform('<p>We moved our shop from Cafe24 to our own website.</p>', noHeaders), null, 'the name in a sentence is not a match')
// Imweb (Korea): the styles and scripts every Imweb page loads, as found on real shops (nelna.shop, gyulmedal.com).
assert.equal(detectPlatform('<link rel="stylesheet" href="https://vendor-cdn.imweb.me/minify_css/vendor_blue_10.css?1700000000">', noHeaders), 'Imweb')
assert.equal(detectPlatform('<script src="//vendor-cdn.imweb.me/js/jquery.js?1700000000"></script>', noHeaders), 'Imweb')
assert.equal(detectPlatform('<img src="https://cdn.imweb.me/thumbnail/20210202/db7437b96a008.png">', noHeaders), null, 'a picture kept on Imweb does not make the website an Imweb one')
assert.equal(detectPlatform('<a href="https://imweb.me">Made with Imweb</a>', noHeaders), null, 'a link to Imweb is not a match')
// Godomall (NHN Commerce, Korea): front skin scripts, godomall-sdk.js, NHN Commerce CDN and GodomallSDKConfig.
assert.equal(detectPlatform('<script src="/data/skin/front/moment/js/gd_common.js?ts=1732170182"></script>', noHeaders), 'Godomall')
assert.equal(detectPlatform('<script src="https://shop.co.kr/js/godomall-sdk.js"></script>', noHeaders), 'Godomall')
assert.equal(detectPlatform('<link rel="stylesheet" href="https://godomall.cdn-nhncommerce.com/data/skin/front/a/css/common.css">', noHeaders), 'Godomall')
assert.equal(detectPlatform('<script>var GodomallSDKConfig = { mallDomain: "myshop.godomall.com" };</script>', noHeaders), 'Godomall')
assert.equal(detectPlatform('<p>We moved our shop from Godomall to our own website.</p>', noHeaders), null, 'the name in a sentence is not a match')
assert.equal(detectPlatform('<a href="https://www.godomall.com">Godomall</a>', noHeaders), null, 'a link to Godomall is not a match')

// MakeShop is two companies that share a name. Japan: as found on tripledouble-basket.net, and on an older "Basic mode"
// shop (toreking.shop32.makeshop.jp). Korea: as found on beplain.co.kr and makeheal.com.
assert.equal(detectPlatform('<link rel="stylesheet" href="/js/jqueryplugin/makeshop_bxslider/4.2.14/jquery.bxslider.min.css">', noHeaders), 'MakeShop Japan')
assert.equal(detectPlatform('<link rel="stylesheet" href="/design/toreking/m_sys_common.css?1643258145">', noHeaders), 'MakeShop Japan')
assert.equal(detectPlatform('<link rel="stylesheet" href="/shopimages/beplain01/template/work/46569/common.css?t=1">', noHeaders), 'MakeShop Korea')
assert.equal(detectPlatform('<script src="/js/neodesign/rightbanner.js"></script>', noHeaders), 'MakeShop Korea')
assert.equal(detectPlatform('<link rel="stylesheet" href="//skin.makeshop.co.kr/skin/miracle/swiper.css">', noHeaders), 'MakeShop Korea')
assert.equal(detectPlatform('<img src="https://gigaplus.makeshop.jp/shop/a.jpg"><a href="https://www.makeshop.co.kr">MakeShop</a>', noHeaders), null, 'a picture or a link is not a match')

// A blocked homepage: the domain's DNS names give it away (jaydenbaby.com is on 91APP).
assert.equal(platformFromHostnames(['s49.dname.91app.hk']), '91APP')
assert.equal(platformFromHostnames(['s49.dname.91app.hk.']), '91APP')
assert.equal(platformFromHostnames(['shops.myshopify.com']), 'Shopify')
assert.equal(platformFromHostnames(['stores.shoplineapp.com']), 'Shopline')
assert.equal(platformFromHostnames(['magneto-ktog-11293234.cafe24edge.kr']), 'Cafe24')
assert.equal(platformFromHostnames(['myblog.cafe24.com']), null, 'cafe24.com is also ordinary web hosting, so it is not named a shop')
assert.equal(platformFromHostnames(['myshop.godomall.com']), 'Godomall')
assert.equal(platformFromHostnames(['notgodomall.com']), null, 'a name that merely contains godomall is not a match')
assert.equal(platformFromHostnames(['wakana2002.shop14.makeshop.jp']), 'MakeShop Japan')
assert.equal(platformFromHostnames(['myshop.makeshop.co.kr']), 'MakeShop Korea')
assert.equal(platformFromHostnames(['cdn.example.com', 'x.cloudfront.net']), null)
assert.equal(platformFromHostnames(['not91app.hk']), null, 'a name that merely contains the text is not a match')

// The fix pack: an Imweb website gets Imweb's own steps, and is never asked to let in a crawler Imweb keeps out itself.
const packOut = join(mkdtempSync(join(tmpdir(), 'fixpack-')), 'bundle.mjs')
await build({
  stdin: { contents: "export * from './shared/utils/fixPack.ts'; export { builderBlockedBots } from './shared/utils/aiPlatforms.ts'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: packOut, logLevel: 'error'
})
const {
  buildFixPack, guidePlatformFor, GUIDE_PLATFORMS, PASTE_STEPS, builderBlockedBots,
  fixLevel, isTopFix, altTextOf, minutesOf, minutesText, FIX_MINUTES, UNDO_STEPS, undoTitle, stepsTitle, CODE_WARNING, CODE_WARNING_VERSION, CODE_WORD, blockedFixes,
  GUIDE_PLATFORM_IDS, sitePlatform, guidePlatformName
} = await import(pathToFileURL(packOut).href)

assert.equal(guidePlatformFor('Imweb'), 'imweb')
assert.equal(guidePlatformFor('Cafe24'), 'cafe24')
assert.equal(guidePlatformFor('Godomall'), 'godomall')
assert.equal(guidePlatformFor('MakeShop Japan'), 'makeshop-jp')
assert.equal(guidePlatformFor('MakeShop Korea'), 'makeshop-kr')
assert.equal(guidePlatformFor('Weebly'), 'other')

// Whose steps a website gets. The scan already found the platform, so nobody is asked to pick it: what the scan found
// is used until someone in the account says otherwise, and what they say then comes first.
assert.deepEqual(GUIDE_PLATFORMS.map(p => p.id), [...GUIDE_PLATFORM_IDS], 'the list a person chooses from is the list the server accepts')
assert.equal(sitePlatform(null, 'Cafe24'), 'cafe24', 'no choice: what the scan found')
assert.equal(sitePlatform(undefined, 'Webflow'), 'other', 'a platform we have no steps for gets the general ones')
assert.equal(sitePlatform(null, null), 'other', 'the scan could not tell: the general steps, until the question is answered')
assert.equal(sitePlatform('shopify', 'Cafe24'), 'shopify', 'a choice comes before what the scan found')
assert.equal(sitePlatform('other', 'Shopify'), 'other', '"custom-built or another platform" is a choice too')
// The name said in a sentence: the scan's own word while its steps are shown, else the tool that was chosen.
assert.equal(guidePlatformName('wordpress', 'WooCommerce'), 'WooCommerce')
assert.equal(guidePlatformName('other', 'Webflow'), 'Webflow', 'named, though its steps are the general ones')
assert.equal(guidePlatformName('shopify', 'Cafe24'), 'Shopify')
assert.equal(guidePlatformName('shopify', null), 'Shopify')
assert.equal(guidePlatformName('other', null), '', 'nothing to name')
assert.equal(guidePlatformName('other', 'Shopify'), '', 'chosen against the scan: the general steps name no platform')
for (const { id } of GUIDE_PLATFORMS) {
  for (const step of ['meta', 'alt', 'headings', 'robots', 'llms', 'sitemap', 'schema']) assert.ok(PASTE_STEPS[id][step].length, `${id} has steps for ${step}`)
}

assert.deepEqual(builderBlockedBots('Imweb'), ['GPTBot', 'ClaudeBot'])
assert.deepEqual(builderBlockedBots('Shopify'), [])
assert.deepEqual(builderBlockedBots(null), [])

const viewOf = (platform, blockedBots) => ({
  locked: false,
  pages: [],
  report: {
    host: 'shop.kr', brand: 'Shop',
    facts: {
      robotsTxt: true, sitemap: { found: true, urls: 3 }, llmsTxt: true, platform, market: { country: 'KR' },
      aiBots: ['GPTBot', 'ClaudeBot', 'PerplexityBot'].map(bot => ({ bot, allowed: !blockedBots.includes(bot) }))
    },
    analysis: { seo: null, geo: null, topFixes: [] }
  }
})
const botFix = (platform, blockedBots) => buildFixPack(viewOf(platform, blockedBots)).find(f => f.key === 'files:ai-bots')
assert.match(botFix('Shopify', ['GPTBot']).parts[0].value, /User-agent: GPTBot/)
assert.equal(botFix('Imweb', ['GPTBot', 'ClaudeBot']), undefined, 'lines in robots.txt would not let them in, so there is nothing to fix')
assert.equal(botFix('Imweb', ['GPTBot', 'PerplexityBot']).parts[0].value, 'User-agent: PerplexityBot\nAllow: /', 'only the crawler the owner can let in')

// The levels of the report. A fix is "code" only where the platform's own steps open a code editor or a box whose
// content is added to the code of every page. Everything else with steps is done in the platform's settings.
const STEPS = ['meta', 'alt', 'headings', 'robots', 'llms', 'sitemap', 'schema']
const CODE = {
  shopify: ['robots', 'schema'], wordpress: ['schema'], wix: [], squarespace: ['schema'],
  cafe24: ['headings', 'schema'], imweb: ['schema'], godomall: ['headings', 'schema'],
  'makeshop-jp': ['headings', 'schema'], 'makeshop-kr': ['headings', 'schema'], other: ['schema']
}
for (const { id } of GUIDE_PLATFORMS) {
  for (const step of STEPS) {
    assert.equal(fixLevel({ step }, id), CODE[id].includes(step) ? 'code' : 'dashboard', `${id}: the level of ${step}`)
  }
  // Titles, descriptions and picture descriptions are never a code change: they are the fixes most people start with.
  for (const step of ['meta', 'alt', 'sitemap', 'llms']) assert.equal(fixLevel({ step }, id), 'dashboard')
  assert.ok(UNDO_STEPS[id].length >= 2, `${id} says how to make a copy first and how to go back`)
}
// Advice the analysis wrote has the level the analysis gave it. Advice nobody sorted (reports made before the
// levels) counts as ongoing work: Level 1 promises "no code, today", which we cannot know of it.
assert.equal(fixLevel({ step: null, level: 'ongoing' }, 'shopify'), 'ongoing')
assert.equal(fixLevel({ step: null, level: 'dashboard' }, 'shopify'), 'dashboard')
assert.equal(fixLevel({ step: null }, 'shopify'), 'ongoing')
// The steps decide, not a label: a fix that has steps never takes a level from anywhere else.
assert.equal(fixLevel({ step: 'meta', level: 'code' }, 'shopify'), 'dashboard')

const adviceView = (where) => {
  const v = viewOf('Shopify', [])
  v.report.analysis.topFixes = [{ title: 'Write longer product descriptions', why: 'w', how: 'h', impact: 'high', effort: 'medium', area: 'seo', ...(where ? { where } : {}) }]
  return v
}
assert.equal(buildFixPack(adviceView('ongoing')).find(f => f.group === 'advice').level, 'ongoing')
assert.equal('level' in buildFixPack(adviceView(null)).find(f => f.group === 'advice'), false, 'an older report has no level of its own: the report says so where it lists it')
// The scan's top fixes open each level of the report ("Start here"), each with its place in the scan's order.
const ranked = viewOf('Shopify', [])
ranked.report.analysis.topFixes = ['dashboard', 'code', 'ongoing', 'dashboard'].map((where, i) => ({ title: `Top fix ${i + 1}`, why: 'w', how: 'h', impact: 'high', effort: 'medium', area: 'seo', where }))
const top = buildFixPack(ranked).filter(isTopFix)
assert.deepEqual(top.map(f => [f.title, f.priority.place, f.priority.of, fixLevel(f, 'shopify')]), [['Top fix 1', 1, 4, 'dashboard'], ['Top fix 2', 2, 4, 'code'], ['Top fix 3', 3, 4, 'ongoing'], ['Top fix 4', 4, 4, 'dashboard']])
assert.ok(buildFixPack(ranked).filter(f => !isTopFix(f)).every(f => !f.priority), 'only the top fixes carry a place')

// Image descriptions. The scan does not look at pictures, so the analysis cannot always write one. Text to paste
// (and its Copy button) is only shown for a real description. Nothing written, or a note on what to check, is
// shown as what to do instead.
assert.equal(altTextOf(' Shopify '), 'Shopify')
assert.equal(altTextOf('Red rose bouquet in a glass vase on a wooden table. Hand-tied.'), 'Red rose bouquet in a glass vase on a wooden table. Hand-tied.', 'a short description may have two sentences')
assert.equal(altTextOf(''), '')
assert.equal(altTextOf('Inspect the image and describe its actual purpose. Use empty alt text if it repeats information already provided beside it.'), '', 'a note on what to check is not a description')
assert.equal(altTextOf('請先檢查圖片再撰寫說明。如果是顧客照片，只有在適當且獲得同意的情況下才使用經過驗證的顧客姓名，否則請改用一般的描述方式，例如「一位顧客在店內選購花束」，並避免從檔名推測顧客的身分或其他個人資料。'), '')
const altView = viewOf('Shopify', [])
altView.report.analysis.seo = {
  metaTags: [], headerTags: [],
  imageAlt: [
    { page: '/', image: 'rose.jpg', suggestedAlt: 'Red rose bouquet', src: 'https://shop.example/img/rose.jpg' },
    { page: '/', image: 'banner-left.webp', suggestedAlt: '', src: 'javascript:alert(1)' },
    { page: '/', image: 'a-48494ec3f24c.webp', suggestedAlt: 'Inspect the image before writing its description. If it is a customer portrait, use the verified customer name only where appropriate and approved.' }
  ]
}
const [written, unwritten, noted] = buildFixPack(altView).filter(f => f.group === 'alt')
assert.deepEqual([written.parts.map(p => p.value), written.how], [['Red rose bouquet'], undefined])
assert.deepEqual(unwritten.parts, [], 'no description: no empty box and no Copy button')
assert.match(unwritten.how, /only decoration, leave the description empty/)
assert.deepEqual([noted.parts, noted.how], [[], altView.report.analysis.seo.imageAlt[2].suggestedAlt], 'the note is read, not pasted')
for (const f of [written, unwritten, noted]) assert.equal(fixLevel(f, 'shopify'), 'dashboard')
// The card shows the picture where the scan kept its address (scans since 26 December 2026), and only a web address.
assert.deepEqual([written.picture, unwritten.picture, noted.picture], ['https://shop.example/img/rose.jpg', undefined, undefined])
// A free-trial report shows no picture on a blurred card.
const altTrial = buildFixPack({ ...altView, locked: true }).filter(f => f.group === 'alt')
assert.ok(altTrial.some(f => f.locked) && altTrial.every(f => !f.locked || !f.picture))

// Minutes: one table, a number for every kind of fix, none for free-text advice.
for (const step of STEPS) assert.ok(Number.isInteger(FIX_MINUTES[step]) && FIX_MINUTES[step] > 0, `minutes for ${step}`)
assert.equal(minutesOf({ step: 'meta' }), FIX_MINUTES.meta)
assert.equal(minutesOf({ step: null }), null)
assert.equal(minutesText(45), 'about 45 minutes')
assert.equal(minutesText(89), 'about 89 minutes')
assert.equal(minutesText(90), 'about 2 hours')
assert.equal(minutesText(200), 'about 3 hours')

// The warning above the code: it says it can break the website, to make a copy, and whose risk it is.
assert.equal(CODE_WORD, 'understood')
assert.match(CODE_WARNING.join(' '), /break/)
assert.match(CODE_WARNING.join(' '), /copy first/)
assert.match(CODE_WARNING.join(' '), /at your own risk/)
assert.match(CODE_WARNING_VERSION, /^\d{4}-\d{2}-\d{2}$/)
// The headings above the steps name the platform, but never "another platform": those steps are the general ones.
assert.equal(undoTitle('shopify'), 'Make a copy first on Shopify')
assert.equal(undoTitle('other'), 'Make a copy first')
assert.equal(stepsTitle('wix'), 'Where to paste this on Wix')
assert.equal(stepsTitle('other'), 'Where to paste this')

// What the platform does not allow: Imweb's two crawlers, with what to do instead. Never on another platform, and
// never as a fix in the pack.
const imwebBlocked = blockedFixes(viewOf('Imweb', ['GPTBot', 'ClaudeBot']))
assert.equal(imwebBlocked.length, 1)
assert.equal(imwebBlocked[0].key, 'blocked:ai-bots')
assert.match(imwebBlocked[0].title, /GPTBot, ClaudeBot/)
assert.match(imwebBlocked[0].why, /Imweb itself keeps GPTBot, ClaudeBot out/)
assert.match(imwebBlocked[0].instead, /Allow AI search/)
assert.deepEqual(blockedFixes(viewOf('Shopify', ['GPTBot', 'ClaudeBot'])), [], 'on Shopify the owner can let them in, so it is a fix')
assert.deepEqual(blockedFixes({ locked: false, pages: [], report: null }), [])
assert.equal(buildFixPack(viewOf('Imweb', ['GPTBot', 'ClaudeBot'])).some(f => f.key.startsWith('blocked:')), false)

console.log('fix search ok')
