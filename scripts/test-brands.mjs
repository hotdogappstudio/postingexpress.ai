// Checks the rules of a brand that need no database: what the form accepts, and who may change one.
// The database side (limits, names, one account never seeing another's brands) is in test-brands-sql.mjs.
//   npm run test:brands
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'brands-')), 'bundle.mjs')
await build({ stdin: { contents: "export { brandSchema } from './shared/utils/schemas.ts'; export { ROLES, PERMISSION_ITEMS } from './shared/utils/permissions.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { brandSchema, ROLES, PERMISSION_ITEMS } = await import(pathToFileURL(out).href)

const refusal = input => brandSchema.safeParse(input).error?.issues[0]?.message

assert.deepEqual(brandSchema.parse({ name: '  Lumi Candles ', website: 'https://www.Lumi.com/shop', description: ' Candles ' }), { name: 'Lumi Candles', website: 'lumi.com', description: 'Candles' })
assert.deepEqual(brandSchema.parse({ name: '日光香氛' }), { name: '日光香氛', website: null, description: '' })
assert.deepEqual(brandSchema.parse({ name: 'Lumi', website: '  ' }).website, null)
console.log('✓ a brand needs only a name; an address is kept as its bare name')

assert.equal(refusal({ name: '   ' }), 'Please enter a name for the brand.')
assert.equal(refusal({ name: 'x'.repeat(81) }), 'Please keep the brand name under 80 characters.')
assert.equal(refusal({ name: 'Lumi', description: 'x'.repeat(601) }), 'Please keep the description under 600 characters.')
for (const website of ['lumi', 'me@lumi.com']) assert.equal(refusal({ name: 'Lumi', website }), 'Please enter a website address like yourshop.com')
console.log('✓ an empty or too long name, and an address that is no website, are refused in words')

const may = Object.keys(ROLES).filter(r => ROLES[r].permissions.includes('brands.edit'))
assert.deepEqual(may, ['owner', 'admin', 'manager'])
assert.ok(PERMISSION_ITEMS.some(i => i.id === 'brands.edit'), 'the owner can tick it for a member')
console.log('✓ owner, admin and manager may change brands; editor and viewer may only look')
