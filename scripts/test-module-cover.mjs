// Websites and people are counted per plan, and the customer chooses which ones each plan covers (set by the owner
// on 29 December 2026). The rules: shared/utils/planCover.ts. Where the server asks them:
// server/services/cover.service.ts. The pages: the lock card (app/components/dash/ModuleLocked.vue), Plan & billing
// and the team panel.
//
// What is held here:
// - the rules: room, oldest first, the owner's seat, once a month, testing accounts with no limits;
// - the server refuses what a plan does not cover, with one sentence, and the jobs skip such a website;
// - an account on a plan sold before the separate plans gets exactly what it got before, and is not even read;
// - the migration only adds, and nothing reads or writes its columns while the switch is off;
// - the pages show the lock card's `site` and `seat` reasons.
//
// Nothing real is touched and nothing is spent: the database is a stand-in kept in memory. No network, no AI.
//   node scripts/test-module-cover.mjs
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'module-cover-'))
const load = async (contents, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
// Line ends are made the same, so a file saved on Windows is read like any other.
const read = file => readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n')
const test = async (name, run) => { await run(); console.log(`✓ ${name}`) }

const r = await load([
  "export * from './shared/utils/planCover.ts'",
  "export { entitlementsOf, coveredSiteIds, seatedMemberIds, MODULE_IDS } from './shared/utils/entitlements.ts'",
  "export { tabLock, tabLockWhy, moduleLockWhy, siteNotCoveredMessage, noSeatMessage } from './shared/utils/moduleTabs.ts'",
  "export { MODULES } from './shared/utils/modules.ts'",
  "export { PLANS } from './shared/utils/plans.ts'",
  "export { moveDownBlockers } from './shared/utils/moduleStats.ts'",
  "export { siteCoverSchema, updateMemberSchema } from './shared/utils/schemas.ts'"
].join('\n'), 'rules')
const { PLANS, MODULES } = r

// The sizes these checks count with. If a size changes, the numbers below are read from PLANS all the same.
const [SMALL, MIDDLE, LARGE] = Object.keys(PLANS)
assert.ok(PLANS[SMALL].siteLimit < PLANS[MIDDLE].siteLimit && PLANS[MIDDLE].siteLimit < PLANS[LARGE].siteLimit)
assert.ok(PLANS[SMALL].seatLimit < PLANS[MIDDLE].seatLimit && PLANS[MIDDLE].seatLimit < PLANS[LARGE].seatLimit)
assert.equal(PLANS[SMALL].siteLimit, 1, 'the smallest size works on one website')
assert.equal(PLANS[SMALL].seatLimit, 1, 'the smallest size has one seat: the owner\'s')

/** An account sold in separate plans, as the rules read it. */
const held = (scan, content, social = false) => ({ ...r.entitlementsOf({ plan: LARGE, billing_model: 'modules', scan_size: scan, content_size: content, social_held: social }), modules: true })
/** An account on one of the plans sold before them: every plan at one size. */
const oldPlan = size => ({ ...r.entitlementsOf({ plan: size }), modules: false })
const day = n => `2026-01-${String(n).padStart(2, '0')}T00:00:00Z`
/** Websites a, b, c…, oldest first. `marks`: { b: { scan_covered: false } }. */
const sitesOf = (count, marks = {}) => Array.from({ length: count }, (_, i) => {
  const id = 'abcdefgh'[i]
  return { id, domain: `${id}.example`, created_at: day(i + 1), scan_covered: true, content_covered: true, ...marks[id] }
})
/** The owner and people p1, p2…, oldest first. */
const teamOf = (count, marks = {}) => [
  { id: 'owner', user_id: 'u-owner', email: 'owner@example.com', role: 'owner', status: 'active', created_at: day(1), use_scan: true, use_content: true, use_social: true },
  ...Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, user_id: `u-p${i + 1}`, email: `p${i + 1}@example.com`, role: 'editor', status: 'active', created_at: day(i + 2), use_scan: true, use_content: true, use_social: true, ...marks[`p${i + 1}`] }))
]
const ids = set => [...set].sort()

// =====================================================================================================================
// The rules, without a database
// =====================================================================================================================

await test('each plan works on as many websites as its own size, oldest first; the account has room while its largest size has', () => {
  const account = held(SMALL, MIDDLE)
  assert.equal(account.account, MIDDLE, 'the account as a whole follows the larger size')
  const sites = sitesOf(PLANS[MIDDLE].siteLimit)
  assert.deepEqual(ids(r.planSiteIds(account, 'scan', sites)), ['a'], 'SEO & GEO Scan: its own size, the oldest website')
  assert.deepEqual(ids(r.planSiteIds(account, 'content', sites)), ['a', 'b'])
  assert.deepEqual(r.siteRoom(account, 'scan', sites), { used: 1, limit: PLANS[SMALL].siteLimit })
  assert.deepEqual(r.siteRoom(account, 'content', sites), { used: 2, limit: PLANS[MIDDLE].siteLimit })
  assert.equal(r.siteRoom(held(null, MIDDLE), 'scan', sites), null, 'a plan the account does not hold has no room to speak of')
  assert.deepEqual(Object.fromEntries(r.siteCovers(account, sites)), { a: { scan: true, content: true }, b: { scan: false, content: true } })
  assert.equal(r.planWorksOn('b', account, 'scan', sites), false)
  assert.equal(r.planWorksOn('b', account, 'content', sites), true)
  // Social Publish has no websites of its own: it works on the ones of AI Content.
  const social = held(SMALL, MIDDLE, true)
  assert.equal(r.coverPlanOf('social'), 'content')
  assert.deepEqual(ids(r.planSiteIds(social, 'social', sitesOf(2, { a: { content_covered: false } }))), ['b'])
})

await test('a new website: on every plan that has room; a full plan does not work on it, and is named', () => {
  const account = held(SMALL, MIDDLE)
  assert.deepEqual(r.newSiteMarks(account, []), { scan_covered: true, content_covered: true, full: [] }, 'the first website is on both')
  assert.deepEqual(r.newSiteMarks(account, sitesOf(1)), { scan_covered: false, content_covered: true, full: ['scan'] }, 'the second: SEO & GEO Scan is full')
  assert.deepEqual(r.newSiteMarks(held(MIDDLE, SMALL), sitesOf(1)), { scan_covered: true, content_covered: false, full: ['content'] })
  // A plan made free by the customer (a website taken off it) has room again.
  assert.deepEqual(r.newSiteMarks(account, sitesOf(1, { a: { scan_covered: false } })), { scan_covered: true, content_covered: true, full: [] })
  // A plan the account does not hold keeps its mark: the website is there for it the day the plan is added.
  assert.deepEqual(r.newSiteMarks(held(null, SMALL), sitesOf(1)), { scan_covered: true, content_covered: false, full: ['content'] })
})

await test('ticking a website is open while the plan has room, and never pushes another website off', () => {
  const account = held(MIDDLE, SMALL)
  const sites = sitesOf(3, { b: { scan_covered: false }, c: { scan_covered: false } })
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'b', true), { ok: true, change: 'set', counts: false }, 'one place left')
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'a', true), { ok: true, change: 'same', counts: false }, 'already on it')
  const full = sitesOf(3, { c: { scan_covered: false } })
  assert.deepEqual(r.coverChange(account, 'scan', full, 'c', true), { ok: false, reason: 'no-room' })
  // The plan is full of newer websites; ticking an older one would take the place of the newest: refused.
  const newer = sitesOf(3, { a: { scan_covered: false } })
  assert.deepEqual(ids(r.planSiteIds(account, 'scan', newer)), ['b', 'c'])
  assert.deepEqual(r.coverChange(account, 'scan', newer, 'a', true), { ok: false, reason: 'no-room' }, 'b and c keep their place')
  assert.deepEqual(r.coverChange(held(null, SMALL), 'scan', sites, 'b', true), { ok: false, reason: 'not-held' })
})

