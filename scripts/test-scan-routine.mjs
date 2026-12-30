// Checks the scan routine: the quick refreshes Autopilot starts for a website by itself, as often as the customer
// chose (shared/utils/scanRoutine.ts, server/services/scanRoutine.service.ts, setSiteRoutine in sites.service.ts and
// the hourly task autopilot:run).
//
// Nothing real is touched and nothing is spent: the database is a stand-in kept in memory, and a scan that is
// "started" is only written down. No website is opened, no AI and no keyword provider is called.
//   npm run test:scan-routine
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'scan-routine-'))

// ---------- Loading the code ----------
// What starts a real scan, reads a website's setup, or writes articles is swapped for a stand-in. The count of the
// quick refreshes (scan/quota.ts) and the reading of a plan (standing.ts, entitlements.ts) are the real code.
const STAND_INS = {
  'scan/run': 'export const runScan = (...args) => globalThis.__routine.scan(...args)',
  'contentSetup.service': 'export const loadSetup = async (db, siteId) => globalThis.__routine.setup(siteId)',
  'credits.service': `
    export const creditBalances = async () => ({ ...globalThis.__routine.credits })
    export const releaseStuckScans = async () => globalThis.__routine.released`,
  'autopilot.service': 'export const runAutopilot = () => globalThis.__routine.articles()'
}
const standIns = names => ({
  name: 'stand-ins',
  setup(b) {
    b.onResolve({ filter: /.*/ }, (args) => {
      const name = names.find(n => args.path.endsWith(`/${n}`))
      return name ? { path: name, namespace: 'stand-in' } : undefined
    })
    b.onLoad({ filter: /.*/, namespace: 'stand-in' }, args => ({ contents: STAND_INS[args.path], loader: 'js' }))
  }
})
const load = async (contents, name, swap = []) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [standIns(swap)] })
  return import(pathToFileURL(out).href)
}
const test = async (name, run) => { await run(); console.log(`✓ ${name}`) }
/** Runs something that is expected to write a warning to the server's log, without showing it here. */
const quietly = async (work) => {
  const { warn, error, info } = console
  console.warn = console.error = console.info = () => {}
  try { return await work() } finally { Object.assign(console, { warn, error, info }) }
}

const HOUR = 3600_000
const DAY = 24 * HOUR
const T = Date.now()
const at = ms => new Date(T - ms).toISOString()

// =====================================================================================================================
// The rules, without a database
// =====================================================================================================================
const rules = await load("export * from './shared/utils/scanRoutine.ts'\nexport { MODULE_PLANS_RELEASED } from './shared/utils/modules.ts'\nexport * from './shared/utils/plans.ts'", 'rules')
const { SCAN_ROUTINE_IDS, SCAN_ROUTINES, SCAN_ROUTINE_CHOICES, cleanScanRoutine, isScanRoutine, scanRoutineDue, scanRoutineReleased, MODULE_PLANS_RELEASED, SCAN_QUOTAS, FAILED_SCAN_COUNTS_AT } = rules

await test('the routines: off, twice a month (15 days), every 10 days, weekly (7 days)', () => {
  // The same four, spelled the same, as the database accepts (the check on sites.scan_routine).
  assert.deepEqual([...SCAN_ROUTINE_IDS], ['off', 'twice_monthly', 'every_10_days', 'weekly'])
  assert.deepEqual(SCAN_ROUTINE_IDS.map(id => SCAN_ROUTINES[id].days), [null, 15, 10, 7])
  assert.deepEqual(SCAN_ROUTINE_CHOICES.map(c => [c.id, c.label]), [['off', 'Off'], ['twice_monthly', 'Twice a month'], ['every_10_days', 'Every 10 days'], ['weekly', 'Weekly']])
  const migration = readFileSync(join(root, 'supabase/migrations/20270209000100_modules.sql'), 'utf8')
  for (const id of SCAN_ROUTINE_IDS) assert.ok(migration.includes(`'${id}'`), `the database knows "${id}"`)
  assert.equal(isScanRoutine('weekly'), true)
  assert.equal(isScanRoutine('daily'), false)
  assert.deepEqual([cleanScanRoutine('every_10_days'), cleanScanRoutine('daily'), cleanScanRoutine(null), cleanScanRoutine(undefined)], ['every_10_days', 'off', 'off', 'off'])
})

await test('when a routine is due: one interval after its last run, never while off', () => {
  for (const [id, days] of [['twice_monthly', 15], ['every_10_days', 10], ['weekly', 7]]) {
    assert.equal(scanRoutineDue(id, at(days * DAY - HOUR), T), false, `${id}: an hour early`)
    assert.equal(scanRoutineDue(id, at(days * DAY), T), true, `${id}: on the hour`)
    assert.equal(scanRoutineDue(id, at(days * DAY + 3 * DAY), T), true, `${id}: late, it stays due`)
    // Switching a routine on writes that moment as its last run: the first run is one interval later.
    assert.equal(scanRoutineDue(id, at(0), T), false, `${id}: just switched on`)
  }
  assert.equal(scanRoutineDue('off', at(400 * DAY), T), false)
  assert.equal(scanRoutineDue('off', null, T), false)
  assert.equal(scanRoutineDue('something else', at(400 * DAY), T), false, 'a routine this code does not know is off')
  // A routine with no time of a last run has never run.
  assert.equal(scanRoutineDue('weekly', null, T), true)
  assert.equal(scanRoutineDue('weekly', undefined, T), true)
})

