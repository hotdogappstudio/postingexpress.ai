// Checks the reports customers get by email: the daily and weekly report of the article work, and the monthly
// check-up (shared/utils/progressReport.ts, server/services/reports.service.ts, server/services/autopilot.service.ts).
//
// Nothing real is touched: the database is a stand-in kept in memory, an email is only written down, and a scan is
// a stand-in that marks its row as done. No AI and no email service is called.
// Run: npm run test:reports
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'reports-'))

// ---------- Loading the code ----------
// The pieces the reports use but that do real work (sending an email, running a scan, writing articles) are swapped
// for stand-ins that only note what they were asked to do.
const STAND_INS = {
  'email.service': `
    export const escapeHtml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
    export const jobSiteUrl = () => globalThis.__reports.siteUrl
    export const sendEmail = (event, mail) => globalThis.__reports.send(mail)`,
  'articles.service': 'export const runArticleAutopilot = async () => ({ planned: 0, written: 0, published: 0 })',
  // Autopilot hands each article it publishes to the Social tab. The reports have nothing to do with that.
  'social/posts.service': 'export const autopilotSocialPosts = async () => 0',
  'scan/run': 'export const runScan = (...args) => globalThis.__reports.scan(...args)',
  'reports.service': 'export const runReports = options => globalThis.__reports.run(options)'
}
const standIns = names => ({
  name: 'stand-ins',
  setup(b) {
    b.onResolve({ filter: /^~~\// }, args => ({ path: join(root, args.path.slice(3)) }))
    b.onResolve({ filter: /.*/ }, (args) => {
      const name = names.find(n => args.path.endsWith(`/${n}`))
      return name ? { path: name, namespace: 'stand-in' } : undefined
    })
    b.onLoad({ filter: /.*/, namespace: 'stand-in' }, args => ({ contents: STAND_INS[args.path], loader: 'js' }))
  }
})
const load = async (entry, name, { swap = [], define = {}, main = false } = {}) => {
  const out = join(dir, `${name}.mjs`)
  await build({
    stdin: { contents: main ? `export { default } from '${entry}'` : `export * from '${entry}'`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node',
    outfile: out, logLevel: 'error', plugins: [standIns(swap)], define
  })
  return import(pathToFileURL(out).href)
}

const report = await load('./shared/utils/progressReport.ts', 'progressReport')
const {
  cleanTimeZone, localMoment, reportDue, cleanReportSwitches, reportReaders, wrapUpFor, wrapUpWindow, wrapUpItems, shortList,
  checkupDue, checkupEmailDue, scoreChange, fixesToList, ALL_REPORTS
} = report
const at = iso => new Date(iso).getTime()
const HOUR = 3600_000

// =====================================================================================================================
// The rules, without a database
// =====================================================================================================================

// ---------- 8:00 where the customer is ----------
// The same morning, 8:00 on the clock, in time zones a whole, a half and three quarters of an hour off.
for (const [zone, utc] of [
  ['Asia/Hong_Kong', '2027-02-02T00:00:00Z'], ['Asia/Tokyo', '2027-02-01T23:00:00Z'], ['Asia/Kolkata', '2027-02-02T02:30:00Z'],
  ['Asia/Kathmandu', '2027-02-02T02:15:00Z'], ['Europe/London', '2027-02-02T08:00:00Z'], ['America/New_York', '2027-02-02T13:00:00Z'],
  ['America/Los_Angeles', '2027-02-02T16:00:00Z'], ['Pacific/Auckland', '2027-02-01T19:00:00Z'], ['UTC', '2027-02-02T08:00:00Z']
]) {
  const eight = at(utc)
  assert.deepEqual([localMoment(eight, zone).hour, localMoment(eight, zone).minute, localMoment(eight, zone).date], [8, 0, '2027-02-02'], zone)
  assert.equal(reportDue(eight, zone, null), true, `${zone}: 8:00 is time`)
  assert.equal(reportDue(eight - 60_000, zone, null), false, `${zone}: 7:59 is too early`)
  assert.equal(reportDue(eight + 4 * HOUR - 60_000, zone, null), true, `${zone}: 11:59 still catches a morning that was missed`)
  assert.equal(reportDue(eight + 4 * HOUR, zone, null), false, `${zone}: at noon the morning is over`)
  // Looked at yesterday morning: due. Looked at this morning: not again.
  assert.equal(reportDue(eight, zone, new Date(eight - 24 * HOUR).toISOString()), true, zone)
  assert.equal(reportDue(eight + 15 * 60_000, zone, new Date(eight).toISOString()), false, `${zone}: once a morning`)
}
// The clock changes: 8:00 in New York is 13:00 UTC in winter and 12:00 UTC in summer.
assert.equal(reportDue(at('2027-03-13T13:00:00Z'), 'America/New_York', null), true)
assert.equal(reportDue(at('2027-03-15T12:00:00Z'), 'America/New_York', null), true)
assert.equal(reportDue(at('2027-03-15T11:59:00Z'), 'America/New_York', null), false)
// A time zone nobody knows, or none: UTC, never a crash.
assert.equal(cleanTimeZone('Mars/Olympus'), 'UTC')
assert.equal(cleanTimeZone(''), 'UTC')
assert.equal(cleanTimeZone(null), 'UTC')
assert.equal(cleanTimeZone('Asia/Calcutta'), 'Asia/Calcutta', 'an older name of a place is still a time zone')
assert.equal(reportDue(at('2027-02-02T08:00:00Z'), 'Mars/Olympus', null), true)
assert.deepEqual(localMoment('2027-02-01T00:00:00Z', 'Asia/Hong_Kong'), { date: '2027-02-01', month: '2027-02', day: 1, weekday: 1, hour: 8, minute: 0 })
assert.equal(localMoment('2027-02-07T15:59:00Z', 'Asia/Hong_Kong').weekday, 7, 'Sunday night')
assert.equal(localMoment('2027-02-07T16:00:00Z', 'Asia/Hong_Kong').hour, 0, 'midnight is 0, not 24')
console.log('✓ 8:00 in every time zone, once a morning')

// ---------- Each person's switches ----------
assert.deepEqual(cleanReportSwitches(null), { daily: true, weekly: true, monthly: true })
assert.deepEqual(cleanReportSwitches({ daily: false }), { daily: false, weekly: true, monthly: true })
assert.deepEqual(cleanReportSwitches({ daily: 'no', weekly: 0, monthly: false }), { daily: true, weekly: true, monthly: false }, 'only a clear "off" turns a report off')
assert.deepEqual(cleanReportSwitches('{"daily":false}'), { daily: true, weekly: true, monthly: true })

// ---------- Monday: the weekly report takes the place of the daily one ----------
const all = { daily: true, weekly: true, monthly: true }
assert.equal(wrapUpFor({ weekday: 1 }, all), 'weekly')
for (const weekday of [2, 3, 4, 5, 6, 7]) assert.equal(wrapUpFor({ weekday }, all), 'daily')
assert.equal(wrapUpFor({ weekday: 1 }, { ...all, weekly: false }), 'daily', 'no weekly report: Monday is a day like the others')
assert.equal(wrapUpFor({ weekday: 1 }, { ...all, daily: false }), 'weekly')
assert.equal(wrapUpFor({ weekday: 3 }, { ...all, daily: false }), null)
assert.equal(wrapUpFor({ weekday: 1 }, { daily: false, weekly: false, monthly: true }), null)
console.log('✓ Monday is the weekly report, and each person\'s switches count')

// ---------- The time a report covers ----------
const now = at('2027-02-02T00:05:00Z')
// The morning before was handled at 8:10, this one at 8:05: the report starts where the last one ended.
let w = wrapUpWindow('daily', now, '2027-02-01T00:10:00.000Z')
assert.deepEqual([w.from, w.to, w.sinceLast], [at('2027-02-01T00:10:00Z'), now, false])
// Handled later than the day before: a little more than 24 hours, still "the last 24 hours".
w = wrapUpWindow('daily', now, '2027-01-31T23:50:00.000Z')
assert.deepEqual([w.from, w.sinceLast], [at('2027-01-31T23:50:00Z'), false])
// A morning was missed (the server was away): everything since the last report, and the email says so.
w = wrapUpWindow('daily', now, '2027-01-31T00:10:00.000Z')
assert.deepEqual([w.from, w.sinceLast], [at('2027-01-31T00:10:00Z'), true])
// Never looked at, long ago, or a moment ago (the time zone was changed): the last 24 hours.
for (const checked of [null, undefined, 'not a date', '2027-01-20T00:00:00Z', '2027-02-01T23:00:00Z']) {
  w = wrapUpWindow('daily', now, checked)
  assert.deepEqual([w.from, w.sinceLast], [now - 24 * HOUR, false], String(checked))
}
w = wrapUpWindow('weekly', now, '2027-02-01T00:10:00.000Z')
assert.deepEqual([w.from, w.to, w.sinceLast], [now - 7 * 24 * HOUR, now, false])
// Three mornings in a row: every moment belongs to exactly one report.
const mornings = ['2027-02-01T00:10:00Z', '2027-02-02T00:05:00Z', '2027-02-03T00:14:00Z', '2027-02-04T00:00:00Z']
for (let i = 1; i < mornings.length; i++) {
  const win = wrapUpWindow('daily', at(mornings[i]), mornings[i - 1])
  assert.equal(win.from, at(mornings[i - 1]), 'starts where the last one ended')
  assert.equal(win.to, at(mornings[i]))
}
console.log('✓ the time a report covers: nothing left out, nothing told twice')

// ---------- What counts as done ----------
const sitesOf = [{ id: 's1', domain: 'flowers.hk', fullAutopilot: true }, { id: 's2', domain: 'cakes.hk', fullAutopilot: false }, { id: 's3', domain: 'quiet.hk', fullAutopilot: false }]
const article = (id, site_id, status, more = {}) => {
  const a = { id, site_id, topic: `Topic ${id}`, title: null, status, created_at: '2027-01-10T00:00:00Z', written_at: null, published_at: null, published_url: null, ...more }
  // The database changes updated_at with everything that happens to an article.
  return { ...a, updated_at: more.updated_at ?? [a.created_at, a.written_at, a.published_at].filter(Boolean).sort().at(-1) }
}
const work = [
  article('a1', 's1', 'published', { title: 'Same-day flower delivery in Kowloon', published_at: '2027-02-01T17:20:00Z', published_url: 'https://flowers.hk/blog/kowloon', written_at: '2027-01-30T15:00:00Z' }),
  article('a2', 's1', 'draft', { title: 'Best flowers for a first date', written_at: '2027-02-01T15:30:00Z' }),
  article('a3', 's2', 'draft', { title: 'Birthday cakes', written_at: '2027-02-01T16:00:00Z' }),
  article('a4', 's1', 'planned', { created_at: '2027-02-01T19:20:00Z' }),
  article('a5', 's1', 'planned', { created_at: '2027-02-01T19:20:00Z' }),
  article('a6', 's2', 'failed', { topic: 'Wedding cakes', updated_at: '2027-02-01T20:00:00Z' }),
  // Published last week: for the weekly report only.
  article('a7', 's1', 'published', { title: 'Roses in winter', published_at: '2027-01-28T01:00:00Z' }),
  // Published five minutes before yesterday's report: it was in that one.
  article('a8', 's1', 'published', { title: 'Told yesterday', published_at: '2027-02-01T00:05:00Z' }),
  // Added and written in the same day: told once, as the article it became.
  article('a9', 's2', 'draft', { title: 'Cupcakes', created_at: '2027-02-01T10:00:00Z', written_at: '2027-02-01T10:05:00Z' }),
  // Posted by hand, so there is no address. And a draft from long ago that was only edited.
  article('a10', 's2', 'published', { title: 'Posted by hand', published_at: '2027-02-01T12:00:00Z' }),
  article('a11', 's2', 'draft', { title: 'Old draft', written_at: '2027-01-12T00:00:00Z', updated_at: '2027-02-01T12:00:00Z' })
]
const daily = wrapUpItems(sitesOf, work, wrapUpWindow('daily', now, '2027-02-01T00:10:00.000Z'))
assert.deepEqual(daily, [
  {
    domain: 'flowers.hk',
    published: [{ title: 'Same-day flower delivery in Kowloon', url: 'https://flowers.hk/blog/kowloon' }],
    written: [{ title: 'Best flowers for a first date', waits: false }],
    planned: 2, failed: []
  },
  {
    domain: 'cakes.hk',
    published: [{ title: 'Posted by hand', url: null }],
    written: [{ title: 'Cupcakes', waits: true }, { title: 'Birthday cakes', waits: true }],
    planned: 0, failed: [{ title: 'Wedding cakes' }]
  }
], 'a website where nothing was done is left out')
const weekly = wrapUpItems(sitesOf, work, wrapUpWindow('weekly', now, null))
assert.deepEqual(weekly[0].published.map(a => a.title), ['Roses in winter', 'Told yesterday', 'Same-day flower delivery in Kowloon'], 'the week, oldest first')
// The empty case: nothing was done, so there is nothing to send.
assert.deepEqual(wrapUpItems(sitesOf, work, wrapUpWindow('daily', at('2027-02-10T00:00:00Z'), '2027-02-09T00:00:00Z')), [])
assert.deepEqual(wrapUpItems(sitesOf, [], wrapUpWindow('weekly', now, null)), [])
assert.deepEqual(wrapUpItems([], work, wrapUpWindow('weekly', now, null)), [])
assert.deepEqual(shortList([1, 2, 3], 8), { shown: [1, 2, 3], more: 0 })
assert.deepEqual(shortList([1, 2, 3, 4, 5], 3), { shown: [1, 2, 3], more: 2 })
console.log('✓ what counts as done, and the empty case')

// ---------- Who gets a report ----------
const seat = (email, owner, more = {}) => ({ email, owner, language: null, switches: { ...ALL_REPORTS }, ...more })
let readers = reportReaders(
  [seat('bob@shop.hk', false, { language: 'jp', switches: { daily: false, weekly: true, monthly: true } }), seat('ann@shop.hk', true, { language: 'zh-tw', switches: { daily: true, weekly: false, monthly: true } })],
  ['boss@shop.hk', 'ANN@shop.hk', ' bob@shop.hk ', 'boss@shop.hk', '']
)
assert.deepEqual(readers, [
  { email: 'ann@shop.hk', language: 'zh-tw', switches: { daily: true, weekly: false, monthly: true }, addedBy: null },
  { email: 'bob@shop.hk', language: 'jp', switches: { daily: false, weekly: true, monthly: true }, addedBy: null },
  // No login, so no switches: what the owner gets, in the owner's language.
  { email: 'boss@shop.hk', language: 'zh-tw', switches: { daily: true, weekly: false, monthly: true }, addedBy: 'ann@shop.hk' }
], 'each address once; a person with a login keeps their own switches')
readers = reportReaders([], ['solo@shop.hk'])
assert.deepEqual(readers, [{ email: 'solo@shop.hk', language: null, switches: ALL_REPORTS, addedBy: null }])
console.log('✓ who gets a report: own switches, own language, never twice')

// ---------- When a monthly check-up is due ----------
const HK = 'Asia/Hong_Kong'
// The 1st starts at midnight where the account is: 16:00 UTC the day before in Hong Kong.
assert.equal(checkupDue(at('2027-01-31T15:59:00Z'), HK, '2027-01-01T02:00:00Z'), false, '23:59 on the 31st')
assert.equal(checkupDue(at('2027-01-31T16:00:00Z'), HK, '2027-01-01T02:00:00Z'), true, 'midnight on the 1st')
assert.equal(checkupDue(at('2027-01-31T16:00:00Z'), 'America/New_York', '2027-01-01T12:00:00Z'), false, 'still January in New York')
assert.equal(checkupDue(at('2027-02-01T05:00:00Z'), 'America/New_York', '2027-01-01T12:00:00Z'), true)
// Never checked: due. A website missed on the 1st is caught on the 2nd or 3rd, not on the 4th.
assert.equal(checkupDue(at('2027-02-01T00:00:00Z'), HK, null), true)
assert.equal(checkupDue(at('2027-02-03T15:59:00Z'), HK, '2027-01-02T00:00:00Z'), true, '23:59 on the 3rd')
assert.equal(checkupDue(at('2027-02-03T16:00:00Z'), HK, '2027-01-02T00:00:00Z'), false, 'the 4th')
assert.equal(checkupDue(at('2027-02-15T00:00:00Z'), HK, null), false)
// Once a month.
assert.equal(checkupDue(at('2027-02-01T03:00:00Z'), HK, '2027-01-31T16:05:00Z'), false, 'checked at 0:05 on the 1st')
assert.equal(checkupDue(at('2027-02-02T03:00:00Z'), HK, '2027-01-31T16:05:00Z'), false)
// Last month's check-up at the very end of its first days counts for last month.
assert.equal(checkupDue(at('2027-03-01T00:00:00Z'), HK, '2027-02-03T15:00:00Z'), true)
// A check-up that could not finish is tried again on a later day, while the first days last.
assert.equal(checkupDue(at('2027-02-01T03:00:00Z'), HK, '2027-01-31T16:05:00Z', true), false, 'not the same day')
assert.equal(checkupDue(at('2027-02-02T03:00:00Z'), HK, '2027-01-31T16:05:00Z', true), true)
assert.equal(checkupDue(at('2027-02-04T03:00:00Z'), HK, '2027-01-31T16:05:00Z', true), false)
// Its email: once the scan is done, not before 8:00 there.
assert.equal(checkupEmailDue(at('2027-01-31T16:20:00Z'), HK), false, '0:20')
assert.equal(checkupEmailDue(at('2027-01-31T23:59:00Z'), HK), false, '7:59')
assert.equal(checkupEmailDue(at('2027-02-01T00:00:00Z'), HK), true, '8:00')
assert.equal(checkupEmailDue(at('2027-02-01T09:30:00Z'), HK), true, 'a scan that finished in the afternoon is told then')
assert.deepEqual([scoreChange(82, 78), scoreChange(70, 75), scoreChange(80, 80), scoreChange(81.6, 80)], ['+4', '-5', '0', '+2'])
console.log('✓ when a monthly check-up is due')

// ---------- Which fixes the monthly email names ----------
const fix = (key, impact, effort, locked = false) => ({ key, impact, effort, locked })
const pack = [
  fix('advice:slow', 'low', 'easy'), fix('files:robots', 'medium', 'easy'), fix('meta:/', 'high', 'easy'), fix('advice:hard', 'high', 'hard'),
  fix('files:ai-bots', 'high', 'easy'), fix('heading:/', 'medium', 'easy'), fix('advice:mid', 'high', 'medium'), fix('schema:/:faq', 'medium', 'medium'),
  fix('meta:/locked', 'high', 'easy', true)
]
let listed = fixesToList(pack, [])
assert.deepEqual(listed.top.map(f => f.key), ['meta:/', 'files:ai-bots', 'advice:mid', 'advice:hard', 'files:robots'], 'what helps most first, and among those the easiest')
assert.equal(listed.more, 3)
// Fixes ticked as done are not named, and not counted.
listed = fixesToList(pack, ['meta:/', 'files:ai-bots', 'not in the pack'])
assert.deepEqual(listed.top.map(f => f.key), ['advice:mid', 'advice:hard', 'files:robots', 'heading:/', 'schema:/:faq'])
assert.equal(listed.more, 1)
assert.deepEqual(fixesToList(pack, pack.map(f => f.key)), { top: [], more: 0 })
assert.deepEqual(fixesToList([], []), { top: [], more: 0 })
assert.equal(fixesToList(pack, [], 2).more, 6)
console.log('✓ the five fixes that help most, without the ones ticked as done')

// =====================================================================================================================
// The emails themselves, with a stand-in for the database
// =====================================================================================================================

// ---------- The stand-in ----------
let tables = {}
let users = new Map()
/** Everything that was saved, sent or scanned. A trial run must leave all three empty. */
let writes = []
let sent = []
let scanned = []
const broken = {}
/** A table in here loses every "only if nobody was first" update: another server got there first. */
const beaten = new Set()
let scanEnds = 'done'
let seq = 0
/** The moment the run under test looks at: a new row is made "now". */
let clock = 0
const asTime = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).getTime() : v)
const compare = {
  eq: (a, b) => asTime(a) === asTime(b), neq: (a, b) => asTime(a) !== asTime(b), lt: (a, b) => a != null && asTime(a) < asTime(b),
  lte: (a, b) => a != null && asTime(a) <= asTime(b), gt: (a, b) => a != null && asTime(a) > asTime(b), gte: (a, b) => a != null && asTime(a) >= asTime(b)
}
const query = (table) => {
  if (!tables[table]) throw new Error(`unexpected table ${table}`)
  const filters = []
  let action = 'select'
  let patch = null
  let fresh = null
  let sort = null
  let first = null
  let slice = null
  let guarded = false
  const rows = () => {
    if (broken[table] === true || broken[table] === action) return { data: null, error: { message: 'database is away' } }
    if (action === 'insert') {
      const made = fresh.map(r => ({ id: `${table}-${++seq}`, created_at: new Date(clock).toISOString(), ...r }))
      tables[table].push(...made)
      writes.push({ table, action, rows: made })
      return { data: made.map(r => ({ ...r })), error: null }
    }
    if (action === 'update') {
      if (guarded && beaten.has(table)) return { data: [], error: null }
      const hit = tables[table].filter(r => filters.every(f => f(r)))
      for (const r of hit) Object.assign(r, patch)
      writes.push({ table, action, patch, rows: hit.length })
      return { data: hit.map(r => ({ ...r })), error: null }
    }
    let found = tables[table].filter(r => filters.every(f => f(r))).map(r => ({ ...r }))
    if (sort) found.sort((a, b) => (asTime(a[sort.column]) < asTime(b[sort.column]) ? -1 : asTime(a[sort.column]) > asTime(b[sort.column]) ? 1 : 0) * (sort.up ? 1 : -1))
    if (slice) found = found.slice(slice[0], slice[1] + 1)
    if (first != null) found = found.slice(0, first)
    return { data: found, error: null }
  }
  const where = (column, test, value) => { filters.push(r => compare[test](r[column], value)); return q }
  const q = {
    select: () => q,
    insert: (r) => { action = 'insert'; fresh = Array.isArray(r) ? r : [r]; return q },
    update: (p) => { action = 'update'; patch = p; return q },
    eq: (c, v) => where(c, 'eq', v), neq: (c, v) => where(c, 'neq', v), lt: (c, v) => where(c, 'lt', v), lte: (c, v) => where(c, 'lte', v),
    gt: (c, v) => where(c, 'gt', v), gte: (c, v) => where(c, 'gte', v),
    in: (c, list) => { filters.push(r => list.includes(r[c])); return q },
    is: (c, v) => { assert.equal(v, null); guarded = true; filters.push(r => r[c] == null); return q },
    // The only shape the reports ask for: "a is empty, or a is before a moment".
    or: (text) => {
      const parts = text.split(',').map((part) => { const [column, test, ...rest] = part.split('.'); return { column, test, value: rest.join('.') } })
      filters.push(r => parts.some(p => (p.test === 'is' ? r[p.column] == null : compare[p.test](r[p.column], p.value))))
      return q
    },
    order: (column, o) => { sort = { column, up: o?.ascending !== false }; return q },
    limit: (n) => { first = n; return q },
    range: (a, b) => { slice = [a, b]; return q },
    maybeSingle: async () => { const r = rows(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } },
    single: async () => { const r = rows(); return r.error ? r : r.data.length === 1 ? { data: r.data[0], error: null } : { data: null, error: { message: 'not one row' } } },
    then: (ok, fail) => Promise.resolve(rows()).then(ok, fail)
  }
  // An update that names what the row must still hold ("only if nobody was first") is one that can be beaten.
  const eq = q.eq
  q.eq = (c, v) => { if (action === 'update' && /checked_at|emailed_scan_id/.test(c)) guarded = true; return eq(c, v) }
  return q
}
const db = { from: query, auth: { admin: { getUserById: async id => ({ data: { user: users.has(id) ? { email: users.get(id) } : null } }) } } }

const jp = JSON.parse(readFileSync(join(root, 'i18n/phrases/jp.json'), 'utf8'))
/** A sentence as a Japanese reader gets it: the translation once there is one, the English until then. */
const inJp = (english, values) => fill(jp[english] || english, values)
const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole))

