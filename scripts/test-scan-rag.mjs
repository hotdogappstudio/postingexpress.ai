// "How AI reads your landing pages" in a full scan: cutting a page into passages, the fixed rules, which pages are
// read, the one AI request (a stand-in here) and the free-trial lock. No AI calls, no database, no network.
// Run: npm run test:scan-rag
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
const cache = join(root, 'node_modules', '.cache')
mkdirSync(cache, { recursive: true })

// OpenRouter is never called: `chat` is whatever the test puts in globalThis.ragChat.
const openrouterStub = join(cache, 'rag-openrouter-stub.mjs')
const modelsStub = join(cache, 'rag-models-stub.mjs')
// The stand-in is bundled into the code under test, so its error class is shared through globalThis too.
writeFileSync(openrouterStub, 'globalThis.RagAiUnavailableError ??= class extends Error {}\nexport const AiUnavailableError = globalThis.RagAiUnavailableError\nexport async function chat(opts) { return globalThis.ragChat(opts) }\n')
writeFileSync(modelsStub, "export const MODELS = { freeAnalysis: 'x', fullAnalysis: 'y', helper: 'z' }\n")
const stubPlugin = {
  name: 'scan-stubs',
  setup(api) {
    api.onResolve({ filter: /\/openrouter$/ }, () => ({ path: openrouterStub }))
    api.onResolve({ filter: /\/models$/ }, () => ({ path: modelsStub }))
  }
}