await test('the routine waits a day after the free monthly check-up', () => {
  assert.equal(scanRoutineDue('weekly', at(8 * DAY), T, at(HOUR)), false, 'the check-up started an hour ago')
  assert.equal(scanRoutineDue('weekly', at(8 * DAY), T, at(DAY - 60_000)), false)
  assert.equal(scanRoutineDue('weekly', at(8 * DAY), T, at(DAY)), true, 'a day later it runs')
  assert.equal(scanRoutineDue('weekly', at(8 * DAY), T, null), true, 'a website that never had a check-up')
  assert.equal(scanRoutineDue('weekly', at(2 * DAY), T, at(20 * DAY)), false, 'an old check-up does not make it due')
})

await test('the release switch: open with the module plans, and before that everywhere but the live website', () => {
  assert.equal(scanRoutineReleased(true, false), false, 'the live website, not released')
  assert.equal(scanRoutineReleased(false, false), true, 'a developer\'s computer or a preview')
  assert.equal(scanRoutineReleased(true, true), true)
  assert.equal(scanRoutineReleased(false, true), true)
  assert.equal(scanRoutineReleased(true), MODULE_PLANS_RELEASED, 'it follows MODULE_PLANS_RELEASED by itself')
})

// =====================================================================================================================
// The hourly run, with a stand-in for the database
// =====================================================================================================================

// ---------- The stand-in ----------
let world
const asTime = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).getTime() : v)
/** What the database fills in on a new row. */
const DEFAULTS = { scans: { status: 'queued', cost_usd: 0, given_back_at: null, report: null } }
const query = (table) => {
  if (!world.tables[table]) throw new Error(`unexpected table ${table}`)
  world.asked.push(table)
  const filters = []
  /** The columns the question names: what an "only if nobody was first" update holds the row to. */
  const named = []
  let action = 'select'
  let patch = null
  let fresh = null
  let sort = null
  let first = null
  let slice = null
  const rows = () => {
    if (world.broken[table] === true || world.broken[table] === action) return { data: null, error: { message: 'database is away' } }
    if (action === 'insert') {
      const made = fresh.map(r => ({ id: `${table}-${++world.seq}`, created_at: new Date().toISOString(), ...DEFAULTS[table], ...r }))
      world.tables[table].push(...made)
      world.writes.push({ table, action, rows: made })
      world.afterInsert?.(table, made)
      return { data: made.map(r => ({ ...r })), error: null }
    }
    const hit = world.tables[table].filter(r => filters.every(f => f(r)))
    if (action === 'update') {
      // Another server changed the row first: an update that names the old time of the last run finds nothing.
      if (world.beaten && table === 'sites' && named.includes('scan_routine_at')) return { data: [], error: null }
      for (const r of hit) Object.assign(r, patch)
      world.writes.push({ table, action, patch, named: [...named], rows: hit.length })
      return { data: hit.map(r => ({ ...r })), error: null }
    }
    if (action === 'delete') {
      world.tables[table] = world.tables[table].filter(r => !hit.includes(r))
      world.writes.push({ table, action, rows: hit.length })
      return { data: hit.map(r => ({ ...r })), error: null }
    }
    let found = hit.map(r => ({ ...r }))
    if (sort) found.sort((a, b) => (asTime(a[sort.column]) < asTime(b[sort.column]) ? -1 : asTime(a[sort.column]) > asTime(b[sort.column]) ? 1 : 0) * (sort.up ? 1 : -1))
    if (slice) found = found.slice(slice[0], slice[1] + 1)
    if (first != null) found = found.slice(0, first)
    return { data: found, error: null }
  }
  const where = (column, ok) => { named.push(column); filters.push(r => ok(asTime(r[column]))); return q }
  const q = {
    select: () => q,
    insert: (r) => { action = 'insert'; fresh = [r].flat(); return q },
    update: (p) => { action = 'update'; patch = p; return q },
    delete: () => { action = 'delete'; return q },
    eq: (c, v) => where(c, x => x === asTime(v)),
    neq: (c, v) => where(c, x => x !== asTime(v)),
    gte: (c, v) => where(c, x => x != null && x >= asTime(v)),
    in: (c, list) => where(c, x => list.includes(x)),
    is: (c, v) => { assert.equal(v, null); return where(c, x => x == null) },
    not: (c, op, v) => { assert.deepEqual([op, v], ['is', null]); return where(c, x => x != null) },
    // The only shape asked for here: a failed scan is counted only when it already spent real money (scan/quota.ts).
    or: (rule) => {
      assert.equal(rule, `or(status.neq.failed,cost_usd.gte.${FAILED_SCAN_COUNTS_AT})`)
      filters.push(r => r.status !== 'failed' || r.cost_usd >= FAILED_SCAN_COUNTS_AT)
      return q
    },
    order: (column, o) => { sort = { column, up: o?.ascending !== false }; return q },
    limit: (n) => { first = n; return q },
    range: (a, b) => { slice = [a, b]; return q },
    maybeSingle: async () => { const r = rows(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } },
    single: async () => { const r = rows(); return r.error ? r : r.data.length === 1 ? { data: r.data[0], error: null } : { data: null, error: { message: 'not one row' } } },
    then: (ok, fail) => Promise.resolve(rows()).then(ok, fail)
  }
  return q
}
const db = { from: query }

