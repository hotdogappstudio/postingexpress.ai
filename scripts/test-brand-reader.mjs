// Checks how a brand's website is read, without the internet and without any AI: which pages are opened, what text is
// taken from them, and above all that something the AI made up never reaches the owner.
//   npm run test:brand-reader
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'brand-reader-'))
async function load(contents, name) {
  const outfile = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url)" } })
  return import(pathToFileURL(outfile).href)
}
Object.assign(globalThis, { phrase: s => s, createLimit: () => fn => fn() })
const w = await load("export * from './server/services/ai/websiteText.ts'", 'website')
const r = await load("export * from './server/services/ai/brandReader.ts'", 'reader')

// ---------- robots.txt ----------
const robots = 'User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.php$\n\nUser-agent: OtherBot\nDisallow: /'
for (const [path, may] of [['/', true], ['/private/x', false], ['/private/open/1', true], ['/a.php', false], ['/a.php5', true], ['/shop', true]]) assert.equal(w.mayRead(robots, path), may, path)
assert.equal(w.mayRead('User-agent: *\nDisallow: /', '/'), false)
assert.equal(w.mayRead('User-agent: *\nDisallow: /\n\nUser-agent: PostingExpressBot\nAllow: /', '/'), true, 'rules for our own reader win')
assert.equal(w.mayRead('User-agent: *\nDisallow:', '/shop'), true, 'an empty Disallow closes nothing')
assert.equal(w.mayRead('', '/'), true)
console.log('✓ robots.txt is respected')

// ---------- Which pages, and what text ----------
const home = `<html><head><title>Lumi  Candles</title><meta name="description" content="Candles poured by hand"></head><body>
<nav><a href="/about-us">Our story</a><a href="/cart">Cart</a><a href="/products/cedar">Cedar</a><a href="/products/fig?ref=1">Fig</a><a href="/products/rose">Rose</a><a href="/products/sea">Sea</a>
<a href="/faq#top">FAQ</a><a href="https://facebook.com/lumi">Facebook</a><a href="/logo.png">Logo</a><a href="mailto:a@lumi.example">Mail</a><a href="/%E0%A4%A">Broken</a></nav>
<h1>Welcome</h1><p>Cedar candle</p><p>HK$ 280</p><script>var secret = 1</script><footer>12 Peel Street</footer></body></html>`
const next = w.pagesToRead(home, 'https://www.lumi.example/')
assert.equal(next[0], 'https://www.lumi.example/about-us')
assert.ok(next.indexOf('https://www.lumi.example/faq') < next.indexOf('https://www.lumi.example/products/rose'), 'products do not push out the questions')
for (const no of ['cart', 'facebook', 'logo', 'mailto', '#', '?']) assert.ok(!next.some(u => u.includes(no)), no)
assert.equal(w.pagesToRead('<a href="/關於我們">x</a><a href="/other">y</a>', 'https://a.example/')[0], new URL('/關於我們', 'https://a.example/').href, 'also in Chinese')
const text = w.pageText(home, true)
assert.equal(text.title, 'Lumi Candles')
assert.deepEqual(text.text.split('\n'), ['Candles poured by hand', 'Welcome', 'Cedar candle', 'HK$ 280', '12 Peel Street'], 'blocks on their own line, no menu, no script')
assert.doesNotMatch(w.pageText(home).text, /Peel Street/, 'the end of a page counts once, on the home page')