const scanReport = {
  host: 'flowers.hk', brand: 'Flowers HK',
  facts: { robotsTxt: false, aiBots: [{ bot: 'GPTBot', allowed: false }], sitemap: { found: true }, llmsTxt: false, market: { country: 'HK' } },
  analysis: {
    seo: null, geo: null,
    topFixes: [
      { title: 'Add your opening hours', why: 'People ask AI when you are open.', how: 'Add them to the footer.', impact: 'high', effort: 'easy', area: 'geo' },
      { title: 'Speed up your homepage', why: 'It takes 6 seconds to load on a phone.', how: 'Make the pictures smaller.', impact: 'high', effort: 'hard', area: 'seo' },
      { title: 'Write longer product texts', why: 'Most have under 20 words.', how: 'Describe each bouquet.', impact: 'medium', effort: 'medium', area: 'seo' },
      { title: 'Add a delivery page', why: 'Customers search for delivery areas.', how: 'List your areas.', impact: 'low', effort: 'easy', area: 'seo' }
    ]
  }
}
globalThis.__reports = {
  siteUrl: 'https://www.postingexpress.ai',
  send: async (mail) => {
    if (broken.email) throw new Error('Resend is away')
    sent.push(mail)
  },
  // A scan that only marks its row, the way a real one ends.
  scan: async (scanId, domain, level, survey, trigger) => {
    scanned.push({ scanId, domain, level, survey, trigger })
    const row = tables.scans.find(s => s.id === scanId)
    Object.assign(row, scanEnds === 'done'
      ? { status: 'done', scores: { seo: 82, geo: 64, aiMeasured: false }, report: { ...scanReport, host: domain }, finished_at: row.created_at }
      : scanEnds === 'failed' ? { status: 'failed' } : { status: 'running' })
  }
}

