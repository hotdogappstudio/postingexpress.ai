// Checks the rules behind Editor articles (our own Learn guides): spotting a subject we already cover, and what
// keeps a guide from being published. It runs against the real guides in content/learn. Run: npm run test:editor
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'editor-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/editor.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  editorSlug, topicWords, topicOverlap, findDuplicate, EDITOR_DUPLICATE_AT, checkGuide, guideOutline, guideWords, readMinutesFor,
  EDITOR_LENGTH, EDITOR_BLOCKS, LEARN_LINKABLE, EDITOR_RESERVED_SLUGS
} = await import(pathToFileURL(out).href)

// ---------- The real guides ----------
const dir = new URL('../content/learn/', import.meta.url)
const guides = []
for (const file of (await readdir(dir)).filter(f => f.endsWith('.md'))) {
  const text = (await readFile(new URL(file, dir), 'utf8')).replace(/\r\n/g, '\n')
  const [, front, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  guides.push({ slug: file.replace(/\.md$/, ''), title: front.match(/^title: "(.*)"$/m)[1], keyword: null, body, readMinutes: Number(front.match(/^readMinutes: (\d+)/m)[1]) })
}
assert.ok(guides.length >= 18, 'the guides in content/learn were found')
const slugs = new Set(guides.map(g => g.slug))

// ---------- Is it already covered? ----------
// None of the guides we published is mistaken for another one.
for (const a of guides) {
  const others = guides.filter(g => g !== a)
  const hit = findDuplicate({ title: a.title, slug: 'some-new-address' }, others)
  assert.equal(hit, null, `"${a.title}" is wrongly seen as a repeat of "${hit?.title}"`)
}
// Every one of them is recognised when it comes back: the same title, the title in other words, or the same address.
for (const g of guides) {
  assert.equal(findDuplicate({ title: g.title, slug: 'x' }, guides)?.slug, g.slug, `the same title again: ${g.title}`)
  assert.equal(findDuplicate({ title: 'A completely different title', slug: g.slug }, guides)?.slug, g.slug, `the same address again: ${g.slug}`)
  assert.equal(findDuplicate({ title: `The complete guide to ${g.title.split(':')[0]} in 2027`, slug: 'x' }, guides)?.slug, g.slug, `the title dressed up: ${g.title}`)
}
const dup = (title, keyword) => findDuplicate({ title, keyword, slug: editorSlug(title) }, guides)?.slug ?? null
// The same subject under another title.
assert.equal(dup('What is SEO?'), 'what-is-seo')
assert.equal(dup('What is search engine optimisation? An introduction for beginners', 'what is seo'), 'what-is-seo')
assert.equal(dup('Generative engine optimization (GEO) explained for beginners'), 'what-is-geo')
assert.equal(dup('llms.txt explained'), 'llms-txt-explained')
assert.equal(dup('SEO vs GEO: the difference'), 'seo-vs-geo')
assert.equal(dup('Link building tactics that work, ranked'), 'link-building-tactics-ranked')
assert.equal(dup('The E-E-A-T guide: experience, expertise and trust'), 'eeat-explained')
assert.equal(dup('Wix SEO guide'), 'wix-guide')
assert.equal(dup('A fresh look at robots', 'ai crawlers robots.txt which bots to allow'), 'ai-crawlers-robots-txt', 'the search phrase gives it away')
// Different subjects that only share everyday words.
for (const title of [
  'Local SEO for restaurants: get found on Google Maps',
  'Google Business Profile: a setup guide for small shops',
  'Keyword research for small businesses',
  'How to write product descriptions that AI assistants quote',
  'Squarespace SEO and GEO guide',
  'Core Web Vitals: make your site fast',
  'SEO for dentists and clinics',
  'What is local SEO?',
  'How to get more Google reviews',
  'Hreflang for multilingual sites'
]) assert.equal(dup(title), null, `"${title}" is a new subject, not a repeat of ${dup(title)}`)
// Two new ideas in one batch are compared with each other too.
const batch = [{ slug: 'keyword-research', title: 'Keyword research for small businesses', keyword: 'keyword research' }]
assert.equal(findDuplicate({ title: 'Small business keyword research: a guide', slug: 'kw' }, batch)?.slug, 'keyword-research')
assert.ok(EDITOR_DUPLICATE_AT > 0.5 && EDITOR_DUPLICATE_AT < 1)
assert.equal(topicOverlap('', 'What is SEO?'), 0)
assert.equal(topicOverlap('the and of', 'What is SEO?'), 0, 'filler words alone match nothing')
assert.ok(topicWords('Optimising your websites').has('optimization') && topicWords('Optimising your websites').has('site'), 'spellings are folded together')
console.log(`✓ repeats are caught, new subjects pass (${guides.length} real guides)`)

// ---------- Addresses ----------
assert.equal(editorSlug('What is GEO? Generative Engine Optimization explained'), 'what-is-geo-generative-engine-optimization-explained')
assert.equal(editorSlug('  Café & Bar — SEO  '), 'cafe-bar-seo')
assert.equal(editorSlug('搜索引擎优化'), '', 'a title with no English letters gives no address')
assert.ok(editorSlug('x'.repeat(200)).length <= 80)
assert.ok(EDITOR_RESERVED_SLUGS.includes('how-we-test'), '/learn/how-we-test is a page of its own')
console.log('✓ addresses')

// ---------- What keeps a guide from being published ----------
// Every guide we already published passes the same check a new one must pass.
for (const g of guides) {
  const r = checkGuide(g.body, slugs)
  assert.deepEqual(r.problems, [], `${g.slug} should pass: ${r.problems.join(' | ')}`)
  assert.equal(r.body, g.body.trim(), `${g.slug}: a guide with nothing wrong is left exactly as it is`)
  assert.ok(guideOutline(g.body).length >= 3, `${g.slug} has sections`)
  assert.ok(Math.abs(readMinutesFor(g.body) - g.readMinutes) <= 4, `${g.slug}: reading time ${readMinutesFor(g.body)} is close to the stated ${g.readMinutes}`)
}

const para = 'Search engines read your page, decide what it is about, and show it to people who look for that. '.repeat(14)
const good = `**Local SEO** helps nearby customers find you.\n\n## What it is\n\n${para}\n\n## Why it matters\n\n${para}\n\n## Where to start\n\n${para}\n\n## What to do first\n\n${para}`
assert.ok(guideWords(good) >= EDITOR_LENGTH.min)
assert.deepEqual(checkGuide(good, slugs).problems, [])
assert.deepEqual(guideOutline(good), ['What it is', 'Why it matters', 'Where to start', 'What to do first'])
const has = (r, re) => r.problems.some(p => re.test(p))

// Links
let r = checkGuide(`${good}\n\nRead [what SEO is](/learn/what-is-seo), try the [free check](/free-check) and see [our made-up page](/learn/does-not-exist) or [this](/nowhere/).`, slugs)
assert.ok(r.body.includes('[what SEO is](/learn/what-is-seo)') && r.body.includes('[free check](/free-check)'), 'links that lead somewhere are kept')
assert.ok(!r.body.includes('/learn/does-not-exist') && !r.body.includes('/nowhere'), 'links that lead nowhere are taken out')
assert.ok(r.body.includes('see our made-up page or this.'), 'and their words are kept')
assert.ok(r.notes.some(n => n.includes('/learn/does-not-exist')), 'staff are told which links were removed')
assert.deepEqual(r.problems, [])
r = checkGuide(`${good}\n\nSee [the docs](https://developers.google.com/search).`, slugs)
assert.ok(r.body.includes('https://developers.google.com/search') && r.notes.some(n => n.includes('developers.google.com')), 'outside links are kept and listed for checking')
r = checkGuide(`${good}\n\n\`\`\`markdown\n# Blue Door Cafe\n- [Menu](/menu): our menu\n\`\`\``, slugs)
assert.ok(r.body.includes('# Blue Door Cafe') && r.body.includes('[Menu](/menu)'), 'an example inside a code block is not touched')
assert.ok(LEARN_LINKABLE.includes('/free-check') && LEARN_LINKABLE.includes('/learn/how-we-test'))

// A main heading is the page's job.
r = checkGuide(`# My title\n\n${good}`, slugs)
assert.ok(r.body.startsWith('## My title'), 'a main heading becomes a section heading')

// Too thin
assert.ok(has(checkGuide('## One\n\nShort.\n\n## Two\n\nShort.\n\n## Three\n\nShort.', slugs), /too short/))
assert.ok(has(checkGuide(para.repeat(4), slugs), /at least 3 sections/))

// Blocks
for (const b of EDITOR_BLOCKS) assert.deepEqual(checkGuide(`${good}\n\n::${b}\n---\ntitle: "T"\nsource: "Our own count, 2026"\n---\n::`, slugs).problems, [], `::${b} is allowed`)
assert.ok(has(checkGuide(`${good}\n\n::video-player\n---\nsrc: "x"\n---\n::`, slugs), /not a block/))
assert.ok(has(checkGuide(`${good}\n\n::checklist\n---\ntitle: "T"\nitems:\n  - "A"\n---\n`, slugs), /opened but 0 are closed/))
assert.deepEqual(checkGuide(`${good}\n\n::callout{type="tip" title="Good to know"}\nA note with a [link](/pricing).\n::`, slugs).problems, [])

// No statistic without a named source.
const stat = (source) => `${good}\n\n::stat-row\n---\nitems:\n  - value: "73%"\n    label: "of shoppers"${source}\n---\n::`
assert.ok(has(checkGuide(stat(''), slugs), /"73%" has no source/))
assert.deepEqual(checkGuide(stat('\n    source: "Example Research, 2026"'), slugs).problems, [])
assert.ok(has(checkGuide(`${good}\n\n::bar-chart\n---\ntitle: "Share"\nitems:\n  - label: "A"\n    value: 3\n---\n::`, slugs), /bar chart has no source/))
r = checkGuide(`${good}\n\nAbout 40% of people and 2 million shops do this.`, slugs)
assert.deepEqual(r.problems, [])
assert.ok(r.notes.some(n => n.includes('40%') && n.includes('2 million')), 'figures in the text are pointed out for a person to check')

// Nothing that could run in a reader's browser.
for (const bad of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<iframe src="https://x.example"></iframe>', '[click](javascript:alert(1))', '<a href="data:text/html,hi">x</a>']) {
  assert.ok(has(checkGuide(`${good}\n\n${bad}`, slugs), /not allowed/), `refused: ${bad}`)
}
console.log('✓ links, blocks, sources and length')
console.log('editor ok')
