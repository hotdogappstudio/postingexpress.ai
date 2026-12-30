// Checks which accounts open the dashboard tabs customers still see as "Coming soon" (server/utils/earlyTabs.ts):
// only the accounts named there, only with a confirmed email, and nobody else. No network and no database: the
// lookup of an account's owner is a stand-in. Run: node scripts/test-early-tabs.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'early-tabs-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './server/utils/earlyTabs.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { isEarlyTabsUser, isEarlyTabsAccount } = await import(pathToFileURL(out).href)

const OWNER = 'hotdogappstudio@gmail.com'
const confirmed = '2026-12-01T00:00:00Z'
const logins = {
  owner: { id: 'owner', email: OWNER, email_confirmed_at: confirmed },
  customer: { id: 'customer', email: 'someone@example.com', email_confirmed_at: confirmed },
  // Signed up with the owner's address but never opened the confirmation link.
  pretender: { id: 'pretender', email: OWNER, email_confirmed_at: null },
  teammate: { id: 'teammate', email: 'helper@example.com', email_confirmed_at: confirmed }
}
// Nuxt imports this one by itself on the server. Here it answers from the list above and counts how often it is asked.
let lookups = 0
globalThis.useAdminSupabase = () => ({ auth: { admin: { getUserById: async (id) => { lookups++; return { data: { user: logins[id] ?? null } } } } } })
/** A request made by `who` for the account `accountId` (their own, or the one they are a team member of). */
const request = (who, accountId = who) => ({ context: { workspace: { user: logins[who], accountId } } })

assert.equal(isEarlyTabsUser(logins.owner), true)
assert.equal(isEarlyTabsUser({ ...logins.owner, email: ' HotDogAppStudio@Gmail.com ' }), true)
assert.equal(isEarlyTabsUser(logins.customer), false)
assert.equal(isEarlyTabsUser(logins.pretender), false)
assert.equal(isEarlyTabsUser({ email: OWNER }), false)
assert.equal(isEarlyTabsUser(null), false)
assert.equal(isEarlyTabsUser(undefined), false)
console.log('✓ only the named email counts, and only once its owner has confirmed it')

assert.equal(await isEarlyTabsAccount('owner', request('owner')), true)
assert.equal(await isEarlyTabsAccount('customer', request('customer')), false)
assert.equal(await isEarlyTabsAccount('pretender', request('pretender')), false)
assert.equal(lookups, 0)
console.log('✓ the owner of an account is recognised from their own login, without looking anything up')

// A team member of the owner's account opens the same tabs; a team member of any other account does not.
assert.equal(await isEarlyTabsAccount('owner', request('teammate', 'owner')), true)
assert.equal(await isEarlyTabsAccount('customer', request('teammate', 'customer')), false)
assert.equal(lookups, 2)
// A background job has no request at all (Autopilot's social posts).
assert.equal(await isEarlyTabsAccount('owner'), true)
assert.equal(await isEarlyTabsAccount('customer'), false)
assert.equal(await isEarlyTabsAccount('pretender'), false)
assert.equal(await isEarlyTabsAccount('nobody'), false)
assert.equal(lookups, 4)
console.log('✓ for a team member or a background job the account\'s owner is looked up, once a minute at most')