const shared = await Promise.all(['phrases', 'uiLanguages', 'aiScore', 'criteria', 'fixPack'].map(name => load(`./shared/utils/${name}.ts`, `shared-${name}`)))
Object.assign(globalThis, ...shared, report, {
  useAdminSupabase: () => db,
  createError: ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }),
  getCookie: () => undefined,
  signValue: value => `signed(${value})`
})
Object.assign(globalThis, await load('./server/utils/access.ts', 'access'))
Object.assign(globalThis, await load('./server/utils/phrases.ts', 'server-phrases'))
const reportsService = await load('./server/services/reports.service.ts', 'reports', { swap: ['email.service', 'articles.service', 'social/posts.service', 'scan/run'] })
const runReports = (options) => { clock = options.now; return reportsService.runReports(options) }

const FAR = '2099-01-01T00:00:00Z'
const paid = id => ({ user_id: id, plan: 'growth', status: 'active', current_period_end: FAR, grace_until: null })
const member = (account_id, user_id, email, role, more = {}) => ({ id: `m-${email}`, account_id, user_id, email, role, status: 'active', reports: { daily: true, weekly: true, monthly: true }, ...more })
const settings = (account_id, timezone, report_checked_at, report_recipients = []) => ({ account_id, timezone, report_checked_at, report_recipients })
const site = (id, user_id, domain, more = {}) => ({ id, user_id, domain, created_at: '2026-06-01T00:00:00Z', autopilot: true, auto_publish: false, autopilot_checked_at: null, autopilot_scan_id: null, autopilot_emailed_scan_id: null, ...more })
const scanRow = (id, user_id, domain, created_at, more = {}) => ({ id, user_id, site_id: null, domain, level: 'full', status: 'done', paid_with: 'plan', scores: { seo: 80, geo: 70, aiMeasured: true }, report: scanReport, created_at, finished_at: created_at, ...more })

