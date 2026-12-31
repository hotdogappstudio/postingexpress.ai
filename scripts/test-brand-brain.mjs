// Checks the Brand Brain without a database: what its forms accept, which parts count as filled in, and that every
// change asks for the permission first. The database side (one account never reaching another's, the limits) is in
// test-brand-brain-sql.mjs.
//   npm run test:brand-brain
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'brand-brain-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/schemas.ts'; export * from './shared/utils/brandBrain.ts'; export * from './shared/utils/brandMarkets.ts'; export { MAIN_MARKETS } from './shared/utils/countries.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const b = await import(pathToFileURL(out).href)
const read = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const refusal = (schema, input) => schema.safeParse(input).error?.issues[0]?.message

// ---------- The forms ----------
assert.deepEqual(b.brandBasicsSchema.parse({ name: ' Lumi ', website: 'lumi.com', audience: ' Couples ' }), { name: 'Lumi', website: 'lumi.com', description: '', audience: 'Couples', difference: '', howToBuy: '' })
assert.equal(refusal(b.brandBasicsSchema, { name: '' }), 'Please enter a name for the brand.')
assert.match(refusal(b.brandBasicsSchema, { name: 'Lumi', audience: 'x'.repeat(601) }), /600/)

assert.deepEqual(b.brandVoiceSchema.parse({}), { tones: [], emoji: 'few', voiceNotes: '', samples: [] })
assert.deepEqual(b.brandVoiceSchema.parse({ tones: ['warm', 'warm'], samples: ['', ' A post ', '  '] }), { tones: ['warm'], emoji: 'few', voiceNotes: '', samples: ['A post'] })
assert.equal(refusal(b.brandVoiceSchema, { tones: ['warm', 'calm', 'bold', 'expert'] }), 'Please choose up to 3 words for the voice.')
assert.equal(refusal(b.brandVoiceSchema, { samples: Array(11).fill('post') }), 'Please keep it to 10 sample posts.')
assert.ok(refusal(b.brandVoiceSchema, { tones: ['angry'] }), 'a tone that is not on the list')
assert.ok(refusal(b.brandVoiceSchema, { emoji: 'all' }))

const fact = sourceUrl => b.brandFactSchema.safeParse({ kind: 'fact', title: 'Made in Hong Kong', sourceUrl })
assert.equal(fact('').data.sourceUrl, null, 'without a link the source is the owner')
assert.equal(fact('lumi.com/about').data.sourceUrl, 'https://lumi.com/about')
assert.equal(fact('http://lumi.com').data.sourceUrl, 'http://lumi.com')
for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://lumi.com', 'file:///c:/x', 'our shop', 'https://user:pw@lumi.com']) assert.equal(fact(bad).success, false, bad)
assert.equal(refusal(b.brandFactSchema, { kind: 'fact', title: ' ' }), 'Please enter a name for the product or fact.')
assert.equal(refusal(b.brandRuleSchema, { kind: 'never_word', text: ' ' }), 'Please write the rule first.')
assert.ok(refusal(b.brandRuleSchema, { kind: 'learned', text: 'x' }), 'something the AI learned can never be saved as a rule')
console.log('✓ the forms: limits, empty boxes, and a source can only be a web page')

// ---------- Markets ----------
assert.deepEqual(Object.keys(b.MARKET_LANGUAGES), [...b.MAIN_MARKETS], 'every main market has its languages')
for (const [country, languages] of Object.entries(b.MARKET_LANGUAGES)) for (const l of languages) assert.notEqual(b.marketLanguageName(l), l, `${country}: ${l} has a name`)
assert.deepEqual(b.brandMarketSchema.parse({ country: 'MY', language: 'en' }), { country: 'MY', language: 'en' })
for (const bad of [{}, { country: 'HK' }, { country: 'HK', language: '' }, { country: 'HK', language: 'ja' }, { country: 'US', language: 'en' }, { country: 'constructor', language: 'en' }]) assert.equal(refusal(b.brandMarketSchema, bad), 'Please choose a country and a language.', JSON.stringify(bad))
assert.deepEqual(b.brandMarketStyleSchema.parse({ words: ' 香薰 ' }), { formality: 'polite', cantonese: false, audience: '', words: '香薰', callToAction: '', hashtags: '', avoid: '' })
assert.match(refusal(b.brandMarketStyleSchema, { hashtags: 'x'.repeat(301) }), /300/)
assert.ok(b.mayBeCantonese('HK', 'zh-TW') && !b.mayBeCantonese('HK', 'en') && !b.mayBeCantonese('TW', 'zh-TW'))
const marketSql = read('supabase/migrations/20270221000100_brand_markets.sql')
for (const ids of [b.MAIN_MARKETS, b.MARKET_FORMALITY_IDS]) assert.ok(marketSql.includes(`in (${ids.map(i => `'${i}'`).join(', ')})`), ids.join())
for (const l of new Set(Object.values(b.MARKET_LANGUAGES).flat())) assert.ok(marketSql.includes(`'${l}'`), l)
console.log('✓ a market is a main country with one of its languages; Cantonese is for Hong Kong only')

