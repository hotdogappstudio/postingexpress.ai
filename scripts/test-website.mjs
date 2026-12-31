// Checks the admin's Website section: file names, sizes, links to files, and the list of public pages.
// Run: node scripts/test-website.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'website-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/siteMedia.ts'; export * from './shared/utils/sitePages.ts'; export * from './shared/utils/siteSlots.ts'; export * from './shared/utils/pageText.ts'; export * from './shared/utils/pageTexts.ts'; export * from './shared/utils/siteTranslate.ts'; export * from './shared/utils/company.ts'; export { researchInsightBySlug } from './shared/utils/researchStudies.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  PAGE_TEXTS, pageTextDef, PAGE_TEXT_LIMITS, pageLine, pageParagraph, pageColumn, pageList, pageLines, pageTextItems, isRichBox, isSafeLink,
  tidyPageText, pageBoxProblem, pageListProblem, checkPageText, cleanPageText, resolvePageText, samePageText, parseRichText, plainPageText,
  SITE_MEDIA_TYPES, SITE_MEDIA_ACCEPT, SITE_MEDIA_LIMITS, SITE_MEDIA_WIDTHS, SITE_MEDIA_NAME_MAX, SITE_MEDIA_ALT_MAX, mediaTypeFor, mediaWidthsFor, isShrinkable, looksLike, safeSvg,
  cleanMediaBase, splitMediaName, isMediaFileName, freeMediaName, mediaPath, mediaUrl, altFromName, fileSizeText, relinkMedia, linksToMedia,
  SITE_PAGES, cleanPagePath, sitePage, isGuidePath, isEditablePage, guideSeo, SEO_TITLE, SEO_DESCRIPTION, fillPageText, pageTextValues, pageTextProblem,
  SITE_SLOTS, siteSlot, siteSlotsOn, slotOriginalUrl, slotCopyUrl, slotOriginalWidths, slotOriginalCopies, slotOriginalDisplayUrl, slotOriginalSrcset, pictureSrcset,
  SITE_TRANSLATE, siteTranslateLanguages, isSiteTranslateLanguage, sitePageBoxes, siteEnglishTexts, textsToTranslate, previousEnglish, translationNeedsLook,
  siteTranslateStyle, toTranslateItem, SITE_TRANSLATION_LABELS, siteTranslationFrom, siteTranslationCounts, tidySiteTranslation, siteTranslationProblem,
  siteTranslateBlock, siteTranslateMessage,
  COMPANY, companyAddressLine, organizationId, organizationLd, companyPageLd, researchInsightBySlug
} = await import(pathToFileURL(out).href)

// ---------- Kinds of file ----------
assert.equal(mediaTypeFor('image/jpeg').ext, 'jpg')
assert.equal(mediaTypeFor('IMAGE/WebP').kind, 'image', 'upper and lower case are the same')
assert.equal(mediaTypeFor('video/mp4; codecs=avc1').kind, 'video', 'extra details after the kind are ignored')
assert.equal(mediaTypeFor('application/pdf').kind, 'file')
for (const bad of ['text/html', 'application/javascript', 'application/zip', 'image/tiff', 'application/x-msdownload', '']) assert.equal(mediaTypeFor(bad), undefined, `${bad || 'nothing'} is not taken`)
assert.equal(new Set(SITE_MEDIA_TYPES.map(t => t.ext)).size, SITE_MEDIA_TYPES.length, 'every ending is used once')
assert.equal(SITE_MEDIA_ACCEPT.split(',').length, SITE_MEDIA_TYPES.length)
assert.ok(isShrinkable('image/jpeg') && isShrinkable('image/png') && isShrinkable('image/webp'))
assert.ok(!isShrinkable('image/gif') && !isShrinkable('image/svg+xml') && !isShrinkable('video/mp4'), 'moving pictures, drawings and videos are left alone')

// ---------- A file is what it says it is ----------
const bytes = (...parts) => new Uint8Array(parts.flatMap(p => (typeof p === 'string' ? [...p].map(c => c.charCodeAt(0)) : p)))
const heads = {
  'image/jpeg': bytes([0xff, 0xd8, 0xff, 0xe0]),
  'image/png': bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a]),
  'image/gif': bytes('GIF89a'),
  'image/webp': bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 '),
  'image/avif': bytes([0, 0, 0, 0x20], 'ftypavif', [0, 0, 0, 0], 'mif1'),
  'video/mp4': bytes([0, 0, 0, 0x18], 'ftypisom'),
  'video/webm': bytes([0x1a, 0x45, 0xdf, 0xa3]),
  'application/pdf': bytes('%PDF-1.7')
}
for (const [type, head] of Object.entries(heads)) {
  assert.ok(looksLike(type, head), `a real ${type} passes`)
  for (const other of Object.keys(heads)) if (other !== type && !(type === 'image/avif' && other === 'video/mp4')) assert.ok(!looksLike(other, head), `a ${type} is not taken as ${other}`)
}
for (const fake of [bytes('<html><script>'), bytes('<svg onload=x>'), bytes('MZ'), bytes('')]) assert.ok(!looksLike('image/png', fake) && !looksLike('application/pdf', fake))
assert.ok(!looksLike('image/svg+xml', bytes('<svg/>')), 'an SVG is checked as text, not here')

const svgOk = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"/></defs><path d="M0 0h10v10z" fill="url(#g)"/><use href="#a"/></svg>',
  '\uFEFF<?xml version="1.0"?>\n<!-- made by an editor -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg width="1"></svg>'
]
for (const svg of svgOk) assert.ok(safeSvg(svg), `a plain drawing passes: ${svg.slice(0, 40)}`)
const svgBad = [
  '<svg><script>alert(1)</script></svg>', '<svg onload="x"></svg>', '<svg><g ONCLICK = "x"/></svg>', '<svg><a href="https://evil.example">x</a></svg>',
  '<svg><a xlink:href="javascript:alert(1)"/></svg>', '<svg><foreignObject><div/></foreignObject></svg>', '<html><svg></svg></html>',
  '<svg><style>@import url(https://x.example/a.css)</style></svg>', '<svg><image href="data:image/png;base64,AA"/></svg>',
  '<!DOCTYPE svg [<!ENTITY x "y">]><svg/>', '<svg><set attributeName="href" to="#x"/></svg>', '<svg><iframe/></svg>', 'just text'
]
for (const svg of svgBad) assert.ok(!safeSvg(svg), `refused: ${svg}`)
console.log('✓ a file is what it says it is, and an SVG is only a drawing')
// The storage bucket was created with a 50 MB limit (see the migration): nothing here may ask for more.
for (const kind of Object.keys(SITE_MEDIA_LIMITS)) assert.ok(SITE_MEDIA_LIMITS[kind] <= 52428800, `${kind} fits in the bucket`)
const migration = readFileSync('supabase/migrations/20270104000100_website_files_pages.sql', 'utf8')
for (const t of SITE_MEDIA_TYPES) {
  assert.ok(migration.includes(`'${t.type}'`), `the bucket takes ${t.type}`)
  assert.ok(new RegExp(`\\(([a-z0-9]+\\|)*${t.ext}(\\|[a-z0-9]+)*\\)`).test(migration), `the database takes names ending in .${t.ext}`)
}
console.log('✓ kinds of file')

// ---------- Smaller copies ----------
assert.deepEqual(mediaWidthsFor(2560), [1280, 640])
assert.deepEqual(mediaWidthsFor(1280), [640], 'no copy as wide as the picture itself')
assert.deepEqual(mediaWidthsFor(1000), [640])
assert.deepEqual(mediaWidthsFor(640), [])
assert.deepEqual(mediaWidthsFor(null), [])
assert.deepEqual([...SITE_MEDIA_WIDTHS], [...SITE_MEDIA_WIDTHS].sort((a, b) => b - a), 'widest first')
assert.equal(mediaPath('shop.webp'), 'shop.webp')
assert.equal(mediaPath('shop.webp', 640), 'w640/shop.webp')
console.log('✓ smaller copies')