// ---------- What the server hands every file (its auto-imports) ----------
for (const name of ['hasFullAccess', 'SCAN_QUOTAS', 'TRIAL_QUOTA', 'FAILED_SCAN_COUNTS_AT', 'QUOTA_WINDOW_DAYS', 'noCredits', 'canUseCredits', 'PLANS']) globalThis[name] = rules[name]
const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole))
Object.assign(globalThis, {
  UNLIMITED: 9999,
  WRITTEN_ARTICLE_STATUSES: ['ready', 'published'],
  useAdminSupabase: () => db,
  isUnlimitedAccount: async id => world.unlimited.has(id),
  dbError: (error, what) => { throw Object.assign(new Error(`${what}: ${error.message}`), { statusCode: 500 }) },
  createError: ({ statusCode, message, data }) => Object.assign(new Error(message), { statusCode, data }),
  sayError: (statusCode, english, values) => Object.assign(new Error(fill(english, values)), { statusCode, data: { say: { english, values } } }),
  defineTask: task => task
})

const SWAPS = ['scan/run', 'contentSetup.service', 'credits.service']
const service = await load("export * from './server/services/scanRoutine.service.ts'\nexport { scanRoutineOpen } from './server/utils/routineOpen.ts'", 'service', SWAPS)
const { startRoutineScans, startScanRoutines, requireScanRoutine, scanRoutineOpen, MAX_ROUTINE_SCANS_PER_RUN } = service

// ---------- The world a test runs in ----------
const LATER = new Date(T + 20 * DAY).toISOString()
/** An account that has paid for one of the plans sold before the modules (Growth: 12 quick refreshes, 3 websites). */
const plan = (id, more = {}) => ({ user_id: id, plan: 'growth', status: 'active', current_period_end: LATER, grace_until: null, ...more })
/** An account sold in modules: the size of SEO & GEO Scan and of AI Content, null for one it does not hold. */
const modules = (id, scan, content, more = {}) => plan(id, { billing_model: 'modules', plan: content ?? scan, scan_size: scan, content_size: content, social_held: false, ...more })
/** A website with Autopilot on and a weekly routine that last ran a little over a week ago: due. */
const site = (id, accountId, more = {}) => ({
  id, user_id: accountId, domain: `${id}.example`, created_at: at(300 * DAY), autopilot: true, auto_publish: false, guide_platform: null,
  autopilot_checked_at: at(12 * DAY), scan_routine: 'weekly', scan_routine_at: at(7 * DAY + HOUR), scan_covered: true, content_covered: true, ...more
})
const scan = (siteRow, more = {}) => ({
  id: `old-${++world.seq}`, user_id: siteRow.user_id, site_id: siteRow.id, domain: siteRow.domain, level: 'full', status: 'done', paid_with: 'plan',
  cost_usd: 1, given_back_at: null, report: {}, created_at: at(40 * DAY), ...more
})
/** A quick refresh the customer started by hand, `hours` ago. */
const refresh = (siteRow, hours, more = {}) => scan(siteRow, { level: 'lite', cost_usd: 0.1, created_at: at(hours * HOUR), ...more })
/**
 * A fresh world. Every website in it has been scanned once, long ago (a routine never starts the first scan), and
 * its country is known, unless the test says otherwise afterwards.
 */
function newWorld({ subs = [], sites = [] } = {}) {
  world = {
    // Copies: what a run changes in one world is not carried into the next.
    tables: { subscriptions: subs.map(s => ({ ...s })), sites: sites.map(s => ({ ...s })), scans: [], articles: [] }, seq: 0, asked: [], writes: [], scanned: [], broken: {}, beaten: false, afterInsert: null,
    unlimited: new Set(), credits: { article: 0, scan: 0 }, released: 0, noCountry: new Set(),
    setup: async siteId => ({ business: world.noCountry.has(siteId) ? null : { country: 'HK' } }),
    scan: async (...args) => { world.scanned.push(args) },
    articles: async () => ({ planned: 0, written: 0, published: 0 })
  }
  globalThis.__routine = world
  for (const s of sites) world.tables.scans.push(scan(s))
  world.seq = 0
  return world
}
/** One run, the way the hourly task does it. Answers with the websites whose quick refresh was started. */
async function run({ dryRun = false, now = T } = {}) {
  const state = { dryRun, now, started: [] }
  const jobs = await startRoutineScans(db, state)
  await Promise.all(jobs)
  assert.equal(jobs.length, state.started.length, 'one running job for every website named')
  return state.started
}
const started = () => world.tables.scans.filter(s => !String(s.id).startsWith('old-'))
const siteRow = id => world.tables.sites.find(s => s.id === id)
/** Nothing was saved and no scan was started. */
const untouched = (why) => { assert.deepEqual(world.writes, [], why); assert.deepEqual(world.scanned, [], why) }

// The routine is open everywhere but on the live website until the module plans are released. The tests below run
// as a server that is not the live website, and the live one is looked at on its own further down.
delete process.env.VERCEL_ENV

