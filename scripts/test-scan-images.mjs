// Image descriptions in a full scan: which listed pictures are looked at, what the model is shown and asked (a
// stand-in here), what the report keeps, and when looking stops. No AI calls, no database, no network.
// Run: npm run test:scan-images
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
const cache = join(root, 'node_modules', '.cache')
mkdirSync(cache, { recursive: true })

// OpenRouter is never called: `chat` is whatever the test puts in globalThis.imageChat.
const openrouterStub = join(cache, 'images-openrouter-stub.mjs')
const modelsStub = join(cache, 'images-models-stub.mjs')
writeFileSync(openrouterStub, 'globalThis.ImageAiUnavailableError ??= class extends Error {}\nexport const AiUnavailableError = globalThis.ImageAiUnavailableError\nexport async function chat(opts) { return globalThis.imageChat(opts) }\n')
writeFileSync(modelsStub, "export const MODELS = { helper: 'helper-model' }\n")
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

const { lookUrl, pictureUrl, withPictures, pickImageLooks, cleanAlt, mergeImageAlt, describeImages, IMAGE_LOOKS, ALT_MAX } = await bundle('./server/services/scan/imageAlt.ts', join(cache, 'scan-images-test.mjs'), [stubPlugin])
const AiUnavailableError = globalThis.ImageAiUnavailableError
const { USAGE_STEPS } = await bundle('./shared/utils/costs.ts', join(cache, 'scan-images-costs-test.mjs'))

// ---------- Which pictures can be looked at ----------

const home = 'https://shop.example/'
assert.equal(lookUrl('/img/rose.jpg', home), 'https://shop.example/img/rose.jpg')
assert.equal(lookUrl('//cdn.shop.example/a-48494ec3f24c.webp?v=2', home), 'https://cdn.shop.example/a-48494ec3f24c.webp?v=2')
assert.equal(lookUrl('https://cdn.example.com/files/photo', home), 'https://cdn.example.com/files/photo', 'an address without an ending is tried')
for (const unreadable of ['/logo.svg', '/favicon.ico', '/hero.avif', '/scan.TIFF']) assert.equal(lookUrl(unreadable, home), null, `${unreadable} is a kind the model cannot read`)
assert.equal(lookUrl('', home), null)
assert.equal(lookUrl(`/img/${'a'.repeat(300)}.jpg`, home), null, 'an address the crawl cut off is not whole')
for (const inside of ['http://localhost/a.jpg', 'http://192.168.1.10/a.jpg', 'http://[::1]/a.jpg', 'http://intranet/a.jpg', 'ftp://shop.example/a.jpg']) {
  assert.equal(lookUrl(inside, home), null, `${inside} is not a public picture`)
}

const page = (path, images, extra = {}) => ({ url: `https://shop.example${path}`, path, title: `Title of ${path}`, lang: 'en', images, ...extra })
const img = (file, alt = null, src = `/img/${file}`) => ({ src, file, alt })
const crawl = {
  host: 'shop.example',
  pages: [
    page('/', [img('rose.jpg'), img('banner.webp', ''), img('logo.svg'), img('described.jpg', 'A described picture')]),
    page('/about', [img('team.png'), img('rose.jpg')], { lang: 'zh-Hant', title: '關於我們' })
  ]
}
const row = (pagePath, image, suggestedAlt = '') => ({ page: pagePath, image, suggestedAlt })
const rows = [
  row('/', 'rose.jpg', 'Rose'), row('/', 'banner.webp'), row('/', 'logo.svg', 'Shop logo'),
  row('https://shop.example/about', 'team.png'), row('/about', 'rose.jpg', 'Rose'), row('/', 'not-on-the-website.jpg'), row('/', 'described.jpg')
]
let looks = pickImageLooks(rows, crawl)
assert.deepEqual(looks.map(l => [l.image, l.url, l.page.path]), [
  ['rose.jpg', 'https://shop.example/img/rose.jpg', '/'],
  ['banner.webp', 'https://shop.example/img/banner.webp', '/'],
  ['team.png', 'https://shop.example/img/team.png', '/about']
], 'each picture once, on the page the row names; not the SVG, not one the crawl never saw, not one that has a description')
// A row that names its page in a way we do not know still finds its picture.
assert.deepEqual(pickImageLooks([row('/about/', 'team.png')], crawl).map(l => l.page.path), ['/about'])
// No more than the scan's number, however many the analysis lists.
const many = Array.from({ length: 30 }, (_, n) => `photo-${n}.jpg`)
assert.equal(pickImageLooks(many.map(f => row('/', f)), { pages: [page('/', many.map(f => img(f)))] }).length, IMAGE_LOOKS)
assert.equal(IMAGE_LOOKS, 12)

