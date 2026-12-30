// Checks the free Internal link tools scorer. Run: node scripts/test-internal-link-find.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'ilink-')), 'bundle.mjs')
await build({
  stdin: { contents: "export * from './shared/utils/internalLinkFind.ts'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: out,
  logLevel: 'error'
})
const { findInternalLinkCandidates, pageKey } = await import(pathToFileURL(out).href)

assert.equal(pageKey('https://www.Example.com/Blog/Post/'), pageKey('https://example.com/blog/post'))
assert.equal(pageKey('https://example.com/a'), pageKey('http://example.com/a/'))

const pages = [
  {
    url: 'https://example.com/guide',
    path: '/guide',
    title: 'Best running shoes guide',
    metaDescription: 'How to choose shoes',
    headings: [{ level: 2, text: 'Best running shoes for beginners' }],
    text: 'We compare the best running shoes on the market.',
    words: 400,
    status: 200,
    internalLinks: []
  },
  {
    url: 'https://example.com/blog/best-running-shoes',
    path: '/blog/best-running-shoes',
    title: 'Best running shoes',
    metaDescription: null,
    headings: [],
    text: 'The product page.',
    words: 100,
    status: 200,
    internalLinks: []
  },
  {
    url: 'https://example.com/about',
    path: '/about',
    title: 'About us',
    metaDescription: null,
    headings: [],
    text: 'Our story.',
    words: 80,
    status: 200,
    internalLinks: [{ href: 'https://example.com/blog/best-running-shoes', text: 'shoes' }]
  },
  {
    url: 'https://example.com/tips',
    path: '/tips',
    title: 'Training tips',
    metaDescription: 'Tips for runners who want best running shoes advice',
    headings: [],
    text: 'Warm up well.',
    words: 700,
    status: 200,
    internalLinks: [{ href: 'https://www.example.com/blog/best-running-shoes/', text: 'our guide' }]
  }
]

const found = findInternalLinkCandidates(pages, 'best running shoes', 'https://example.com/blog/best-running-shoes')
assert.equal(found.length, 2)
assert.equal(found[0].path, '/guide')
assert.deepEqual(found[0].matches, ['title', 'heading', 'content'])
assert.equal(found[0].alreadyLinks, false)
assert.equal(found[1].path, '/tips')
assert.equal(found[1].alreadyLinks, true)
assert.equal(found[0].suggestedAnchor, 'best running shoes')

assert.deepEqual(findInternalLinkCandidates(pages, 'unrelated topic', 'https://example.com/blog/best-running-shoes'), [])

console.log('internal link finder: all checks passed')
