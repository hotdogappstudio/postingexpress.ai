// Run with node scripts/test-article-language.mjs. No website, database, model or account is contacted.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const outfile = join(mkdtempSync(join(tmpdir(), 'article-language-')), 'test.cjs')
await build({
  stdin: {
    contents: `
      export * from './shared/utils/articleLanguage'
      export * from './shared/utils/articleTopic'
      export * from './app/utils/languages'
      export * from './server/services/content/writer'
      export * from './server/services/content/profile'
    `,
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, platform: 'node', format: 'cjs', outfile, alias: { '#shared': './shared' },
  plugins: [{
    name: 'offline',
    setup(build) {
      build.onResolve({ filter: /\/scan\/(openrouter|crawl)$/ }, ({ path }) => ({ path, namespace: 'offline' }))
      build.onLoad({ filter: /.*/, namespace: 'offline' }, () => ({
        contents: `export const chat = globalThis.fakeChat
          export function crawlSite() { throw Error("Unexpected crawl") }
          export function parsePage() { throw Error("Unexpected page") }`
      }))
    }
  }]
})

const calls = []
globalThis.MAX_PLAN_ARTICLES = 40
globalThis.safeFetch = async () => ({ status: 404 })
globalThis.fakeChat = async (call) => {
  calls.push(call)
  const answers = {
    article_topics: { topics: [{ topic: '鮮花選購指南', keyword: '鮮花', reason: 'A guide', language: 'Cantonese' }] },
    article: { html: '<p>選購鮮花。</p>' }, // deliberately short so the second pass is tested too
    article_more: { html: '<h2>保養方法</h2>' },
    business_profile: {
      language: '廣東話', summary: '', businessType: 'Florist', offerings: [], audience: '', sellingPoints: [],
      suggestedCoreProduct: '', voice: '', serviceArea: '', themes: []
    }
  }
  assert.ok(answers[call.schemaName], call.schemaName)
  return { data: answers[call.schemaName], cost: 0 }
}
const {
  articleLanguageName, articleLanguageCode, defaultArticleLanguage, selectedArticleLanguage, languages,
  planTopics, writeArticleContent, writingLanguage, readBusinessProfile, ARTICLE_TOPIC_RULE
} = (await import(pathToFileURL(outfile).href)).default

const tc = 'Traditional Chinese'
assert.equal(languages.filter(l => l.english === tc).length, 1)
assert.ok(!languages.some(l => l.code === 'zh-HK' || /Cantonese|Taiwan/.test(l.english)))
for (const { english, code } of languages) {
  assert.equal(articleLanguageName(code), english)
  assert.equal(articleLanguageCode(english), code)
}
for (const old of ['zh-HK', 'ZH_hk', 'zh-MO', 'zh-TW', 'zh-Hant-HK', 'yue', 'yue-HK', ' Cantonese ', 'Cantonese (Hong Kong)', 'Hong Kong Chinese', '廣東話', '粵語', '繁體中文', 'Chinese (Traditional)', 'Traditional Chinese (Taiwan)']) {
  assert.equal(articleLanguageName(old), tc, old)
  assert.equal(articleLanguageCode(old), 'zh-TW', old)
  assert.equal(selectedArticleLanguage({ brief: { language: old } }), tc)
  assert.equal(selectedArticleLanguage({ profile: { language: old } }), tc)
}
assert.equal(articleLanguageName('French'), 'French')
assert.equal(articleLanguageName('zh-Hans'), 'Simplified Chinese')
assert.equal(defaultArticleLanguage({ setting: 'zh-hk', profile: 'English' }), tc)
assert.equal(defaultArticleLanguage({ brief: 'English', setting: 'zh-hk', country: 'HK' }), 'English')
assert.equal(defaultArticleLanguage({ country: 'JP', setting: 'en', profile: 'Japanese' }), 'Japanese')

const context = {
  host: 'example.test', brand: 'Flowers', industry: 'Wedding floristry', accountLanguage: 'en',
  businessName: '', market: { country: 'HK', language: 'en' }, pages: [], analysis: {},
  brief: { language: 'Cantonese', coreProduct: 'Flowers', themes: [], voice: 'Playful' }
}
for (const country of ['HK', 'TW', 'MO']) {
  const ctx = { ...context, market: { country, language: 'en' }, brief: null }
  assert.equal(writingLanguage(ctx), tc)
  assert.equal(writingLanguage(ctx, 'Chinese'), tc)
  assert.equal(writingLanguage(ctx, 'English'), 'English')
  assert.equal(writingLanguage(ctx, 'zh-CN'), 'Simplified Chinese')
}
const planned = await planTopics(context, 1, [], undefined, ['鮮花'])
assert.equal(planned.topics[0].language, tc)
const written = await writeArticleContent({ ...context, brief: { ...context.brief, language: 'English' } },
  { topic: '鮮花選購指南', language: 'zh-HK', tone: 'Playful' })
assert.equal(written.language, tc)
assert.match(written.html, /保養方法/)
assert.deepEqual(calls.map(c => c.usage.step), ['topics', 'write', 'extend'])
// Planned topics are about what the business sells, never the website's housekeeping (signing in, contact, help).
// A keyword the owner picked by hand stays the exception, so that sentence comes after the rule.
const planner = calls[0].prompt
assert.ok(planner.includes(ARTICLE_TOPIC_RULE))
assert.match(planner, /ignore keywords from our analysis that people use to reach this website or its support/)
assert.ok(planner.indexOf(ARTICLE_TOPIC_RULE) < planner.indexOf('The keywords the owner chose are the exception'))
for (const call of calls) {
  assert.match(call.system, /formal written Traditional Chinese/)
  assert.match(call.system, /Never use spoken Cantonese/)
  assert.match(call.prompt, /Wedding floristry/)
  assert.match(call.prompt, /Traditional Chinese/)
  assert.doesNotMatch(call.prompt, /Cantonese|zh-HK|Write articles in: English/)
}
const pages = Array(3).fill({ url: 'https://example.test', text: '', headings: [] })
const { profile } = await readBusinessProfile(context.host, pages, context.market)
assert.equal(profile.language, tc)
assert.match(calls.at(-1).system, /formal written Traditional Chinese/)
await writeArticleContent({ ...context, market: { country: 'US', language: 'en' } },
  { topic: 'Flowers', language: tc, tone: 'Friendly' })
assert.match(calls.at(-1).system, /formal written Traditional Chinese/)
await writeArticleContent(context, { topic: 'Flowers', language: 'English', tone: 'Friendly' })
assert.doesNotMatch(calls.at(-1).system, /Traditional Chinese/)
const automatic = { ...context, market: { country: 'US', language: 'en' }, brief: null }
assert.equal((await planTopics(automatic, 1, [])).topics[0].language, tc, 'normalize a legacy label returned by the model')
assert.equal((await planTopics({ ...automatic, accountLanguage: 'ja' }, 1, [])).topics[0].language, 'Japanese')
console.log('Article selectors, legacy choices, account and market defaults, profile, planner, writer and extension OK')