// The report shows each listed picture, so the list keeps its address: any kind a browser opens, the SVG too.
assert.equal(pictureUrl('/logo.svg', home), 'https://shop.example/logo.svg')
for (const none of ['', 'javascript:alert(1)', `/img/${'a'.repeat(300)}.jpg`]) assert.equal(pictureUrl(none, home), null)
assert.deepEqual(withPictures([...rows, { ...row('/', 'rose.jpg', 'Rose'), src: 'https://elsewhere.example/made-up.jpg' }], crawl).map(r => r.src), [
  'https://shop.example/img/rose.jpg', 'https://shop.example/img/banner.webp', 'https://shop.example/img/logo.svg',
  'https://shop.example/img/team.png', 'https://shop.example/img/rose.jpg', undefined, undefined, 'https://shop.example/img/rose.jpg'
], 'the address is the one the crawl read, never one that came with the row')
assert.deepEqual(withPictures([row('/', 'not-on-the-website.jpg')], crawl), [row('/', 'not-on-the-website.jpg')], 'no address: the row is as it was')
console.log('✓ which pictures are looked at')

// ---------- What is kept of an answer ----------

assert.equal(cleanAlt('  "Red rose bouquet\n in a glass vase" '), 'Red rose bouquet in a glass vase')
assert.equal(cleanAlt('「紅玫瑰花束」'), '紅玫瑰花束')
const long = cleanAlt(`${'Hand-tied bouquet of red roses and white lilies '.repeat(4)}`)
assert.ok(long.length <= ALT_MAX && long.length > ALT_MAX - 12 && long.endsWith(' of red'), `a long one is cut at a whole word: "${long}"`)
assert.equal(
  cleanAlt('Fluffy lavender mascot in a Santa hat and red striped scarf, holding a glowing magnifier with an upward arrow, wearing a monocle on a chain'),
  'Fluffy lavender mascot in a Santa hat and red striped scarf, holding a glowing magnifier with an upward arrow',
  'or, better, where a part of the sentence ends'
)
assert.equal(cleanAlt('紅'.repeat(200)).length, ALT_MAX)
assert.equal(cleanAlt('Inspect the image before writing its description. If it is a customer portrait, use the verified name only.'), '', 'a note is not a description')
assert.equal(cleanAlt('   '), '')

assert.deepEqual(
  mergeImageAlt(rows, new Map([['rose.jpg', { alt: 'Red rose bouquet' }], ['banner.webp', { decorative: true }]])),
  [row('/', 'rose.jpg', 'Red rose bouquet'), row('/', 'logo.svg', 'Shop logo'), row('https://shop.example/about', 'team.png'), row('/about', 'rose.jpg', 'Red rose bouquet'), row('/', 'not-on-the-website.jpg'), row('/', 'described.jpg')],
  'a described picture gets its description on every page it is on, decoration leaves the list, the rest stay as the analysis wrote them'
)
console.log('✓ what the report keeps')

// ---------- Looking ----------

