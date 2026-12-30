// What an account may use, module by module (shared/utils/entitlements.ts), and where it stands: paying, in a trial,
// or neither (server/utils/standing.ts). Plain rules, no database, no network.
//   npm run test:entitlements
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'entitlements-'))
const load = async (contents, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const plans = await load("export * from './shared/utils/plans.ts'", 'plans')
// server/utils/access.ts reads hasFullAccess as one of the names the server gives every file.
Object.assign(globalThis, { hasFullAccess: plans.hasFullAccess })
const e = await load("export * from './shared/utils/entitlements.ts'", 'entitlements')
const { standingOf, STANDING_COLUMNS } = await load("export * from './server/utils/standing.ts'", 'standing')

const test = (name, run) => { run(); console.log(`✓ ${name}`) }
const now = Date.parse('2027-01-10T00:00:00Z')
const later = '2027-02-01T00:00:00Z'
const earlier = '2026-12-01T00:00:00Z'

test('an account on a plan sold before the modules holds every module at the size of its plan', () => {
  for (const plan of Object.keys(plans.PLANS)) {
    assert.deepEqual(e.entitlementsOf({ plan }), { scan: plan, content: plan, social: plan, account: plan })
  }
})

test('a row that cannot be read gives the smallest size of everything', () => {
  const smallest = { scan: 'starter', content: 'starter', social: 'starter', account: 'starter' }
  for (const row of [null, undefined, {}, { plan: null }, { plan: 'enterprise' }, { plan: 7 }]) assert.deepEqual(e.entitlementsOf(row), smallest)
})

test('a module account holds what its row names: each module its own size, Social Publish the size of AI Content', () => {
  const row = (extra) => ({ plan: 'agency', billing_model: 'modules', scan_size: null, content_size: null, social_held: false, ...extra })
  assert.deepEqual(e.entitlementsOf(row({ scan_size: 'growth' })), { scan: 'growth', content: null, social: null, account: 'growth' })
  assert.deepEqual(e.entitlementsOf(row({ content_size: 'starter' })), { scan: null, content: 'starter', social: null, account: 'starter' })
  assert.deepEqual(e.entitlementsOf(row({ scan_size: 'starter', content_size: 'agency' })), { scan: 'starter', content: 'agency', social: null, account: 'agency' })
  assert.deepEqual(e.entitlementsOf(row({ scan_size: 'growth', content_size: 'starter', social_held: true })), { scan: 'growth', content: 'starter', social: 'starter', account: 'growth' })
  // Social Publish without AI Content is nothing, and so is a size nobody sells.
  assert.deepEqual(e.entitlementsOf(row({ scan_size: 'growth', social_held: true })), { scan: 'growth', content: null, social: null, account: 'growth' })
  assert.deepEqual(e.entitlementsOf(row({ scan_size: 'huge', content_size: 7 })), { scan: null, content: null, social: null, account: 'starter' })
  // The `plan` column of a module account decides nothing.
  assert.equal(e.entitlementsOf(row({ content_size: 'starter' })).scan, null)
  assert.equal(e.isModuleAccount(row({})), true)
  assert.equal(e.isModuleAccount({ plan: 'growth', billing_model: 'plan' }), false)
  assert.equal(e.isModuleAccount({ plan: 'growth' }), false)
  assert.equal(e.isModuleAccount(null), false)
})

test('the largest size, and the size to work with when a module is not held', () => {
  assert.equal(e.largestSize([]), 'starter')
  assert.equal(e.largestSize([null, undefined]), 'starter')
  assert.equal(e.largestSize(['starter', 'agency', 'growth']), 'agency')
  assert.equal(e.largestSize([null, 'growth']), 'growth')
  assert.equal(e.sizeOr(null), 'starter')
  assert.equal(e.sizeOr('agency'), 'agency')
})

test('a scan report is read at the size of Scan, or at the largest size held once Scan is gone', () => {
  assert.equal(e.reportSize({ scan: 'starter', content: 'agency', social: null, account: 'agency' }), 'starter')
  assert.equal(e.reportSize({ scan: null, content: 'growth', social: null, account: 'growth' }), 'growth')
})

test('every monthly allowance and every extra belongs to one module', () => {
  assert.deepEqual(Object.keys(e.ACTION_MODULE).sort(), [...plans.ACTION_IDS].sort())
  const extras = new Set(Object.values(plans.PLAN_EXTRAS).flat())
  assert.deepEqual(Object.keys(e.EXTRA_MODULE).sort(), [...extras].sort())
  const held = { scan: 'agency', content: 'growth', social: null, account: 'agency' }
  assert.equal(e.actionSize('article_write', held), 'growth')
  assert.equal(e.actionSize('topic_ideas', held), 'growth')
  assert.equal(e.actionSize('social_posts', held), null)
  assert.equal(e.actionSize('x_posts', held), null)
  assert.equal(e.actionSize('review_reply', held), 'agency')
  for (const id of e.MODULE_IDS) assert.ok(id in held)
})

test('a module works on the websites marked for it, oldest first, and never on more than its size allows', () => {
  const site = (id, day, extra = {}) => ({ id, created_at: `2027-01-${day}T00:00:00Z`, ...extra })
  const three = [site('c', '03'), site('a', '01'), site('b', '02')]
  const held = { scan: 'starter', content: 'growth', social: 'growth', account: 'growth' }
  // Explore Scan covers 1 website, Growth AI Content 2; Social Publish goes where AI Content goes.
  assert.deepEqual([...e.coveredSiteIds(three, 'scan', held)], ['a'])
  assert.deepEqual([...e.coveredSiteIds(three, 'content', held)], ['a', 'b'])
  assert.deepEqual([...e.coveredSiteIds(three, 'social', held)], ['a', 'b'])
  // The customer's pick: Scan on the second website, AI Content on the second and third.
  const picked = [site('a', '01', { scan_covered: false, content_covered: false }), site('b', '02'), site('c', '03', { scan_covered: false })]
  assert.deepEqual([...e.coveredSiteIds(picked, 'scan', held)], ['b'])
  assert.deepEqual([...e.coveredSiteIds(picked, 'content', held)], ['b', 'c'])
  assert.equal(e.siteCovered('c', picked, 'scan', held), false)
  assert.equal(e.siteCovered('c', picked, 'content', held), true)
  // A module that is not held covers nothing; an account with no limits is covered on every marked website.
  assert.equal(e.coveredSiteIds(three, 'scan', { ...held, scan: null }).size, 0)
  assert.equal(e.coveredSiteIds(three, 'scan', held, true).size, 3)
  // An old plan: every website, as before (it never has more websites than its plan allows).
  assert.equal(e.coveredSiteIds(three.slice(0, 2), 'scan', e.entitlementsOf({ plan: 'growth' })).size, 2)
})

test('a module seats the owner and the people ticked for it, and never more than its size has seats', () => {
  const person = (id, day, extra = {}) => ({ id, role: 'editor', status: 'active', created_at: `2027-01-${day}T00:00:00Z`, ...extra })
  const team = [person('p2', '03'), person('owner', '05', { role: 'owner' }), person('p1', '02'), person('p3', '04')]
  const held = { scan: 'starter', content: 'growth', social: null, account: 'growth' }
  // Explore has 1 seat: the owner. Growth has 3: the owner and the two who joined first.
  assert.deepEqual([...e.seatedMemberIds(team, 'scan', held)], ['owner'])
  assert.deepEqual([...e.seatedMemberIds(team, 'content', held)], ['owner', 'p1', 'p2'])
  assert.equal(e.seatedMemberIds(team, 'social', held).size, 0)
  // Unticked or switched off: the seat goes to the next person. The owner cannot be unticked.
  const ticked = [person('owner', '05', { role: 'owner', use_content: false }), person('p1', '02', { use_content: false }), person('p2', '03', { status: 'disabled' }), person('p3', '04'), person('p4', '06')]
  assert.deepEqual([...e.seatedMemberIds(ticked, 'content', held)], ['owner', 'p3', 'p4'])
  assert.equal(e.seatedMemberIds(team, 'content', held, true).size, 4)
})

test('paid, trial or neither: one rule', () => {
  const row = (status, extra = {}) => ({ plan: 'growth', status, current_period_end: later, grace_until: null, ...extra })
  const facts = s => [s.access, s.paid, s.trial]
  assert.deepEqual(facts(standingOf(row('active'), now)), ['full', true, false])
  assert.deepEqual(facts(standingOf(row('trialing'), now)), ['full', false, true])
  // A payment that failed: paid for the days of grace, and not after.
  assert.deepEqual(facts(standingOf(row('past_due', { grace_until: later }), now)), ['grace', true, false])
  assert.deepEqual(facts(standingOf(row('past_due', { grace_until: earlier }), now)), ['expired', false, false])
  // A plan or a trial whose time is up, a cancelled plan, and no plan at all.
  assert.deepEqual(facts(standingOf(row('active', { current_period_end: earlier }), now)), ['expired', false, false])
  assert.deepEqual(facts(standingOf(row('trialing', { current_period_end: earlier }), now)), ['expired', false, false])
  assert.deepEqual(facts(standingOf(row('canceled'), now)), ['expired', false, false])
  assert.deepEqual(facts(standingOf(row('free'), now)), ['free', false, false])
  assert.deepEqual(facts(standingOf(null, now)), ['free', false, false])
  assert.equal(standingOf(null, now).status, 'free')
  // The sizes come with it.
  assert.equal(standingOf(row('active'), now).scan, 'growth')
  assert.equal(standingOf(null, now).account, 'starter')
  // How the account is sold, for the places that treat the two differently (extra credits are one).
  assert.equal(standingOf({ plan: 'growth', status: 'active', current_period_end: later }, now).billingModel, 'plan')
  assert.equal(standingOf({ plan: 'growth', billing_model: 'modules', scan_size: 'growth', status: 'active', current_period_end: later }, now).billingModel, 'modules')
  assert.equal(standingOf(null, now).billingModel, 'plan')
  // The same as the two shared rules say on their own.
  assert.equal(e.isPaidPlan('active', 'full'), true)
  assert.equal(e.isPaidPlan('trialing', 'full'), false)
  assert.equal(e.isPaidPlan('past_due', 'grace'), true)
  assert.equal(e.isTrialPlan('trialing', 'full'), true)
  assert.equal(e.isTrialPlan('trialing', 'expired'), false)
})

test('a trial report opens when SEO & GEO Scan is paid for, and a paid report stays readable', () => {
  // On one of the plans sold before the modules (every module held) nothing changes: locked in the trial, open once paid.
  assert.equal(e.reportLocked('full', 'trialing', 'trial', true), true)
  assert.equal(e.reportLocked('full', 'active', 'trial', true), false)
  assert.equal(e.reportLocked('full', 'past_due', 'trial', true), false)
  assert.equal(e.reportLocked('lite', 'active', 'plan', true), false)
  // Paying for AI Content alone does not open the trial's report...
  assert.equal(e.reportLocked('full', 'active', 'trial', false), true)
  assert.equal(e.reportLocked('lite', 'past_due', 'trial', false), true)
  // ...but a report made while SEO & GEO Scan was paid for (or with an extra credit) stays readable after it is given up.
  assert.equal(e.reportLocked('full', 'active', 'plan', false), false)
  assert.equal(e.reportLocked('full', 'active', 'credit', false), false)
  assert.equal(e.reportLocked('lite', 'active', 'plan', false), false)
  // An ended plan: a paid full scan stays readable, a quick refresh and anything from the trial do not.
  for (const status of ['canceled', 'free']) {
    assert.equal(e.reportLocked('full', status, 'plan', false), false)
    assert.equal(e.reportLocked('lite', status, 'plan', true), true)
    assert.equal(e.reportLocked('full', status, 'trial', true), true)
  }
})

test('the next size up is what a module account is offered when an allowance is used up', () => {
  assert.deepEqual(['starter', 'growth', 'agency'].map(e.sizeAbove), ['growth', 'agency', null])
})

test('every reader selects the columns the answer is made from', () => {
  for (const column of ['plan', 'status', 'current_period_end', 'grace_until']) assert.ok(STANDING_COLUMNS.split(', ').includes(column), column)
})

console.log('entitlements ok')