await test('taking a covered website off a plan: once in each allowance month for each plan', () => {
  const account = held(MIDDLE, MIDDLE)
  const sites = sitesOf(2)
  const now = new Date('2027-03-20T12:00:00Z')
  const rule = { monthly: true, now }
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'a', false, { ...rule, lastChange: null }), { ok: true, change: 'set', counts: true }, 'the first of the month')
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'b', false, { ...rule, lastChange: '2027-03-02T09:00:00Z' }), { ok: false, reason: 'this-month', from: '2027-04-01' })
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'b', false, { ...rule, lastChange: '2027-02-28T23:59:00Z' }), { ok: true, change: 'set', counts: true }, 'last month\'s change does not count')
  // Each plan has its own month: the date handed in is the one of the plan asked about.
  assert.deepEqual(r.coverChange(account, 'content', sites, 'b', false, { ...rule, lastChange: null }), { ok: true, change: 'set', counts: true })
  // Ticking is never held to the month.
  assert.deepEqual(r.coverChange(account, 'scan', sitesOf(2, { b: { scan_covered: false } }), 'b', true, { ...rule, lastChange: '2027-03-02T09:00:00Z' }), { ok: true, change: 'set', counts: false })
  // Until the database remembers the day (COVER_IN_DATABASE), taking a website off is not limited.
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'b', false, { monthly: false, now, lastChange: '2027-03-02T09:00:00Z' }), { ok: true, change: 'set', counts: true })
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'b', false, { now, lastChange: '2027-03-02T09:00:00Z' }), { ok: true, change: 'set', counts: true }, 'off unless asked for')
  // The day it opens again: the first of the next month, the day the other monthly allowances start again.
  assert.equal(r.coverMonth(now), '2027-03')
  assert.equal(r.coverOpensOn('2027-03-02T09:00:00Z', now), '2027-04-01')
  assert.equal(r.coverOpensOn('2027-02-02T09:00:00Z', now), null)
  assert.equal(r.coverOpensOn(null, now), null)
  assert.equal(r.coverOpensOn('not a date', now), null)
  assert.equal(r.coverOpensOn('2026-12-31T23:00:00Z', new Date('2026-12-31T23:30:00Z')), '2027-01-01', 'December opens in January')
})

await test('a plan moved down a size: the oldest websites stay, the rest are held back, and the customer can still choose', () => {
  const before = held(MIDDLE, MIDDLE)
  const after = held(SMALL, MIDDLE)
  const sites = sitesOf(2)
  assert.deepEqual(ids(r.planSiteIds(before, 'scan', sites)), ['a', 'b'])
  assert.deepEqual(ids(r.planSiteIds(after, 'scan', sites)), ['a'], 'cut to the oldest, without a change to any mark')
  assert.deepEqual(Object.fromEntries(r.siteCovers(after, sites)), { a: { scan: true, content: true }, b: { scan: false, content: true } }, 'what the pages are told is what is so')
  assert.deepEqual(r.heldBackSiteIds(after, 'scan', sites), ['b'], 'b is marked and not covered')
  assert.deepEqual(r.heldBackSiteIds(after, 'content', sites), [])
  assert.deepEqual(r.heldBackSiteIds(oldPlan(SMALL), 'scan', sites), [])
  // Unmarking a website that was held back takes nothing away: it never uses the month's change.
  assert.deepEqual(r.coverChange(after, 'scan', sites, 'b', false, { monthly: true, lastChange: new Date().toISOString() }), { ok: true, change: 'set', counts: false })
  // The customer wants b: a comes off (with it the held-back b is unmarked, see setSiteCover), then b is ticked.
  const cleared = sites.map(s => ({ ...s, scan_covered: false }))
  assert.deepEqual(r.coverChange(after, 'scan', cleared, 'b', true, { monthly: true, lastChange: new Date().toISOString() }), { ok: true, change: 'set', counts: false })
  // Staff's "Move a module down" is refused per plan: by the websites and people on that plan, not on the account.
  const pick = (scan, content) => ({ scan, content, social: false })
  const people = teamOf(0)
  assert.equal(r.moveDownBlockers(pick(MIDDLE, MIDDLE), pick(SMALL, MIDDLE), 'scan', sites, people).length, 1, 'two websites on SEO & GEO Scan do not fit one')
  assert.match(r.moveDownBlockers(pick(MIDDLE, MIDDLE), pick(SMALL, MIDDLE), 'scan', sites, people)[0], /SEO & GEO Scan works on 2 now: a\.example, b\.example/)
  assert.deepEqual(r.moveDownBlockers(pick(MIDDLE, MIDDLE), pick(SMALL, MIDDLE), 'scan', sitesOf(2, { b: { scan_covered: false } }), people), [], 'one website on it: it fits, though the account has two')
})

await test('seats: the owner always has one in every plan, then the people ticked, oldest first, never more than the size has', () => {
  const account = held(SMALL, MIDDLE, true)
  const team = teamOf(3)
  assert.deepEqual(ids(r.planSeatIds(account, 'scan', team)), ['owner'], 'the smallest size: the owner\'s seat only')
  assert.deepEqual(ids(r.planSeatIds(account, 'content', team)), ['owner', 'p1', 'p2'].slice(0, PLANS[MIDDLE].seatLimit).sort())
  assert.deepEqual(r.seatRoom(account, 'content', team), { used: PLANS[MIDDLE].seatLimit, limit: PLANS[MIDDLE].seatLimit })
  assert.deepEqual(r.memberSeats(account, team).get('p3'), { scan: false, content: false, social: false })
  assert.deepEqual(r.memberSeats(account, team).get('owner'), { scan: true, content: true, social: true })
  // The owner's own tick cannot take the seat away, and an owner who has no row at all (an account from before teams) has one.
  const unticked = team.map(m => (m.id === 'owner' ? { ...m, use_scan: false } : m))
  assert.equal(r.hasSeat('owner', account, 'scan', unticked), true)
  assert.equal(r.hasSeat(null, account, 'scan', team), true)
  assert.equal(r.hasSeat('p1', account, 'scan', team), false)
  // A person who is turned off has no seat, so the next one has it.
  const off = teamOf(3, { p1: { status: 'disabled' } })
  assert.deepEqual(ids(r.planSeatIds(account, 'content', off)), ['owner', 'p2', 'p3'])
})

await test('changing a person\'s plans: any time, while the plan has a seat; the owner cannot be unticked', () => {
  const account = held(MIDDLE, MIDDLE)
  const limit = PLANS[MIDDLE].seatLimit
  const full = teamOf(limit)
  const last = `p${limit}`
  assert.equal(r.hasSeat(last, account, 'scan', full), false, 'one person more than the seats')
  assert.deepEqual(r.seatChange(account, 'scan', full.map(m => (m.id === last ? { ...m, use_scan: false } : m)), last, true), { ok: false, reason: 'no-seat' })
  assert.deepEqual(r.seatChange(account, 'scan', full, 'p1', false), { ok: true, change: 'set' }, 'unticking is always open')
  const room = full.map(m => (m.id === 'p1' || m.id === last ? { ...m, use_scan: false } : m))
  assert.deepEqual(r.seatChange(account, 'scan', room, last, true), { ok: true, change: 'set' })
  assert.deepEqual(r.seatChange(account, 'scan', room, 'p2', true), { ok: true, change: 'same' })
  assert.deepEqual(r.seatChange(account, 'scan', full, 'owner', false), { ok: false, reason: 'owner' })
  assert.deepEqual(r.seatChange(account, 'scan', full, 'owner', true), { ok: true, change: 'same' })
  assert.deepEqual(r.seatChange(account, 'scan', teamOf(1, { p1: { status: 'disabled', use_scan: false } }), 'p1', true), { ok: false, reason: 'off' })
  assert.deepEqual(r.seatChange(held(null, MIDDLE), 'scan', full, 'p1', true), { ok: false, reason: 'not-held' })
  // Ticking someone who joined earlier never takes the seat of someone who has one.
  const earlier = teamOf(limit, { p1: { use_scan: false } })
  assert.deepEqual(ids(r.planSeatIds(account, 'scan', earlier)).length, limit)
  assert.deepEqual(r.seatChange(account, 'scan', earlier, 'p1', true), { ok: false, reason: 'no-seat' })
})