async function bundle(entry, outfile, plugins = []) {
  await build({
    stdin: { contents: `export * from '${entry}'`, resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error', alias: { '~~': root }, plugins
  })
  const mod = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`)
  try { unlinkSync(outfile) } catch { /* ignore */ }
  return mod
}

const { pagePassages, countWords, PASSAGE_CHARS } = await bundle('./server/services/scan/passages.ts', join(cache, 'scan-passages-test.mjs'))
const { pickLandingPages, passageIssues, ratePage, terms, diagnoseRag } = await bundle('./server/services/scan/rag.ts', join(cache, 'scan-rag-test.mjs'), [stubPlugin])
const AiUnavailableError = globalThis.RagAiUnavailableError
const { visibleCount } = await bundle('./shared/utils/lock.ts', join(cache, 'scan-rag-lock-rule-test.mjs'))
// lock.ts gets this from Nuxt's auto-imports.
globalThis.visibleCount = visibleCount
const { lockRag, lockReport } = await bundle('./server/services/scan/lock.ts', join(cache, 'scan-rag-lock-test.mjs'))
const { RAG_PAGES, RAG_WORDS } = await bundle('./shared/utils/plans.ts', join(cache, 'scan-rag-plans-test.mjs'))
const { REPORT_SECTIONS } = await bundle('./shared/utils/reportSections.ts', join(cache, 'scan-rag-sections-test.mjs'))
const { USAGE_STEPS } = await bundle('./shared/utils/costs.ts', join(cache, 'scan-rag-costs-test.mjs'))

// ---------- Cutting a page into passages ----------

const about = 'Bloom &amp; Co is a flower shop in Causeway Bay, Hong Kong, open since 2009. Our florists pick fresh stems every morning and make bouquets for birthdays, weddings and every other day that deserves flowers, from HK$380 for a small hand-tied bunch.'
const delivery = 'Same-day flower delivery costs HK$80 on Hong Kong Island and in Kowloon for orders placed before 2 pm. Later orders go out the next morning, and every delivery comes with a photo of the bouquet before it leaves the shop, so you know what arrives.'
const vague = 'We love what we do and we put our heart into every single order that leaves our little studio each day.'
const shopHtml = `<!doctype html><html lang="en"><head><title>Bloom</title><style>.hero{color:red}</style></head><body>
<div class="cookie-popup">We use cookies to make this website better. Accept all cookies.</div>
<header><nav><a href="/">Home</a> <a href="/shop">Shop all flowers</a> <a href="/login">Log in</a></nav></header>
<main>
  <h1>Bloom &amp; Co flower shop in Causeway Bay</h1>
  <p>${about}</p>
  <section><h2>Same-day flower delivery</h2><p>${delivery}</p></section>
  <section><h2>Welcome</h2><p>${vague}</p></section>
</main>
<footer><p>© 2026 Bloom. Privacy policy. Terms of service.</p></footer>
<script>window.data = { text: 'words only a browser ever sees' }</script>
</body></html>`

const shop = pagePassages(shopHtml)
assert.equal(shop.passages.length, 3, 'one passage for each heading')
assert.deepEqual(shop.passages.map(p => p.trail), [
  ['Bloom & Co flower shop in Causeway Bay'],
  ['Bloom & Co flower shop in Causeway Bay', 'Same-day flower delivery'],
  ['Bloom & Co flower shop in Causeway Bay', 'Welcome']
], 'each passage knows the headings it sits under, and a new heading of the same level takes the place of the last')
assert.ok(shop.passages[0].text.startsWith('Bloom & Co is a flower shop'), 'the text is what a reader sees, without its heading')
assert.equal(shop.passages[1].text, delivery)
const allText = shop.passages.map(p => p.text).join(' ')
for (const not of ['cookies', 'Shop all flowers', 'Log in', 'Privacy policy', 'browser ever sees', 'color:red']) {
  assert.ok(!allText.includes(not), `"${not}" is not part of what the page is about`)
}
assert.equal(shop.words, shop.passages.reduce((n, p) => n + p.words, 0))
assert.equal(shop.passages[2].words, 21)
console.log('✓ a page is cut at its headings, without menu, pop-up, footer and scripts')

const shell = pagePassages('<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script src="/app.js"></script><script>render({ title: "Flowers delivered today in Hong Kong" })</script></body></html>')
assert.deepEqual(shell, { words: 0, passages: [] }, 'a page drawn by JavaScript has nothing an AI crawler can read')

const long = pagePassages(`<main><h2>Terms</h2><p>${'word '.repeat(900)}</p></main>`)
assert.equal(long.passages[0].words, 900)
assert.ok(long.passages[0].text.length <= PASSAGE_CHARS, 'a long passage is kept short, but its length is remembered')

const zh = pagePassages('<main><h1>花店</h1><h2>當日送花服務</h2><p>我們提供當日送花服務，下午2點前訂購，港島及九龍運費$80，新界運費$150，每束花在出門前都會拍照給您確認，讓您安心送出心意。</p></main>')
assert.deepEqual(zh.passages[0].trail, ['花店', '當日送花服務'])
assert.ok(zh.passages[0].words > 40, 'Chinese is written without spaces, so its letters are counted')
assert.equal(countWords(''), 0)
console.log('✓ a JavaScript page, a very long passage and a Chinese page')

// ---------- The fixed rules ----------

const names = ['bloom & co', 'bloomandco.hk', 'bloomandco']
const issues = (trail, text, places) => passageIssues({ trail, text, words: countWords(text) }, names, places)
assert.deepEqual(shop.passages.map(p => passageIssues(p, names)), [[], [], ['context', 'opening', 'fact', 'short', 'heading']])

const fifty = 'Our roses are cut in the morning and arrive at your door in a box lined with paper that keeps them cool, together with a card written by hand, a small bag of flower food and a note on how to look after them at home for a week or more.'
assert.deepEqual(issues(['Rose bouquets'], fifty), ['fact'], 'a passage that names what its heading is about stands alone, but this one has no number')
assert.deepEqual(issues(['Rose bouquets'], `${fifty} From $45.`), [])
assert.deepEqual(issues(['Rose bouquets'], fifty, ['kowloon']), ['fact'])
assert.deepEqual(issues(['Rose bouquets'], `${fifty} We deliver in Kowloon.`, ['kowloon']), [], 'a place the business serves is a concrete fact too')
assert.deepEqual(issues(['Rose bouquets'], `They are lovely. ${fifty}`), ['opening', 'fact'], 'the subject comes after the first sentence')
assert.deepEqual(issues(['Our promise'], fifty), ['context', 'opening', 'fact'], 'nothing in it says who or what it is about')
assert.deepEqual(issues(['Our promise'], `Bloom & Co keeps its promise. ${fifty}`), ['fact'], 'naming the business is enough')
assert.deepEqual(issues([], `Bloom & Co sells roses from $45. ${fifty}`), ['heading'])
assert.deepEqual(issues(['About us'], `Bloom & Co sells roses from $45. ${fifty}`), ['heading'], 'a heading that says nothing is no heading')
assert.deepEqual(issues(['Rose bouquets'], 'Rose bouquets from $45.'), ['short'])
assert.deepEqual(issues(['Rose bouquets'], `Rose bouquets from $45. ${'and more roses '.repeat(110)}`), ['long'])
assert.equal(RAG_WORDS.min, 40)
assert.equal(RAG_WORDS.max, 300)
// Other languages: the same rules, with words found as pairs of letters where there are no spaces.
assert.deepEqual(passageIssues(zh.passages[0], names), [])
assert.deepEqual(issues(['當日送花服務'], '歡迎光臨，我們很高興見到您。'), ['context', 'opening', 'fact', 'short'])
assert.deepEqual(issues(['ดอกไม้วันเกิด'], 'ดอกไม้วันเกิดราคาเริ่มต้น 590 บาท'), ['short'])
assert.ok(terms('Same-day flower delivery').has('flowe') && terms('flowers delivered').has('flowe'), '"flower" and "flowers" are one word')
assert.ok(!terms('Welcome to our home').size, 'words that name nothing are left out')
console.log('✓ each rule: stands alone, subject first, a concrete fact, length, a clear heading')

const rated = ratePage(shop, names)
assert.deepEqual(ratePage(shop, names), rated, 'the same page always gets the same rating')
assert.ok(rated.rating > 40 && rated.rating < 80, `two good passages and one weak one, on a page with little text (${rated.rating})`)
const fuller = { words: shop.words * 3, passages: [...shop.passages, ...shop.passages, ...shop.passages] }
assert.ok(ratePage(fuller, names).rating > rated.rating, 'the same passages on a page with enough text rate higher')
assert.ok(ratePage({ ...fuller, passages: fuller.passages.filter(p => p.trail.at(-1) !== 'Welcome') }, names).rating === 100, 'a page of passages with nothing wrong rates 100')
assert.equal(ratePage(shell, names).rating, 0)
assert.equal(ratePage(undefined, names).rating, 0)
const thin = pagePassages(`<main><h1>Rose bouquets</h1><p>Rose bouquets from $45, ${'delivered fresh '.repeat(20)}</p></main>`)
assert.ok(thin.words < RAG_WORDS.page)
assert.ok(ratePage(thin, names).rating < 50, 'a page with little to read is marked down even when its one passage is fine')
console.log('✓ the rating comes from the rules alone')

// ---------- Which pages are read ----------

const pageOf = (path, extra = {}) => ({ url: `https://shop.hk${path}`, path, status: 200, depth: path === '/' ? 0 : 1, internalLinks: [], ...extra })
const link = path => ({ href: `https://shop.hk${path}`, text: '' })
const pages = [
  pageOf('/', { internalLinks: [link('/login'), link('/login'), link('/login'), link('/b'), link('/c'), link('/c'), link('/d'), link('/gone')] }),
  pageOf('/a'), pageOf('/b'), pageOf('/c'), pageOf('/d'), pageOf('/login'), pageOf('/gone', { status: 404 }), pageOf('/uncut')
]
const site = { host: 'www.shop.hk', pages, passages: new Map(pages.filter(p => p.path !== '/uncut').map(p => [p.url, shop])) }
const picking = {
  mentions: [{ citedUrls: ['https://www.shop.hk/a/?utm_source=chatgpt.com', 'https://elsewhere.com/a', 'https://shop.hk/uncut'] }, { citedUrls: ['https://shop.hk/a'] }],
  keywords: { ranked: [{ keyword: 'roses', url: 'https://shop.hk/b' }, { keyword: 'gone', url: 'https://shop.hk/gone' }, { keyword: 'none', url: null }] }
}
const pick = limit => pickLandingPages(site, { ...picking, limit }).map(p => `${p.page.path} ${p.reason}`)
assert.deepEqual(pick(9), ['/ home', '/a cited', '/b ranked', '/c linked', '/d linked'], 'homepage, then cited, ranked and linked pages; no login page, no missing page, no page that was not cut')
assert.deepEqual(pick(3), ['/ home', '/a cited', '/b ranked'])
assert.deepEqual(pick(1), ['/ home'])
assert.deepEqual(RAG_PAGES, { starter: 1, growth: 3, agency: 5 })
console.log('✓ which landing pages a scan reads, and how many on each plan')

// One page under two addresses that differ only after the "?" is read once: it says so itself (its canonical
// address), or it says the same thing word for word. Where the part after the "?" is the page, each one is read.
const elsewhere = { words: 300, passages: [{ trail: ['Peonies'], text: 'Peonies are in season from April to June and cost HK$480 a bunch at the shop.', words: 16 }] }
const twins = [
  pageOf('/', { internalLinks: [link('/c?sort=price'), link('/c?sort=price'), link('/b?view=list'), link('/d?id=2'), link('/d?id=3'), link('/c')] }),
  pageOf('/b'), pageOf('/c'), pageOf('/d'),
  pageOf('/c?sort=price', { canonical: 'https://shop.hk/c' }), pageOf('/b?view=list'), pageOf('/d?id=2'), pageOf('/d?id=3', { canonical: '/d?id=3' })
]
const twinSite = { host: 'www.shop.hk', pages: twins, passages: new Map(twins.map(p => [p.url, p.path === '/d?id=2' ? elsewhere : shop])) }
assert.deepEqual(
  pickLandingPages(twinSite, { mentions: [], keywords: { ranked: [] }, limit: 9 }).map(p => `${p.page.path} ${p.reason}`),
  ['/ home', '/c linked', '/b linked', '/d?id=2 linked', '/d?id=3 linked'],
  'a sort order that names its page, a view that says the same, a page with other words, and a page that names itself'
)
console.log('✓ one page under two addresses is read once')

// ---------- The whole diagnosis, with a stand-in for the AI request ----------

let calls = []
const answer = (data) => { globalThis.ragChat = async (opts) => { calls.push(opts); return { data } } }
const fail = (err) => { globalThis.ragChat = async (opts) => { calls.push(opts); throw err } }
const crawl = { host: 'www.bloomandco.hk', pages: [pageOf('/'), pageOf('/a')].map(p => ({ ...p, url: p.url.replace('shop.hk', 'bloomandco.hk') })), passages: new Map() }
crawl.passages.set(crawl.pages[0].url, shop)
crawl.passages.set(crawl.pages[1].url, shell)
const asked = { questions: ['Who delivers flowers the same day?', 'Where to buy wedding flowers?', 'Is Bloom & Co open on Sunday?'].map(text => ({ text, intent: 'commercial', branded: false, mentionRate: 0 })) }
const inputs = (extra = {}) => ({
  crawl, brand: 'Bloom & Co', plan: 'starter', language: 'en', keywords: { ranked: [] }, visibility: asked,
  mentions: [{ question: asked.questions[0].text, cited: true, citedUrls: [] }, { question: asked.questions[1].text, cited: false, citedUrls: [] }],
  deadline: Date.now() + 60_000, spent: () => 0.4, budget: 2, ...extra
})

answer({
  questions: [
    { number: 1, passage: '[P1.2]', verdict: 'answers', reason: 'It gives the price and the cut-off time.' },
    { number: 2, passage: 'P7.1', verdict: 'partly', reason: 'A passage that is not there.' },
    { number: 3, passage: null, verdict: 'missing', reason: 'Opening days are not written on this page.' },
    { number: 9, passage: null, verdict: 'missing', reason: 'A question nobody asked.' }
  ],
  rewrites: [{ passage: 'P1.3', text: 'Bloom & Co is a flower studio that makes every order by hand.' }, { passage: 'P1.1', text: 'A rewrite nobody asked for, which is not kept.' }]
})
const full = await diagnoseRag(inputs())
assert.equal(full.error, null)
assert.equal(calls.length, 1, 'one AI request for the whole scan')
assert.equal(calls[0].model, 'z', 'on the helper model')
assert.deepEqual(calls[0].usage, { section: 'geo', step: 'rag_match' }, 'its cost is recorded under its own step')
assert.ok(USAGE_STEPS.rag_match, 'which the Costs page can name')
assert.ok(calls[0].deadline && calls[0].tries === 2)
for (const part of ['[P1.1]', '[P1.2]', '[P1.3]', 'heading: Bloom & Co flower shop in Causeway Bay > Same-day flower delivery', '1. Who delivers flowers the same day?', 'P1.3.']) {
  assert.ok(calls[0].prompt.includes(part), `the request holds ${part}`)
}
assert.ok(!calls[0].prompt.includes('IMPORTANT: Write every reason in'), 'an English report needs no language order')
assert.equal(full.rag.matched, true)
assert.equal(full.rag.pages.length, 1, 'the Explore plan reads the homepage')
assert.equal(full.rag.rating, rated.rating)
assert.deepEqual(full.rag.pages[0].issues, { context: 1, opening: 1, fact: 1, short: 1, heading: 1 })
assert.equal(full.rag.pages[0].passages, 3)
assert.equal(full.rag.pages[0].weak.length, 1)
assert.equal(full.rag.pages[0].weak[0].heading, 'Welcome')
assert.equal(full.rag.pages[0].weak[0].rewrite, 'Bloom & Co is a flower studio that makes every order by hand.')
assert.deepEqual(full.rag.questions, [
  { text: asked.questions[0].text, verdict: 'answers', page: '/', heading: 'Same-day flower delivery', reason: 'It gives the price and the cut-off time.', cited: true },
  { text: asked.questions[2].text, verdict: 'missing', page: null, heading: null, reason: 'Opening days are not written on this page.', cited: false }
], 'an answer that points at no passage is left out, not guessed')

calls = []
const bigger = await diagnoseRag(inputs({ plan: 'agency', language: 'zh-tw', mentions: [{ question: 'x', cited: true, citedUrls: ['https://bloomandco.hk/a'] }] }))
assert.deepEqual(bigger.rag.pages.map(p => [p.path, p.reason, p.rating, p.words]), [['/', 'home', rated.rating, shop.words], ['/a', 'cited', 0, 0]])
assert.equal(bigger.rag.rating, Math.round(rated.rating / 2), 'the rating is the average of the pages')
assert.ok(calls[0].prompt.includes('IMPORTANT: Write every reason in'), 'the reasons are written in the report\'s language')
console.log('✓ the passages are held against the questions in one request')

// Every weak passage the report lists is written again when it has enough text: not two a page and six a scan.
const dull = (n, k) => ({ trail: ['Welcome'], text: `${vague} That is how page ${n} puts it the ${['first', 'second', 'third'][k]} time round.`, words: 31 })
const cutOf = (n, long) => ({ words: 400, passages: [...Array.from({ length: long }, (_, k) => dull(n, k)), { trail: ['Welcome'], text: 'We care a lot.', words: 4 }] })
const three = [pageOf('/', { internalLinks: [link('/a'), link('/b')] }), pageOf('/a'), pageOf('/b')]
const threeCrawl = { host: 'www.shop.hk', pages: three, passages: new Map([[three[0].url, cutOf(1, 3)], [three[1].url, cutOf(2, 3)], [three[2].url, cutOf(3, 2)]]) }
const rewriteIds = ['P1.1', 'P1.2', 'P1.3', 'P2.1', 'P2.2', 'P2.3', 'P3.1', 'P3.2']
answer({ questions: [], rewrites: rewriteIds.map(passage => ({ passage, text: `Bloom & Co rewrite of ${passage}, which stands alone.` })) })
calls = []
const everyOne = await diagnoseRag(inputs({ crawl: threeCrawl, plan: 'agency' }))
assert.ok(calls[0].prompt.includes(`so it stands alone: ${rewriteIds.join(', ')}.`), 'every listed passage with enough text is asked for')
assert.ok(calls[0].maxTokens >= 10_000, 'with room for that many')
assert.deepEqual(everyOne.rag.pages.map(p => p.weak.map(w => w.rewrite ? 'rewrite' : `none, ${w.words} words`)), [
  ['rewrite', 'rewrite', 'rewrite'], ['rewrite', 'rewrite', 'rewrite'], ['rewrite', 'rewrite', 'none, 4 words']
], 'only a passage with too little in it has none')
console.log('✓ every listed passage with enough text gets a rewrite')

// Without the request, the report keeps the rule checks.
calls = []
const noQuestions = await diagnoseRag(inputs({ visibility: null }))
assert.deepEqual([noQuestions.error, noQuestions.rag.matched, noQuestions.rag.questions.length, calls.length], [null, false, 0, 0], 'no questions were asked: nothing to match, and nothing went wrong')
assert.equal(noQuestions.rag.rating, rated.rating, 'the rating does not depend on the AI request')
assert.ok(!noQuestions.rag.pages[0].weak[0].rewrite)

const spentUp = await diagnoseRag(inputs({ spent: () => 2.01 }))
assert.equal(calls.length, 0, 'a scan that has spent its allowance does not start another AI request')
assert.match(spentUp.error, /spent \$2\.01/)
assert.deepEqual([spentUp.rag.matched, spentUp.rag.rating, spentUp.paused], [false, rated.rating, false])

fail(new Error('The model answered with something that is not JSON.'))
const broken = await diagnoseRag(inputs())
assert.deepEqual([broken.error, broken.paused, broken.rag.matched, broken.rag.rating, broken.rag.questions.length], ['The model answered with something that is not JSON.', false, false, rated.rating, 0])
fail(new AiUnavailableError('The OpenRouter account has no credit left.'))
assert.equal((await diagnoseRag(inputs())).paused, true, 'our account being refused is told apart')

calls = []
const unread = await diagnoseRag(inputs({ crawl: { ...crawl, passages: new Map([[crawl.pages[0].url, shell]]) } }))
assert.deepEqual([calls.length, unread.error, unread.rag.rating, unread.rag.matched], [0, null, 0, true], 'a page with no text answers nothing, which needs no AI to say')
assert.ok(unread.rag.questions.every(q => q.verdict === 'missing'))
assert.equal((await diagnoseRag(inputs({ crawl: { ...crawl, passages: new Map() } }))).rag, null, 'no page was read: no section')
console.log('✓ no questions, no allowance left, a failed request and an unreadable page')

// ---------- The free-trial lock ----------

const weak = n => ({ heading: `Real heading ${n}`, text: `Real passage text number ${n}`, words: 20, issues: ['fact', 'short'], rewrite: `Real rewrite ${n}` })
const ragPage = n => ({ url: `https://shop.hk/real-${n}`, path: `/real-${n}`, reason: 'cited', rating: 80, words: 900, passages: 8, issues: { fact: 1 }, weak: [weak(`${n}a`), weak(`${n}b`)] })
const question = n => ({ text: `Real question ${n}?`, verdict: 'answers', page: '/real-1', heading: 'Real heading', reason: `Real reason ${n}`, cited: true })
const open = { rating: 73, matched: true, pages: [ragPage(1), ragPage(2)], questions: [1, 2, 3, 4].map(question) }
const shut = lockRag(open, new Set(['Real question 1?', 'Real question 3?', 'Real question 4?']))
assert.equal(shut.rating, 73)
assert.deepEqual(shut.pages[0].weak[0], open.pages[0].weak[0], 'the first half stays as it is')
assert.equal(shut.pages[0].path, '/real-1')
assert.deepEqual(shut.questions.slice(0, 2), [question(1), question(3)], 'a question stays only if the AI visibility section still shows it')
assert.deepEqual(shut.questions.map(q => !!q.locked), [false, false, true, true])
const hidden = JSON.stringify([shut.pages[0].weak[1], shut.pages[1], shut.questions.slice(2)])
assert.ok(!/real/i.test(hidden), 'the second half leaves the server as filler')
assert.equal(shut.pages.length, 2)
assert.equal(shut.questions.length, 4)
// Through the whole report: the readable questions are the first half of the AI visibility section's.
const report = {
  checks: { seo: [], geo: [] }, facts: { aiBots: [], brokenLinks: [], sitemap: { found: true, urls: 1 } }, performance: [], keywords: { ranked: [], ideas: [] },
  backlinks: { available: false }, visibility: null, analysis: { topFixes: [], seo: null, geo: null }, platforms: [], rag: open
}
assert.ok(lockReport(report).rag.questions.every(q => q.locked), 'no readable question in the AI section: none here either')
const visible = { ...report, visibility: { engines: [], competitors: [], sentiment: {}, questions: [1, 2, 3, 4].map(n => ({ text: `Real question ${n}?`, intent: 'local', branded: false, mentionRate: 0 })) } }
assert.deepEqual(lockReport(visible).rag.questions.map(q => q.locked ? 'locked' : q.text), ['Real question 1?', 'Real question 2?', 'locked', 'locked'])
assert.equal(lockReport({ ...report, rag: undefined }).rag, undefined, 'a report without the section stays without it')
// Competitor gap: the first half of the list is readable, the rest leaves the server as filler.
const gapRow = n => ({ keyword: `real gap keyword ${n}`, volume: 900 - n, intent: 'commercial', rival: 'rival.hk', rank: n, url: `https://rival.hk/real-${n}` })
const gapOpen = { available: true, rivals: ['rival.hk'], skipped: [], rows: [1, 2, 3, 4].map(gapRow), measuredAt: '2026-12-28T00:00:00.000Z' }
const gapShut = lockReport({ ...report, rivalGap: gapOpen }).rivalGap
assert.deepEqual(gapShut.rows.slice(0, 2), [gapRow(1), gapRow(2)], 'the first half of the competitor gap stays as it is')
assert.equal(gapShut.rows.length, 4)
assert.ok(!/real/i.test(JSON.stringify(gapShut.rows.slice(2))), 'the second half of the competitor gap is filler')
assert.deepEqual([gapShut.rivals, gapShut.measuredAt], [gapOpen.rivals, gapOpen.measuredAt])
assert.equal(lockReport(report).rivalGap, undefined, 'a report without a competitor gap stays without it')
console.log('✓ a free-trial report keeps the first half and sends filler for the rest')

// ---------- The report section ----------

const ids = REPORT_SECTIONS.map(s => s.id)
assert.equal(ids[ids.indexOf('ai') + 1], 'rag', 'the section sits after AI visibility')
assert.equal(ids.length, 14)
console.log('✓ the report has the section')

for (const file of [openrouterStub, modelsStub]) { try { unlinkSync(file) } catch { /* ignore */ } }