/** The Hong Kong flower shop: an owner, two team members, an address without a login, two websites. */
function world() {
  seq = 0
  writes = []
  sent = []
  scanned = []
  beaten.clear()
  for (const key of Object.keys(broken)) delete broken[key]
  scanEnds = 'done'
  users = new Map([['hk', 'ann@shop.hk'], ['ny', 'ned@shop.us'], ['quiet', 'quinn@shop.hk'], ['free', 'fay@shop.hk'], ['big', 'bea@shop.hk']])
  tables = {
    account_settings: [
      settings('hk', HK, '2027-02-01T00:10:00.000Z', ['boss@shop.hk', 'ANN@shop.hk']),
      settings('ny', 'America/New_York', null),
      settings('quiet', HK, null),
      settings('kol', 'Asia/Kolkata', null),
      settings('free', HK, null),
      settings('big', HK, null)
    ],
    account_members: [
      // The address on the owner's seat is from the day they signed up: the one on their login counts.
      member('hk', 'hk', 'old-ann@shop.hk', 'owner'),
      member('hk', 'bob', 'bob@shop.hk', 'editor', { reports: { daily: false, weekly: true, monthly: true } }),
      member('hk', null, 'invited@shop.hk', 'viewer', { status: 'invited' }),
      member('hk', 'dan', 'dan@shop.hk', 'viewer', { status: 'disabled' }),
      member('ny', 'ny', 'ned@shop.us', 'owner'),
      member('quiet', 'quiet', 'quinn@shop.hk', 'owner'),
      member('free', 'free', 'fay@shop.hk', 'owner'),
      member('big', 'big', 'bea@shop.hk', 'owner')
    ],
    profiles: [{ id: 'hk', ui_language: null }, { id: 'bob', ui_language: 'jp' }, { id: 'ny', ui_language: 'klingon' }],
    subscriptions: [paid('hk'), paid('ny'), paid('quiet'), paid('big'), { user_id: 'free', plan: 'starter', status: 'free', current_period_end: null, grace_until: null }],
    sites: [
      site('s1', 'hk', 'flowers.hk', { auto_publish: true, autopilot_checked_at: '2027-01-01T02:00:00.000Z' }),
      site('s2', 'hk', 'cakes.hk', { autopilot: false }),
      site('s3', 'hk', 'quiet.hk', { autopilot: false })
    ],
    site_connections: [{ site_id: 's1', user_id: 'hk' }],
    articles: work.map(a => ({ ...a, user_id: 'hk' })),
    scans: [],
    site_fix_status: []
  }
}
const saved = () => writes.length
const mailTo = (list, to) => list.filter(m => m.to === to)