await test('inviting when a plan has no seat left: invited without that plan, and the plan is named', () => {
  const account = held(SMALL, MIDDLE, true)
  assert.deepEqual(r.newSeatMarks(account, teamOf(0)), { use_scan: false, use_content: true, use_social: true, full: ['scan'] }, 'the owner has the one seat of SEO & GEO Scan')
  const full = teamOf(PLANS[MIDDLE].seatLimit - 1)
  assert.deepEqual(r.newSeatMarks(account, full), { use_scan: false, use_content: false, use_social: false, full: ['scan', 'content', 'social'] })
  assert.deepEqual(r.newSeatMarks(held(MIDDLE, MIDDLE), teamOf(0)), { use_scan: true, use_content: true, use_social: true, full: [] })
  // Switched on again: a tick that was off stays off and is not reported as full; a plan that filled up meanwhile is.
  assert.deepEqual(r.newSeatMarks(account, teamOf(0), false, { use_scan: false, use_content: true, use_social: false }), { use_scan: false, use_content: true, use_social: false, full: [] })
  assert.deepEqual(r.newSeatMarks(account, teamOf(0), false, { use_scan: true, use_content: true, use_social: true }).full, ['scan'])
})

await test('a testing account with no limits is never cut, never full and never held to the month', () => {
  const account = held(SMALL, SMALL, true)
  const sites = sitesOf(4)
  const team = teamOf(4)
  assert.deepEqual(ids(r.planSiteIds(account, 'scan', sites, true)), ['a', 'b', 'c', 'd'])
  assert.deepEqual(ids(r.planSeatIds(account, 'social', team, true)), ['owner', 'p1', 'p2', 'p3', 'p4'])
  assert.deepEqual(r.newSiteMarks(account, sites, true), { scan_covered: true, content_covered: true, full: [] })
  assert.deepEqual(r.newSeatMarks(account, team, true), { use_scan: true, use_content: true, use_social: true, full: [] })
  assert.deepEqual(r.coverChange(account, 'scan', sitesOf(4, { d: { scan_covered: false } }), 'd', true, { unlimited: true }), { ok: true, change: 'set', counts: false })
  assert.deepEqual(r.coverChange(account, 'scan', sites, 'a', false, { unlimited: true, monthly: true, lastChange: new Date().toISOString() }), { ok: true, change: 'set', counts: true })
  assert.deepEqual(r.seatChange(account, 'scan', teamOf(4, { p4: { use_scan: false } }), 'p4', true, true), { ok: true, change: 'set' })
  // Its own ticks still count: a website it took off a plan is off.
  assert.deepEqual(ids(r.planSiteIds(account, 'scan', sitesOf(2, { b: { scan_covered: false } }), true)), ['a'])
})

await test('a plan sold before the separate plans: every plan, on every website, for everyone, whatever the marks say', () => {
  for (const size of [SMALL, MIDDLE, LARGE]) {
    const account = oldPlan(size)
    const sites = sitesOf(6, { b: { scan_covered: false, content_covered: false } })
    const team = teamOf(7, { p1: { use_scan: false, use_content: false, use_social: false } })
    for (const module of r.MODULE_IDS) {
      assert.equal(r.planSiteIds(account, module, sites), null, 'null: every website')
      assert.equal(r.planSeatIds(account, module, team), null, 'null: everyone')
      for (const s of sites) assert.equal(r.planWorksOn(s.id, account, module, sites), true)
      for (const m of team) assert.equal(r.hasSeat(m.id, account, module, team), true)
    }
    for (const cover of r.siteCovers(account, sites).values()) assert.deepEqual(cover, { scan: true, content: true })
    for (const seats of r.memberSeats(account, team).values()) assert.deepEqual(seats, { scan: true, content: true, social: true })
    assert.deepEqual(r.newSiteMarks(account, sites), { scan_covered: true, content_covered: true, full: [] })
    assert.deepEqual(r.newSeatMarks(account, team), { use_scan: true, use_content: true, use_social: true, full: [] })
    // There is nothing to tick: a change is refused, so nothing is ever written for such an account.
    assert.deepEqual(r.coverChange(account, 'scan', sites, 'b', true), { ok: false, reason: 'not-held' })
    assert.deepEqual(r.seatChange(account, 'scan', team, 'p1', true), { ok: false, reason: 'not-held' })
  }
})

await test('why something is locked: the plan is not held, no seat, or not this website; an old plan is never locked', () => {
  const modules = { scan: SMALL, content: MIDDLE, social: null }
  const every = { scan: true, content: true, social: true }
  assert.equal(r.moduleLockWhy('scan', modules, every, { scan: true, content: true }), null)
  assert.equal(r.moduleLockWhy('social', modules, every, { scan: true, content: true }), 'module')
  assert.equal(r.moduleLockWhy('scan', modules, { ...every, scan: false }, { scan: false, content: true }), 'seat', 'the person first: choosing websites would not help them')
  assert.equal(r.moduleLockWhy('scan', modules, every, { scan: false, content: true }), 'site')
  assert.equal(r.moduleLockWhy('social', { ...modules, social: MIDDLE }, every, { scan: true, content: false }), 'site', 'Social Publish follows the websites of AI Content')
  assert.equal(r.moduleLockWhy('scan', modules), null, 'no website chosen yet, no seats read: nothing is held back')
  assert.equal(r.moduleLockWhy('scan', null, { ...every, scan: false }, { scan: false, content: false }), null)
  // A tab: open while one of its plans can be used; else the first plan the account holds and why.
  assert.equal(r.tabLockWhy(['scan'], modules, every, { scan: false, content: true }).reason, 'site')
  assert.deepEqual(r.tabLockWhy(['scan', 'content'], modules, every, { scan: false, content: true }), null, 'Home opens with AI Content')
  assert.deepEqual(r.tabLockWhy(['scan', 'content'], modules, { scan: false, content: false, social: false }, { scan: true, content: true }), { module: 'scan', reason: 'seat' })
  assert.deepEqual(r.tabLockWhy(['social'], modules, every, { scan: true, content: true }), { module: 'social', reason: 'module' })
  assert.equal(r.tabLockWhy([], modules, every, { scan: false, content: false }), null, 'a tab of no plan is open to everyone')
  // What getMe sends for an old plan: every plan held, every seat, every website covered.
  const old = { scan: MIDDLE, content: MIDDLE, social: MIDDLE }
  for (const opens of [['scan'], ['content'], ['social'], ['scan', 'content']]) assert.equal(r.tabLockWhy(opens, old, every, { scan: true, content: true }), null)
  // The two sentences, as the server refuses and the lock card means.
  assert.equal(r.siteNotCoveredMessage('scan', 'b.example'), 'SEO & GEO Scan does not work on b.example in your plan. Choose the websites it works on in Plan & billing, or move up a size.')
  assert.equal(r.noSeatMessage('content'), 'You do not have a seat for AI Content. Ask the account owner to give you a seat.')
})

// =====================================================================================================================
// The server, with a stand-in for the database
// =====================================================================================================================

let world
const query = (table) => {
  if (!world.tables[table]) throw new Error(`unexpected table ${table}`)
  const filters = []
  let patch = null
  const rows = () => world.tables[table].filter(row => filters.every(f => f(row)))
  const answer = (single) => {
    if (world.fail === table) return { data: null, error: { message: 'the database is away' } }
    if (patch) {
      for (const row of rows()) Object.assign(row, patch)
      return { data: null, error: null }
    }
    const data = rows().map(row => ({ ...row }))
    return { data: single ? data[0] ?? null : data, error: null }
  }
  const q = {
    select(columns) { world.asked.push({ table, columns }); return q },
    update(values) { patch = values; world.written.push({ table, values }); return q },
    eq(column, value) { filters.push(row => row[column] === value); return q },
    in(column, values) { filters.push(row => values.includes(row[column])); return q },
    maybeSingle: async () => answer(true),
    then: (done, failed) => Promise.resolve(answer(false)).then(done, failed)
  }
  return q
}
const fill = (english, values = {}) => english.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''))
Object.assign(globalThis, {
  useAdminSupabase: () => ({ from: query }),
  dbError: (error, what) => { throw Object.assign(new Error(`${what}: ${error.message}`), { statusCode: 500 }) },
  isUnlimitedAccount: async id => world.unlimited.includes(id),
  createError: ({ statusCode, message, data }) => Object.assign(new Error(message), { statusCode, data }),
  sayError: (statusCode, english, values) => Object.assign(new Error(fill(english, values)), { statusCode, data: { say: { english, values } } }),
  logActivity: async (event, ws, action, detail) => { world.log.push({ action, detail }) },
  requestUiLanguage: () => 'en', UI_LANGUAGE_DEFAULT: 'en', uiLanguageTag: language => language,
  UNLIMITED: 9999
})
const s = await load([
  "export * from './server/services/cover.service.ts'",
  "export { COVER_IN_DATABASE, COVER_CHANGED_COLUMNS, STANDING_COLUMNS } from './server/utils/standing.ts'"
].join('\n'), 'server')