await test('a website that is due gets a quick refresh: the customer\'s own, counted in the plan', async () => {
  const shop = site('shop', 'acc')
  newWorld({ subs: [plan('acc')], sites: [shop] })
  assert.deepEqual(await run(), ['shop.example'])
  const [made] = started()
  assert.equal(started().length, 1)
  assert.deepEqual([made.user_id, made.site_id, made.domain, made.level, made.paid_with], ['acc', 'shop', 'shop.example', 'lite', 'plan'])
  assert.equal('requested_by' in made, false, 'nobody pressed a button')
  assert.deepEqual(world.scanned, [[made.id, 'shop.example', 'lite', undefined, 'autopilot']], 'the scan runs as a quick refresh, marked as Autopilot\'s')
  assert.equal(siteRow('shop').scan_routine_at, new Date(T).toISOString(), 'the time of the last run is now')
  // An hour later it is not due any more, and a week later it is again.
  world.writes = []
  world.scanned = []
  assert.deepEqual(await run({ now: T + HOUR }), [])
  untouched('an hour later: nothing')
  assert.deepEqual(await run({ now: T + 7 * DAY }), ['shop.example'])
})

await test('who gets it: Autopilot on, a routine chosen, and an account that has paid', async () => {
  const cases = [
    ['a paid plan', plan('acc'), {}, true],
    ['a paid plan in its days of grace', plan('acc', { status: 'past_due', current_period_end: at(DAY), grace_until: LATER }), {}, true],
    ['a free trial', plan('acc', { status: 'trialing' }), {}, false],
    ['a plan that ended', plan('acc', { status: 'canceled', current_period_end: at(3 * DAY) }), {}, false],
    ['a payment that failed long ago', plan('acc', { status: 'past_due', current_period_end: at(20 * DAY), grace_until: at(10 * DAY) }), {}, false],
    ['no plan at all', null, {}, false],
    ['Autopilot off', plan('acc'), { autopilot: false }, false],
    ['the routine off', plan('acc'), { scan_routine: 'off' }, false],
    ['not due yet', plan('acc'), { scan_routine_at: at(6 * DAY) }, false],
    ['twice a month, 14 days ago', plan('acc'), { scan_routine: 'twice_monthly', scan_routine_at: at(14 * DAY) }, false],
    ['twice a month, 15 days ago', plan('acc'), { scan_routine: 'twice_monthly', scan_routine_at: at(15 * DAY) }, true],
    ['every 10 days, 10 days ago', plan('acc'), { scan_routine: 'every_10_days', scan_routine_at: at(10 * DAY) }, true],
    ['the check-up started this morning', plan('acc'), { autopilot_checked_at: at(5 * HOUR) }, false]
  ]
  for (const [name, sub, more, yes] of cases) {
    newWorld({ subs: sub ? [sub] : [], sites: [site('shop', 'acc', more)] })
    assert.deepEqual(await run(), yes ? ['shop.example'] : [], name)
    if (!yes) untouched(name)
  }
})

await test('an account sold in modules: only with SEO & GEO Scan, and only a website it works on', async () => {
  // Explore works on one website: the oldest. AI Content alone has no routine at all.
  const two = () => [site('first', 'acc', { created_at: at(300 * DAY) }), site('second', 'acc', { created_at: at(200 * DAY) })]
  newWorld({ subs: [modules('acc', 'starter', 'growth')], sites: two() })
  assert.deepEqual(await run(), ['first.example'], 'SEO & GEO Scan (Explore) works on the oldest website only')
  assert.equal(siteRow('second').scan_routine_at, at(7 * DAY + HOUR), 'the other one is left as it was')

  newWorld({ subs: [modules('acc', 'growth', null)], sites: two() })
  assert.deepEqual((await run()).sort(), ['first.example', 'second.example'], 'Growth works on both')

  // The marks on the websites say which ones the module works on.
  const marked = two()
  marked[0].scan_covered = false
  newWorld({ subs: [modules('acc', 'starter', 'growth')], sites: marked })
  assert.deepEqual(await run(), ['second.example'])

  newWorld({ subs: [modules('acc', null, 'agency')], sites: two() })
  assert.deepEqual(await run(), [], 'AI Content alone')
  untouched('AI Content alone')

  // A plan sold before the modules holds every module on every website, whatever the marks say.
  const old = two()
  old[0].scan_covered = false
  newWorld({ subs: [plan('acc')], sites: old })
  assert.deepEqual((await run()).sort(), ['first.example', 'second.example'])
})