// Retired language values are mapped before selecting a translation or sharing the owner's preference.
assert.equal(requestUiLanguage({ context: {}, path: '/api/account' }), 'en')
globalThis.getCookie = () => 'zh-hk'
assert.equal(requestUiLanguage({ context: {}, path: '/api/account' }), 'zh-tw')
assert.equal(requestUiLanguage({ context: {}, path: '/api/admin' }), 'en')
globalThis.getCookie = () => undefined
assert.equal(stIn('zh-hk', 'Pricing'), '價格')
world()
tables.profiles[0].ui_language = 'zh-hk'
const legacy = await runReports({ dryRun: true, now: at('2027-02-02T00:05:00Z') })
assert.deepEqual(legacy.emails.map(m => m.language), ['zh-tw', 'zh-tw'])
assert.equal(legacy.emails[0].subject, stIn('zh-tw', 'Your daily report from PostingExpress.ai'))

// ---------- Tuesday morning: the daily report ----------
world()
const tuesday = at('2027-02-02T00:05:00Z')
// A trial run: the emails are listed, and nothing is sent, saved or scanned.
let result = await runReports({ dryRun: true, now: tuesday })
assert.deepEqual([sent.length, saved(), scanned.length], [0, 0, 0], 'a trial run touches nothing')
assert.deepEqual([result.dryRun, result.mornings, result.wrapUps, result.sent, result.failed], [true, 4, 2, 0, 0], 'the four Hong Kong accounts had their morning; New York and Kolkata are asleep')
assert.deepEqual(result.emails.map(m => [m.kind, m.to, m.language]), [['daily', 'ann@shop.hk', 'en'], ['daily', 'boss@shop.hk', 'en']],
  'the owner and the address without a login. Bob turned his daily report off. Nobody twice, nobody invited or turned off')
const annDaily = result.emails[0]
assert.equal(annDaily.subject, 'Your daily report from PostingExpress.ai')
assert.equal(annDaily.text, [
  'Here is what was done on your account in the last 24 hours.',
  '',
  'flowers.hk',
  '- Published “Same-day flower delivery in Kowloon”\n  https://flowers.hk/blog/kowloon',
  '- Wrote “Best flowers for a first date”. Full autopilot publishes it on its date.',
  '- Added 2 new article topics to your calendar',
  '',
  'cakes.hk',
  '- Published “Posted by hand”',
  '- Wrote “Cupcakes”. It waits in your calendar for you to press Publish.',
  '- Wrote “Birthday cakes”. It waits in your calendar for you to press Publish.',
  '- Could not write “Wedding cakes”. Open your calendar to try again.',
  '',
  'Open your calendar: https://www.postingexpress.ai/app/content',
  '',
  'Seeing too many of these emails? Choose which reports you get on the Settings page (https://www.postingexpress.ai/app/settings#reports).'
].join('\n'))
assert.doesNotMatch(annDaily.text, /Roses in winter|Told yesterday|Old draft|score|health/i, 'only the last day, and no scan results')
assert.ok(result.emails[1].text.endsWith('You get these emails because ann@shop.hk added your address to the reports of their PostingExpress.ai account. Stop these emails: https://www.postingexpress.ai/api/reports/stop?a=hk&e=boss%40shop.hk&t=signed(report-stop:hk:boss@shop.hk)'), 'an address without a login can take itself off with a signed link')
assert.doesNotMatch(result.emails[1].text, /Settings page/, 'an address without a login has no switches to be sent to')

// The real run sends the same two, and marks both mornings.
result = await runReports({ now: tuesday })
assert.deepEqual([result.dryRun, result.mornings, result.wrapUps, result.sent, result.failed, result.emails], [false, 4, 2, 2, 0, undefined])
assert.deepEqual(sent.map(m => [m.to, m.subject, m.text]), [['ann@shop.hk', annDaily.subject, annDaily.text], ['boss@shop.hk', annDaily.subject, sent[1].text]])
assert.match(sent[0].html, /Published “<a href="https:\/\/flowers\.hk\/blog\/kowloon" style="color:#6c47ff">Same-day flower delivery in Kowloon<\/a>”/, 'a published article is a link')
assert.match(sent[0].html, /on the <a href="https:\/\/www\.postingexpress\.ai\/app\/settings#reports" style="color:#6c47ff">Settings page<\/a>\./, 'the words "Settings page" are the link')
assert.match(sent[0].html, /<a href="https:\/\/www\.postingexpress\.ai\/app\/content"[^>]*>Open your calendar<\/a>/)
const stamp = new Date(tuesday).toISOString()
assert.deepEqual(tables.account_settings.map(s => [s.account_id, s.report_checked_at]), [
  ['hk', stamp], ['ny', null], ['quiet', stamp], ['kol', null], ['free', stamp], ['big', stamp]
], 'every Hong Kong account had its morning looked at, also the ones with nothing to tell')
// 15 minutes later, and all morning: not again.
for (const later of [15, 30, 120, 235]) {
  sent = []
  result = await runReports({ now: tuesday + later * 60_000 })
  assert.deepEqual([result.wrapUps, sent.length, tables.account_settings[0].report_checked_at], [0, 0, stamp], `${later} minutes later`)
}
console.log('✓ the daily report: what it says, who gets it, once a morning, and a trial run that touches nothing')

// ---------- Something a customer typed cannot break the email ----------
world()
tables.articles = [{ ...article('x1', 's1', 'published', { title: '<script>alert("x")</script> & {link} roses', published_at: '2027-02-01T17:20:00Z', published_url: 'javascript:alert(1)' }), user_id: 'hk' }]
await runReports({ now: tuesday })
assert.match(sent[0].html, /Published “&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; \{link\} roses”/, 'a title is text, never code, and an address that is not a web address is no link')
assert.doesNotMatch(sent[0].html, /<script|javascript:/)
assert.doesNotMatch(sent[0].text, /javascript:/)

// ---------- Nothing was done: no email ----------
world()
tables.articles = []
result = await runReports({ now: tuesday })
assert.deepEqual([result.mornings, result.wrapUps, sent.length], [4, 0, 0])
assert.equal(tables.account_settings[0].report_checked_at, stamp, 'the morning is marked all the same')
console.log('✓ nothing done, no email')

// ---------- 8:00 in Kolkata is 2:30 UTC ----------
world()
tables.account_members.push(member('kol', 'kol', 'kiran@shop.in', 'owner'))
users.set('kol', 'kiran@shop.in')
tables.sites.push(site('k1', 'kol', 'chai.in'))
tables.articles.push({ ...article('k-a1', 'k1', 'draft', { title: 'Masala chai at home', written_at: '2027-02-02T01:00:00Z', updated_at: '2027-02-02T01:00:00Z' }), user_id: 'kol' })
result = await runReports({ now: at('2027-02-02T02:29:00Z') })
assert.equal(mailTo(sent, 'kiran@shop.in').length, 0, '7:59 in Kolkata')
result = await runReports({ now: at('2027-02-02T02:30:00Z') })
assert.equal(mailTo(sent, 'kiran@shop.in').length, 1, '8:00 in Kolkata')
assert.match(mailTo(sent, 'kiran@shop.in')[0].text, /Wrote “Masala chai at home”\. It waits in your calendar for you to press Publish\./)
console.log('✓ 8:00 in a time zone half an hour off')

// ---------- Monday morning: the weekly report instead of the daily one ----------
world()
const monday = at('2027-02-08T00:00:00Z')
tables.account_settings[0].report_checked_at = '2027-02-07T00:00:00.000Z'
result = await runReports({ dryRun: true, now: monday })
assert.deepEqual(result.emails.map(m => [m.kind, m.to, m.language]), [['weekly', 'ann@shop.hk', 'en'], ['weekly', 'bob@shop.hk', 'jp'], ['weekly', 'boss@shop.hk', 'en']],
  'nothing was done on Sunday, so there would be no daily report: the weekly one tells the week')