const soon = new Date(Date.now() + 20 * 86400_000).toISOString()
const subRow = (user_id, extra) => ({ user_id, plan: MIDDLE, status: 'active', current_period_end: soon, grace_until: null, billing_model: 'plan', scan_size: null, content_size: null, social_held: false, ...extra })
/** Account `mod`: SEO & GEO Scan at the smallest size, AI Content and Social Publish one size up, two websites, three people. Account `old`: a plan sold before them. */
const newWorld = (extra = {}) => {
  world = {
    asked: [], written: [], log: [], unlimited: [], fail: null,
    tables: {
      subscriptions: [
        subRow('mod', { billing_model: 'modules', scan_size: SMALL, content_size: MIDDLE, social_held: true }),
        subRow('old')
      ],
      sites: [
        ...sitesOf(2).map(site => ({ ...site, user_id: 'mod' })),
        { id: 'o1', domain: 'o1.example', user_id: 'old', created_at: day(1), scan_covered: false, content_covered: false },
        { id: 'o2', domain: 'o2.example', user_id: 'old', created_at: day(2), scan_covered: true, content_covered: true }
      ],
      account_members: [
        ...teamOf(2, { p2: { use_content: false } }).map(m => ({ ...m, account_id: 'mod' })),
        { id: 'old-p1', user_id: 'u-old-p1', account_id: 'old', role: 'editor', status: 'active', created_at: day(2), use_scan: false, use_content: false, use_social: false }
      ]
    },
    ...extra
  }
}
const person = (accountId, userId, isOwner = false) => ({ context: { workspace: { accountId, isOwner, role: isOwner ? 'owner' : 'editor', user: { id: userId, email: `${userId}@example.com` } } } })
const refused = async (work) => {
  try { await work() } catch (err) { return err }
  assert.fail('it was not refused')
}
const askedTables = () => world.asked.map(a => a.table)