// ---------- File names ----------
assert.equal(cleanMediaBase('Flower Shop – Hong Kong (final).JPG'), 'flower-shop-hong-kong-final')
assert.equal(cleanMediaBase('IMG_1234.jpeg'), 'img-1234')
assert.equal(cleanMediaBase('Café & Crème brûlée.png'), 'cafe-and-creme-brulee', 'accents are dropped, not the letters')
assert.equal(cleanMediaBase('  --hello__world--  '), 'hello-world')
assert.equal(cleanMediaBase('花店.jpg'), '', 'a name with no English letters or numbers gives nothing')
assert.equal(cleanMediaBase('花店 hong kong 2026.jpg'), 'hong-kong-2026')
assert.equal(cleanMediaBase('report.final.v2.pdf'), 'report-final-v2')
assert.equal(cleanMediaBase('../../etc/passwd'), 'etc-passwd', 'nothing that could leave the folder')
assert.equal(cleanMediaBase('a.php.jpg'), 'a-php')
const longName = cleanMediaBase(`${'very-long-name-'.repeat(12)}.png`)
assert.ok(longName.length <= SITE_MEDIA_NAME_MAX && !longName.endsWith('-') && longName.length > 20)
assert.ok(cleanMediaBase('x'.repeat(300)).length <= SITE_MEDIA_NAME_MAX)
for (const name of ['Flower Shop.JPG', 'a.b.c', 'ÀÉÎ', 'x'.repeat(200), 'hello world 2', 'w640/shop']) {
  const base = cleanMediaBase(name)
  if (base) assert.ok(isMediaFileName(`${base}.webp`), `"${name}" becomes a valid name`)
  assert.equal(cleanMediaBase(base), base, 'cleaning twice changes nothing')
}
assert.deepEqual(splitMediaName('flower-shop.webp'), { base: 'flower-shop', ext: 'webp' })
assert.deepEqual(splitMediaName('flower-shop'), { base: 'flower-shop', ext: '' })
assert.deepEqual(splitMediaName('notes.txt'), { base: 'notes.txt', ext: '' }, 'an ending we do not take is part of the name')
assert.ok(isMediaFileName('flower-shop-2.webp'))
for (const bad of ['Flower.webp', 'flower shop.webp', 'flower.exe', 'flower', '-flower.webp', 'flower-.webp', 'a/b.webp', '../b.webp', 'flower.webp.exe', 'flower..webp', '.webp']) assert.ok(!isMediaFileName(bad), `${bad} is refused`)
// The database has the same rule as the code.
const rule = /file_name ~ '([^']+)'/.exec(migration)
assert.ok(rule, 'the migration checks file names')
for (const name of ['flower-shop-2.webp', 'a.jpg', 'x1.pdf']) assert.ok(new RegExp(rule[1]).test(name) && isMediaFileName(name))
for (const name of ['Flower.webp', 'a b.jpg', 'a.exe', '-a.jpg', 'a/b.jpg']) assert.ok(!new RegExp(rule[1]).test(name) && !isMediaFileName(name))

assert.equal(freeMediaName('photo', 'webp', new Set()), 'photo.webp')
assert.equal(freeMediaName('photo', 'webp', new Set(['photo.webp'])), 'photo-2.webp')
assert.equal(freeMediaName('photo', 'webp', new Set(['photo.webp', 'photo-2.webp', 'photo-3.webp'])), 'photo-4.webp')
assert.equal(freeMediaName('photo', 'jpg', new Set(['photo.webp'])), 'photo.jpg', 'another ending is another name')
const full = 'a'.repeat(SITE_MEDIA_NAME_MAX)
assert.ok(isMediaFileName(freeMediaName(full, 'webp', new Set([`${full}.webp`]))), 'a numbered name is still short enough')

assert.equal(altFromName('flower-shop-hong-kong.webp'), 'Flower shop hong kong')
assert.equal(altFromName('img-1234.jpg'), 'Img')
assert.equal(altFromName('1234.jpg'), '')
assert.equal(fileSizeText(0), '0 B')
assert.equal(fileSizeText(1536), '1.5 KB')
assert.equal(fileSizeText(310 * 1024), '310 KB')
assert.equal(fileSizeText(4.25 * 1024 * 1024), '4.3 MB')
assert.equal(fileSizeText(null), '–')
console.log('✓ file names')

// ---------- Links to a file inside a guide ----------
const base = 'https://abc.supabase.co/storage/v1/object/public/site-media'
const guide = [
  'Intro text.',
  `![A shop](${base}/shop.webp)`,
  `![Small](${base}/w640/shop.webp?v=3)`,
  `![Other](${base}/shop.webp.png) and ![Other](${base}/shop-2.webp) and ![x](${base}/my-shop.webp)`,
  `[a link](https://example.com/shop.webp)`
].join('\n\n')
assert.ok(linksToMedia(guide, base, 'shop.webp'))
assert.ok(linksToMedia(guide, base, 'shop-2.webp'))
assert.ok(!linksToMedia(guide, base, 'hop.webp'), 'part of a name is not the name')
assert.ok(!linksToMedia(guide, base, 'shop.web'))
assert.ok(!linksToMedia(`![x](https://example.com/shop.webp)`, base, 'shop.webp'), 'a file somewhere else with the same name')

const renamed = relinkMedia(guide, base, 'shop.webp', { fileName: 'flower-shop.webp', version: 1 })
assert.ok(renamed.includes(`![A shop](${base}/flower-shop.webp)`))
assert.ok(renamed.includes(`![Small](${base}/w640/flower-shop.webp)`), 'the smaller copy follows, and the old version number goes')
assert.ok(renamed.includes(`${base}/shop.webp.png`) && renamed.includes(`${base}/shop-2.webp`) && renamed.includes(`${base}/my-shop.webp`), 'other files are left alone')
assert.ok(renamed.includes('https://example.com/shop.webp'), 'links to other websites are left alone')
assert.ok(!linksToMedia(renamed, base, 'shop.webp'))

const replaced = relinkMedia(guide, base, 'shop.webp', { fileName: 'shop.webp', version: 4 })
assert.ok(replaced.includes(`(${base}/shop.webp?v=4)`) && replaced.includes(`(${base}/w640/shop.webp?v=4)`), 'a replaced file gets its new version number')
assert.equal(relinkMedia(replaced, base, 'shop.webp', { fileName: 'shop.webp', version: 4 }), replaced, 'doing it twice changes nothing')
// The new picture is too small to have a 640 copy: the link then leads to the picture itself.
const smaller = relinkMedia(guide, base, 'shop.webp', { fileName: 'shop.webp', version: 5, widths: [] })
assert.ok(smaller.includes(`![Small](${base}/shop.webp?v=5)`) && !smaller.includes('w640/shop.webp'))
assert.ok(relinkMedia(guide, base, 'shop.webp', { fileName: 'shop.webp', version: 5, widths: [640] }).includes(`${base}/w640/shop.webp?v=5`))
assert.equal(relinkMedia('No pictures here.', base, 'shop.webp', { fileName: 'x.webp', version: 1 }), 'No pictures here.')
// A name is used as it is written, never as a pattern.
assert.ok(!linksToMedia(`${base}/shopXwebp`, base, 'shop.webp'))
console.log('✓ links to files')