assert.equal(result.emails[0].subject, 'Your weekly report from PostingExpress.ai')
assert.match(result.emails[0].text, /^Here is what was done on your account in the last 7 days\.\n\nflowers\.hk\n- Published “Told yesterday”\n- Published “Same-day flower delivery in Kowloon”/)
assert.doesNotMatch(result.emails[0].text, /Roses in winter/, 'eleven days ago is not this week')
// Bob reads Japanese: his report is in his own language, whatever the owner reads.
assert.equal(result.emails[1].subject, inJp('Your weekly report from PostingExpress.ai'))
assert.ok(result.emails[1].text.startsWith(inJp('Here is what was done on your account in the last 7 days.')))
assert.ok(result.emails[1].text.includes(inJp('Published “{title}”', { title: 'Told yesterday' })))
// The owner turns the weekly report off: Monday is then a day like the others for her, and for the address that
// follows her. Nothing was done on Sunday, so neither gets an email. Bob still gets his weekly report.
tables.account_members[0].reports = { daily: true, weekly: false, monthly: true }
result = await runReports({ dryRun: true, now: monday })
assert.deepEqual(result.emails.map(m => [m.kind, m.to]), [['weekly', 'bob@shop.hk']])
// With something done on Sunday, she gets Monday's daily report.
tables.articles.push({ ...article('sun', 's1', 'draft', { title: 'Sunday roses', written_at: '2027-02-07T10:00:00Z', updated_at: '2027-02-07T10:00:00Z' }), user_id: 'hk' })
result = await runReports({ dryRun: true, now: monday })
assert.deepEqual(result.emails.map(m => [m.kind, m.to]), [['daily', 'ann@shop.hk'], ['weekly', 'bob@shop.hk'], ['daily', 'boss@shop.hk']])
assert.match(result.emails[0].text, /^Here is what was done on your account in the last 24 hours\.\n\nflowers\.hk\n- Wrote “Sunday roses”\. Full autopilot publishes it on its date\.\n\nOpen your calendar/)
// Everyone off: nobody.
for (const m of tables.account_members) m.reports = { daily: false, weekly: false, monthly: false }
result = await runReports({ dryRun: true, now: monday })
assert.deepEqual(result.emails, [])
console.log('✓ Monday: the weekly report, in each person\'s own language, by each person\'s own switches')

// ---------- A morning that was missed ----------
world()
tables.account_settings[0].report_checked_at = '2027-01-31T00:10:00.000Z'
result = await runReports({ dryRun: true, now: tuesday })
assert.match(result.emails[0].text, /^Here is what was done on your account since your last report\./)
assert.match(result.emails[0].text, /Told yesterday/, 'what the missed morning would have told is not lost')

// ---------- The email service is away: the morning is not sent again ----------
world()
broken.email = true
const warn = console.warn
const warned = []
console.warn = (...args) => warned.push(args.join(' '))
try {
  result = await runReports({ now: tuesday })
  assert.deepEqual([result.sent, result.failed, sent.length], [0, 2, 0])
  assert.match(warned.join('\n'), /\[reports\] the daily report of account hk could not be sent: Resend is away/)
  delete broken.email
  result = await runReports({ now: tuesday + 15 * 60_000 })
  assert.deepEqual([result.wrapUps, sent.length], [0, 0], 'skipped and logged, not sent twice later')

  // ---------- Two servers at work: only one of them sends ----------
  world()
  beaten.add('account_settings')
  result = await runReports({ now: tuesday })
  assert.deepEqual([result.wrapUps, sent.length], [0, 0], 'the server that was beaten to the row sends nothing')

  // ---------- The database is away: the run goes on to the next account and ends properly ----------
  world()
  broken.articles = true
  result = await runReports({ now: tuesday })
  assert.deepEqual([result.mornings, result.wrapUps], [0, 0])
  assert.match(warned.join('\n'), /\[reports\] account hk articles of hk: database is away/)
} finally {
  console.warn = warn
}
console.log('✓ a missed morning, an email service that is away, two servers at once')

// ---------- The monthly check-up ----------
// Midnight on 1 February in Hong Kong. flowers.hk had its January check-up (paid by us) and a full scan the
// customer ran in the middle of the month.
function februaryWorld(withNewYork = false) {
  world()
  tables.articles = []
  tables.scans = [
    scanRow('jan-checkup', 'hk', 'flowers.hk', '2027-01-01T02:00:00.000Z', { level: 'lite', paid_with: 'internal', scores: { seo: 78, geo: 60, aiMeasured: false } }),
    scanRow('jan-full', 'hk', 'flowers.hk', '2027-01-15T02:00:00.000Z'),
    scanRow('ny-full', 'ny', 'bagels.us', '2027-01-10T02:00:00.000Z'),
    scanRow('free-pre', 'free', 'free.hk', '2027-01-10T02:00:00.000Z')
  ]
  if (withNewYork) tables.sites.push(site('n1', 'ny', 'bagels.us', { autopilot_checked_at: '2027-01-01T06:00:00.000Z' }))
  tables.sites.push(
    // Not on a paid plan, never scanned, Autopilot off: none of these gets a check-up.
    site('f1', 'free', 'free.hk'),
    site('s4', 'hk', 'never-scanned.hk'),
    site('s5', 'hk', 'paused.hk', { autopilot: false })
  )
  tables.scans.push(scanRow('paused-full', 'hk', 'paused.hk', '2027-01-10T02:00:00.000Z'))
  tables.site_fix_status = [{ user_id: 'hk', domain: 'flowers.hk', fix_key: 'files:robots', done_at: '2027-01-20T00:00:00Z' }]
}
februaryWorld(true)
const midnight = at('2027-01-31T16:05:00Z')
result = await runReports({ dryRun: true, now: midnight })
assert.deepEqual([result.checkups, scanned.length, saved(), sent.length], [['flowers.hk'], 0, 0, 0], 'a trial run names the check-up and starts nothing')

result = await runReports({ now: midnight })
assert.deepEqual(result.checkups, ['flowers.hk'])
assert.equal(scanned.length, 1)
const checkup = tables.scans.find(s => s.id === scanned[0].scanId)
assert.deepEqual([scanned[0].domain, scanned[0].level, scanned[0].survey, scanned[0].trigger], ['flowers.hk', 'lite', undefined, 'autopilot'], 'a quick refresh, started by Autopilot')
assert.deepEqual([checkup.user_id, checkup.site_id, checkup.level, checkup.paid_with], ['hk', 's1', 'lite', 'internal'], 'paid by us: not one of the customer\'s quick refreshes')
const s1 = () => tables.sites.find(s => s.id === 's1')
assert.deepEqual([s1().autopilot_checked_at, s1().autopilot_scan_id, s1().autopilot_emailed_scan_id], [new Date(midnight).toISOString(), checkup.id, null])
assert.equal(result.checkupEmails, 0, 'the scan is done, but it is 0:05: the email waits for 8:00')
// The customer's allowance is counted from scans paid by the plan only, and the check-up never reads it.
assert.match(readFileSync(join(root, 'server/services/scan/quota.ts'), 'utf8'), /\.eq\('paid_with', 'plan'\)/)
assert.doesNotMatch(readFileSync(join(root, 'server/services/autopilot.service.ts'), 'utf8'), /scanUsage|scan\/quota/)
assert.match(readFileSync(join(root, 'server/services/scan/run.ts'), 'utf8'), /owner\.internal \? 'internal'/, 'its calls are recorded as our own cost')
assert.match(readFileSync(join(root, 'server/services/scan/run.ts'), 'utf8'), /reportLanguageFor/, 'full reports follow the account owner language')
assert.match(readFileSync(join(root, 'server/services/scan/run.ts'), 'utf8'), /language,/, 'the owner language is passed into the scan job')
// Every 15 minutes until morning: no second scan, no email.
for (const later of [15, 60, 7 * 60 + 50]) {
  result = await runReports({ now: midnight + later * 60_000 })
  assert.deepEqual([result.checkups, result.checkupEmails, scanned.length, sent.length], [[], 0, 1, 0], `${later} minutes later`)
}