// ---------- What counts as filled in ----------
const empty = { audience: '', tones: [], voiceNotes: '', samples: [], facts: 0, rules: 0, markets: 0 }
assert.deepEqual(b.filledParts(empty), [])
assert.deepEqual(b.filledParts({ ...empty, facts: 2, samples: ['A post'] }), ['facts', 'voice'])
const all = b.filledParts({ audience: 'Couples', tones: ['warm'], voiceNotes: '', samples: [], facts: 1, rules: 1, markets: 1 })
assert.deepEqual(all, b.BRAND_PARTS.map(p => p.id))
assert.equal(b.nextPart([]).id, 'basics')
assert.equal(b.nextPart(['basics', 'voice']).id, 'facts')
assert.equal(b.nextPart(['basics', 'facts', 'voice', 'rules']).id, 'markets')
assert.equal(b.nextPart(all), null)
assert.equal(b.nextBrand([{ id: 1, parts: all }, { id: 2, parts: ['basics'] }]).id, 2)
assert.equal(b.nextBrand([{ id: 1, parts: all }]), null)
// The same from a row of the database, which gives the profile in a list of one (or none).
const { toBrand } = await (async () => {
  const outfile = out.replace('bundle.mjs', 'service.mjs')
  await build({ stdin: { contents: "export { toBrand } from './server/services/brands.service.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error', plugins: [{ name: 'no-account', setup: (b) => { // The plan of an account is not needed here.
    b.onResolve({ filter: /account\.service$/ }, () => ({ path: 'account', namespace: 'empty' }))
    b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'export const getAccount = null' }))
  } }] })
  return import(pathToFileURL(outfile).href)
})()
const row = { id: '1', name: 'Lumi', website: null, description: '', archived_at: null, created_at: '' }
const profile = { audience: 'Couples', tones: ['warm'], voice_notes: '', samples: [] }
assert.deepEqual(toBrand({ ...row, brand_profiles: [profile], brand_facts: [{ count: 2 }], brand_rules: [{ count: 0 }], brand_markets: [{ count: 1 }] }).parts, ['basics', 'facts', 'voice', 'markets'])
assert.deepEqual(toBrand({ ...row, brand_profiles: [], brand_facts: [{ count: 0 }], brand_rules: [{ count: 0 }] }).parts, [])
console.log('✓ Home points to the first empty part of the first unfinished brand')

// ---------- The same limits in the database ----------
const sql = read('supabase/migrations/20270220000100_brand_brain.sql')
assert.ok(sql.includes(`cardinality(samples) <= ${b.MAX_BRAND_SAMPLES}`) && sql.includes(`cardinality(tones) <= ${b.MAX_BRAND_TONES}`))
for (const ids of [b.BRAND_EMOJI_IDS, b.BRAND_FACT_KINDS, b.BRAND_RULE_KINDS]) assert.ok(sql.includes(`in (${ids.map(i => `'${i}'`).join(', ')})`), ids.join())

// ---------- Every change asks for the permission before anything else ----------
const routes = readdirSync('server/api/brands/[id]', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name))
assert.equal(routes.length, 17)
for (const file of routes) {
  const text = read(file)
  if (/\.get\.ts$/.test(file)) { assert.doesNotMatch(text, /useAdminSupabase/, file); continue }
  const asks = text.search(/await (requireBrandEditor\(event\)|requireMember\(event, 'brands\.edit'\))/)
  assert.ok(asks > 0, `${file} asks for brands.edit`)
  const body = text.indexOf('validateBody(')
  assert.ok(body < 0 || asks < body, `${file} asks before it reads what was sent`)
  assert.match(text, /await logActivity\(/, `${file} writes to the activity log`)
}
assert.match(read('server/utils/brandRoute.ts'), /requireMember\(event, 'brands\.edit'\)\n\s+await requirePlan\(/)
// Every read and write of the service names the workspace of the person who asks.
const service = read('server/services/brandBrain.service.ts') + read('server/services/brandMarkets.service.ts') + read('server/services/brandReading.service.ts')
for (const [chain] of service.matchAll(/\.(update|delete)\([\s\S]*?maybeSingle\(\)/g)) assert.match(chain, /\.eq\('brand_id', brand\.id\)\.eq\('workspace_id', brand\.workspace\)/, chain)
console.log('✓ every change checks the permission first, names the workspace, and is written in the activity log')