// ---------- The list of public pages ----------
const paths = SITE_PAGES.map(p => p.path)
assert.equal(new Set(paths).size, paths.length, 'every page is listed once')
assert.equal(paths[0], '/', 'the home page comes first')
for (const p of SITE_PAGES) {
  assert.ok(/^\/([a-z0-9-]+(\/[a-z0-9-]+)*)?$/.test(p.path), `${p.path} is a clean address`)
  assert.ok(p.name && p.summary && p.title && p.description, `${p.path} has all its text`)
  assert.ok(p.priority > 0 && p.priority <= 1)
  assert.ok(p.title.length <= SEO_TITLE.max && p.description.length <= SEO_DESCRIPTION.max, `${p.path}: the original text could be saved again`)
  // Words in curly braces are only used where the page says what they stand for.
  for (const v of [...pageTextValues(p.title), ...pageTextValues(p.description)]) assert.ok(p.values?.[v], `${p.path} explains {${v}}`)
  // Private pages must never be listed.
  assert.ok(!/^\/(admin|dashboard|api|login|signup|scan|account)(\/|$)/.test(p.path), `${p.path} is a public page`)
  // Each listed page exists as a file, and takes its title from this list.
  const insight = p.path.startsWith('/research/') && researchInsightBySlug(p.path.slice('/research/'.length))
  const file = insight ? 'app/pages/research/[slug].vue' : p.path === '/' ? 'app/pages/index.vue' : [`app/pages${p.path}.vue`, `app/pages${p.path}/index.vue`].find(existsSync)
  assert.ok(file, `${p.path} has a page file`)
  const source = readFileSync(file, 'utf8')
  if (insight) assert.match(source, /useSeoPage\(\{\s*path,\s*everyLanguage: true,[^}]*tx\(insight\.title\)/, `${file} translates the research title`)
  else assert.ok(source.includes(`useSeoPage({`) && source.includes(`path: '${p.path}'`), `${file} reads its title from the list`)
  assert.ok(!/useSeoMeta\(\{\s*title:/.test(source), `${file} does not set a title of its own`)
}
// A page that is not on the list has no text here, so it must bring its own title (or it would show none).
const pageFiles = (dir, at = '') => readdirSync(join('app/pages', dir), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? pageFiles(join(dir, e.name), `${at}/${e.name}`) : e.name.endsWith('.vue') ? [e.name === 'index.vue' ? at || '/' : `${at}/${e.name.slice(0, -4)}`] : [])
const sourceOf = p => readFileSync([`app/pages${p}.vue`, `app/pages${p}/index.vue`].find(existsSync), 'utf8')
const unlisted = pageFiles('').filter(p => p !== '/' && !p.includes('[') && !paths.includes(p))
const noTitle = unlisted.filter(p => sourceOf(p).includes('useSeoPage(') && !/useSeoPage\(\{[^)]*\btitle:/.test(sourceOf(p)))
assert.deepEqual(noTitle, [], 'a page that takes its title from the list is on the list')

assert.equal(cleanPagePath('/pricing/'), '/pricing')
assert.equal(cleanPagePath('/pricing?plan=growth#faq'), '/pricing')
assert.equal(cleanPagePath('/'), '/')
assert.equal(cleanPagePath(''), '/')
assert.equal(sitePage('/pricing/').path, '/pricing')
assert.equal(sitePage('/admin'), undefined)
assert.ok(isGuidePath('/learn/what-is-seo'))
assert.ok(!isGuidePath('/learn/how-we-test'), 'a listed page under /learn is not a guide')
assert.ok(!isGuidePath('/learn') && !isGuidePath('/learn/') && !isGuidePath('/learn/a/b') && !isGuidePath('/learn/What-Is') && !isGuidePath('/blog/what-is-seo'))
assert.ok(!isGuidePath(`/learn/${'a'.repeat(100)}`))
assert.ok(isEditablePage('/') && isEditablePage('/pricing') && isEditablePage('/learn/what-is-seo'))
for (const p of ['/admin', '/admin/website', '/dashboard', '/dashboard/articles', '/login', '/api/site/content', '/nothing-here', "/learn/x' or 1=1"]) assert.ok(!isEditablePage(p), `${p} cannot be edited`)
assert.deepEqual(guideSeo({ title: 'What is SEO?', description: 'A plain guide.' }), { title: 'What is SEO?', description: 'A plain guide.' }, 'a guide\'s title has no brand name after it')
assert.equal(guideSeo({ title: 'T', description: '', takeaways: ['First point.', 'Second.'] }).description, 'First point.', 'no summary: the first takeaway')
assert.equal(guideSeo({ title: 'T' }).description, '')
// Every English guide's title and description are short enough for a search result to show them whole.
for (const file of readdirSync('content/learn').filter(f => f.endsWith('.md'))) {
  const front = readFileSync(join('content/learn', file), 'utf8').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ''
  const text = pattern => JSON.parse(front.match(pattern)?.[1] ?? '""')
  const seo = guideSeo({ title: text(/^title: (".*")$/m), description: text(/^description: (".*")$/m), takeaways: [text(/^takeaways:\n\s+- (".*")$/m)] })
  assert.ok(seo.title && seo.title.length <= SEO_TITLE.good, `content/learn/${file}: the title is ${seo.title.length} characters long, and a search result shows ${SEO_TITLE.good}`)
  assert.ok(seo.description && seo.description.length <= SEO_DESCRIPTION.good, `content/learn/${file}: the description is ${seo.description.length} characters long, and a search result shows ${SEO_DESCRIPTION.good}`)
}
// One ending for every page title, every page has a unique title, and every English title/description fits search limits.
const sampleValues = { fromPrice: '$39', guides: 36 }
assert.equal(new Set(SITE_PAGES.map(p => p.title)).size, SITE_PAGES.length, 'every public page has a unique title')
for (const p of SITE_PAGES) {
  assert.ok(!p.title.includes(' | '), `${p.path}: the title ends with " — PostingExpress.ai", not with " | PostingExpress.ai"`)
  const filledTitle = fillPageText(p.title, sampleValues)
  const filledDesc = fillPageText(p.description, sampleValues)
  assert.ok(filledTitle.length >= SEO_TITLE.min && filledTitle.length <= SEO_TITLE.good, `${p.path}: title is ${filledTitle.length} chars (keep ${SEO_TITLE.min}–${SEO_TITLE.good})`)
  assert.ok(filledDesc.length >= SEO_DESCRIPTION.min && filledDesc.length <= SEO_DESCRIPTION.good, `${p.path}: description is ${filledDesc.length} chars (keep ${SEO_DESCRIPTION.min}–${SEO_DESCRIPTION.good})`)
}
console.log('✓ public pages')

// ---------- Title and description text ----------
assert.equal(fillPageText('{guides} free guides', { guides: 14 }), '14 free guides')
assert.equal(fillPageText('{guides} guides, {other} things', { guides: 14 }), '14 guides, {other} things', 'an unknown word stays as it is')
assert.equal(fillPageText('No values here'), 'No values here')
assert.equal(fillPageText('Prices from {$39}', { guides: 1 }), 'Prices from {$39}')
assert.deepEqual(pageTextValues('{guides} of {guides} and {total}'), ['guides', 'total'])
const learn = sitePage('/learn')
assert.ok(pageTextValues(learn.description).includes('guides'))

const okTitle = 'Pricing for small businesses — PostingExpress.ai'
const okDescription = 'Simple, transparent pricing for small businesses. Start getting found on Google from $39 a month.'
assert.equal(pageTextProblem('title', okTitle), null)
assert.equal(pageTextProblem('description', okDescription), null)
assert.match(pageTextProblem('title', 'Short'), /too short/)
assert.match(pageTextProblem('title', 'x'.repeat(SEO_TITLE.max + 1)), /too long/)
assert.equal(pageTextProblem('title', 'x'.repeat(SEO_TITLE.max)), null)
assert.match(pageTextProblem('description', 'Too short.'), /too short/)
assert.match(pageTextProblem('description', 'x'.repeat(SEO_DESCRIPTION.max + 1)), /too long/)
assert.match(pageTextProblem('title', 'Pricing <script>alert(1)</script>'), /cannot contain/)
assert.match(pageTextProblem('description', `${okDescription}\nSecond line`), /one line/)
assert.match(pageTextProblem('description', `{guides} ${okDescription}`), /\{guides\}/, 'a page that cannot fill a word in refuses it')
assert.equal(pageTextProblem('description', `{guides} ${okDescription}`, learn), null, 'the Learn page can')
assert.match(pageTextProblem('description', `{pages} ${okDescription}`, learn), /\{pages\}/)
assert.ok(SEO_TITLE.min < SEO_TITLE.good && SEO_TITLE.good < SEO_TITLE.max)
assert.ok(SEO_DESCRIPTION.min < SEO_DESCRIPTION.good && SEO_DESCRIPTION.good < SEO_DESCRIPTION.max)
console.log('✓ title and description text')

// ---------- Picture spots ----------
const spotIds = SITE_SLOTS.map(s => s.id)
assert.equal(new Set(spotIds).size, spotIds.length, 'every spot is listed once')
assert.equal(SITE_SLOTS.length, 4, 'the 3 section photos of the home page and the cover photo of its sample article')
assert.equal(new Set(SITE_SLOTS.map(s => s.fileName)).size, SITE_SLOTS.length, 'no two copies would get the same file name')
// The database has the same rule for a spot's id as the list.
const spotRule = /slot ~ '([^']+)' and char_length\(slot\) <= (\d+)/.exec(readFileSync('supabase/migrations/20270105000100_website_picture_spots.sql', 'utf8'))
assert.ok(spotRule, 'the migration checks spot ids')
const source = path => readFileSync(path === '/' ? 'app/pages/index.vue' : [`app/pages${path}.vue`, `app/pages${path}/index.vue`].find(existsSync), 'utf8')
for (const s of SITE_SLOTS) {
  assert.ok(new RegExp(spotRule[1]).test(s.id) && s.id.length <= Number(spotRule[2]), `the database takes the id ${s.id}`)
  assert.ok(s.name.length > 5 && s.pages.length > 0)
  // What "Copy into the library" would save: a name the library takes as it is, and an alt text of a good length.
  assert.equal(cleanMediaBase(s.fileName), s.fileName, `${s.id}: the suggested file name is already clean`)
  assert.ok(s.alt.length >= 10 && s.alt.length <= SITE_MEDIA_ALT_MAX, `${s.id}: the suggested alt text`)
  if ('file' in s.original) {
    assert.ok(existsSync(join('public', s.original.file)), `${s.original.file} exists`)
    for (const copy of slotOriginalCopies(s)) assert.ok(existsSync(join('public', copy.url)), `${copy.url} exists`)
  } else assert.match(s.original.unsplash, /^\d+-[0-9a-f]+$/, `${s.id}: a stock photo id`)
  for (const p of s.pages) {
    assert.ok(sitePage(p), `${s.id} is on a public page (${p})`)
    assert.ok(source(p).includes(`'${s.id}'`) || source(p).includes(`"${s.id}"`), `${p} shows ${s.id}`)
  }
}
// The pages that have spots show them through SitePicture and no longer name a photo themselves.
for (const p of new Set(SITE_SLOTS.flatMap(s => s.pages))) {
  assert.ok(source(p).includes('<SitePicture '), `${p} uses SitePicture`)
  // Decorative mascots live under /images/postingexpress-mascot*; photo spots must go through SitePicture only.
  assert.ok(!/images\.unsplash\.com|src="\/images\/(?!postingexpress-mascot)/.test(source(p)), `${p} names no photo of its own`)
  // Every spot a page shows is on the list, and listed for that page.
  for (const [, id] of source(p).matchAll(/['"]((?:person|home-photo)-[a-z0-9-]+)['"]/g)) assert.ok(siteSlot(id)?.pages.includes(p), `${id} is listed for ${p}`)
}
assert.equal(siteSlot('not-a-spot'), undefined)
assert.deepEqual(siteSlotsOn('/results'), [], 'the Results page has no photos since its "Before and after" section was removed')
assert.equal(siteSlot('person-mei-ling-chan'), undefined)
assert.ok(!readFileSync('app/pages/results.vue', 'utf8').includes('<SitePicture '), 'so it shows no picture spot')
assert.deepEqual(siteSlotsOn('/').map(s => s.id), ['home-photo-cafe', 'home-photo-helper', 'home-photo-city', 'home-photo-article-cover'], 'the faces next to reviews are not spots: each review has its writer\'s own picture')
assert.deepEqual(siteSlotsOn('/pricing'), [])
// The JPG master is the library-copy source; public pages use the WebP copies instead.
assert.equal(slotOriginalUrl(siteSlot('home-photo-cafe')), '/images/cafe-owner-waiting-for-customers.jpg')
assert.equal(slotOriginalUrl(siteSlot('home-photo-cafe'), 80, 1.15), '/images/cafe-owner-waiting-for-customers.jpg', 'a file of our own has one JPG master')
assert.equal(slotCopyUrl(siteSlot('home-photo-city')), '/images/customers-searching-on-their-phones.jpg')
assert.deepEqual([...slotOriginalWidths(siteSlot('home-photo-cafe'))], [640, 1280])
assert.equal(slotOriginalDisplayUrl(siteSlot('home-photo-cafe')), '/images/cafe-owner-waiting-for-customers-640.webp')
assert.equal(slotOriginalSrcset(siteSlot('home-photo-helper')), '/images/marketing-helper-at-her-laptop-640.webp 640w, /images/marketing-helper-at-her-laptop-1280.webp 1280w')

// A library picture on a page: its address, and what the browser is offered to choose from.
assert.equal(mediaUrl(base, 'shop.webp', 1), `${base}/shop.webp`)
assert.equal(mediaUrl(base, 'shop.webp', 3), `${base}/shop.webp?v=3`)
assert.equal(mediaUrl(base, 'shop.webp', 3, 640), `${base}/w640/shop.webp?v=3`)
const picture = { url: `${base}/shop.webp`, alt: 'A shop', width: 2000, height: 1500, copies: [{ width: 640, url: `${base}/w640/shop.webp` }, { width: 1280, url: `${base}/w1280/shop.webp` }] }
assert.equal(pictureSrcset(picture), `${base}/w640/shop.webp 640w, ${base}/w1280/shop.webp 1280w, ${base}/shop.webp 2000w`)
assert.equal(pictureSrcset({ ...picture, copies: [] }), '', 'a small picture has nothing to choose from')
assert.equal(pictureSrcset({ ...picture, width: null }), '', 'nor one whose size is unknown')
console.log('✓ picture spots')

// ---------- The visible text of the pages ----------
// The lists of text in shared/pages/: every one belongs to a public page and could be saved again as it is.
assert.ok(PAGE_TEXTS.length >= 1 && pageTextDef('/')?.path === '/' && pageTextDef('/?preview=1')?.path === '/', 'the home page has a list of text')
assert.equal(pageTextDef('/admin'), undefined)
assert.equal(new Set(PAGE_TEXTS.map(d => d.path)).size, PAGE_TEXTS.length, 'one list of text per page')
for (const def of PAGE_TEXTS) {
  const at = `the text of ${def.path}`
  assert.ok(sitePage(def.path), `${at} belongs to a public page`)
  const items = pageTextItems(def)
  assert.equal(new Set(def.sections.map(s => s.id)).size, def.sections.length, `${at}: every section is listed once`)
  assert.equal(new Set(items.map(i => i.id)).size, items.length, `${at}: every field is listed once`)
  for (const s of def.sections) assert.ok(s.name && s.fields.length, `${at}: section ${s.id} has a name and fields`)
  for (const item of items) {
    assert.match(item.id, /^[a-z][A-Za-z0-9]*$/, `${at}: ${item.id} is a plain id`)
    assert.ok(item.label.length > 2, `${at}: ${item.id} has a label`)
    const boxes = item.kind === 'list' ? item.original.flatMap(row => item.columns.map(c => [c, row[c.id], row])) : [[item, item.original]]
    if (item.kind === 'list') {
      assert.ok(item.rowName && item.columns.length && item.original.length, `${at}: list ${item.id} has rows`)
      assert.equal(new Set(item.columns.map(c => c.id)).size, item.columns.length)
      assert.equal(pageListProblem(item, item.original), null)
      for (const row of item.original) assert.deepEqual(Object.keys(row).sort(), item.columns.map(c => c.id).sort(), `${at}: list ${item.id} has exactly its columns in every row`)
    }
    for (const [box, text] of boxes) {
      assert.equal(typeof text, 'string', `${at}: ${item.id} is text`)
      assert.equal(tidyPageText(text, box.kind), text, `${at}: "${text.slice(0, 40)}" is already tidy`)
      assert.equal(pageBoxProblem(box, text), null, `${at}: "${text.slice(0, 40)}" could be saved again`)
      // Words in curly braces: either marks, or something the page says it fills in.
      if (!box.marks) for (const v of pageTextValues(text)) assert.ok(def.values?.[v], `${at} explains {${v}}`)
    }
  }
  // Nothing saved: the page shows exactly the originals, and that is not a change.
  const whole = resolvePageText(def)
  assert.deepEqual(checkPageText(def, whole), { text: {}, problems: [] }, `${at}: the originals are not a change`)
  for (const item of items) assert.deepEqual(whole[item.id], item.original)

  // The page's file uses every field, with the right kind, and nothing that is not in the list.
  const file = def.path === '/' ? 'app/pages/index.vue' : [`app/pages${def.path}.vue`, `app/pages${def.path}/index.vue`].find(existsSync)
  const page = readFileSync(file, 'utf8')
  assert.ok(page.includes('usePageText('), `${file} reads its text from the list`)
  const used = [...page.matchAll(/\b(t|rows|lines)(?:<[^>()]*>)?\('([A-Za-z0-9]+)'\)/g)].map(m => ({ how: m[1], id: m[2] }))
  for (const u of used) {
    const item = items.find(i => i.id === u.id)
    assert.ok(item, `${file} uses ${u.id}, which is in the list`)
    assert.equal(item.kind === 'list', u.how !== 't', `${file} reads ${u.id} as what it is (${item.kind})`)
    if (u.how === 'lines') assert.deepEqual(item.columns.map(c => c.id), ['text'], `${u.id} is a list of single lines`)
  }
  for (const item of items) assert.ok(used.some(u => u.id === item.id), `${file} shows ${item.id}`)
}

// How typed text is tidied.
assert.equal(tidyPageText('  Two   spaces\nand a line break  ', 'line'), 'Two spaces and a line break', 'a line is one line')
assert.equal(tidyPageText(' First line \r\n second line \n\n\n\n third ', 'text'), 'First line\nsecond line\n\nthird', 'a paragraph keeps its line breaks')
assert.equal(tidyPageText(42, 'line'), null)
assert.equal(tidyPageText(null, 'text'), null)

// What can be saved in one box.
const lineBox = pageLine('title', 'Heading', 'Original heading')
const textBox = pageParagraph('intro', 'Intro', 'Original intro.')
assert.equal(pageBoxProblem(lineBox, 'A new heading'), null)
assert.match(pageBoxProblem(lineBox, ''), /cannot be empty/)
assert.equal(pageBoxProblem(pageLine('x', 'Optional', '', { optional: true }), ''), null, 'a box that may be empty')
assert.match(pageBoxProblem(lineBox, 'x'.repeat(PAGE_TEXT_LIMITS.line + 1)), /too long/)
assert.equal(pageBoxProblem(lineBox, 'x'.repeat(PAGE_TEXT_LIMITS.line)), null)
assert.match(pageBoxProblem(textBox, 'x'.repeat(PAGE_TEXT_LIMITS.text + 1)), /too long/)
assert.match(pageBoxProblem(lineBox, 'Hidden\u0007bell'), /hidden character/)
assert.equal(pageBoxProblem(lineBox, 'Angle <b>brackets</b> & "quotes" are just text'), null, 'no HTML is understood, so none needs refusing')
assert.equal(pageBoxProblem(textBox, 'See [our prices](/pricing) or [this site](https://example.com/a?b=1).'), null)
assert.match(pageBoxProblem(textBox, 'Click [here](javascript:alert(1))'), /link address/)
assert.match(pageBoxProblem(textBox, 'Click [here](pricing)'), /link address/)
assert.match(pageBoxProblem(textBox, 'Click [here](//evil.example)'), /link address/)
assert.equal(pageBoxProblem(lineBox, 'Click [here](javascript:alert(1))'), null, 'a plain line shows it as typed, so it is harmless there')
const markBox = pageLine('m', 'Heading with marks', 'More {customers}', { marks: true })
assert.equal(pageBoxProblem(markBox, 'More {customers} from {{AI}}, and none here'), null)
for (const odd of ['More {customers from AI', 'More customers} from AI', 'More {{customers} from AI', 'More {} from AI']) {
  assert.match(pageBoxProblem(markBox, odd), /curly brace/, `"${odd}" would show a stray brace`)
}
assert.equal(pageBoxProblem(lineBox, 'A lone { is just a sign in a plain line'), null)
assert.ok(isRichBox(textBox) && !isRichBox(lineBox) && isRichBox(pageLine('a', 'A', 'a', { rich: true })) && isRichBox(pageLine('a', 'A', 'a', { marks: true })))
for (const ok of ['/pricing', '/', '#faq', 'https://example.com', 'http://example.com/a', 'mailto:hello@example.com', 'tel:+85212345678']) assert.ok(isSafeLink(ok), `${ok} is a link`)
for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', '//evil.example', 'pricing', '', 'https://', '/a b', 'https://example.com/"onmouseover="x', 'vbscript:x', ' /pricing']) assert.ok(!isSafeLink(bad), `${bad || 'nothing'} is not a link`)

// Checking everything typed for a page.
const def = {
  path: '/zz', sections: [
    { id: 'top', name: 'Top', fields: [lineBox, textBox, pageLine('note', 'Note', '', { optional: true })] },
    { id: 'lists', name: 'Lists', fields: [
      pageList('faqs', 'Questions', 'question', [pageColumn('q', 'Question'), pageColumn('a', 'Answer', 'text')], [{ q: 'Q1?', a: 'A1.' }, { q: 'Q2?', a: 'A2.' }]),
      pageLines('steps', 'Steps', 'step', ['One', 'Two', 'Three'], { fixed: true })
    ] }
  ]
}
assert.deepEqual(checkPageText(def, {}), { text: {}, problems: [] })
assert.deepEqual(checkPageText(def, null), { text: {}, problems: [] })
assert.deepEqual(checkPageText(def, 'nonsense'), { text: {}, problems: [] })
assert.deepEqual(checkPageText(def, { title: 'Original heading', intro: '  Original intro. ' }).text, {}, 'text that equals the original is not a change')
let checked = checkPageText(def, { intro: 'New intro.', title: ' New   heading ', unknown: 'x', note: 'A note' })
assert.deepEqual(checked.problems, [])
assert.deepEqual(Object.keys(checked.text), ['title', 'intro', 'note'], 'known fields only, in the order of the page')
assert.equal(checked.text.title, 'New heading')
checked = checkPageText(def, { title: '', intro: 'Fine.' })
assert.deepEqual(checked.text, { intro: 'Fine.' }, 'a field with a problem is left out')
assert.equal(checked.problems.length, 1)
assert.equal(checked.problems[0].id, 'title')
assert.equal(checked.problems[0].where, 'Top, Heading')
assert.equal(checkPageText(def, { title: 7 }).problems[0].message, 'This is not text.')

// Lists: rows can be changed, added, removed and reordered, unless the list is fixed.
const moreFaqs = [{ q: 'Q2?', a: 'A2.' }, { q: 'Q1?', a: 'A1.' }, { q: 'Q3?', a: 'A3 with **bold**.', extra: 'dropped' }]
checked = checkPageText(def, { faqs: moreFaqs })
assert.deepEqual(checked.problems, [])
assert.deepEqual(checked.text.faqs, [{ q: 'Q2?', a: 'A2.' }, { q: 'Q1?', a: 'A1.' }, { q: 'Q3?', a: 'A3 with **bold**.' }], 'only the list\'s own columns are kept')
assert.deepEqual(checkPageText(def, { faqs: [{ q: 'Q1?', a: 'A1.' }, { q: ' Q2? ', a: 'A2.' }] }).text, {}, 'the same rows are not a change')
checked = checkPageText(def, { faqs: [{ q: 'Q1?', a: '' }, { q: 'Q2?', a: 'A2.' }] })
assert.equal(checked.text.faqs, undefined)
assert.deepEqual(checked.problems.map(p => [p.id, p.row, p.column, p.where]), [['faqs', 0, 'a', 'Lists, Questions, question 1, Answer']])
assert.match(checkPageText(def, { faqs: [] }).problems[0].message, /at least one question/)
assert.match(checkPageText(def, { faqs: Array.from({ length: PAGE_TEXT_LIMITS.rows + 1 }, (_, i) => ({ q: `Q${i}?`, a: 'A.' })) }).problems[0].message, /at most/)
assert.equal(checkPageText(def, { faqs: 'not a list' }).problems[0].message, 'This is not a list.')
assert.equal(checkPageText(def, { faqs: [{ q: 'Q?', a: 'A.' }, 'not a row'] }).problems[0].message, 'This is not a list.')
assert.equal(checkPageText(def, { faqs: [{ q: 'Only a question' }] }).problems[0].column, 'a', 'a missing column is an empty box')
assert.deepEqual(checkPageText(def, { steps: [{ text: 'Uno' }, { text: 'Two' }, { text: 'Three' }] }).text.steps, [{ text: 'Uno' }, { text: 'Two' }, { text: 'Three' }])
assert.match(checkPageText(def, { steps: [{ text: 'One' }, { text: 'Two' }] }).problems[0].message, /always has 3 rows/, 'a fixed list keeps its number of rows')
assert.match(checkPageText(def, { steps: [{ text: 'One' }, { text: 'Two' }, { text: 'Three' }, { text: 'Four' }] }).problems[0].message, /always has 3 rows/)

// What a page may show of what is stored: broken parts are dropped, the rest is used.
assert.deepEqual(cleanPageText(def, { title: 'Kept', intro: '', faqs: [{ q: 'x' }], steps: [{ text: 'Uno' }, { text: 'Dos' }, { text: 'Tres' }], gone: 'field that no longer exists' }),
  { title: 'Kept', steps: [{ text: 'Uno' }, { text: 'Dos' }, { text: 'Tres' }] })
const resolved = resolvePageText(def, { title: 'Kept', faqs: [{ q: 'Only?', a: 'One.' }] })
assert.equal(resolved.title, 'Kept')
assert.equal(resolved.intro, 'Original intro.')
assert.equal(resolved.note, '')
assert.deepEqual(resolved.faqs, [{ q: 'Only?', a: 'One.' }])
assert.deepEqual(resolved.steps, [{ text: 'One' }, { text: 'Two' }, { text: 'Three' }])
resolved.steps[0].text = 'changed in the copy'
assert.equal(def.sections[1].fields[1].original[0].text, 'One', 'the originals are never handed out to be changed')
assert.ok(samePageText(def, { title: 'A', intro: 'B' }, { intro: 'B', title: ' A ' }), 'the same text in another order')
assert.ok(samePageText(def, {}, { title: 'Original heading' }))
assert.ok(!samePageText(def, { title: 'A' }, { title: 'B' }))
assert.ok(samePageText(def, null, {}))

// Reading the formatting.
assert.deepEqual(parseRichText('Plain words.'), [{ type: 'text', text: 'Plain words.' }])
assert.deepEqual(parseRichText('In plain words. **No tech skills needed.**'), [{ type: 'text', text: 'In plain words. ' }, { type: 'bold', nodes: [{ type: 'text', text: 'No tech skills needed.' }] }])
assert.deepEqual(parseRichText('**4.9/5** from 2,300+ shop owners'), [{ type: 'bold', nodes: [{ type: 'text', text: '4.9/5' }] }, { type: 'text', text: ' from 2,300+ shop owners' }])
assert.deepEqual(parseRichText('See [our prices](/pricing).'), [{ type: 'text', text: 'See ' }, { type: 'link', href: '/pricing', nodes: [{ type: 'text', text: 'our prices' }] }, { type: 'text', text: '.' }])
assert.deepEqual(parseRichText('[**bold link**](https://example.com)'), [{ type: 'link', href: 'https://example.com', nodes: [{ type: 'bold', nodes: [{ type: 'text', text: 'bold link' }] }] }])
assert.deepEqual(parseRichText('Click [here](javascript:alert(1)) now'), [{ type: 'text', text: 'Click [here](javascript:alert(1)) now' }], 'a link that is not allowed stays plain words')
assert.deepEqual(parseRichText('One\nTwo'), [{ type: 'text', text: 'One' }, { type: 'break' }, { type: 'text', text: 'Two' }])
assert.deepEqual(parseRichText('5 * 3 ** 2, a lone ** and {braces}'), [{ type: 'text', text: '5 * 3 ** 2, a lone ** and {braces}' }], 'signs that are not formatting stay as typed')
assert.deepEqual(parseRichText('<script>alert(1)</script> & <b>x</b>'), [{ type: 'text', text: '<script>alert(1)</script> & <b>x</b>' }], 'HTML is only ever text')
assert.deepEqual(parseRichText('More customers from {Google} & {{AI}}, while you sleep.', { marks: true }), [
  { type: 'text', text: 'More customers from ' }, { type: 'mark', nodes: [{ type: 'text', text: 'Google' }] }, { type: 'text', text: ' & ' },
  { type: 'mark2', nodes: [{ type: 'text', text: 'AI' }] }, { type: 'text', text: ', while you sleep.' }
])
assert.deepEqual(parseRichText('{Google} & {{AI}}'), [{ type: 'text', text: '{Google} & {{AI}}' }], 'braces are only marks where the field says so')
assert.deepEqual(parseRichText('An {unclosed brace and } a stray one', { marks: true }).map(n => n.type), ['text', 'mark', 'text'])
assert.equal(plainPageText('In plain words. **No tech skills needed.** See [our prices](/pricing).\nSecond line.'), 'In plain words. No tech skills needed. See our prices. Second line.')
assert.equal(plainPageText('More customers from {Google} & {{AI}}', { marks: true }), 'More customers from Google & AI')
// The rich originals of the home page come out as the page had them written.
const home = pageTextDef('/')
const homeOriginal = id => pageTextItems(home).find(i => i.id === id).original
assert.equal(plainPageText(homeOriginal('heroTitle'), { marks: true }), 'One idea. Posts for every market in Asia')
assert.deepEqual(parseRichText(homeOriginal('heroTitle'), { marks: true }).map(n => n.type), ['text', 'mark2'])
assert.deepEqual(parseRichText(homeOriginal('reviewsScore')).map(n => n.type), ['bold', 'text'])
assert.deepEqual(parseRichText(homeOriginal('showTitle'), { marks: true }).map(n => n.type), ['text', 'mark2'])
console.log('✓ page text')

// ---------- The number bubbles: work that waits ----------
// One on each tab of Website (Files, Pages, Reviews) and their sum next to "Website" in the admin menu, as for the Inbox.
const read = path => readFileSync(path, 'utf8')
const service = read('server/services/admin/website.ts')
assert.match(service, /export async function countSiteWaiting[^]*?from\('site_media'\)\.select\('id', \{ count: 'exact', head: true \}\)\.eq\('status', 'ready'\)\.eq\('kind', 'image'\)\.eq\('alt', ''\)/, 'Files: pictures that arrived and have no alt text')
assert.match(service, /export async function countSiteWaiting[^]*?const def = pageTextDef\(row\.path\)\s*\n\s*return !!def && !!draftOf\(def, row\.draft\)/, 'Pages: a draft counts the way the list of pages marks it')
assert.match(read('app/pages/admin/website/files.vue'), /const needsAlt = \(f: SiteMediaFile\) => f\.kind === 'image' && !f\.alt/, 'which is what "Missing alt text" shows')
const waitingApi = read('server/api/admin/website/waiting.get.ts')
assert.match(waitingApi, /requireStaff\(event, 'website\.view'\)[^]*countSiteWaiting\(event\)[^]*countWaitingReviews\(event\)/, 'one question for all three, for staff who can open Website')
const waitingState = read('app/composables/useWebsiteWaiting.ts')
assert.match(waitingState, /total = computed\(\(\) => waiting\.value\.files \+ waiting\.value\.pages \+ waiting\.value\.reviews\)/, 'the menu shows the three added up')
assert.match(waitingState, /if \(!can\('website\.view'\)\)/, 'staff who cannot open Website are not asked')
assert.match(waitingState, /\} catch \{/, 'a failed read keeps the last numbers')
const adminFrame = read('app/layouts/admin.vue')
assert.match(adminFrame, /v-if="n\.to === WEBSITE_PAGE && websiteTotal > 0"/, 'no bubble when nothing waits')
assert.match(adminFrame, /watch\(\(\) => \[route\.path, staff\.value\?\.id\], \(\) => \{ refreshWebsite\(\) \}\)[^]*setInterval\([^\n]*refreshWebsite\(\) \}, WEBSITE_BUBBLE_EVERY_MS\)/, 'read on every page change and every minute')
assert.ok(read('app/utils/admin.ts').includes("{ to: '/admin/website', label: 'Website'"), 'the menu entry the bubble sits on')
const tabs = read('app/components/admin/WebsiteTabs.vue')
for (const part of ['files', 'pages', 'reviews']) assert.match(tabs, new RegExp(`to: '/admin/website/${part}', [^\\n]*part: '${part}'`), `the ${part} tab has its own number`)
assert.match(tabs, /v-if="waiting\[t\.part\] > 0"/)
// Each screen keeps its own bubble right while work is done on it.
assert.match(read('app/pages/admin/website/files.vue'), /files\.value\.filter\(needsAlt\)\.length : null\), \(n\) => \{ if \(n !== null\) setWaiting\('files', n\) \}/)
assert.match(read('app/pages/admin/website/pages.vue'), /rows\.value\.filter\(r => r\.draft\)\.length : null\), \(n\) => \{ if \(n !== null\) setWaiting\('pages', n\) \}/)
assert.match(read('app/pages/admin/website/text.vue'), /data\.value = await call\(\)\s*\n\s*refreshWaiting\(\)/, 'saving, publishing or throwing away a draft')
console.log('✓ the number bubbles')

// ---------- Pages in other languages ----------
// What staff publish in English is translated by the server (server/services/admin/siteTranslate.ts). The rules it
// follows are plain logic in shared/utils/siteTranslate.ts, checked here.
{
  assert.ok(SITE_TRANSLATE.monthlyCapUsd > 0 && SITE_TRANSLATE.requestSeconds >= 10)
  assert.ok(!siteTranslateLanguages().some(l => l.code === 'en'), 'English is what is translated from')
  assert.ok(siteTranslateLanguages().every(l => l.status !== 'off'), 'only languages that are built, also one still being checked')
  assert.ok(!isSiteTranslateLanguage('en') && !isSiteTranslateLanguage('xx'))
  assert.ok(isSiteTranslateLanguage('zh-tw') && !isSiteTranslateLanguage('zh-hk'))
  for (const l of siteTranslateLanguages()) {
    assert.ok(isSiteTranslateLanguage(l.code))
    assert.ok(existsSync(`i18n/phrases/${l.code}.json`) && existsSync(`i18n/glossary/${l.code}.json`), `${l.code} has its own translations and word list`)
  }

  const def = {
    values: { rating: 'the average of the stars' },
    sections: [{ id: 'top', name: 'Top', fields: [
      pageLine('heading', 'Heading', 'More from {Google}', { marks: true }),
      pageLine('score', 'Score', '**{rating}/5** stars', { rich: true }),
      pageParagraph('intro', 'Intro', 'Hello there.'),
      pageLine('button', 'Button', 'Start'),
      pageLine('button2', 'Second button', 'Start'),
      pageList('faqs', 'Questions', 'question', [pageColumn('q', 'Question'), pageColumn('a', 'Answer', 'text', { optional: true })], [{ q: 'Why?', a: 'Because.' }, { q: 'How?', a: '' }])
    ] }]
  }
  const seo = { title: 'Home — PostingExpress.ai', description: 'What the page is about.', originalTitle: 'Home — PostingExpress.ai', originalDescription: 'What the page is about.' }
  const boxes = (text, over = {}) => sitePageBoxes({ ...seo, def, text, ...over })

  // The boxes of a page, in the order of the form. An empty box shows nothing, so it has no translation.
  const original = boxes({})
  assert.deepEqual(original.map(b => b.id), ['title', 'description', 'heading', 'score', 'intro', 'button', 'button2', 'faqs.0.q', 'faqs.0.a', 'faqs.1.q'])
  assert.ok(original.every(b => !b.changed), 'text as it is in the code is not staff\'s own wording')
  assert.deepEqual(original.map(b => b.kind), ['title', 'description', 'line', 'line', 'text', 'line', 'line', 'line', 'text', 'line'])
  assert.equal(original.find(b => b.id === 'faqs.0.a').label, 'Top, Questions, question 1, Answer')
  assert.deepEqual(sitePageBoxes(seo).map(b => b.id), ['title', 'description'], 'a page with no list of text has its title and description')
  const heading = boxes({ heading: 'Rated {rating} by {Google}' }).find(b => b.id === 'heading')
  assert.deepEqual([heading.marks, heading.values, heading.changed], [true, ['rating'], true], 'in a box with marks, only the page\'s own values are copied as they are')
  assert.equal(original.find(b => b.id === 'heading').values, undefined)
  assert.equal(original.find(b => b.id === 'score').rich, true)
  assert.deepEqual(siteEnglishTexts(original).map(b => b.id), ['title', 'description', 'heading', 'score', 'intro', 'button', 'faqs.0.q', 'faqs.0.a', 'faqs.1.q'], 'the same words in two boxes are one translation')

  // Which texts are translated: staff's own wording that has no translation yet.
  const none = () => false
  assert.deepEqual(textsToTranslate(original, none), [], 'text as it is in the code is translated with the rest of the website')
  const edited = boxes({ intro: 'Hello you.', button: 'Go', button2: 'Go' }, { title: 'A new title for the page' })
  assert.deepEqual(textsToTranslate(edited, none).map(b => b.english), ['A new title for the page', 'Hello you.', 'Go'])
  assert.deepEqual(textsToTranslate(edited, english => english === 'Go').map(b => b.english), ['A new title for the page', 'Hello you.'], 'a text that has a translation is left alone')
  const moved = boxes({ faqs: [{ q: 'How?', a: '' }, { q: 'Why?', a: 'Because.' }] })
  assert.deepEqual(textsToTranslate(moved, none), [], 'a row that only moved is still the text in the code')
  assert.equal(SITE_TRANSLATE.originalsToo, false)

  // "Needs a look": the box had another English before, and that one had a translation corrected by hand.
  assert.deepEqual([...previousEnglish(original, edited)], [['A new title for the page', ['Home — PostingExpress.ai']], ['Hello you.', ['Hello there.']], ['Go', ['Start', 'Start']]])
  assert.equal(previousEnglish(original, original).size, 0)
  assert.equal(previousEnglish(original, moved).size, 0, 'a text that moved to another box took its translation along')
  const added = boxes({ faqs: [{ q: 'Who?', a: 'We.' }, { q: 'Why?', a: 'Because.' }, { q: 'How?', a: '' }] })
  assert.equal(previousEnglish(original, added).size, 0, 'a new row on top replaces nothing')
  assert.equal(previousEnglish([], edited).size, 0)
  const previous = previousEnglish(original, edited)
  assert.equal(translationNeedsLook(previous.get('Hello you.'), new Set(['Hello there.'])), true)
  assert.equal(translationNeedsLook(previous.get('Hello you.'), new Set(['Start'])), false, 'the correction was in another box')
  assert.equal(translationNeedsLook(previous.get('Go'), new Set(['Start'])), true)
  assert.equal(translationNeedsLook(undefined, new Set(['Hello there.'])), false, 'a box that did not change')

  // Where the words visitors read come from. A saved translation wins over the website's own, as on the public page.
  assert.equal(siteTranslationFrom({ manual: true, needsLook: false }, true), 'manual')
  assert.equal(siteTranslationFrom({ manual: true, needsLook: true }, false), 'manual')
  assert.equal(siteTranslationFrom({ manual: false, needsLook: true }, true), 'look')
  assert.equal(siteTranslationFrom({ manual: false, needsLook: false }, true), 'auto')
  assert.equal(siteTranslationFrom(null, true), 'own')
  assert.equal(siteTranslationFrom(undefined, false), 'none')
  assert.deepEqual(SITE_TRANSLATION_LABELS, {
    own: 'From the website\'s own translation', auto: 'Translated automatically', manual: 'Corrected by hand', look: 'Needs a look',
    none: 'Not translated yet: visitors see the English'
  })
  const from = { 'Hello you.': 'look', 'Go': 'none', 'A new title for the page': 'auto' }
  assert.deepEqual(siteTranslationCounts(edited, english => from[english] ?? 'none'), { waiting: 1, look: 1 }, 'only staff\'s own wording waits here; "Go" is counted once')

  // What the AI is given.
  assert.equal(siteTranslateStyle('/'), 'marketing')
  for (const legal of ['/privacy', '/terms', '/cancellation-policy', '/data-deletion']) assert.equal(siteTranslateStyle(legal), 'legal')
  assert.deepEqual(toTranslateItem(heading, '/'), { english: 'Rated {rating} by {Google}', style: 'marketing', where: 'the page /: Top, Heading', marks: true, values: ['rating'] })
  assert.deepEqual(toTranslateItem(original[0], '/terms'), { english: 'Home — PostingExpress.ai', style: 'legal', where: 'the title of the page /terms, as shown in search results' })
  assert.equal(toTranslateItem(original.find(b => b.id === 'score'), '/').marks, undefined, 'without marks, a word in curly braces is a value')

  // A translation a person typed: the same limits as the English box, and the checks an automatic one has to pass.
  const score = original.find(b => b.id === 'score')
  const intro = original.find(b => b.id === 'intro')
  assert.equal(tidySiteTranslation(score, '  **{rating}/5**   顆星\n'), '**{rating}/5** 顆星')
  assert.equal(tidySiteTranslation(intro, 'a \n\n\n b '), 'a\n\nb')
  assert.equal(tidySiteTranslation(intro, 7), '')
  assert.equal(siteTranslationProblem(score, '**{rating}/5** 顆星'), null)
  assert.match(siteTranslationProblem(score, '**4.9/5** 顆星'), /^Keep \{rating\} in the translation exactly as it is in the English/, 'a value that went missing is said in plain words')
  assert.match(siteTranslationProblem(score, '{rating}/5 顆星'), /^This translation cannot be saved: the \*\*bold\*\* stars do not match the English\.$/)
  assert.match(siteTranslationProblem(score, ''), /^Write the translation first/)
  assert.match(siteTranslationProblem(intro, '你'.repeat(PAGE_TEXT_LIMITS.text + 1)), /too long/)
  assert.match(siteTranslationProblem(original[0], '首頁'.repeat(SEO_TITLE.max)), /too long/)
  assert.equal(siteTranslationProblem(original[0], '首頁 — PostingExpress.ai'), null, 'a title in Chinese may be shorter than an English one must be')
  assert.equal(siteTranslationProblem(original[0], '<b>首頁</b>'), 'The translation cannot contain < or >.')
  assert.equal(siteTranslationProblem(original[1], '這個頁面在講什麼。'), null)
  assert.equal(siteTranslationProblem(heading, '{Google} 給了 {rating} 分'), null)
  assert.match(siteTranslationProblem(heading, '{Google} 給了 4.9 分'), /^Keep \{rating\}/)
  assert.match(siteTranslationProblem(heading, 'Google 給了 {rating} 分'), /the \{braces\} do not match the English/)
  assert.match(siteTranslationProblem(heading, '{Google 給了 {rating} 分'), /curly brace is missing its partner/)
  assert.match(siteTranslationProblem({ kind: 'text', english: 'See [pricing](/pricing).' }, '請看[價格](javascript:alert)。'), /cannot be used/)
  assert.match(siteTranslationProblem({ kind: 'text', english: 'See [pricing](/pricing).' }, '請看[價格](/prices)。'), /\[link\]\(addresses\) do not match/)
  assert.match(siteTranslationProblem(intro, '你好。\n再見。'), /line breaks do not match/)

  // Telling staff what happened.
  const june = new Date('2027-06-15T12:00:00Z')
  assert.equal(siteTranslateBlock(false, june), '')
  assert.match(siteTranslateBlock(true, june), new RegExp(`^This month's \\$${SITE_TRANSLATE.monthlyCapUsd} limit for automatic translation is used up\\. It starts again on 1 July\\.`))
  const zh = { code: 'zh-tw', name: 'Traditional Chinese' }
  const ja = { code: 'jp', name: 'Japanese' }
  assert.equal(siteTranslateMessage([{ ...zh, translated: 0, waiting: 0, look: 0 }], '', june), '', 'nothing to translate, nothing to say')
  assert.equal(siteTranslateMessage([{ ...zh, translated: 3, waiting: 0, look: 0 }, { ...ja, translated: 3, waiting: 0, look: 0 }], '', june), 'Translated into Traditional Chinese and Japanese.')
  assert.match(siteTranslateMessage([{ ...zh, translated: 0, waiting: 2, look: 0 }], 'unavailable', june), /^Still waiting: Traditional Chinese \(2 boxes\)\. Visitors see the English there for now\. The AI could not be reached\./)
  assert.match(siteTranslateMessage([{ ...zh, translated: 2, waiting: 0, look: 0 }, { ...ja, translated: 1, waiting: 1, look: 0 }], 'cap', june), /^Translated into Traditional Chinese\. Still waiting: Japanese \(1 box\)\..*limit for automatic translation is used up/)
  assert.match(siteTranslateMessage([{ ...zh, translated: 5, waiting: 4, look: 0 }], 'time', june), /more than fits in one go/)
  assert.match(siteTranslateMessage([{ ...zh, translated: 2, waiting: 0, look: 1 }], '', june), /^Translated into Traditional Chinese\. Traditional Chinese \(1 box\): a translation that was corrected by hand was replaced, so it needs a look\.$/)

  // The real pages: nothing of a page that staff never changed is sent to the AI from here.
  for (const textDef of PAGE_TEXTS) {
    const p = sitePage(textDef.path)
    const real = sitePageBoxes({ title: p.title, description: p.description, originalTitle: p.title, originalDescription: p.description, def: textDef, text: {} })
    assert.ok(real.length > 2 && real.every(b => b.english && !b.changed), `${textDef.path}: every box has its English`)
    assert.deepEqual(textsToTranslate(real, none), [])
    for (const b of real.filter(b => b.kind === 'line' || b.kind === 'text')) assert.equal(siteTranslationProblem(b, b.english), null, `${textDef.path}, ${b.label}: the English itself passes the checks a translation has to pass`)
  }

  // The table, the routes and the cost.
  const sql = read('supabase/migrations/20270116000100_site_page_translations.sql')
  assert.match(sql, /create unique index site_page_translations_source_idx on public\.site_page_translations \(path, lang, source_hash\);/, 'one translation per page, language and English text')
  assert.match(sql, /source_hash text generated always as \(md5\(source\)\) stored/)
  assert.match(sql, /alter table public\.site_page_translations enable row level security;/, 'only the server reads and writes it')
  assert.ok(!/create policy|alter table public\.(?!site_page_translations)|drop /.test(sql), 'nothing that exists is changed')
  assert.match(sql, /create function public\.site_translate_spent\(\)[^]*?where u\.feature = 'site_translate'\s*and u\.created_at >= \(date_trunc\('month', now\(\) at time zone 'UTC'\) at time zone 'UTC'\)/, 'this calendar month (UTC), failed calls included')
  assert.match(sql, /revoke all on function public\.site_translate_spent\(\) from public, anon, authenticated;/)
  const translate = read('server/services/admin/siteTranslate.ts')
  assert.match(translate, /const OURS = \{ feature: 'site_translate', trigger: 'staff', paidWith: 'internal' \} as const/, 'the cost is ours, not a customer\'s')
  assert.match(translate, /model: UI_TRANSLATE_MODEL, system, prompt: translateUserPrompt\(items\)/, 'the same model and wording as the rest of the website')
  assert.match(translate, /translateSystemPrompt\(lang, GLOSSARY\[lang\] \?\? \{\}\)/, 'with the language\'s word list')
  assert.match(translate, /usage: \{ section: 'internal', step: 'site_translate' \}/)
  assert.match(translate, /if \(!\(spentBefore < SITE_TRANSLATE\.monthlyCapUsd\)\) return \{ \.\.\.round, stop: 'cap' \}/, 'nothing is asked once the month\'s limit is reached')
  assert.match(translate, /onConflict: 'path,lang,source_hash', ignoreDuplicates: true/, 'the AI never replaces a translation that is there')
  const costs = read('shared/utils/costs.ts')
  assert.match(costs, /site_translate: \{ label: 'Website page translation \(ours\)', unit: 'translation', planned: null \}/, 'it has its own line on the Costs page')
  const website = read('server/services/admin/website.ts')
  assert.match(website, /await logAdmin\(event, staff, any \? 'website\.text_publish'[^\n]*\n(\s*\/\/[^\n]*\n)*\s*const translation = await translatePublished\(event, def\.path, row\?\.live, live\)/, 'the text is published first, then translated')
  assert.match(website, /const translation = await translatePublished\(event, path, \(before as ContentRow \| null\)\?\.live, live\)/, 'the same for a title and description')
  assert.match(translate, /export async function translatePublished[^]*?\} catch \(err\) \{[^]*?return \{ languages: \[\], stop: 'unavailable'/, 'a publish never fails because of the translation')
  assert.match(read('server/api/admin/website/translations/index.get.ts'), /requireStaff\(event, 'website\.view'\)/)
  assert.match(read('server/api/admin/website/translations/index.put.ts'), /requireStaff\(event, 'website\.manage'\)[^]*validateBody\(event, siteTranslationSaveSchema\)/)
  assert.match(read('server/api/admin/website/translations/translate.post.ts'), /requireStaff\(event, 'website\.manage'\)[^]*validateBody\(event, siteTranslateMissingSchema\)/)
  // The public page asks with its language, and gets only the translations of the English that is on it now.
  const content = read('server/api/site/content.get.ts')
  assert.match(content, /if \(!lang \|\| lang === UI_LANGUAGE_DEFAULT\) return saved/, 'without a language the answer is what it always was')
  assert.match(read('server/services/site-content.ts'), /export function forgetSitePages\(\): void \{\s*kept = null\s*keptTranslations\.clear\(\)/, 'a saved change is read again, in every language')
}
console.log('✓ pages in other languages')

// ---------- The company, as search engines are told about it ----------
{
  const site = 'https://www.postingexpress.ai'
  const org = organizationLd(site)
  assert.equal(org['@id'], 'https://www.postingexpress.ai/#organization')
  assert.equal(organizationId(site), org['@id'])
  assert.equal(org.name, 'PostingExpress.ai', 'always with ".ai": "SEO Express" alone is another company')
  assert.ok(!('alternateName' in org), 'no second name')
  assert.equal(org.url, site)
  // The logo is a real file in /public, of the size it says, and big enough for Google (112 × 112 or more).
  const logo = readFileSync(`public${COMPANY.logo.path}`)
  assert.equal(logo.toString('latin1', 1, 4), 'PNG')
  assert.equal(logo.readUInt32BE(16), COMPANY.logo.width, 'the logo is as wide as it says')
  assert.equal(logo.readUInt32BE(20), COMPANY.logo.height, 'the logo is as tall as it says')
  assert.ok(COMPANY.logo.width >= 112 && COMPANY.logo.height >= 112)
  assert.equal(org.logo.url, `${site}${COMPANY.logo.path}`)
  assert.equal(org.image['@id'], org.logo['@id'])
  // People and search engines are told the same name, address and phone number.
  assert.equal(companyAddressLine(), '17/F, Singga Commercial Centre, 148 Connaught Rd W, Hong Kong')
  assert.equal([org.address.streetAddress, org.address.addressLocality, org.address.addressRegion].filter(Boolean).join(', '), companyAddressLine())
  assert.equal(org.address.addressCountry, 'HK')
  assert.ok(!('addressLocality' in org.address), 'no separate district on this address')
  assert.ok(!('postalCode' in org.address), 'Hong Kong has none')
  assert.match(org.telephone, /^\+852 \d{4} \d{4}$/)
  assert.equal(org.foundingDate, '2024')
  const contact = read('app/pages/contact.vue')
  assert.match(contact, /\{ company: COMPANY\.name, by: 'by Popcorn App Studio Limited', address: companyAddressLine\(\), phone: COMPANY\.phone \}/, 'the Contact page shows the same office')
  assert.match(contact, /tx\('Address:'\)/, 'the Contact page labels the office address in full')
  for (const email of [COMPANY.salesEmail, COMPANY.supportEmail]) assert.ok(contact.includes(`'${email}'`), `${email} is on the Contact page`)
  const footer = read('app/components/AppFooter.vue')
  assert.match(footer, /companyAddressLine\(\)/, 'the footer shows the same office address')
  assert.match(footer, /COMPANY\.phone/, 'the footer shows the same phone number')
  assert.match(read('app/pages/about.vue'), /\{ value: COMPANY\.founded, label: phrase\('Founded in Hong Kong'\) \}/, 'the About page shows the same year')
  assert.match(read('app/app.vue'), /organizationLd\(site\),/, 'every page says who the company is')
  // The company's pages elsewhere: only full https addresses, each once, none of them our own website. None yet: nothing is said.
  assert.equal(new Set(COMPANY.profiles).size, COMPANY.profiles.length, 'each profile once')
  for (const p of COMPANY.profiles) assert.ok(/^https:\/\/[^\s/]+\/\S+$/.test(p) && !p.includes('postingexpress.ai'), `${p} is a page on another website`)
  assert.deepEqual(org.sameAs, COMPANY.profiles.length ? COMPANY.profiles : undefined, 'left out while there are none')
  // The About and Contact pages point at the same company, never at a second one.
  const about = companyPageLd(site, 'AboutPage', `${site}/jp/about`, { title: 'About us', description: 'Who we are.' })
  assert.deepEqual([about['@type'], about.url, about.name, about.mainEntity['@id']], ['AboutPage', `${site}/jp/about`, 'About us', org['@id']])
  assert.match(read('app/pages/learn/[slug].vue'), /publisher: \{ '@type': 'Organization', '@id': organizationId\(site\)/, 'a guide is published by the same company')
}
console.log('✓ the company for search engines')
console.log('website ok')