// 8:00 on the 1st: the email. One per person who has the monthly report on, in their language.
const eight = at('2027-02-01T00:00:00Z')
result = await runReports({ dryRun: true, now: eight })
assert.deepEqual(result.emails.map(m => [m.kind, m.to, m.language]), [['monthly', 'ann@shop.hk', 'en'], ['monthly', 'bob@shop.hk', 'jp'], ['monthly', 'boss@shop.hk', 'en']])
assert.equal(s1().autopilot_emailed_scan_id, null, 'a trial run marks nothing')
const annMonthly = result.emails[0]
// Compared with January's check-up, not with the full scan in between: a readiness score against a readiness score.
assert.equal(annMonthly.subject, 'Your monthly check-up for flowers.hk: health 82 (+4)')
assert.equal(annMonthly.text, [
  'Autopilot checked flowers.hk this month.',
  '',
  '1. The result',
  '- Website health (SEO): 82/100 (+4 since 1 January)',
  '- AI readiness (GEO): 64/100 (+4 since 1 January)',
  '',
  '2. What to fix',
  '- Let AI assistants read your website (1 blocked)\n  Your robots.txt blocks GPTBot. AI assistants such as ChatGPT and Perplexity can only recommend pages their crawlers are allowed to read. Remove the lines that block them, then add these.',
  '- Add your opening hours\n  People ask AI when you are open.',
  '- Speed up your homepage\n  It takes 6 seconds to load on a phone.',
  '- Write longer product texts\n  Most have under 20 words.',
  '- Add an llms.txt file (optional)\n  llms.txt is a short guide to your website for AI tools: who you are and which pages matter. Google does not use it and, as far as we know, no AI assistant has confirmed that it does, so it is a small extra. We wrote one from your pages.',
  '1 more fix is waiting in your fix pack.',
  '',
  `See the report: https://www.postingexpress.ai/app/report/${checkup.id}#level1`,
  '',
  'Seeing too many of these emails? Choose which reports you get on the Settings page (https://www.postingexpress.ai/app/settings#reports).'
].join('\n'), 'two things only: the result, and the five fixes that help most (llms.txt is an optional extra, so it comes last). The robots.txt fix she ticked is not named')
assert.doesNotMatch(annMonthly.text, /article|Articles/, 'no article work in the monthly email')
assert.equal(result.emails[1].subject, inJp('Your monthly check-up for {domain}: health {score} ({change})', { domain: 'flowers.hk', score: 82, change: '+4' }))
assert.ok(result.emails[1].text.includes(inJp('Add an llms.txt file (optional)')), 'our own fixes are in the reader\'s language too')
assert.match(result.emails[2].text, /Stop these emails: https:\/\/www\.postingexpress\.ai\/api\/reports\/stop\?a=hk&e=boss%40shop\.hk&t=\S+$/)

result = await runReports({ now: eight })
assert.deepEqual([result.checkupEmails, result.sent, sent.map(m => m.to)], [3, 3, ['ann@shop.hk', 'bob@shop.hk', 'boss@shop.hk']])
assert.equal(sent[0].text, annMonthly.text)
assert.match(sent[0].html, new RegExp(`<a href="https://www\\.postingexpress\\.ai/app/report/${checkup.id}#level1"[^>]*>See the report</a>`))
assert.match(sent[0].html, /<b>Add your opening hours<\/b><br><span[^>]*>People ask AI when you are open\.<\/span>/)
assert.equal(s1().autopilot_emailed_scan_id, checkup.id)
// Told once.
sent = []
for (const later of [15, 60, 4 * 60 + 59]) {
  result = await runReports({ now: eight + later * 60_000 })
  assert.deepEqual([result.checkups, result.checkupEmails, sent.length, scanned.length], [[], 0, 0, 1], `${later} minutes later: once a month`)
}
// New York's 1st starts 13 hours later.
result = await runReports({ now: at('2027-02-01T05:00:00Z') })
assert.deepEqual(result.checkups, ['bagels.us'])
// March: the next one, compared with February's.
sent = []
result = await runReports({ now: at('2027-02-28T16:00:00Z') })
assert.deepEqual(result.checkups, ['flowers.hk'])
result = await runReports({ now: at('2027-03-01T00:00:00Z') })
assert.equal(mailTo(sent, 'ann@shop.hk')[0].subject, 'Your monthly check-up for flowers.hk: health 82 (0)')
assert.match(mailTo(sent, 'ann@shop.hk')[0].text, /Website health \(SEO\): 82\/100 \(0 since 1 February\)/)
console.log('✓ the monthly check-up: at our cost, once a month, its email at 8:00 with the result and what to fix')

// ---------- The monthly switch, the first check-up, nothing left to fix ----------
februaryWorld()
tables.account_members[0].reports = { daily: true, weekly: true, monthly: false }
await runReports({ now: midnight })
result = await runReports({ now: eight })
assert.deepEqual(sent.map(m => m.to), ['bob@shop.hk'], 'the owner turned the monthly report off: not her, and not the address that follows her')
assert.equal(s1().autopilot_emailed_scan_id, tables.scans.at(-1).id, 'and the check-up is not looked at again')

februaryWorld()
// The first check-up of a website: there is no check-up before it, so it is compared with the customer's last scan.
// That one asked the AI assistants, which a quick refresh does not: the AI number is given without a change.
tables.scans = tables.scans.filter(s => s.id !== 'jan-checkup')
tables.site_fix_status = ['files:robots', 'files:ai-bots', 'files:llms', 'advice:add-your-opening-hours', 'advice:speed-up-your-homepage', 'advice:write-longer-product-texts', 'advice:add-a-delivery-page']
  .map(fix_key => ({ user_id: 'hk', domain: 'flowers.hk', fix_key, done_at: '2027-01-20T00:00:00Z' }))
await runReports({ now: midnight })
await runReports({ now: eight })
assert.equal(sent[0].subject, 'Your monthly check-up for flowers.hk: health 82 (+2)')
assert.match(sent[0].text, /- Website health \(SEO\): 82\/100 \(\+2 since 15 January\)\n- AI readiness \(GEO\): 64\/100\n\n2\. What to fix\nNothing new to fix this month\. Well done!\n\nSee the report/)

februaryWorld()
// No scan before it that finished with a result: no change to tell at all.
tables.scans = [scanRow('first', 'hk', 'flowers.hk', '2027-01-15T02:00:00.000Z', { status: 'running', scores: null, report: null, created_at: '2027-01-15T02:00:00.000Z' })]
await runReports({ now: midnight })
await runReports({ now: eight })
assert.equal(sent[0].subject, 'Your monthly check-up for flowers.hk: health 82')
assert.match(sent[0].text, /- Website health \(SEO\): 82\/100\n- AI readiness \(GEO\): 64\/100\n/)

februaryWorld()
// This check-up is scored by newer rules than January's (see SCORE_RULES in shared/utils/criteria.ts). The difference
// between the two AI numbers would be the rules', not the website's, so the AI number is given without a change.
scanEnds = 'running'
await runReports({ now: midnight })
Object.assign(tables.scans.at(-1), { status: 'done', scores: { seo: 82, geo: 62, aiMeasured: false, rules: 2 }, report: scanReport })
await runReports({ now: eight })
assert.match(sent[0].text, /- Website health \(SEO\): 82\/100 \(\+4 since 1 January\)\n- AI readiness \(GEO\): 62\/100\n/)
console.log('✓ the monthly switch, a first check-up, nothing left to fix, a check-up scored by newer rules')