await test('the switch is on (the migration was applied on 29 December 2026): the two columns are read and written only behind it', () => {
  const standing = read('server/utils/standing.ts')
  assert.match(standing, /export const COVER_IN_DATABASE: boolean = true/, 'on since the owner had the migration applied')
  assert.match(standing, /export const COVER_CHANGED_COLUMNS = \(COVER_IN_DATABASE \? ', scan_sites_changed_at, content_sites_changed_at' : ''\)/)
  assert.equal(s.COVER_IN_DATABASE, true)
  assert.equal(s.COVER_CHANGED_COLUMNS, ', scan_sites_changed_at, content_sites_changed_at')
  // The two names appear in the server's code only behind the switch.
  const service = read('server/services/cover.service.ts')
  assert.match(service, /select\(`\$\{STANDING_COLUMNS\}\$\{COVER_CHANGED_COLUMNS\}`\)/)
  assert.match(service, /scan: \(COVER_IN_DATABASE && sub\?\.scan_sites_changed_at\) \|\| null, content: \(COVER_IN_DATABASE && sub\?\.content_sites_changed_at\) \|\| null/)
  assert.match(service, /if \(answer\.counts && COVER_IN_DATABASE\) \{\s*const \{ error: stampError \} = await db\.from\('subscriptions'\)\.update\(\{ \[CHANGED_COLUMN\[plan\]\]: new Date\(\)\.toISOString\(\) \}\)/)
  assert.match(service, /monthly: COVER_IN_DATABASE/)
  const account = read('server/services/account.service.ts')
  assert.match(account, /coverOpensOn: COVER_IN_DATABASE && isModuleAccount\(s\) && !unlimited\s*\?/)
  assert.match(account, /\$\{COVER_CHANGED_COLUMNS\}/)
})

await test('the migration only adds two columns', () => {
  const sql = read('supabase/migrations/20270214000100_cover_changes.sql')
  const code = sql.split('\n').filter(line => !line.trim().startsWith('--')).join(' ').replace(/\s+/g, ' ').trim()
  assert.equal(code, 'alter table public.subscriptions add column scan_sites_changed_at timestamptz, add column content_sites_changed_at timestamptz;')
  assert.doesNotMatch(code, /\b(drop|delete|update|insert|truncate|rename|grant|revoke|create|not null|default)\b/i)
  assert.ok(sql.split('\n').filter(line => line.trim().startsWith('--')).length >= 8, 'it says what it is for, like the other migrations')
})

await test('an account on a plan sold before the separate plans is never stopped: its websites and people are not even read', async () => {
  newWorld()
  for (const module of r.MODULE_IDS) {
    // Website o1 is marked off both plans and old-p1 is unticked for all three: on an old plan the marks mean nothing.
    await s.requirePlanUse(person('old', 'u-old-p1'), 'old', module, { id: 'o1' })
    await s.requirePlanUse(person('old', 'u-old-p1'), 'old', module, { domain: 'o1.example' })
    await s.requirePlanUse(person('old', 'u-old', true), 'old', module, null)
    await s.requirePlanUse({}, 'old', module, { id: 'o1' })
  }
  assert.deepEqual([...new Set(askedTables())], ['subscriptions'], 'its plan is read, and nothing else')
  world.asked = []
  assert.deepEqual([...(await s.sitesNotCovered({ from: query }, ['old'], 'scan'))], [])
  assert.deepEqual([...new Set(askedTables())], ['subscriptions'], 'a job that meets only old plans never reads a website')
  const cover = await s.loadCover({ from: query }, 'old', { people: true })
  assert.deepEqual([cover.account.modules, cover.sites, cover.members], [false, [], []])
  // Choosing websites is refused, and nothing is written.
  const err = await refused(() => s.setSiteCover(person('old', 'u-old', true), person('old', 'u-old', true).context.workspace, 'o1', 'scan', true))
  assert.equal(err.statusCode, 409)
  assert.deepEqual(world.written, [])
  assert.deepEqual(world.tables.sites.find(site => site.id === 'o1').scan_covered, false, 'the mark is as it was')
})

await test('a request is refused when the plan does not work on the website, with one sentence that names both', async () => {
  newWorld()
  const owner = person('mod', 'u-owner', true)
  await s.requirePlanUse(owner, 'mod', 'scan', { id: 'a' })
  await s.requirePlanUse(owner, 'mod', 'content', { id: 'b' })
  await s.requirePlanUse(owner, 'mod', 'social', { domain: 'b.example' })
  for (const site of [{ id: 'b' }, { domain: 'b.example' }]) {
    const err = await refused(() => s.requirePlanUse(owner, 'mod', 'scan', site))
    assert.equal(err.statusCode, 403)
    assert.equal(err.message, 'SEO & GEO Scan does not work on b.example in your plan. Choose the websites it works on in Plan & billing, or move up a size.')
    assert.deepEqual(err.data.say, { english: '{module} does not work on {domain} in your plan. Choose the websites it works on in Plan & billing, or move up a size.', values: { module: 'SEO & GEO Scan', domain: 'b.example' } }, 'it is put in the reader\'s language on its way out')
  }
  assert.ok(!askedTables().includes('account_members'), 'the owner always has a seat: the team is not read for them')
  // A request about no one website, and a website that is not the account's (the caller answers 404 in its own words).
  await s.requirePlanUse(owner, 'mod', 'scan', null)
  await s.requirePlanUse(owner, 'mod', 'scan', { id: 'o1' })
  // A job or staff (no person on the request) is held to the website only.
  assert.equal((await refused(() => s.requirePlanUse({}, 'mod', 'scan', { id: 'b' }))).statusCode, 403)
  await s.requirePlanUse({ context: {} }, 'mod', 'scan', { id: 'a' })
  // A plan the account does not hold is refused by name where its own work is checked (moduleNotHeld), not here.
  world.tables.subscriptions[0].social_held = false
  await s.requirePlanUse(owner, 'mod', 'social', { id: 'a' })
  // A testing account with no limits is covered on every website it is ticked for.
  world.unlimited = ['mod']
  await s.requirePlanUse(owner, 'mod', 'scan', { id: 'b' })
})

await test('a request is refused when the person has no seat in the plan, before the website is looked at', async () => {
  newWorld()
  // p1 and p2 are ticked for SEO & GEO Scan, which has the owner's seat only; p2 is unticked for AI Content.
  const p1 = person('mod', 'u-p1')
  const p2 = person('mod', 'u-p2')
  await s.requirePlanUse(p1, 'mod', 'content', { id: 'a' })
  await s.requirePlanUse(p1, 'mod', 'social', null)
  for (const [who, module, name] of [[p1, 'scan', 'SEO & GEO Scan'], [p2, 'content', 'AI Content']]) {
    const err = await refused(() => s.requirePlanUse(who, 'mod', module, { id: 'a' }))
    assert.equal(err.statusCode, 403)
    assert.equal(err.message, `You do not have a seat for ${name}. Ask the account owner to give you a seat.`)
    assert.deepEqual(err.data.say.values, { module: name })
  }
  // A person of another account on the request (staff looking at a customer) is not measured against this team.
  await s.requirePlanUse(person('someone-else', 'u-p1'), 'mod', 'scan', { id: 'a' })
  world.unlimited = ['mod']
  await s.requirePlanUse(p1, 'mod', 'scan', { id: 'a' })
})

await test('the jobs are told which websites to skip: the ones a held plan does not work on, of accounts sold in separate plans', async () => {
  newWorld()
  const db = { from: query }
  assert.deepEqual([...(await s.sitesNotCovered(db, ['mod', 'old', 'mod'], 'scan'))], ['b'])
  assert.deepEqual([...(await s.sitesNotCovered(db, ['mod', 'old'], 'content'))], [])
  world.tables.sites[0].content_covered = false
  assert.deepEqual([...(await s.sitesNotCovered(db, ['mod', 'old'], 'content'))], ['a'])
  assert.deepEqual([...(await s.sitesNotCovered(db, ['mod', 'old'], 'social'))], ['a'], 'Social Publish follows AI Content')
  // An account that does not hold the plan is the job's own question, as before: none of its websites are named here.
  world.tables.subscriptions[0].scan_size = null
  assert.deepEqual([...(await s.sitesNotCovered(db, ['mod'], 'scan'))], [])
  // If the websites cannot be read the job is told so, and writes nothing unchecked.
  world.fail = 'sites'
  await assert.rejects(() => s.sitesNotCovered(db, ['mod'], 'content'), /websites: the database is away/)
  world.fail = 'subscriptions'
  await assert.rejects(() => s.sitesNotCovered(db, ['mod'], 'content'), /plans: the database is away/)
})

await test('choosing the websites of a plan: checked against its size, saved, and logged', async () => {
  newWorld()
  const owner = person('mod', 'u-owner', true)
  const ws = owner.context.workspace
  const site = id => world.tables.sites.find(row => row.id === id)
  // SEO & GEO Scan works on one website, a. Ticking b is refused: no room.
  const full = await refused(() => s.setSiteCover(owner, ws, 'b', 'scan', true))
  assert.equal(full.statusCode, 409)
  assert.equal(full.message, 'SEO & GEO Scan works on 1 website in your plan, and it is chosen. Untick that website first, or move up a size.')
  assert.deepEqual(world.written, [], 'nothing was written')
  // Taking a off: it is unmarked, and so is b, which the plan was too small for. The place is the customer's to give.
  await s.setSiteCover(owner, ws, 'a', 'scan', false)
  assert.deepEqual([site('a').scan_covered, site('b').scan_covered], [false, false])
  assert.deepEqual([site('a').content_covered, site('b').content_covered, site('o2').scan_covered], [true, true, true], 'the other plan and the other account are untouched')
  await s.setSiteCover(owner, ws, 'b', 'scan', true)
  assert.deepEqual([site('a').scan_covered, site('b').scan_covered], [false, true])
  assert.deepEqual(world.log, [{ action: 'plan.websites', detail: 'Took a.example off SEO & GEO Scan' }, { action: 'plan.websites', detail: 'Put b.example on SEO & GEO Scan' }])
  // The day a covered website came off is written on the account, for that plan only. Putting one on is not.
  const stamps = world.written.filter(w => w.table === 'subscriptions')
  assert.equal(stamps.length, 1)
  assert.deepEqual(Object.keys(stamps[0].values), ['scan_sites_changed_at'])
  assert.ok(!Number.isNaN(new Date(stamps[0].values.scan_sites_changed_at).getTime()))
  assert.equal(world.tables.subscriptions.find(row => row.user_id === 'old').scan_sites_changed_at, undefined, 'the other account is untouched')
  // A second website cannot come off the same plan in the same month, and nothing is written.
  world.written = []
  const again = await refused(() => s.setSiteCover(owner, ws, 'b', 'scan', false))
  assert.equal(again.statusCode, 409)
  assert.match(again.message, /^You already took a website off SEO & GEO Scan this month\. You can take another one off from \S/)
  assert.equal(site('b').scan_covered, true)
  assert.deepEqual(world.written, [])
  // Each plan has its own month: a website can still come off AI Content, and that day is written beside the other.
  await s.setSiteCover(owner, ws, 'b', 'content', false)
  assert.equal(site('b').content_covered, false)
  assert.deepEqual(world.written.filter(w => w.table === 'subscriptions').map(w => Object.keys(w.values)), [['content_sites_changed_at']])
  // A change made last month does not count.
  world.tables.subscriptions[0].scan_sites_changed_at = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 0, 12)).toISOString()
  await s.setSiteCover(owner, ws, 'b', 'scan', false)
  assert.equal(site('b').scan_covered, false)
  // Asking for what is already so writes nothing.
  world.written = []
  await s.setSiteCover(owner, ws, 'b', 'scan', false)
  await s.setSiteCover(owner, ws, 'a', 'content', true)
  assert.deepEqual(world.written, [])
  // A website of another account, and a plan the account does not hold.
  assert.equal((await refused(() => s.setSiteCover(owner, ws, 'o1', 'scan', true))).statusCode, 404)
  world.tables.subscriptions[0].scan_size = null
  const missing = await refused(() => s.setSiteCover(owner, ws, 'a', 'scan', true))
  assert.equal(missing.message, 'SEO & GEO Scan is not part of your plan. Add it in Plan & billing.')
  // The plural of the refusal.
  newWorld()
  world.tables.subscriptions[0].scan_size = MIDDLE
  world.tables.sites.push({ id: 'c', domain: 'c.example', user_id: 'mod', created_at: day(3), scan_covered: false, content_covered: false })
  const plural = await refused(() => s.setSiteCover(owner, ws, 'c', 'scan', true))
  assert.equal(plural.message, `SEO & GEO Scan works on ${PLANS[MIDDLE].siteLimit} websites in your plan, and all of them are chosen. Untick another website first, or move up a size.`)
})

await test('choosing the people of a plan: checked against its seats; the owner and a person who is turned off are refused', async () => {
  newWorld()
  const cover = await s.loadCover({ from: query }, 'mod', { people: true })
  // SEO & GEO Scan has the owner's seat only.
  const none = await refused(async () => s.seatPatch(cover, 'p1', { scan: true }))
  assert.equal(none.statusCode, 409)
  assert.equal(none.message, 'SEO & GEO Scan has 1 seat in your plan, and the account owner has it. Move up a size to give more people a seat.')
  // AI Content has room: p2 is ticked. Only what changes is written.
  assert.deepEqual(s.seatPatch(cover, 'p2', { content: true, social: true }), { use_content: true })
  assert.deepEqual(s.seatPatch(cover, 'p1', { content: false, scan: false }), { use_content: false, use_scan: false })
  assert.deepEqual(s.seatPatch(cover, 'p1', {}), {})
  const owner = await refused(async () => s.seatPatch(cover, 'owner', { content: false }))
  assert.equal(owner.message, 'The account owner always has a seat in every plan.')
  cover.members.find(m => m.id === 'p2').status = 'disabled'
  const off = await refused(async () => s.seatPatch(cover, 'p2', { content: true }))
  assert.equal(off.message, 'This person is turned off. Turn them on first, then give them a seat.')
  // The plural, and the counts the team page shows for each plan.
  const rooms = s.planRooms(await s.loadCover({ from: query }, 'mod', { people: true }))
  assert.deepEqual(rooms.seats, { scan: { used: 1, limit: PLANS[SMALL].seatLimit }, content: { used: 2, limit: PLANS[MIDDLE].seatLimit }, social: { used: 3, limit: PLANS[MIDDLE].seatLimit } })
  assert.deepEqual(rooms.sites, { scan: { used: 1, limit: PLANS[SMALL].siteLimit }, content: { used: 2, limit: PLANS[MIDDLE].siteLimit } })
  world.tables.subscriptions[0].scan_size = MIDDLE
  for (let i = 3; i <= PLANS[MIDDLE].seatLimit; i++) world.tables.account_members.push({ id: `p${i}`, user_id: `u-p${i}`, account_id: 'mod', role: 'editor', status: 'active', created_at: day(i + 2), use_scan: i !== PLANS[MIDDLE].seatLimit, use_content: true, use_social: true })
  const crowded = await s.loadCover({ from: query }, 'mod', { people: true })
  const plural = await refused(async () => s.seatPatch(crowded, `p${PLANS[MIDDLE].seatLimit}`, { scan: true }))
  assert.equal(plural.message, `SEO & GEO Scan has ${PLANS[MIDDLE].seatLimit} seats in your plan, and all of them are taken. Untick another person first, or move up a size.`)
})