await test('never the first scan, never beside a scan that is running, never without the country', async () => {
  const shop = site('shop', 'acc')
  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.tables.scans = []
  assert.deepEqual(await run(), [], 'never scanned')
  untouched('never scanned')

  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.tables.scans = [scan(shop, { status: 'failed', cost_usd: 0 })]
  assert.deepEqual(await run(), [], 'only a scan that failed')

  for (const status of ['queued', 'running']) {
    newWorld({ subs: [plan('acc')], sites: [shop] })
    world.tables.scans.push(scan(shop, { status, created_at: at(10 * 60_000) }))
    assert.deepEqual(await run(), [], `a scan that is ${status}`)
    untouched(`a scan that is ${status}`)
    assert.equal(siteRow('shop').scan_routine_at, shop.scan_routine_at, 'it stays due')
  }
  // A scan that has been "running" for hours was cut off: it does not hold the routine up for ever.
  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.tables.scans.push(scan(shop, { status: 'running', created_at: at(3 * HOUR) }))
  assert.deepEqual(await run(), ['shop.example'])
  // Another account's scan of the same address is not this website's.
  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.tables.scans.push(scan({ ...shop, user_id: 'someone-else' }, { status: 'running', created_at: at(60_000) }))
  assert.deepEqual(await run(), ['shop.example'])

  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.noCountry.add('shop')
  assert.deepEqual(await run(), [], 'the country is not known')
  untouched('the country is not known')
  // What cannot be read is not started unchecked, and the other websites still get their turn.
  newWorld({ subs: [plan('acc')], sites: [shop, site('other', 'acc')] })
  world.setup = async (siteId) => { if (siteId === 'shop') throw new Error('database is away'); return { business: { country: 'HK' } } }
  assert.deepEqual(await quietly(run), ['other.example'])
})

await test('the allowance: counted like a quick refresh started by hand, and nothing once it is used up', async () => {
  // Explore has 4 quick refreshes in a rolling 30 days.
  assert.equal(SCAN_QUOTAS.starter.lite, 4)
  const shop = site('shop', 'acc')
  const used = (count, more) => Array.from({ length: count }, (_, i) => refresh(shop, 24 * (i + 1), more))

  newWorld({ subs: [plan('acc', { plan: 'starter' })], sites: [shop] })
  world.tables.scans.push(...used(3))
  assert.deepEqual(await run(), ['shop.example'], '3 of 4 used: the last one goes to the routine')
  world.writes = []
  world.scanned = []
  // It is counted: a week later all four are used (the routine's own included), so nothing is started.
  assert.deepEqual(await run({ now: T + 7 * DAY }), [], 'the routine\'s own scan was counted')
  untouched('used up')

  newWorld({ subs: [plan('acc', { plan: 'starter' })], sites: [shop] })
  world.tables.scans.push(...used(4))
  world.credits = { article: 0, scan: 5 }
  assert.deepEqual(await run(), [], 'all 4 used')
  untouched('used up: nothing is saved, and no extra credit is spent')
  assert.equal(siteRow('shop').scan_routine_at, shop.scan_routine_at, 'the website stays due: the next run looks again')

  // What does not use up the customer's quick refreshes does not hold the routine back either.
  newWorld({ subs: [plan('acc', { plan: 'starter' })], sites: [shop] })
  world.tables.scans.push(
    ...used(3),
    refresh(shop, 31 * 24), // older than 30 days
    refresh(shop, 50, { paid_with: 'internal' }), // the free monthly check-up
    refresh(shop, 60, { paid_with: 'credit' }), // paid with an extra credit
    refresh(shop, 70, { status: 'failed', cost_usd: 0 }), // failed before it cost anything
    refresh(shop, 80, { given_back_at: at(HOUR) }), // given back after a fault of ours
    scan(shop, { created_at: at(2 * DAY) }), // a full scan has its own count
    refresh({ ...shop, user_id: 'someone-else' }, 5)
  )
  assert.deepEqual(await run(), ['shop.example'])

  // Two websites that are due, one quick refresh left: one is started, the other stays due.
  newWorld({ subs: [plan('acc', { plan: 'growth' })], sites: [shop, site('later', 'acc', { scan_routine_at: at(7 * DAY) })] })
  world.tables.scans.push(...used(SCAN_QUOTAS.growth.lite - 1))
  assert.deepEqual(await run(), ['shop.example'], 'the one that has waited longest')
  assert.equal(siteRow('later').scan_routine_at, at(7 * DAY))

  // An account sold in modules is held to the size of SEO & GEO Scan, not to its largest size.
  newWorld({ subs: [modules('acc', 'starter', 'agency')], sites: [shop] })
  world.tables.scans.push(...used(4))
  assert.deepEqual(await run(), [])
  for (const row of started()) assert.equal(row.paid_with, 'plan')
})

await test('a testing account with no limits is held to its plan\'s own number', async () => {
  const shop = site('shop', 'acc')
  newWorld({ subs: [plan('acc', { plan: 'starter' })], sites: [shop] })
  world.unlimited.add('acc')
  world.tables.scans.push(...Array.from({ length: 4 }, (_, i) => refresh(shop, 24 * (i + 1))))
  assert.deepEqual(await run(), [], 'by hand it could go on, the routine stops at 4')
  untouched('held to the plan\'s number')
  world.tables.scans.pop()
  assert.deepEqual(await run(), ['shop.example'])
})

await test('the last quick refresh is taken in the same moment by someone else: the routine\'s scan is taken away again', async () => {
  const shop = site('shop', 'acc')
  newWorld({ subs: [plan('acc', { plan: 'starter' })], sites: [shop] })
  world.tables.scans.push(...Array.from({ length: 3 }, (_, i) => refresh(shop, 24 * (i + 1))))
  // The person presses "quick refresh" between the count and the start.
  world.afterInsert = (table, made) => { if (table === 'scans' && made[0].paid_with === 'plan' && !made[0].byHand) world.tables.scans.push(refresh(shop, 0, { byHand: true })) }
  assert.deepEqual(await run(), [])
  assert.deepEqual(world.scanned, [], 'no scan ran')
  assert.deepEqual(started(), [], 'the scan the routine saved is gone')
  assert.equal(world.tables.scans.filter(s => s.byHand).length, 1, 'the person\'s own is untouched')
  assert.equal(siteRow('shop').scan_routine_at, shop.scan_routine_at, 'and the website is due again')
})

