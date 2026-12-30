// Exercise the preview route with offline homepage, writing, image and database fixtures. No AI call.
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const dir = mkdtempSync(join(tmpdir(), 'scan-preview-'))
const previewOut = join(dir, 'preview.mjs')
// Keep the shrink bundle inside the project so Node can find sharp.
const shrinkOut = join(process.cwd(), 'node_modules', '.cache', 'scan-preview-shrink.mjs')
await build({ stdin: { contents: "export * from './shared/utils/scanPreviewArticle.ts'; export * from './shared/utils/coverPrompt.ts'; export * from './shared/utils/articleTopic.ts'; export { liveUiLanguages } from './shared/utils/uiLanguages.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: previewOut, logLevel: 'error' })
await build({ entryPoints: ['server/services/content/shrinkCover.ts'], bundle: true, format: 'esm', platform: 'node', outfile: shrinkOut, external: ['sharp'], logLevel: 'error' })
const {
  clampPreviewBody, previewArticleLanguage, previewTextLocalization, previewPhotoLocalization, liveUiLanguages,
  PREVIEW_WORD_LIMIT, PREVIEW_CHAR_LIMIT, PREVIEW_COVER_PX, PREVIEW_CACHE_VERSION, previewCacheLanguage,
  COVER_WRITER_RULE, coverVarietyRule, coverMedium, coverRules, coverRequest, coverIdeaRequest, cleanCoverIdea, COVER_FALLBACK, ARTICLE_TOPIC_RULE
} = await import(pathToFileURL(previewOut).href)
const { shrinkPreviewCover } = await import(pathToFileURL(shrinkOut).href)

assert.equal(PREVIEW_WORD_LIMIT, 100)
assert.equal(PREVIEW_CHAR_LIMIT, 200)
assert.equal(PREVIEW_COVER_PX, 320)
assert.equal(clampPreviewBody('  Short sample.  '), 'Short sample.')
assert.equal(clampPreviewBody(Array.from({ length: 120 }, (_, i) => `w${i}`).join(' ')).split(' ').length, 100)
const withSentence = `${Array.from({ length: 85 }, (_, i) => `w${i}`).join(' ')}. ${Array.from({ length: 30 }, (_, i) => `extra${i}`).join(' ')}`
assert.ok(clampPreviewBody(withSentence).endsWith('.'))
assert.ok(clampPreviewBody(withSentence).split(' ').length <= 100)
assert.equal(clampPreviewBody('字'.repeat(240)).length, 200)
assert.equal(clampPreviewBody('短文'), '短文')

// 6: samples saved with a housekeeping topic (resetting a password) or a generic photograph cover are made again.
assert.equal(PREVIEW_CACHE_VERSION, 6)

// The sample is about what the business sells. The writer reads the selling part of the homepage and its menu,
// not the parts that run the website: a shoe shop's first sample explained how to reset a password.
assert.match(ARTICLE_TOPIC_RULE, /must help sell what this business sells/)
assert.match(ARTICLE_TOPIC_RULE, /Never make the website's own housekeeping the topic/)
assert.match(ARTICLE_TOPIC_RULE, /signing in, passwords, accounts/)
assert.doesNotMatch(ARTICLE_TOPIC_RULE, /\n/)
// Inside the project so Node can find the page reader.
const materialOut = join(process.cwd(), 'node_modules', '.cache', 'scan-preview-material.mjs')
await build({ entryPoints: ['server/services/scan/homepageMaterial.ts'], bundle: true, format: 'esm', platform: 'node', outfile: materialOut, external: ['node-html-parser'], logLevel: 'error' })
const { homepageMaterial } = await import(pathToFileURL(materialOut).href)
const selling = 'Our trail shoes grip wet rock and drain fast after a stream crossing. Pick a wider fit for long descents, and a rock plate if your routes are stony. Every pair is tested on the hills behind our shop before it goes on the shelf.'
const popup = '<div id="login-modal" class="modal" style="display: none"><h2>Reset your password</h2><p>Your password must have at least 8 characters, one capital letter and one number.</p></div>'
const shop = homepageMaterial(`<!DOCTYPE html><html><head><title>Peak Runners</title><meta name="keywords" content="trail shoes, running shoes"></head><body>
  <header class="site-header"><nav>
    <a href="/men">Men</a><a href="/women">Women</a><a href="/running-shoes">Running shoes</a><a href="https://www.peak.example/delivery-gifts">Gift sets</a>
    <a href="/login">Log in</a><a href="/help">Help</a><a href="/zh-hk/account/orders">我的訂單</a><a href="javascript:void(0)">Sale</a><a href="https://other.example/">Partner</a><a href="#top">Top</a>
  </nav></header>
  ${popup}
  <div class="cookie-banner"><p>We use cookies to run this website.</p></div>
  <section><h2>Trail shoes built for wet rock</h2><p>${selling}</p><button>Add to cart</button></section>
  <form><label>Subscribe to our newsletter</label><input name="email"></form>
  <footer><p>Contact us at 12 Harbour Road.</p><a href="/privacy">Privacy policy</a><a href="/trail-shoes">Trail shoes</a><a href="/men">MEN</a></footer>
</body></html>`, 'https://peak.example/')
assert.equal(shop.text, `Trail shoes built for wet rock${selling}`)
assert.deepEqual(shop.headings, ['Trail shoes built for wet rock'])
assert.deepEqual(shop.menu, ['Men', 'Women', 'Running shoes', 'Gift sets', 'Trail shoes'])
// A heading inside an article's own header is content; the website's header is not.
const inArticle = homepageMaterial(`<html><body><header><h2>Log in</h2></header><main><article><header><h2>Choosing trail shoes</h2></header><p>${selling}</p></article></main></body></html>`, 'https://peak.example/')
assert.deepEqual(inArticle.headings, ['Choosing trail shoes'])
assert.equal(shop.keywords, 'trail shoes, running shoes')
// An old page wrapped in one form, or with its headline in the header: the strict reading leaves too little, so
// what a visitor sees is kept. The pop-up still is not.
const wrapped = homepageMaterial(`<html><body><form id="form1"><h1>Peak Runners</h1><p>${selling}</p>${popup}</form></body></html>`, 'https://peak.example/')
assert.equal(wrapped.text, `Peak Runners${selling}`)
assert.deepEqual(wrapped.headings, ['Peak Runners'])
// A page drawn by JavaScript: only its frame is there. The writer gets the frame and the keywords, never the pop-up.
const drawn = homepageMaterial(`<html><head><meta name="keywords" content="running, basketball, shoes"></head><body><div class="member-bar"><a href="/help">Help</a> Order status, delivery, returns and refunds</div>${popup}</body></html>`, 'https://peak.example/')
assert.equal(drawn.text, 'Help Order status, delivery, returns and refunds')
assert.deepEqual([drawn.menu, drawn.headings, drawn.keywords], [[], [], 'running, basketball, shoes'])
// A page switched off until its JavaScript has run: everything is read, as a scan does.
assert.equal(homepageMaterial(`<html><body><div style="display:none"><h1>Peak Runners</h1><p>Trail shoes.</p></div></body></html>`, 'https://peak.example/').text, 'Peak RunnersTrail shoes.')
// A badly closed page with two bodies, the first holding only a pop-up (the shoe shop's homepage).
const twice = homepageMaterial(`<html><footer><body>${popup}</body><body><section><h2>Trail shoes</h2><p>${selling}</p></section></body></footer></html>`, 'https://peak.example/')
assert.doesNotMatch(twice.text, /password/i)
assert.ok(twice.text.includes(selling))
const quickSource = readFileSync('server/services/scan/quick.ts', 'utf8')
assert.match(quickSource, /const material = homepageMaterial\(home\.body, home\.url\)/)
assert.match(quickSource, /text: material\.text\.slice\(0, 1200\)/)
assert.doesNotMatch(quickSource, /text: page\.text/)

// The cover is described the way a person would brief a photographer: a thing is shown as the thing, and a topic
// nobody can photograph as the person the article is for, with the result they want. No 3D concept scenes.
const robots = 'Computer graphic: small robot insects crawling across glowing web pages, one tile labelled "AI"'
assert.match(COVER_WRITER_RULE, /the way a person would brief a photographer: short and plain, 2 or 3 sentences, at most 60 words/)
assert.match(COVER_WRITER_RULE, /so a reader can guess the topic from the picture alone\. Start with "Photograph:"\./)
assert.match(COVER_WRITER_RULE, /a\) The article is about a thing people can see or hold .*: show that thing itself\./)
assert.match(COVER_WRITER_RULE, /b\) The article is about something nobody can photograph \(software, AI, search rankings, .*\): show the person the article is written for, in their own world \(their shop, office, home or street\), with the result they want plain to see\./)
// One picture, one idea: a trial description listed a wall chart, a phone and a courier bag at once.
const simple = 'Keep it to one simple scene that reads at a glance: one place, one or two people, one action, one sign of the result. Leave out everything else.'
assert.ok(COVER_WRITER_RULE.includes(simple))
// The owner's own example of a good brief (25 Dec 2026): a happy shop owner at her computer, a chart going up behind her.
assert.match(COVER_WRITER_RULE, /smiling at her computer among parcels and shelves of stock, with a chart on the wall behind her whose line goes up/)
assert.match(COVER_WRITER_RULE, /These are examples only: choose the person, the place and the sign that fit this business and this article\./)
assert.match(COVER_WRITER_RULE, /Never an abstract or symbolic scene: no floating objects, glowing networks, giant magnifying glasses, robots or 3D concept art/)
// Image models cannot spell: a chart or a screen carries shapes, never words or numbers.
assert.match(COVER_WRITER_RULE, /No readable words, numbers, logos or brand names anywhere, screens, signs and charts included/)
assert.match(COVER_WRITER_RULE, /Do not name the light, the colours or the camera: they are chosen afterwards\./)
assert.doesNotMatch(COVER_WRITER_RULE, /Computer graphic|Never use a person at a laptop|label of at most/)
// A website's covers must not all be the same woman at the same desk: the paid writer is told to vary them.
assert.match(coverVarietyRule(), /vary who it is \(the owner, a member of staff, a customer; a man or a woman; younger or older\), where they are and what they are doing\.$/)
assert.ok(coverVarietyRule([' A cafe\n at dawn ', '']).endsWith('choose a different place, a different person doing something else and a different sign of the result, or a different view of the thing:\n["A cafe at dawn"]'))
// A description saved while 3D concept scenes were asked for is still drawn as one.
assert.equal(coverMedium(robots), 'graphic')
assert.equal(coverMedium('  computer graphic : a maze of data'), 'graphic')
assert.equal(coverMedium('Photograph: a florist tying a bouquet'), 'photo')
// A description saved before this rule has no such start, and is drawn as a photograph the way it always was.
assert.equal(coverMedium('A florist tying a bouquet, drawn like a computer graphic: no'), 'photo')
assert.match(coverRules('graphic'), /3D computer graphic, not a photograph/)
assert.match(coverRules('graphic'), /No text except the one short label/)
assert.doesNotMatch(coverRules('photo'), /computer graphic|label/)
assert.match(coverRules('photo'), /16:9 photograph\. No text, no words, no logos/)
const paid = coverRequest('How to check "AI" crawlers', `${robots}.  `, 'Dark background.')
assert.equal(paid, `Cover picture for an article about: How to check AI crawlers (for meaning only, never draw these words). ${robots}. Dark background. ${coverRules('graphic')}`)
assert.equal(coverRequest(null, 'A cafe'), `A cafe. ${coverRules('photo')}`)
// "Re-generate" must not return the same picture. Drawing the first description again brought back the same objects
// in front of a new wall, so a text model writes a new description and the image model is sent that one alone.
const shirts = 'Photograph: three coral t-shirts hanging on a black rail in front of a teal wall'
const shirtsTwo = 'Photograph: one white t-shirt folded on a wooden table beside a tape measure'
const ideaAsk = coverIdeaRequest({ title: 'How to  choose a plain t-shirt', keyword: ' plain t-shirt ' }, shirts, [shirtsTwo])
assert.ok(ideaAsk.includes('Article title: How to choose a plain t-shirt\nMain keyword: plain t-shirt\n'))
// Every cover made so far is listed, so the third picture differs from the second as well as from the first.
assert.ok(ideaAsk.includes(`Covers already made for this article:\n1. ${shirts}\n2. ${shirtsTwo}\n`))
// The topic comes first, then what the picture is of, then its background.
const order = ['1. The topic stays.', '2. What the picture is of must look clearly different from every cover above', 'Never the same subject in the same arrangement with a new wall behind it.', '3. Then put it in a different place'].map(text => ideaAsk.indexOf(text))
assert.ok(order[0] > 0 && order.every((at, i) => i === 0 || at > order[i - 1]), 'topic, then what the picture is of, then background')
// The same choice as for a first cover: the thing itself, or the person the article is for and their result.
assert.match(ideaAsk, /Decide what the picture is of:\s+a\) The article is about a thing people can see or hold .*\s+b\) The article is about something nobody can photograph/)
assert.match(ideaAsk, /change at least two of these: which example of it is shown, how many there are, its colour, its form or state .*how much of the picture it fills\./)
// A new look, not a new subject: a T-shirt article must not come back with a polo shirt (seen on 24 Dec 2026).
assert.match(ideaAsk, /show the same kind of thing the title names, never a neighbouring kind .*keep the article's point in the picture/)
// A topic nobody can photograph gets another person, not other objects: an article on SEO software came back as a
// parcel and a silk scarf, then as shopping bags of sweaters (25 Dec 2026).
assert.match(ideaAsk, /For b\) show another person \(the owner, a member of staff or a customer; a man instead of a woman; younger or older\) doing something else, with another sign of the result\./)
assert.ok(ideaAsk.includes(`- ${simple}`))
assert.match(ideaAsk, /If the covers above are abstract or symbolic scenes, do not make another one: show b\)\./)
assert.ok(ideaAsk.includes('- Start with "Photograph:".'))
assert.match(ideaAsk, /- Never an abstract or symbolic scene: .*\s+No readable words, numbers, logos or brand names anywhere/)
// The people look local: the helper is told the article's language and the country its readers live in, and to
// name where the people are from (a trial picture for a Hong Kong website came back with a European shop owner).
assert.match(ideaAsk, /People are adults who look local to the place this article is written for: the place the title names if it names one, otherwise the country its readers live in if one is given above, otherwise the place the covers above show\./)
// With nothing to go on the helper names no place: an English article was once given "a Chicago woman".
assert.match(ideaAsk, /If nothing tells you the place, name none: never make one up\./)
assert.doesNotMatch(ideaAsk, /Written in:|Its readers live in/)
assert.ok(coverIdeaRequest({ title: 'Shop guide', keyword: 'SEO', language: ' English ', country: ' HK ' }, shirts).includes('\nMain keyword: SEO\nWritten in: English\nIts readers live in (country code): HK\nCovers already made'))
assert.match(ideaAsk, /short and plain, 2 or 3 sentences, at most 60 words/)
assert.doesNotMatch(ideaAsk, /Computer graphic|label of at most|Never a person at a laptop/)
// An article whose first cover was a 3D concept scene is asked for a photograph like any other.
const graphicAsk = coverIdeaRequest({ title: 'AI crawlers', keyword: null }, robots)
assert.ok(graphicAsk.includes(`Covers already made for this article:\n1. ${robots}\n`) && graphicAsk.includes('- Start with "Photograph:".'))
assert.doesNotMatch(graphicAsk, /Main keyword|Start with "Computer graphic:"/)
// An article from before descriptions were kept has none to list.
assert.ok(coverIdeaRequest({ title: 'Old' }, '').includes('The cover it has now shows the most obvious picture for this title.'))
// The answer is made fit to draw from: one line, always a photograph, and never next to nothing.
assert.equal(cleanCoverIdea(`  photograph:  one white t-shirt\nfolded on a wooden table  `), 'Photograph: one white t-shirt folded on a wooden table')
assert.equal(cleanCoverIdea('a shop owner smiling at her computer among parcels'), 'Photograph: a shop owner smiling at her computer among parcels')
assert.equal(cleanCoverIdea('Computer graphic: a shop owner smiling at her computer among parcels'), 'Photograph: a shop owner smiling at her computer among parcels')
assert.equal(cleanCoverIdea('Photograph: a shirt'), '')
assert.equal(cleanCoverIdea(`Photograph: ${'shirt '.repeat(300)}`).length, 'Photograph: '.length + 599)
// The image model is sent the new description and nothing of the first one.
const again = coverRequest('How to choose a plain t-shirt', shirtsTwo, 'Soft light.')
assert.ok(again.includes('one white t-shirt folded') && again.endsWith(coverRules('photo')))
assert.doesNotMatch(again, /coral|rail|teal/)
// With no usable answer the picture is drawn from the title alone: never from an earlier description a second time,
// and as a photograph of real life whatever the first cover was.
assert.equal(coverMedium(COVER_FALLBACK), 'photo')
assert.match(COVER_FALLBACK, /If it is about a thing, one example of that thing .* If it is about something nobody can photograph, the person the article is written for/)
assert.ok(coverRequest('Title', COVER_FALLBACK).endsWith(`One simple scene. Never an abstract or symbolic scene. ${coverRules('photo')}`))
// Paid articles use the same rule and the same request, with a look of their own for each picture.
const writerSource = readFileSync('server/services/content/writer.ts', 'utf8')
assert.match(writerSource, /- imagePrompt: \$\{COVER_WRITER_RULE\}\$\{coverVarietyRule\(earlier\)\}\r?\n- imageAlt:/)
assert.doesNotMatch(writerSource, /one photograph|Name the setting, the light/)
const articlesSource = readFileSync('server/services/articles.service.ts', 'utf8')
assert.match(articlesSource, /coverRequest\(a\.title \?\? a\.keyword, description, coverLook\(description, a\.id, n\)\)/)
// The look gives way to the scene: a description no longer names its own light, so the look would otherwise rule.
assert.match(articlesSource, /const LOOK_LEAD = 'Light and camera, as far as they suit this scene:'/)
assert.match(articlesSource, /return `\$\{LOOK_LEAD\} \$\{looks\[/)
// Only an article with no picture yet is drawn from the writer's description; every later picture gets its own,
// and so does a description from the days of 3D concept scenes.
assert.match(articlesSource, /if \(before\.length \|\| coverMedium\(first\) === 'graphic'\) \{\s+const country = await readerCountry\(db, ws\.accountId, row\.site_id\)\s+idea = await newCoverIdea\(\{ title: row\.title \?\? row\.topic, keyword: row\.keywords\?\.\[0\] \?\? row\.keyword, language: row\.language, country \}, first, ideas\)\s+description = idea \|\| COVER_FALLBACK\s+\}/)
assert.match(articlesSource, /\.\.\.\(idea \? \{ image_ideas: \[\.\.\.ideas, idea\] \} : \{\}\)/)
assert.match(articlesSource, /coverMedium\(description\) === 'graphic' \? GRAPHIC_LOOKS : COVER_LOOKS/)
assert.doesNotMatch(articlesSource, /Landscape 16:9 photograph/)

for (const lang of ['zh-hk', 'zh-HK', 'zh-tw', 'zh-Hant', 'Cantonese', 'Traditional Chinese (Taiwan)']) {
  assert.equal(previewArticleLanguage(lang), 'zh-tw')
}
assert.equal(previewArticleLanguage('unknown'), 'en')
assert.match(previewTextLocalization('zh-tw').toneNote, /formal written Traditional Chinese/)
assert.match(previewTextLocalization('zh-tw').toneNote, /Never use spoken Cantonese/)

assert.ok(previewPhotoLocalization('JP').includes('Japan'))
assert.ok(previewPhotoLocalization('sg').includes('Singapore'))
assert.ok(previewPhotoLocalization('kr').includes('South Korea'))
assert.equal(previewPhotoLocalization(''), '')
assert.equal(previewPhotoLocalization('XX'), '')

const shrinkSource = readFileSync('server/services/content/shrinkCover.ts', 'utf8')
assert.match(shrinkSource, /await import\('sharp'\)/)
assert.doesNotMatch(shrinkSource, /^import sharp from 'sharp'/m)
const routeSource = readFileSync('server/api/site/quick-article.get.ts', 'utf8')
const component = readFileSync('app/components/quick/ArticlePreview.vue', 'utf8')
assert.match(component, /sx_article\$\{PREVIEW_CACHE_VERSION\}/)
assert.match(component, /v: PREVIEW_CACHE_VERSION/)
assert.doesNotMatch(component, /props\.facts\.(title|description)|props\.rank/)
assert.match(component, /@error="discardCover"/)
assert.match(component, /retry: 0/)
assert.match(routeSource, /await import\('\.\.\/\.\.\/services\/scan\/previewArticle'\)/)
assert.doesNotMatch(routeSource, /^import \{ previewArticle/m)
// The Vercel function must carry sharp's engine file, which the build cannot find by itself (see nuxt.config.ts).
// If a sharp update moves or renames it, this fails here instead of on the live /scan page.
const engineDir = 'node_modules/@img/sharp-wasm32/lib'
assert.ok(readdirSync(engineDir).some(file => file.endsWith('.wasm')), 'sharp engine file not found in ' + engineDir)
const nuxtConfig = readFileSync('nuxt.config.ts', 'utf8')
assert.ok(nuxtConfig.includes(`'${engineDir}'`))
const traced = nuxtConfig.match(/traceInclude: \[([\s\S]*?)\]/)?.[1] ?? ''
assert.match(traced, /\.\.\.sharpEngineFiles/)
// A package name in that list ('sharp') stops the Vercel build: every entry is a file path.
for (const entry of traced.match(/'[^']+'/g) ?? []) assert.match(entry, /^'node_modules\/.+\.\w+'$/)

const source = await sharp({ create: { width: 512, height: 288, channels: 3, background: '#345678' } }).png().toBuffer()
const cover = await shrinkPreviewCover(source)
const meta = await sharp(cover.data).metadata()
assert.equal(cover.contentType, 'image/jpeg')
assert.equal(meta.width, 320)
assert.equal(meta.height, 180)
const illustration = await sharp('public/images/article-preview.svg').metadata()
assert.deepEqual([illustration.width, illustration.height], [320, 180])

// Bundle the actual API and image parser. Replace both sources of external text before importing anything.
const apiOut = join(process.cwd(), 'node_modules', '.cache', 'scan-preview-api.mjs')
const offline = {
  name: 'offline',
  setup(build) {
    build.onResolve({ filter: /\/(quick|openrouter)$/ }, ({ path }) => ({ path, namespace: 'offline' }))
    build.onLoad({ filter: /.*/, namespace: 'offline' }, () => ({
      contents: `
        export class AiUnavailableError extends Error {}
        export const quickBrief = async host => ({ host, headings: [], title: '日本語のホームページ', keywords: 'trail shoes', menu: ['Running shoes', 'Trail shoes'] })
        export const chat = request => globalThis.mockWriter(request)`
    }))
  }
}
await build({
  entryPoints: ['server/api/site/quick-article.get.ts'], bundle: true, format: 'esm', platform: 'node',
  outfile: apiOut, external: ['sharp'], logLevel: 'error', plugins: [offline]
})
// The part of "Re-generate" that asks the text model for a new description, with the same stand-in for the model.
const imageOut = join(process.cwd(), 'node_modules', '.cache', 'scan-preview-image.mjs')
await build({ entryPoints: ['server/services/content/image.ts'], bundle: true, format: 'esm', platform: 'node', outfile: imageOut, logLevel: 'error', plugins: [offline] })
const writes = [], pictures = [], usage = [], saved = []
const photo = `data:image/png;base64,${source.toString('base64')}`
let imageUrl = photo
let dailyCost = 0
let refuseSize = false
let imagePrompt = 'A cafe'
Object.assign(globalThis, {
  defineEventHandler: fn => fn, cleanDomain: domain => domain, validateQuery: (event, schema) => schema.parse(event),
  rateLimit() {}, ipLimit() {}, getRequestHeader: event => event.country,
  setResponseHeader: (event, name, value) => { event[name] = value },
  useAdminSupabase: () => ({ from: () => ({
    select() { return this }, eq() { return this }, gte: () => ({ data: [{ cost_usd: dailyCost }] }),
    maybeSingle: () => ({ data: null }), upsert: row => { saved.push(row); return {} }
  }) }),
  withUsage: (_, run) => run(), recordUsage: row => usage.push(row),
  useRuntimeConfig: () => ({ openrouterApiKey: 'offline-fixture' }),
  mockWriter(request) {
    writes.push(request)
    return { data: { title: 'Title', body: 'Text.', imageAlt: 'Cover', imagePrompt } }
  },
  loggedFetch(_, url, init) {
    const body = JSON.parse(init.body)
    pictures.push({ url, ...body })
    if (refuseSize && body.image_config) return new Response('{"error":{"message":"image_size: invalid_value"}}', { status: 400 })
    if (imageUrl instanceof Error) throw imageUrl
    const images = imageUrl ? [{ image_url: { url: imageUrl } }] : []
    return Response.json({ choices: [{ message: { images } }], usage: { cost: 0.01 } })
  }
})
const { default: request } = await import(pathToFileURL(apiOut).href)
for (const { code, name } of liveUiLanguages()) {
  const country = code === 'jp' ? 'KR' : 'JP'
  const event = { lang: code, domain: 'example.com', country }
  const { preview } = await request(event)
  const writer = writes.at(-1)
  assert.ok(writer.system.includes(`title, body and imageAlt in ${name},`), code)
  assert.ok(writer.system.includes(previewTextLocalization(code).toneNote))
  assert.doesNotMatch(writer.prompt, /Visitor country|localized for/)
  assert.ok(writer.prompt.includes(`- imagePrompt: ${COVER_WRITER_RULE}`))
  // The topic is something the business sells, found in the menu and keywords when the page itself names nothing.
  assert.ok(writer.prompt.includes(`Topic: ${ARTICLE_TOPIC_RULE} If the homepage names no products,`))
  assert.ok(writer.prompt.includes('Homepage keywords: trail shoes\nMenu and links: Running shoes | Trail shoes\nHeadings: (none)\nHomepage text: (none)'))
  assert.doesNotMatch(writer.prompt, /Pick one useful topic from the homepage facts|Use only those facts/)
  assert.match(writer.system, /general knowledge about the kind of product or service/)
  assert.match(writer.system, /Facts about this business itself come only from the homepage material given/)
  if (code !== 'jp') assert.doesNotMatch(writer.system, /Japanese/)
  const picture = pictures.at(-1)
  assert.ok(picture.url.endsWith('/chat/completions'))
  // The size must be one the image model really makes. "512" was refused by Nano Banana 3 on the live site.
  assert.deepEqual(picture.image_config, { aspect_ratio: '16:9', image_size: '1K' })
  assert.ok(picture.messages[0].content.includes(previewPhotoLocalization(country)))
  assert.equal(preview.image, `data:image/jpeg;base64,${cover.data.toString('base64')}`)
  assert.equal(event['Cache-Control'], 'private, max-age=1800')
  assert.equal(saved.at(-1).lang, `${code}-v${PREVIEW_CACHE_VERSION}`)
  assert.equal(usage.at(-1).step, 'preview_picture')
  assert.equal(usage.at(-1).feature, 'scan_preview')
  assert.equal(usage.at(-1).costUsd, 0.01)
  assert.deepEqual((await request(event)).preview, preview)
}
const complete = liveUiLanguages().length
assert.equal(pictures.length, complete, 'cached hits must not generate another image')
const retry = { domain: 'retry.example.com', lang: 'zh-tw', country: 'JP' }
dailyCost = 8
assert.equal((await request(retry)).preview, null)
assert.equal(retry['Cache-Control'], 'no-store')
dailyCost = 0
for (imageUrl of [null, 'data:image/png;base64,YmFk', new Error('offline failure')]) {
  const { preview } = await request(retry)
  assert.equal(preview.image, null)
  assert.equal(preview.body, 'Text.')
  assert.equal(retry['Cache-Control'], 'no-store')
  assert.equal(saved.length, complete)
}
assert.equal(usage.at(-1).ok, false)
imageUrl = photo
assert.ok((await request(retry)).preview.image)
assert.equal(pictures.length, complete + 4, 'one image per uncached request, no automatic retries')
assert.equal(saved.length, complete + 1)
// The model refuses the size or shape: the picture is asked for once more without them, and the cover still shows.
refuseSize = true
const asked = pictures.length
assert.ok((await request({ domain: 'refused.example.com', lang: 'en', country: 'JP' })).preview.image)
assert.deepEqual(pictures.slice(asked).map(p => !!p.image_config), [true, false])
assert.equal(usage.at(-1).ok, true)
assert.equal(saved.length, complete + 2)
refuseSize = false
// What the image model is asked for follows the kind of picture the writer chose.
const asks = async (domain) => {
  await request({ domain, lang: 'en', country: 'JP' })
  return pictures.at(-1).messages[0].content
}
// No kind named (a description in the old style): a photograph, with the hint about local people.
const plain = await asks('plain.example.com')
assert.equal(plain, coverRequest('Title', 'A cafe', `The picture is ${previewPhotoLocalization('JP')}.`))
assert.match(plain, /^Cover picture for an article about: Title \(for meaning only, never draw these words\)\. A cafe\./)
// A topic with nothing to photograph: a computer graphic, its label allowed, and no people pulled in by the country.
imagePrompt = robots
const graphic = await asks('graphic.example.com')
assert.equal(graphic, coverRequest('Title', robots))
assert.ok(graphic.includes(robots) && graphic.endsWith(coverRules('graphic')))
assert.doesNotMatch(graphic, /localized for|Japan|No text, no words/)
// A physical subject: a photograph, no lettering, local people.
imagePrompt = 'Photograph: a florist tying a bouquet at a market stall'
const photograph = await asks('photo.example.com')
assert.ok(photograph.includes(previewPhotoLocalization('JP')) && photograph.endsWith(coverRules('photo')))
assert.doesNotMatch(photograph, /computer graphic|label/)

// "Re-generate": the small helper model is asked for the new description, and the call is recorded as its own step.
const { newCoverIdea } = await import(pathToFileURL(imageOut).href)
let ideaAnswer = () => ({ data: { description: 'photograph: one white t-shirt\nfolded on a wooden table beside a tape measure' } })
const ideaAsks = []
globalThis.mockWriter = (request) => { ideaAsks.push(request); return ideaAnswer() }
const shirtArticle = { title: 'How to choose a plain t-shirt', keyword: 'plain t-shirt' }
assert.equal(await newCoverIdea(shirtArticle, shirts, [shirtsTwo]), 'Photograph: one white t-shirt folded on a wooden table beside a tape measure')
assert.equal(ideaAsks.length, 1)
assert.equal(ideaAsks[0].prompt, coverIdeaRequest(shirtArticle, shirts, [shirtsTwo]))
assert.deepEqual(ideaAsks[0].usage, { section: 'content', step: 'picture_idea' })
assert.match(ideaAsks[0].model, /haiku/, 'the small helper model, not the article writer')
assert.ok(ideaAsks[0].temperature >= 0.7, 'room for a different idea on every press')
assert.ok(ideaAsks[0].timeoutMs <= 30_000 && ideaAsks[0].tries <= 2, 'the person is waiting')
// The helper model thinks first. With 500 tokens and no limit on thinking it sent back no description at all (24 Dec 2026).
assert.ok(ideaAsks[0].reasoning === 'low' && ideaAsks[0].maxTokens >= 1000, 'short thinking, and room left for the description')
assert.match(readFileSync('shared/utils/costs.ts', 'utf8'), /^\s+picture_idea: '/m)
// No answer, or next to nothing: an empty description, so the picture is drawn from the title alone. It never throws.
ideaAnswer = () => { throw new Error('offline failure') }
assert.equal(await newCoverIdea(shirtArticle, shirts, []), '')
ideaAnswer = () => ({ data: { description: 'A shirt.' } })
assert.equal(await newCoverIdea(shirtArticle, shirts, []), '')
console.log('re-generate asks for something else to look at, draws the new description alone and survives a silent helper ok')
console.log('scan preview picker language, topic covers, isolated photo localization, 320px covers and failure caching ok')