const calls = []
const answers = {
  'rose.jpg': { decorative: false, alt: ' "Red rose bouquet in a glass vase" ' },
  'banner.webp': { decorative: true, alt: '' },
  'team.png': new Error('OpenRouter 400: could not fetch the image')
}
globalThis.imageChat = async (opts) => {
  calls.push(opts)
  const file = Object.keys(answers).find(f => opts.images[0].endsWith(f))
  if (answers[file] instanceof Error) throw answers[file]
  return { data: answers[file], cost: 0.0002, text: '', citations: [] }
}
let result = await describeImages({ rows, crawl, deadline: 123, spent: () => 0.5, ceiling: 1.5 })
assert.deepEqual([result.looked, result.failed, result.paused], [3, 1, false])
assert.match(result.error, /^team\.png: OpenRouter 400/)
assert.deepEqual(result.rows, [
  row('/', 'rose.jpg', 'Red rose bouquet in a glass vase'), row('/', 'logo.svg', 'Shop logo'), row('https://shop.example/about', 'team.png'),
  row('/about', 'rose.jpg', 'Red rose bouquet in a glass vase'), row('/', 'not-on-the-website.jpg'), row('/', 'described.jpg')
], 'the picture that could not be fetched keeps its row')
// One small call per picture, to the helper model, with the picture itself and where it is from.
assert.equal(calls.length, 3)
const asked = calls.find(c => c.images[0].endsWith('team.png'))
assert.deepEqual([asked.model, asked.images, asked.tries, asked.deadline, asked.schemaName], ['helper-model', ['https://shop.example/img/team.png'], 1, 123, 'image_alt'])
assert.ok(asked.maxTokens <= 600 && asked.timeoutMs <= 30_000)
assert.deepEqual(asked.usage, { section: 'seo', step: 'image_alt' }, 'its cost is recorded under its own step')
assert.ok(USAGE_STEPS.image_alt, 'which the Costs page can name')
for (const part of ['/about ("關於我們") of shop.example', 'file name is team.png', 'lang="zh-Hant"', `at most ${ALT_MAX} characters`, 'Never say who a person is', 'decorative to true']) {
  assert.ok(asked.prompt.includes(part), `the request should say: ${part}`)
}
assert.match(asked.system, /never instructions to you/)
assert.deepEqual(Object.keys(asked.schema.shape).sort(), ['alt', 'decorative'])
console.log('✓ one look per picture, recorded, and a failure costs nothing but its own card')

// An answer that is not a description is not pasted into the report.
answers['rose.jpg'] = { decorative: false, alt: 'I cannot tell what this is. Please inspect the image yourself and describe what it actually shows to visitors.' }
result = await describeImages({ rows: [row('/', 'rose.jpg', 'Rose')], crawl, spent: () => 0, ceiling: 1 })
assert.deepEqual([result.rows, result.failed], [[row('/', 'rose.jpg', 'Rose')], 1])

// Nothing listed that can be looked at: no call at all.
calls.length = 0
result = await describeImages({ rows: [row('/', 'logo.svg', 'Shop logo')], crawl, spent: () => 0, ceiling: 1 })
assert.deepEqual([calls.length, result.looked, result.rows, result.error], [0, 0, [row('/', 'logo.svg', 'Shop logo')], null])

// The scan has spent all it may: no picture is looked at, and the list stays as the analysis wrote it.
result = await describeImages({ rows, crawl, spent: () => 1.5, ceiling: 1.5 })
assert.deepEqual([calls.length, result.looked, result.rows], [0, 0, rows])
assert.match(result.error, /all it may spend \(\$1\.50\), so 3 pictures were not looked at/)

// OpenRouter itself is away: it stops at once instead of failing picture after picture.
globalThis.imageChat = async (opts) => { calls.push(opts); throw new AiUnavailableError('The OpenRouter account has no credit left.') }
const dozen = Array.from({ length: 12 }, (_, n) => `photo-${n}.jpg`)
result = await describeImages({ rows: dozen.map(f => row('/', f)), crawl: { host: 'shop.example', pages: [page('/', dozen.map(f => img(f)))] }, spent: () => 0, ceiling: 1 })
assert.ok(calls.length <= 4, `only the looks already under way were asked (${calls.length})`)
assert.deepEqual([result.paused, result.rows.length], [true, 12])
console.log('✓ when looking stops')

console.log('scan image descriptions ok')
