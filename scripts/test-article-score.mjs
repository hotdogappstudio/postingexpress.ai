// Checks the article SEO score on a few sample articles. Run: node scripts/test-article-score.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'score-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/articleScore.ts'; export * from './shared/utils/articleText.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', external: [] })
const { scoreArticle, hasKeyword, wordCount, htmlToMarkdown, slugify } = await import(pathToFileURL(out).href)

const section = (h, n = 3) => `<h2>${h}</h2>` + Array.from({ length: n }, (_, i) => `<p>Short clear sentence number ${i} about baby bottles and warmers. Another sentence follows with 3 facts and 40 degrees. <a href="/products/warmer">warmer</a></p>`).join('')
const html = `<p>A bottle warmer keeps milk at a safe temperature in under 5 minutes, so night feeds are calmer for every parent.</p>` +
  ['Why temperature matters', 'How to choose', 'Cleaning', 'Capacity', 'Noise', 'Price'].map(h => section(h, 8)).join('') +
  '<h3>Details</h3><p>More.</p><h3>More details</h3><p>Even more.</p><ul><li>One</li></ul><table><tr><th>A</th></tr><tr><td>1</td></tr></table>' +
  '<h2>FAQ</h2><h3>Is it safe?</h3><p>Yes.</p><h3>How long?</h3><p>Five minutes.</p><h3>Does it fit?</h3><p>Usually.</p>'
const good = scoreArticle({ title: 'Bottle warmer review: 7 things to check first', metaDescription: 'A bottle warmer review for new parents: how to pick the right temperature control, capacity and easy-clean parts for night feeds at home.', slug: 'bottle-warmer-review', html, keywords: ['bottle warmer review'], imageUrl: 'https://x.co/a/bottle-warmer-review-1.png', imageAlt: 'bottle warmer review on a kitchen counter', host: 'shop.com' })
console.log('good article:', good.score, good.groups.map(g => `${g.id}:${g.points}/${g.max}`).join(' '))
assert.ok(good.score >= 75, 'a solid article scores 75+')
assert.equal(good.groups.reduce((s, g) => s + g.max, 0), 100)

const bad = scoreArticle({ title: 'Hi', metaDescription: '', slug: '', html: '<p>Short.</p>', keywords: ['bottle warmer review'], imageUrl: null, imageAlt: '', host: 'shop.com' })
console.log('bad article:', bad.score)
assert.ok(bad.score < 25)

assert.ok(hasKeyword('恆溫 調奶器 評測先看一個關鍵', '恆溫 調奶器 評測'))
assert.ok(!hasKeyword('完全無關的文章', '恆溫 調奶器 評測'))
assert.ok(wordCount('恆溫調奶器 評測 hello world') >= 9)
assert.equal(slugify('Bottle Warmer — Review!'), 'bottle-warmer-review')
const md = htmlToMarkdown('<h2>Title</h2><p>Hello <strong>bold</strong> <a href="/x">link</a></p><ul><li>a</li><li>b</li></ul><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>')
console.log(md)
assert.match(md, /## Title/); assert.match(md, /- a/); assert.match(md, /\| A \| B \|/)
console.log('ok')