await test('the claim: only the run that changes the website\'s row starts the scan', async () => {
  const shop = site('shop', 'acc')
  newWorld({ subs: [plan('acc')], sites: [shop] })
  await run()
  const claim = world.writes[0]
  assert.equal(claim.table, 'sites')
  assert.deepEqual(claim.patch, { scan_routine_at: new Date(T).toISOString() })
  // The row must still hold what was read: the old time, Autopilot on, and the same routine.
  assert.deepEqual([...claim.named].sort(), ['autopilot', 'id', 'scan_routine', 'scan_routine_at'])
  assert.equal(world.writes[1].table, 'scans', 'the scan is saved after the claim, never before')

  // Another server was first.
  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.beaten = true
  assert.deepEqual(await run(), [])
  untouched('beaten to it: no scan')

  // The customer switched the routine off, or Autopilot, between the reading and the claim.
  for (const change of [{ scan_routine: 'off' }, { autopilot: false }, { scan_routine: 'every_10_days' }]) {
    newWorld({ subs: [plan('acc')], sites: [shop] })
    world.setup = async () => { Object.assign(siteRow('shop'), change); return { business: { country: 'HK' } } }
    assert.deepEqual(await run(), [], JSON.stringify(change))
    assert.deepEqual(started(), [])
  }

  // A routine that never ran (no time) is claimed the same way.
  newWorld({ subs: [plan('acc')], sites: [site('shop', 'acc', { scan_routine_at: null })] })
  assert.deepEqual(await run(), ['shop.example'])
  assert.equal(siteRow('shop').scan_routine_at, new Date(T).toISOString())

  // The scan cannot be saved: the claim is given back, so the next run tries again.
  newWorld({ subs: [plan('acc')], sites: [shop] })
  world.broken.scans = 'insert'
  assert.deepEqual(await quietly(run), [])
  assert.equal(siteRow('shop').scan_routine_at, shop.scan_routine_at)
  assert.deepEqual(world.scanned, [])
})

await test('no more than a few scans in one run, the longest-waiting first', async () => {
  assert.equal(MAX_ROUTINE_SCANS_PER_RUN, 5)
  const sites = Array.from({ length: 8 }, (_, i) => site(`s${i}`, `acc${i}`, { scan_routine_at: at((8 + i) * DAY) }))
  newWorld({ subs: sites.map(s => plan(s.user_id)), sites })
  assert.deepEqual(await run(), ['s7.example', 's6.example', 's5.example', 's4.example', 's3.example'])
  assert.equal(started().length, 5)
  // The rest is still due, and the next run takes it.
  world.scanned = []
  assert.deepEqual(await run({ now: T + HOUR }), ['s2.example', 's1.example', 's0.example'])
})

await test('a scan that fails does not stop the run', async () => {
  newWorld({ subs: [plan('a'), plan('b')], sites: [site('one', 'a'), site('two', 'b', { scan_routine_at: at(7 * DAY) })] })
  world.scan = async (...args) => { world.scanned.push(args); if (args[1] === 'one.example') throw new Error('the website is down') }
  assert.deepEqual(await quietly(run), ['one.example', 'two.example'])
  assert.equal(world.scanned.length, 2)
})

await test('a trial run starts nothing and saves nothing: it only lists the websites', async () => {
  newWorld({ subs: [plan('a'), plan('b', { status: 'trialing' })], sites: [site('one', 'a'), site('two', 'a', { scan_routine_at: at(2 * DAY) }), site('three', 'b')] })
  assert.deepEqual(await run({ dryRun: true }), ['one.example'])
  untouched('a trial run')
  assert.deepEqual(started(), [])
  // Another moment can be tried.
  assert.deepEqual(await run({ dryRun: true, now: T + 6 * DAY }), ['one.example', 'two.example'])
  untouched('a trial run at another moment')
  const answer = await startScanRoutines({ dryRun: true })
  assert.deepEqual([answer.dryRun, answer.started], [true, ['one.example']])
  untouched('a trial run through the task\'s door')
})

await test('the routine never stops the hourly run: what goes wrong is only logged', async () => {
  newWorld({ subs: [plan('a')], sites: [site('one', 'a')] })
  world.broken.sites = true
  const error = console.error
  const said = []
  console.error = (...args) => said.push(args.join(' '))
  try {
    assert.deepEqual(await startScanRoutines(), { dryRun: false, started: [], jobs: [] })
  } finally {
    console.error = error
  }
  assert.match(said.join('\n'), /\[routine\]/)
  // The plans cannot be read: nobody is taken for a payer.
  newWorld({ subs: [plan('a')], sites: [site('one', 'a')] })
  world.broken.subscriptions = true
  assert.deepEqual((await quietly(() => startScanRoutines())).started, [])
  untouched('plans that cannot be read')
})

// =====================================================================================================================
// Choosing a routine
// =====================================================================================================================
const refusal = async (promise) => {
  try { await promise } catch (err) { return err }
  return null
}