await test('what a page is told: the plans that work on each website, and the plans this person may use', async () => {
  newWorld()
  const owner = await s.coverView(person('mod', 'u-owner', true), person('mod', 'u-owner', true).context.workspace)
  assert.deepEqual(Object.fromEntries(owner.sites), { a: { scan: true, content: true }, b: { scan: false, content: true } })
  assert.deepEqual(owner.seats, { scan: true, content: true, social: true })
  const p2 = await s.coverView(person('mod', 'u-p2'), person('mod', 'u-p2').context.workspace)
  assert.deepEqual(p2.seats, { scan: false, content: false, social: true })
  // getMe asks only for an account sold in separate plans; everyone else is sent "every plan, every website".
  const account = read('server/services/account.service.ts')
  assert.match(account, /const cover = account\.billingModel === 'modules' \? await coverView\(event, ws\) : null/)
  assert.match(account, /cover: cover\?\.sites\.get\(s\.id\) \?\? \{ scan: true, content: true \}/)
  assert.match(account, /seats: cover\?\.seats \?\? \{ scan: true, content: true, social: true \}/)
})

// =====================================================================================================================
// Where the server asks, found by reading the source
// =====================================================================================================================

await test('every action of a plan passes the check, in the few places requests already go through', () => {
  // ---- SEO & GEO Scan ----
  const scans = read('server/services/scans.service.ts')
  assert.match(scans, /if \(account\.modules\.scan === null\) throw moduleNotHeld\('scan'\)\s*(\/\/[^\n]*\s*)*if \(account\.billingModel === 'modules'\) await requirePlanUse\(event, ws\.accountId, 'scan', \{ domain \}\)/, 'a scan and a quick refresh: the person and the website')
  assert.match(scans, /if \(added\.notCovered\.includes\('scan'\)\) throw siteNotCovered\('scan', domain\)/, 'a scan of a new address the plan has no room for')
  const routine = read('server/api/sites/[id]/routine.put.ts')
  assert.match(routine, /if \(routine !== 'off'\) await requireScanRoutine\(/, 'the scan routine: the website')
  assert.match(routine, /if \(routine !== 'off'\) await requirePlanUse\(event, ws\.accountId, 'scan'\)/, 'the scan routine: the person')
  assert.match(read('server/services/scanRoutine.service.ts'), /if \(!siteCovered\(siteId, sites, 'scan', standing, await isUnlimitedAccount\(accountId, event\)\)\) \{/)

  // ---- AI Content ----
  const articles = read('server/services/articles.service.ts')
  assert.match(articles, /const requireCover = \(plan: \{ modules: boolean \}, accountId: string, use: ContentUse\) =>\s*use && plan\.modules \? requirePlanUse\(use\.event, accountId, 'content', use\.siteId \? \{ id: use\.siteId \} : null\) : undefined/)
  for (const gate of ['requirePaid', 'requireWriter']) {
    assert.match(articles, new RegExp(`async function ${gate}\\(db: SupabaseClient, accountId: string, use: ContentUse\\) \\{\\n[^\\n]*\\n[^\\n]*\\n  await requireCover\\(plan, accountId, use\\)\\n  return plan\\n\\}`), `${gate} asks`)
  }
  // Each action hands over the request and the website; none passes the gate without saying who asks.
  const calls = [...articles.matchAll(/await require(?:Paid|Writer)\(db, [\w.]+, ([^\n]+)\)\n/g)].map(m => m[1])
  assert.equal(calls.length, 10, 'the article share, the room, a new article, the month\'s plan, keyword plans, topic ideas, both covers, writing, publishing')
  assert.equal(calls.filter(c => c === '{ event, siteId: site.id }').length, 6, 'the six that start from a website')
  assert.equal(calls.filter(c => c === '{ event }').length, 3, 'the three that start from an article: the website is checked once the article is read')
  assert.deepEqual(calls.filter(c => c !== '{ event, siteId: site.id }' && c !== '{ event }'), ['staff ? null : { event }'], 'staff writing for a customer is not a person of the account')
  assert.equal(articles.match(/await requireCover\(plan, (?:ws\.)?accountId, \{ event, siteId: (?:row|owned)\.site_id(?: as string)? \}\)/g)?.length, 4, 'both covers, writing and publishing check the article\'s website')
  for (const route of ['server/api/content-setup/brief.put.ts', 'server/api/content-setup/read.post.ts']) {
    assert.match(read(route), /await requirePlanUse\(event, ws\.accountId, 'content', \{ domain(?:: input\.domain)? \}\)/, `Brand DNA: ${route}`)
  }

  // ---- Social Publish ----
  const posts = read('server/services/social/posts.service.ts')
  assert.match(posts, /await requirePlanUse\(event, ws\.accountId, 'social', \{ id: article\.site_id \}\)/, 'turning an article into posts')
  assert.match(posts, /await requirePlanUse\(event, ws\.accountId, 'social', \{ id: before\.site_id \}\)/, 'posting now')
  assert.match(read('server/api/social/autopilot.put.ts'), /if \(on\) await requirePlanUse\(event, ws\.accountId, 'social', \{ domain \}\)/, 'switching on automatic posts')

  // ---- The jobs ----
  const autopilot = read('server/services/autopilot.service.ts')
  assert.match(autopilot, /const uncovered = await sitesNotCoveredOf\(db, paid, 'scan'\)/)
  assert.match(autopilot, /if \(!paid\.has\(site\.user_id\) \|\| uncovered\.has\(site\.id\)\) continue/, 'the monthly check-up')
  assert.match(articles, /uncovered = await sitesNotCovered\(db, \[\.\.\.paid\], 'content', now\)/)
  assert.match(articles, /const live = siteRows\.filter\(s => paid\.has\(s\.user_id\) && !uncovered\.has\(s\.id\)\)/, 'Autopilot\'s writing and publishing')
  assert.match(articles, /const off = await sitesWithoutContent\(db, accountId, rows\)\s*return rows\.map\(r => off\.has\(r\.id\)/, 'Autopilot\'s planning: such a website gets no share of the month')
  assert.match(posts, /const uncovered = due\.length \? await sitesNotCovered\(db, due\.map\(p => p\.user_id\), 'social'\) : new Set<string>\(\)/)
  assert.match(posts, /if \(uncovered\.has\(p\.site_id\)\) continue/, 'scheduled posts')
  assert.match(read('server/services/scanRoutine.service.ts'), /if \(!siteCovered\(site\.id, covered\.get\(site\.user_id\)!, 'scan', standing, await isUnlimitedAccount\(site\.user_id\)\)\) continue/, 'the scan routine')
  assert.match(read('server/services/content/reading.ts'), /const ids = contentReadingSiteIds\(h\.account, own, await isUnlimitedAccount\(h\.id\)\)/, 'the content reading')
})

await test('adding a website and inviting a person: the total follows the largest size, each plan its own', () => {
  const sites = read('server/services/sites.service.ts')
  assert.match(sites, /newSiteMarks\(account, /)
  assert.match(sites, /\.\.\.\(marks \? \{ scan_covered: marks\.scan_covered, content_covered: marks\.content_covered \} : \{\}\)/, 'the marks are written for an account sold in separate plans only')
  assert.match(sites, /notCovered: marks\?\.full \?\? \[\]/)
  const team = read('server/services/team.service.ts')
  assert.match(team, /return PLANS\[entitlementsOf\(data\)\.account\]\.seatLimit/, 'how many people in all: the largest size')
  assert.match(team, /const marks = cover\.account\.modules \? newSeatMarks\(cover\.account, cover\.members, cover\.unlimited\) : null/)
  assert.match(team, /\.\.\.\(marks \? \{ use_scan: marks\.use_scan, use_content: marks\.use_content, use_social: marks\.use_social \} : \{\}\)/)
  assert.match(team, /noSeat: marks\?\.full \?\? \[\]/)
  assert.match(team, /if \(input\.use && cover\.account\.modules\) Object\.assign\(patch, seatPatch\(cover, id, input\.use\)\)/)
  assert.match(team, /newSeatMarks\(cover\.account, cover\.members, cover\.unlimited, cover\.members\.find\(m => m\.id === id\)\)/, 'switched on again: nobody else loses a seat')
  // Only the owner changes who uses a plan; whoever may change the plan chooses its websites.
  assert.match(read('server/api/team/[id].patch.ts'), /requireMember\(event, 'owner'\)/)
  const route = read('server/api/sites/[id]/cover.put.ts')
  assert.match(route, /requireMember\(event, 'billing\.plan'\)/)
  assert.match(route, /await setSiteCover\(event, ws, id\.data, plan, covered\)\s*return getMe\(event, ws\.user\)/)
  // What the two routes accept.
  assert.equal(r.siteCoverSchema.safeParse({ plan: 'scan', covered: true }).success, true)
  assert.equal(r.siteCoverSchema.safeParse({ plan: 'social', covered: true }).success, false, 'Social Publish has no websites of its own')
  assert.equal(r.siteCoverSchema.safeParse({ plan: 'content' }).success, false)
  assert.deepEqual(r.updateMemberSchema.parse({ use: { content: false } }), { use: { content: false } })
  assert.deepEqual(r.updateMemberSchema.parse({ status: 'disabled' }), { status: 'disabled' }, 'the changes of before are read as before')
  assert.equal(r.updateMemberSchema.safeParse({ use: { content: 'yes' } }).success, false)
})

// =====================================================================================================================
// The pages
// =====================================================================================================================

await test('the lock card shows the `site` and `seat` reasons, and works out which one by itself', () => {
  const card = read('app/components/dash/ModuleLocked.vue')
  assert.match(card, /const why = computed\(\(\) => props\.reason \?\? planCover\.whyNot\(props\.module\) \?\? 'module'\)/)
  assert.match(card, /<template v-if="why === 'module'">/)
  // `site`: what it means, "Choose websites" to that part of Plan & billing, and "Move up a size".
  const site = card.slice(card.indexOf('<template v-else-if="why === \'site\'">'), card.indexOf('<template v-else>'))
  assert.ok(site.length > 0)
  assert.match(site, /<div v-if="mayBuy"[^>]*>\s*<NuxtLink :to="PLAN_WEBSITES_LINK" :class="buttonClass">\{\{ tx\('Choose websites'\) \}\}<\/NuxtLink>\s*<NuxtLink :to="to" :class="quietButtonClass">\{\{ tx\('Move up a size'\) \}\}<\/NuxtLink>/)
  assert.match(site, /<p v-else [^>]*>\{\{ tx\('Ask the account owner to choose this website for \{module\}, or to move up a size\.'/)
  assert.match(card, /works on \{limit\} websites in your plan, and other websites are chosen for it\./)
  // `seat`: ask the account owner; no button to Plan & billing unless the person may change the plan.
  const seat = card.slice(card.indexOf('<template v-else>'))
  assert.match(seat, /tx\('Ask the account owner to give you a seat\.'\)/)
  assert.equal(seat.match(/<NuxtLink/g)?.length, 1)
  assert.match(seat, /<NuxtLink v-if="mayBuy" :to="to"/)
  assert.match(card, /const mayBuy = computed\(\(\) => can\('billing\.plan'\)\)/)
  // A locked card is not a failure: never red.
  assert.doesNotMatch(card, /rose-/)
  const cover = read('app/composables/usePlanCover.ts')
  assert.match(cover, /moduleLockWhy\(module, account\.value\?\.modules, me\.value\?\.member\.seats, coverOf\(domain\)\)/)
  assert.match(cover, /export const PLAN_WEBSITES_LINK = '\/app\/billing#plan-websites'/)
})

await test('the pages of a tab, the left menu, Home and the list of websites do not promise what the lock card refuses', () => {
  // The page of a tab: locked for the three reasons, with the line it already had.
  assert.match(read('app/utils/dashboard.ts'), /return computed\(\(\) => hub\.soon && !earlyTabs\.value \? null : tabWhy\(hub\.modules\)\?\.module \?\? null\)/)
  for (const [file, hub] of [['app/pages/app/seo.vue', 'seo'], ['app/pages/app/ai-visibility.vue', 'ai'], ['app/pages/app/content/index.vue', 'content'], ['app/pages/app/social.vue', 'social'], ['app/components/dash/SeoHome.vue', 'home']]) {
    assert.ok(read(file).includes(`<DashModuleLocked v-if="lock" :module="lock" hub="${hub}" />`), file)
  }
  const layout = read('app/layouts/app.vue')
  assert.match(layout, /const shutOf = \(h: DashHub\) => planCover\.tabWhy\(h\.modules\)/)
  assert.match(layout, /<span v-else-if="shutOf\(h\)"[^>]*><AppIcon name="lock"/, 'a lock beside a tab that is shut here')
  assert.match(layout, /:data-tour="shutOf\(h\) \? undefined : h\.tour"/, 'the tour does not point at it')
  assert.match(layout, /const tryMe = \(h: DashHub\) => !!h\.tryMe && !locked\.value && !shutOf\(h\)/, 'no "Try me" bubble on it')
  assert.match(layout, /if \(bareHubs\.value\[h\.id\] \|\| shutOf\(h\)\) return \[\]/, 'no links to its parts')
  assert.match(layout, /<span v-if="offAPlan\(s\)"[^>]*><AppIcon name="lock"/, 'the list of websites marks a website a plan does not work on')
  assert.match(layout, /const noScan = computed\(\(\) => planCover\.whyNot\('scan'\) !== null\)/)
  assert.match(layout, /const noContent = computed\(\(\) => planCover\.whyNot\('content'\) !== null\)/)
  const home = read('app/components/dash/SeoHome.vue')
  assert.match(home, /const noScan = computed\(\(\) => planCover\.whyNot\('scan'\) !== null\)/)
  assert.match(home, /const noContent = computed\(\(\) => planCover\.whyNot\('content'\) !== null\)/)
  assert.match(home, /<DashModuleLocked v-for="m in shut" :key="m" class="mt-6" :module="m" :reason="planCover\.shut\(m\) \?\? undefined" small \/>/, 'Home says why a plan\'s parts are missing')
  // Where a scan is started outside the tab's own page.
  assert.match(read('app/components/dash/PageHeader.vue'), /account\.value\?\.modules\.scan !== null && !planCover\.shut\('scan'\)/)
  const report = read('app/pages/app/report/[id].vue')
  assert.match(report, /const scanShut = computed\(\(\) => planCover\.shut\('scan', scan\.value\?\.domain\)\)/)
  assert.match(report, /<DashModuleLocked v-if="scanShut && [^>]* module="scan" small :reason="scanShut" :domain="scan\.domain" \/>/)
  assert.match(report, /<button v-else-if="!scanShut" type="button"[^>]*@click="startScan\('main'\)"/)
})

await test('Plan & billing: the websites of each plan, for whoever may change the plan, once there is more than one website', () => {
  const page = read('app/pages/app/billing.vue')
  assert.match(page, /const showCover = computed\(\(\) => inModules\.value && hasPlan\.value && can\('billing\.plan'\) && auth\.sites\.value\.length > 1 && coverPlans\.value\.length > 0\)/)
  assert.match(page, /<DashCard v-if="SEO_FEATURES_LIVE && showCover" id="plan-websites"/)
  assert.match(page, /const coverPlans = computed\(\(\) => COVER_PLANS\.filter\(p => !!account\.value\?\.modules\[p\]\)\)/, 'one list for each plan the account holds')
  assert.match(page, /tx\('\{used\} of \{limit\} websites', coverRoom\(p\)\)/)
  assert.match(page, /<input :key="coverDrawn" type="checkbox"[^>]*:checked="!!s\.cover\?\.\[p\]" :disabled="!!busy \|\| coverFixed\(s, p\)"/)
  assert.match(page, /const coverFixed = \(s: Site, p: CoverPlan\) => \(s\.cover\?\.\[p\] \? coverClosed\(p\) : coverFull\(p\)\)/, 'ticking needs room; unticking is open once a month')
  assert.match(page, /tx\('You already took a website off \{plan\} this month\. You can take another one off from \{date\}\.'/, 'it says from which day')
  assert.match(page, /await auth\.setSiteCover\(s\.id, p, covered\)/)
  // A refusal is red, the answer that it worked is green.
  assert.match(page, /:role="coverNote\.ok \? 'status' : 'alert'"[^>]*:class="coverNote\.ok \? 'bg-emerald-50 font-medium text-emerald-800' : 'bg-rose-50 font-semibold text-rose-700'"/)
  assert.match(read('app/composables/useAuth.ts'), /\$fetch<Me>\(`\/api\/sites\/\$\{id\}\/cover`, \{ method: 'PUT', body: \{ plan, covered \} \}\)/)
})

await test('adding a website a plan has no room for: told at once, as a heads-up, with the way to Plan & billing', () => {
  const auth = read('app/composables/useAuth.ts')
  assert.match(auth, /if \(site\.notCovered\.length\) useNotCoveredNotice\(\)\.value = \{ domain: site\.domain, plans: site\.notCovered \}/)
  assert.match(auth, /const withCover = \(site: Site, before: Site\): Site => \(\{ \.\.\.site, cover: site\.cover \?\? before\.cover \}\)/, 'another change to a website keeps what is known of its plans')
  const layout = read('app/layouts/app.vue')
  const notice = layout.slice(layout.indexOf('<div v-if="notCoveredNotice && !locked"'), layout.indexOf('<div v-if="showScanNotice"'))
  assert.ok(notice.length > 0)
  assert.match(notice, /role="status"[^>]*bg-amber-50[^>]*text-amber-900/, 'amber: the website is added, nothing failed')
  assert.doesNotMatch(notice, /rose-|role="alert"/)
  assert.match(notice, /<p v-for="p in notCoveredNotice\.plans" :key="p"[^>]*>\{\{ tx\('\{plan\} does not work on it yet, because that plan has no room for another website\.', \{ plan: MODULES\[p\]\.name \}\) \}\}/, 'each plan by its name')
  assert.match(notice, /\[Choose the websites each plan works on\]\(\/app\/billing#plan-websites\) in Plan & billing, or move that plan up a size\./)
})

await test('the team page: a tick box for each person and each plan held, the seats of each plan, the owner always ticked', () => {
  const panel = read('app/components/settings/TeamPanel.vue')
  assert.match(panel, /<div v-if="plans\.length"[^>]*data-plan-seats>/, 'only on an account sold in separate plans')
  assert.match(panel, /tx\('\{used\} of \{limit\} seats', \{ used: p\.used, limit: p\.limit \}\)/)
  assert.match(panel, /<input :key="seatDrawn" type="checkbox"[^>]*:checked="m\.seats\[p\.module\]" :disabled="m\.role === 'owner' \|\| !!busy \|\| cannotTick\(m, p\)"/)
  assert.match(panel, /body: \{ use: \{ \[module\]: use \} \}/)
  // Invited without a plan that is full: a heads-up (amber), by the plan's name.
  assert.match(panel, /if \(res\.noSeat\.length\) noSeat\.value = \{ email: res\.member\.email, plans: res\.noSeat \}/)
  assert.match(panel, /<div v-if="noSeat" role="status" class="[^"]*bg-amber-50[^"]*text-amber-900"/)
  const team = read('server/services/team.service.ts')
  assert.match(team, /const members = \(data as MemberRow\[\]\)\.map\(r => toMember\(r, seatsOf\(cover, r\.id\)\)\)/)
  assert.match(team, /\(cover\.account\.modules \? memberSeats\(cover\.account, cover\.members, cover\.unlimited\)\.get\(id\) : null\) \?\? EVERY_SEAT/)
})

await test('the customer reads "plan", never "module", and every new sentence is in the nine languages', () => {
  // The sentences this work added for the customer (the list the translations were written from).
  const english = [
    '{module} works on {limit} website in your plan, and another website is chosen for it. Nothing new is scanned, written or posted for {domain} until it is chosen. What you already have is kept.',
    '{module} works on {limit} websites in your plan, and other websites are chosen for it. Nothing new is scanned, written or posted for {domain} until it is chosen. What you already have is kept.',
    'Choose websites',
    'Ask the account owner to choose this website for {module}, or to move up a size.',
    'Your account has {module}, and you are not one of the people who use it.',
    '{module} does not work on {domain} in your plan. Choose the websites it works on in Plan & billing, or move up a size.',
    'You do not have a seat for {module}. Ask the account owner to give you a seat.',
    'You already took a website off {plan} this month. You can take another one off from {date}.',
    '{plan} works on {limit} websites in your plan, and all of them are chosen. Untick another website first, or move up a size.',
    '{plan} works on {limit} website in your plan, and it is chosen. Untick that website first, or move up a size.',
    '{plan} has {limit} seats in your plan, and all of them are taken. Untick another person first, or move up a size.',
    '{plan} has {limit} seat in your plan, and the account owner has it. Move up a size to give more people a seat.',
    'Websites of each plan',
    'Each plan works on as many websites as its own size. Tick the websites each plan works on.',
    '{used} of {limit} website',
    '{used} of {limit} websites',
    '{plan} has no room for another website. To put another one on it, untick a website first or move up a size.',
    '{social} works on the same websites as {content}.',
    'You can put a website on a plan any time the plan has room.',
    'You can take a website off each plan once a month.',
    'A website a plan does not work on keeps everything it already has: nothing new is scanned, written or posted for it.',
    'Take {domain} off {plan}? You can take one website off each plan in a month, so the next one can come off from {date}.',
    '{plan} now works on {domain}.',
    '{plan} no longer works on {domain}.',
    '{domain} is added.',
    '{plan} does not work on it yet, because that plan has no room for another website.',
    '[Choose the websites each plan works on](/app/billing#plan-websites) in Plan & billing, or move that plan up a size.',
    'Ask the account owner to choose the websites each plan works on, or to move that plan up a size.',
    'One of your plans does not work on this website. Choose the websites of each plan in Plan & billing.',
    'Seats in each plan',
    'Each plan has its own seats. Tick the plans a person uses in the list below. You always have a seat in every plan, and you can change the others any time.',
    '{used} of {limit} seat',
    '{used} of {limit} seats',
    '{email} is invited without {plan}: every seat of that plan is taken. Untick another person for it, or move that plan up a size, then tick it for {email}.',
    'Plans this person uses',
    'The account owner always has a seat in every plan.',
    'This person is turned off. Turn them on first, then give them a seat.',
    'Every seat of {plan} is taken. Untick another person first, or move up a size.',
    '{email} can now use {plan}.',
    '{email} no longer uses {plan}. That seat is free.',
  ]
  assert.equal(english.length, 40)
  for (const sentence of english) {
    assert.doesNotMatch(sentence.replace(/\{\w+\}/g, ''), /\bmodules?\b/i, sentence)
    assert.doesNotMatch(sentence, /!/, sentence)
  }
  for (const language of ['zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl']) {
    const phrases = JSON.parse(read(`i18n/phrases/${language}.json`))
    for (const sentence of english) {
      const translated = phrases[sentence]
      assert.ok(typeof translated === 'string' && translated.length > 0, `${language}: ${sentence}`)
      assert.deepEqual([...translated.matchAll(/\{\w+\}/g)].map(m => m[0]).sort(), [...sentence.matchAll(/\{\w+\}/g)].map(m => m[0]).sort(), `${language}: the same values in "${sentence}"`)
    }
  }
})

console.log('\nAll module cover checks passed.')