// ---------- Five at a time ----------
februaryWorld()
for (let i = 1; i <= 7; i++) {
  tables.sites.push(site(`b${i}`, 'big', `big${i}.hk`))
  tables.scans.push(scanRow(`b${i}-full`, 'big', `big${i}.hk`, '2027-01-10T02:00:00.000Z'))
}
result = await runReports({ now: midnight })
assert.deepEqual(result.checkups, ['big1.hk', 'big2.hk', 'big3.hk', 'big4.hk', 'big5.hk'])
result = await runReports({ now: midnight + 15 * 60_000 })
assert.deepEqual(result.checkups, ['big6.hk', 'big7.hk', 'flowers.hk'], 'the rest 15 minutes later')
result = await runReports({ now: midnight + 30 * 60_000 })
assert.deepEqual([result.checkups, scanned.length], [[], 8])

// ---------- A scan that is still running, one that failed, a database that refuses ----------
februaryWorld()
// The customer started a scan of the same website a few minutes ago: the check-up waits for it.
tables.scans.push(scanRow('busy', 'hk', 'flowers.hk', '2027-01-31T15:55:00.000Z', { status: 'running', scores: null, report: null }))
result = await runReports({ now: midnight })
assert.deepEqual([result.checkups, scanned.length], [[], 0])
tables.scans.find(s => s.id === 'busy').status = 'done'
tables.scans.find(s => s.id === 'busy').scores = { seo: 80, geo: 70, aiMeasured: true }
result = await runReports({ now: midnight + 15 * 60_000 })
assert.deepEqual(result.checkups, ['flowers.hk'])

februaryWorld()
// Still running at 8:00: no email yet. The next run looks again.
scanEnds = 'running'
await runReports({ now: midnight })
result = await runReports({ now: eight })
assert.deepEqual([result.checkupEmails, sent.length, s1().autopilot_emailed_scan_id], [0, 0, null])
Object.assign(tables.scans.at(-1), { status: 'done', scores: { seo: 82, geo: 64, aiMeasured: false }, report: scanReport })
result = await runReports({ now: eight + 15 * 60_000 })
assert.deepEqual([result.checkupEmails, sent.length], [3, 3])

februaryWorld()
// It could not finish: no email about it, not tried again the same day, tried once more the day after.
scanEnds = 'failed'
await runReports({ now: midnight })
result = await runReports({ now: eight })
assert.deepEqual([result.checkups, result.checkupEmails, sent.length, scanned.length], [[], 0, 0, 1])
scanEnds = 'done'
result = await runReports({ now: at('2027-02-01T16:05:00Z') })
assert.deepEqual([result.checkups, scanned.length], [['flowers.hk'], 2], '0:05 on the 2nd')
result = await runReports({ now: at('2027-02-02T00:00:00Z') })
assert.deepEqual([result.checkupEmails, sent.length], [3, 3])

februaryWorld()
// The database refuses the scan (the migration is not there yet, say): the website is not marked as checked, so
// the next run tries again. And another server getting to the website first means this one starts nothing.
const warnings = []
console.warn = (...args) => warnings.push(args.join(' '))
try {
  broken.scans = 'insert'
  result = await runReports({ now: midnight })
  assert.deepEqual([result.checkups, scanned.length, s1().autopilot_checked_at], [[], 0, '2027-01-01T02:00:00.000Z'])
  assert.match(warnings.join('\n'), /\[autopilot\] scan flowers\.hk database is away/)
  delete broken.scans
  beaten.add('sites')
  result = await runReports({ now: midnight })
  assert.deepEqual([result.checkups, scanned.length], [[], 0])
  beaten.delete('sites')
  result = await runReports({ now: midnight + 15 * 60_000 })
  assert.deepEqual(result.checkups, ['flowers.hk'])
  // The same for the email: the server that is beaten to it writes nothing.
  beaten.add('sites')
  result = await runReports({ now: eight })
  assert.deepEqual([result.checkupEmails, sent.length], [0, 0])
} finally {
  console.warn = warn
}
console.log('✓ five at a time; a running scan, a failed one and a second server are handled')

// ---------- No public address set: the emails still go out, without links ----------
februaryWorld()
tables.articles = work.map(a => ({ ...a, user_id: 'hk' }))
globalThis.__reports.siteUrl = null
await runReports({ now: midnight })
result = await runReports({ dryRun: true, now: at('2027-02-02T00:05:00Z') })
globalThis.__reports.siteUrl = 'https://www.postingexpress.ai'
assert.ok(result.emails.length >= 4)
for (const m of result.emails) {
  assert.doesNotMatch(m.text, /null|undefined|https:\/\/www\.postingexpress/, m.kind)
  if (m.to !== 'boss@shop.hk') assert.ok(m.text.endsWith(m.language === 'jp' ? inJp('Seeing too many of these emails? Choose which reports you get on the {link}.', { link: inJp('Settings page') }) : 'Choose which reports you get on the Settings page.'))
}

// ---------- The task: on a developer's computer the timer does nothing ----------
const ran = []
globalThis.__reports.run = async (options) => { ran.push(options); return { dryRun: !!options.dryRun, wrapUps: 0, checkups: [], checkupEmails: 0, failed: 0 } }
globalThis.defineTask = task => task
const devTask = (await load('./server/tasks/reports/send.ts', 'task-dev', { main: true, swap: ['reports.service'], define: { 'import.meta.dev': 'true' } })).default
const liveTask = (await load('./server/tasks/reports/send.ts', 'task-live', { main: true, swap: ['reports.service'], define: { 'import.meta.dev': 'false' } })).default
assert.equal(devTask.meta.name, 'reports:send')
// Local and live share one database: the live website sends the reports, the developer's timer must not.
for (const payload of [undefined, {}, { dryRun: 'yes' }, { now: '2027-02-01T00:00:00Z' }]) {
  const res = await devTask.run({ payload })
  assert.ok(res.result.skipped, JSON.stringify(payload))
}
assert.deepEqual(ran, [])
await devTask.run({ payload: { dryRun: true } })
await devTask.run({ payload: { dryRun: 'true', now: '2027-02-01T00:00:00Z' } })
assert.deepEqual(ran, [{ dryRun: true }, { dryRun: true, now: at('2027-02-01T00:00:00Z') }])
// The live timer hands over nothing, and that is a real run, at the real time.
ran.length = 0
await liveTask.run({ payload: {} })
await liveTask.run({})
await liveTask.run({ payload: { now: '2027-02-01T00:00:00Z' } })
assert.deepEqual(ran, [{ dryRun: false }, { dryRun: false }, { dryRun: false }], 'another moment than now is only for a trial run')
// The live timer is Vercel's (vercel.json), calling /api/cron/<job>. Nitro's own timer never runs there, and on a
// developer's computer it ran the jobs against the live database, so it must not come back.
const crons = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).crons
assert.ok(crons.some(c => c.path === '/api/cron/reports-send' && c.schedule === '*/15 * * * *'), 'every 15 minutes, so 8:00 is on time in every time zone')
const cronRoute = readFileSync(join(root, 'server/api/cron/[task].get.ts'), 'utf8')
for (const { path } of crons) {
  const slug = path.replace('/api/cron/', '')
  // A job with an address of its own (the scan waiting line starts scans that keep running after the answer).
  const own = join(root, 'server/api/cron', `${slug}.get.ts`)
  if (existsSync(own)) {
    assert.match(readFileSync(own, 'utf8'), /requireCronCall\(event/, `${path} only runs when signed with CRON_SECRET`)
    continue
  }
  // The reminder that reads legacy lead languages is registered as scanLead:remind.
  const task = cronRoute.match(new RegExp(`'${slug}': '([a-zA-Z]+:[a-zA-Z]+)'`))?.[1]
  assert.ok(task, `${path} names a job the cron route knows`)
  assert.ok(existsSync(join(root, 'server/tasks', ...task.split(':')) + '.ts'), `${task} exists`)
}
assert.doesNotMatch(readFileSync(join(root, 'nuxt.config.ts'), 'utf8'), /scheduledTasks\s*:/, 'no Nitro timer: it would run the jobs from a developer\'s computer')
console.log('✓ the task: every 15 minutes, a trial run on request, and quiet on a developer\'s computer')

console.log('progress reports ok')