await test('who may switch a routine on: an account that holds SEO & GEO Scan, for a website it works on', async () => {
  const sites = [site('first', 'acc', { created_at: at(300 * DAY) }), site('second', 'acc', { created_at: at(200 * DAY) })]
  // One of the plans sold before the modules: every website. A trial may choose too: it runs once the plan is paid.
  for (const sub of [plan('acc'), plan('acc', { status: 'trialing' })]) {
    newWorld({ subs: [sub], sites })
    assert.equal(await refusal(requireScanRoutine({}, 'acc', 'second')), null)
  }
  // AI Content alone: a plain sentence.
  newWorld({ subs: [modules('acc', null, 'growth')], sites })
  let err = await refusal(requireScanRoutine({}, 'acc', 'first'))
  assert.equal(err.statusCode, 403)
  // The same sentence every refusal for a module that is not held gives (server/utils/moduleRefusal.ts).
  assert.equal(err.message, 'SEO & GEO Scan is not part of your plan. Add it in Plan & billing.')
  assert.deepEqual(err.data.say.values, { module: 'SEO & GEO Scan' })
  // SEO & GEO Scan on one website: that one yes, the other one no, and the sentence names it.
  newWorld({ subs: [modules('acc', 'starter', 'growth')], sites })
  assert.equal(await refusal(requireScanRoutine({}, 'acc', 'first')), null)
  err = await refusal(requireScanRoutine({}, 'acc', 'second'))
  assert.equal(err.statusCode, 403)
  assert.equal(err.message, 'SEO & GEO Scan does not work on second.example in your plan, so it cannot have a scan routine.')
  assert.deepEqual(err.data.say.values, { domain: 'second.example' })
  // A testing account with no limits is covered on every website it marks.
  world.unlimited.add('acc')
  assert.equal(await refusal(requireScanRoutine({}, 'acc', 'second')), null)
  // Somebody else's website.
  newWorld({ subs: [modules('acc', 'agency', null)], sites })
  assert.equal((await refusal(requireScanRoutine({}, 'acc', 'not-mine'))).statusCode, 404)
  // A plan that cannot be read is not guessed at.
  newWorld({ subs: [plan('acc')], sites })
  world.broken.subscriptions = true
  assert.equal((await quietly(() => refusal(requireScanRoutine({}, 'acc', 'first')))).statusCode, 500)
})

const sitesService = await load("export * from './server/services/sites.service.ts'", 'sites', SWAPS)
await test('switching a routine on starts the count from now; changing it or switching it off leaves the time', async () => {
  const { setSiteRoutine, listSites } = sitesService
  globalThis.useServerSupabase = () => db
  const before = at(40 * DAY)
  newWorld({ subs: [plan('acc')], sites: [site('shop', 'acc', { scan_routine: 'off', scan_routine_at: before }), site('other', 'acc', { scan_routine: 'off', scan_routine_at: null })] })
  // Off → weekly: the time is set, so the first run comes a week later, not within the hour.
  let saved = await setSiteRoutine({}, 'acc', 'shop', 'weekly')
  assert.equal(saved.scanRoutine, 'weekly')
  const switchedOn = siteRow('shop').scan_routine_at
  assert.ok(Date.now() - new Date(switchedOn).getTime() < 5000, 'the moment it was switched on')
  assert.deepEqual(await run(), [], 'not due in the same hour')
  assert.deepEqual(await run({ now: new Date(switchedOn).getTime() + 7 * DAY }), ['shop.example'])
  // Weekly → every 10 days: the time of the last run stays.
  const ranAt = siteRow('shop').scan_routine_at
  saved = await setSiteRoutine({}, 'acc', 'shop', 'every_10_days')
  assert.deepEqual([saved.scanRoutine, siteRow('shop').scan_routine_at], ['every_10_days', ranAt])
  // → off: it stays too.
  saved = await setSiteRoutine({}, 'acc', 'shop', 'off')
  assert.deepEqual([saved.scanRoutine, siteRow('shop').scan_routine, siteRow('shop').scan_routine_at], ['off', 'off', ranAt])
  // Off → off changes nothing.
  await setSiteRoutine({}, 'acc', 'other', 'off')
  assert.equal(siteRow('other').scan_routine_at, null)
  // Only the account's own website.
  assert.equal((await refusal(setSiteRoutine({}, 'someone-else', 'shop', 'weekly'))).statusCode, 404)
  assert.equal(siteRow('shop').scan_routine, 'off')
  // The page reads the routine with the website, and a value it does not know as off.
  siteRow('other').scan_routine = 'hourly'
  siteRow('shop').scan_routine = 'twice_monthly'
  assert.deepEqual((await listSites({}, 'acc')).map(s => [s.id, s.scanRoutine]), [['shop', 'twice_monthly'], ['other', 'off']])
})

// =====================================================================================================================
// The hourly task
// =====================================================================================================================
const task = (await load("export { default } from './server/tasks/autopilot/run.ts'", 'task', [...SWAPS, 'autopilot.service'])).default

