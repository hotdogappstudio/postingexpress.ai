// Scores and analysis prompts for the company-language report. No AI calls, no database.
// Run: npm run test:scan-score
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
const cache = join(root, 'node_modules', '.cache')
mkdirSync(cache, { recursive: true })

async function bundle(entry, outfile, plugins = []) {
  await build({
    stdin: { contents: `export * from '${entry}'`, resolveDir: root, loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    logLevel: 'error',
    alias: { '~~': root },
    plugins
  })
  const mod = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`)
  try { unlinkSync(outfile) } catch { /* ignore */ }
  return mod
}

const openrouterStub = join(cache, 'openrouter-stub.mjs')
const modelsStub = join(cache, 'models-stub.mjs')
writeFileSync(openrouterStub, 'export class AiUnavailableError extends Error {}\nexport async function chat() { throw new Error("chat must not run in this test") }\n')
writeFileSync(modelsStub, "export const MODELS = { freeAnalysis: 'x', fullAnalysis: 'y', helper: 'z' }\n")

const stubPlugin = {
  name: 'scan-stubs',
  setup(api) {
    api.onResolve({ filter: /\/openrouter$/ }, () => ({ path: openrouterStub }))
    api.onResolve({ filter: /\/models$/ }, () => ({ path: modelsStub }))
  }
}

const { scoreChecks, fallbackAnalysis } = await bundle('./server/services/scan/score.ts', join(cache, 'scan-score-test.mjs'))
const { systemFor, languageReminder } = await bundle('./server/services/scan/analyze.ts', join(cache, 'scan-analyze-test.mjs'), [stubPlugin])

const page = {
  url: 'https://shop.hk/', path: '/', status: 200, depth: 0, title: 'Good title here',
  metaDescription: 'A description that is long enough to count as good for Google search.',
  headings: [{ level: 1, text: 'Hello' }, { level: 2, text: 'About' }], words: 400,
  images: [{ file: 'red-rose.jpg', alt: 'Red rose' }], internalLinks: [], schemaTypes: ['LocalBusiness'],
  hasFaq: true, tables: 1, lists: 2, hasToc: true, longParagraphs: 0, lang: 'zh-HK',
  canonical: 'https://shop.hk/', robotsMeta: '', viewport: true, loadMs: 900, text: 'Hello',
  hreflang: ['zh-HK', 'en'], hasAddress: true, hasPhone: true, hasRating: false, modified: null
}

const crawl = {
  host: 'shop.hk',
  pages: [page],
  facts: {
    https: true, httpToHttps: true, robotsTxt: true, aiBots: [{ bot: 'GPTBot', allowed: true }],
    sitemap: { found: true, urls: 3 }, llmsTxt: true, brokenLinks: [], checkedLinks: 10, lang: 'zh-HK',
    market: { country: 'HK', language: 'zh-TW', confirmed: true }
  },
  sitemapLatest: null
}

const emptyBacklinks = {
  available: false, reason: 'n/a', backlinks: null, referringDomains: null, rank: null,
  brokenBacklinks: null, nofollowShare: null, anchors: [], topDomains: []
}

const english = scoreChecks({ crawl, mobile: null, backlinks: emptyBacklinks, visibility: null })
assert.match(english.checks.seo.find(c => c.id === 'titles').detail, /pages have a good title/)
assert.match(english.checks.geo.find(c => c.id === 'mentions').detail, /Not measured this time/)

const say = (en, values) => {
  const map = {
    '{good} of {total} pages have a good title, {desc} of {total} a good description': 'XX {good}/{total} titles, {desc}/{total} desc',
    'Not measured this time, so it is left out of your score': 'XX not measured',
    'Write a clear title and description for every page': 'XX write titles',
    'Google shows them in search results; missing or repeated ones get fewer clicks.': 'XX why titles',
    'Give each page a unique title under 60 characters and a 1–2 sentence description under 155.': 'XX how titles',
    'AI readiness': 'XX AI readiness',
    'keeping things up to date': 'XX keep updated',
    '{host} scores {seo}/100 for Google (SEO) and {geo}/100 for {geoLabel}. The biggest gains are in {areas}.': 'XX {host} {seo} {geo} {geoLabel} {areas}'
  }
  let out = map[en] ?? `XX:${en}`
  if (values) for (const [k, v] of Object.entries(values)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}

const localized = scoreChecks({ crawl, mobile: null, backlinks: emptyBacklinks, visibility: null }, say)
assert.match(localized.checks.seo.find(c => c.id === 'titles').detail, /^XX /)
assert.equal(localized.scores.seo, english.scores.seo)

// Imweb keeps GPTBot and ClaudeBot out itself. The owner cannot change that, so it costs no points and the detail says so.
const crawlersOf = (facts) => scoreChecks({ crawl: { ...crawl, facts: { ...crawl.facts, ...facts } }, mobile: null, backlinks: emptyBacklinks, visibility: null }).checks.geo.find(c => c.id === 'crawlers')
const open = [{ bot: 'GPTBot', allowed: true }, { bot: 'PerplexityBot', allowed: true }]
assert.equal(crawlersOf({ aiBots: open }).detail, 'All AI crawlers are allowed')
const imweb = crawlersOf({ platform: 'Imweb', aiBots: [{ bot: 'GPTBot', allowed: false }, { bot: 'PerplexityBot', allowed: true }] })
assert.equal(imweb.detail, 'Your robots.txt blocks no AI crawler. Imweb itself keeps out GPTBot, ClaudeBot, which you cannot change')
assert.equal(imweb.score, crawlersOf({ aiBots: open }).score)

// An llms.txt file is an optional extra: Google Search does not use it, so it changes neither the mark nor the sentence.
const oneBlocked = [{ bot: 'GPTBot', allowed: false }, { bot: 'PerplexityBot', allowed: true }]
for (const aiBots of [open, oneBlocked]) assert.deepEqual(crawlersOf({ aiBots, llmsTxt: true }), crawlersOf({ aiBots, llmsTxt: false }))
assert.equal(crawlersOf({ aiBots: oneBlocked, llmsTxt: true }).score, 8)
const imwebBlocking = crawlersOf({ platform: 'Imweb', aiBots: [{ bot: 'GPTBot', allowed: false }, { bot: 'PerplexityBot', allowed: false }] })
assert.equal(imwebBlocking.detail, 'robots.txt blocks PerplexityBot')
assert.ok(imwebBlocking.score < imweb.score)
assert.equal(crawlersOf({ platform: 'Shopify', aiBots: [{ bot: 'GPTBot', allowed: false }] }).detail, 'robots.txt blocks GPTBot')

// Structured data is marked out of 10 like every check, but counts half towards the AI score. The Google score
// counts every check once. The scores say which rules worked them out.
const geoOf = (schemaTypes) => {
  const { checks, scores } = scoreChecks({ crawl: { ...crawl, pages: [{ ...page, schemaTypes }] }, mobile: null, backlinks: emptyBacklinks, visibility: null })
  return { marks: Object.fromEntries(checks.geo.map(c => [c.id, c.unmeasured ? null : c.score])), scores }
}
const labelled = geoOf(['LocalBusiness'])
assert.deepEqual(labelled.marks, { mentions: null, crawlers: 10, schema: 8, answers: 8, details: 10, reviews: 1, freshness: 3, languages: 10 })
assert.equal(labelled.scores.geo, Math.round((10 + 8 / 2 + 8 + 10 + 1 + 3 + 10) / 65 * 100), '46 of 65 points: the six other measured checks are worth 10 each, structured data 5')
const bare = geoOf([])
assert.deepEqual(bare.marks, { mentions: null, crawlers: 10, schema: 0, answers: 8, details: 7, reviews: 1, freshness: 3, languages: 10 })
assert.equal(bare.scores.geo, 60, '39 of 65 points. With every check counted once it was 39 of 70, which is 56')
assert.equal(labelled.scores.seo, Math.round(english.checks.seo.reduce((sum, c) => sum + c.score, 0) / 80 * 100))
assert.equal(labelled.scores.rules, 2)

const fallback = fallbackAnalysis('shop.hk', english.checks, english.scores, say)
assert.match(fallback.summary, /^XX shop\.hk/)
assert.ok(fallback.topFixes.length >= 1)
assert.match(fallback.topFixes[0].title, /^XX/)

assert.match(systemFor('en'), /Write in English/)
assert.match(systemFor('zh-tw'), /書面語/)
assert.match(systemFor('zh-tw'), /language customers in this market use/)
assert.doesNotMatch(systemFor('zh-tw'), /Write in English, but write keywords/)
assert.equal(languageReminder('en'), '')
assert.match(languageReminder('zh-tw'), /Traditional Chinese/)

console.log('✓ scoreChecks stays English by default and follows say()')
console.log('✓ crawlers a website builder keeps out itself (Imweb) cost no points and are named')
console.log('✓ llms.txt adds nothing, structured data counts half, and the scores say which rules they follow')
console.log('✓ fallbackAnalysis follows say()')
console.log('✓ systemFor(en) keeps English; systemFor(zh-tw) asks for written Traditional Chinese')
console.log('✓ languageReminder reinforces non-English prompts')
console.log('\nAll scan-score checks passed.')