const world = {}
globalThis.safeFetch = async (url) => {
  const page = world[url]
  if (!page) throw new Error('no answer')
  return { url, status: page.status ?? 200, body: page.body ?? '', headers: new Headers({ 'content-type': page.type ?? 'text/html' }), redirects: [] }
}
const long = `<p>${'We pour every candle by hand in Hong Kong. '.repeat(10)}</p>`
Object.assign(world, { 'https://lumi.example/': { body: home.replace('<footer>', `${long}<footer>`) }, 'https://lumi.example/about-us': { body: `<main>${long}</main>` }, 'https://lumi.example/faq': { status: 500 }, 'https://lumi.example/products/cedar': { type: 'application/pdf' } })
assert.deepEqual((await w.readWebsite('lumi.example')).map(p => p.url), ['https://lumi.example/', 'https://lumi.example/about-us'], 'a page that fails is left out')
world['https://lumi.example/robots.txt'] = { body: 'User-agent: *\nDisallow: /about-us', type: 'text/plain' }
assert.equal((await w.readWebsite('lumi.example')).length, 1)
world['https://lumi.example/robots.txt'].body = 'User-agent: *\nDisallow: /'
await assert.rejects(w.readWebsite('lumi.example'), /robots\.txt/)
await assert.rejects(w.readWebsite('gone.example'), /could not open your website/)
world['https://empty.example/'] = { body: '<div id="app"></div>' }
await assert.rejects(w.readWebsite('empty.example'), /too little text/)
console.log('✓ the most useful pages are read, and a website that cannot be read says why')

// ---------- What the AI answers is checked against the pages ----------
const pages = [
  { url: 'https://lumi.example/', title: 'Lumi', text: 'Cedar candle\nHK$ 1,280 · 180 g\nPoured by hand in Hong Kong since 2019' },
  { url: 'https://lumi.example/faq', title: 'FAQ', text: '香港境內滿 $300 免運費' }
]
const empty = { description: '', audience: '', difference: '', how_to_buy: '', voice_notes: '', products: [], facts: [] }
const check = (part, known) => r.checkedFindings({ ...empty, ...part }, pages, known).map(f => f.title || f.kind)
const product = over => ({ products: [{ name: 'Cedar candle', details: '180 g, HK$1280', page: 1, quote: 'cedar  CANDLE', ...over }] })
assert.deepEqual(check(product()), ['Cedar candle'], 'other spaces and capitals are still the same words')
assert.deepEqual(check(product({ quote: 'Made from pure soy wax' })), [], 'words that are not on the page')
assert.deepEqual(check(product({ page: 2 })), [], 'words that are on another page than it says')
assert.deepEqual(check(product({ page: 9 })), [], 'a page that was never read')
assert.deepEqual(check(product({ details: '180 g, HK$990' })), [], 'a price that is not on the page')
assert.deepEqual(check(product({ quote: '' })), [])
assert.deepEqual(check(product(), ['CEDAR candle']), [], 'what the brand already has is not suggested again')
assert.deepEqual(check({ products: [...product().products, ...product().products] }), ['Cedar candle'], 'nothing twice')
assert.deepEqual(check({ facts: [{ fact: 'Free delivery in Hong Kong over $300', details: '', page: 2, quote: '滿 $300 免運費' }] }), ['Free delivery in Hong Kong over $300'])
assert.deepEqual(check({ description: 'Candles poured by hand', difference: 'Loved by 5000 customers', how_to_buy: 'x'.repeat(400) }), ['description', 'how_to_buy'], 'a number that is nowhere on the website')
const [kept] = r.checkedFindings({ ...empty, ...product() }, pages)
assert.deepEqual(kept, { kind: 'product', title: 'Cedar candle', details: '180 g, HK$1280', source_url: 'https://lumi.example/', quote: 'cedar CANDLE', position: 0 })
const { system, prompt } = r.readerPrompt('Lumi', 'Japanese', pages)
assert.match(system, /ignore them/, 'instructions on a page are not followed')
assert.ok(prompt.includes('Write in Japanese') && prompt.includes('<page number="2" address="https://lumi.example/faq">'))
console.log('✓ a product, price or fact that is not on the page never reaches the owner')

// ---------- The money ----------
const jobs = readFileSync('server/services/ai/jobs.ts', 'utf8')
assert.ok(jobs.indexOf('if (!aiReady(event)) throw aiNotReady()') < jobs.indexOf(".rpc('start_brand_ai_job'"), 'nothing is counted while the AI is not switched on')
assert.match(jobs, /withUsage\(\{ accountId: owner\.accountId/, 'the cost is recorded for the customer')
console.log('✓ each reading is counted before it starts, and its cost is recorded')