await test('the hourly task starts the routine scans, writes the articles, and waits for the scans', async () => {
  newWorld({ subs: [plan('acc')], sites: [site('shop', 'acc')] })
  const order = []
  let scanDone = false
  world.scan = async (...args) => { world.scanned.push(args); order.push('scan started'); await new Promise(r => setTimeout(r, 30)); scanDone = true }
  world.articles = async () => { order.push('articles'); return { planned: 2, written: 1, published: 0 } }
  world.released = 1
  const answer = await quietly(() => task.run({ payload: {} }))
  assert.deepEqual(answer, { result: { planned: 2, written: 1, published: 0, releasedScans: 1, routineScans: ['shop.example'] } })
  assert.deepEqual(order, ['scan started', 'articles'], 'the scans run while the articles are written')
  assert.equal(scanDone, true, 'and the run does not end before they are done')

  // The articles fail: the scans that were started are still waited for.
  newWorld({ subs: [plan('acc')], sites: [site('shop', 'acc')] })
  scanDone = false
  world.scan = async () => { await new Promise(r => setTimeout(r, 30)); scanDone = true }
  world.articles = async () => { throw new Error('the writer is away') }
  await assert.rejects(task.run({ payload: {} }), /the writer is away/)
  assert.equal(scanDone, true)
})

await test('a trial run of the task only lists the websites: no scan, no article, nothing saved', async () => {
  for (const dryRun of [true, 'true']) {
    newWorld({ subs: [plan('acc')], sites: [site('shop', 'acc'), site('later', 'acc', { scan_routine_at: at(3 * DAY) })] })
    world.articles = async () => { throw new Error('a trial run writes no articles') }
    assert.deepEqual(await task.run({ payload: { dryRun } }), { result: { dryRun: true, routineScans: ['shop.example'] } })
    untouched('a trial run of the task')
    assert.deepEqual(await task.run({ payload: { dryRun, now: new Date(T + 5 * DAY).toISOString() } }), { result: { dryRun: true, routineScans: ['shop.example', 'later.example'] } })
    untouched('a trial run of the task, at another moment')
  }
})

// =====================================================================================================================
// The release switch
// =====================================================================================================================
await test('on the live website the routine opens with the module plans, and not a moment before', async () => {
  newWorld({ subs: [plan('acc')], sites: [site('shop', 'acc')] })
  assert.equal(scanRoutineOpen(), true, 'not the live website: open, so it can be rehearsed')
  process.env.VERCEL_ENV = 'preview'
  assert.equal(scanRoutineOpen(), true, 'a preview of the website is not the live one')
  process.env.VERCEL_ENV = 'production'
  try {
    assert.equal(scanRoutineOpen(), MODULE_PLANS_RELEASED)
    const names = await run()
    if (MODULE_PLANS_RELEASED) {
      assert.deepEqual(names, ['shop.example'])
      assert.equal(await refusal(requireScanRoutine({}, 'acc', 'shop')), null)
    } else {
      // Not released: the hourly run starts nothing (it does not even ask the database), and a routine cannot be
      // switched on with a request made by hand.
      assert.deepEqual(names, [])
      untouched('not released')
      assert.deepEqual(world.asked, [])
      const err = await refusal(requireScanRoutine({}, 'acc', 'shop'))
      assert.equal(err.statusCode, 409)
      assert.equal(err.message, 'That change is not available for your plan. Please reload the page and try again.')
      assert.deepEqual(await task.run({ payload: { dryRun: true } }), { result: { dryRun: true, routineScans: [] } })
    }
  } finally {
    delete process.env.VERCEL_ENV
  }
})

await test('the page and the address: the server says whether the routine is open, and it is released as "Beta"', () => {
  const read = file => readFileSync(join(root, file), 'utf8')
  // Switching it off is always possible; anything else is checked first.
  const route = read('server/api/sites/[id]/routine.put.ts')
  assert.match(route, /requireMember\(event, 'autopilot\.toggle'\)/, 'the same permission as the Autopilot switch')
  assert.match(route, /if \(routine !== 'off'\) await requireScanRoutine\(/)
  assert.match(read('shared/utils/schemas.ts'), /siteRoutineSchema = z\.object\(\{ routine: z\.enum\(SCAN_ROUTINE_IDS/)
  // The page is told by the server, and shows the box only then.
  assert.match(read('server/services/account.service.ts'), /scanRoutineOpen: scanRoutineOpen\(\)/)
  const page = read('app/pages/app/settings.vue')
  assert.match(page, /auth\.me\.value\?\.scanRoutineOpen/)
  assert.match(page, /<div v-if="routineOpen"[\s\S]{0,400}tx\('Scan routine'\)[\s\S]{0,200}tx\('Beta'\)/, 'just released: "Beta", not "New"')
  assert.doesNotMatch(page, /MODULE_PLANS_RELEASED|VERCEL_ENV/, 'the page never works the switch out by itself')
  // The free monthly check-up is not the routine's business: it stays paid by us and uncounted.
  const checkup = read('server/services/autopilot.service.ts')
  assert.match(checkup, /paid_with: 'internal'/)
  assert.doesNotMatch(checkup, /scan_routine\b|scan_routine_at/)
  // The whole test run includes this file, and the translations are checked last, after it.
  assert.match(JSON.parse(read('package.json')).scripts.test, /npm run test:scan-routine && (npm run test:[\w-]+ && )*npm run test:i18n$/)
})

console.log('\nAll scan routine checks passed.')
