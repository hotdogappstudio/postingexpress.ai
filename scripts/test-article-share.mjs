// Checks how the plan's monthly articles are shared between an account's websites, which days a website's schedule
// puts them on, and where "Add to calendar" in the keyword picker puts the picked keywords' topics over the coming
// months. No database and no AI is used. Run: npm run test:article-share
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'article-share-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const {
  articleShares, shareSummary, articleDates, cleanSchedule, scheduleText, suggestSchedule, isoWeekday, lastDayOfMonth, ARTICLE_INTERVAL,
  KEYWORD_PLAN_DAYS, monthsBetween, monthRoom, keywordDates, scheduleForm, formSchedule, scheduleFormError, sameSchedule
} = await load('./shared/utils/articleShare.ts', 'articleShare')
const { articleShareSchema, planArticlesSchema, keywordArticlesSchema, articleRoomQuerySchema } = await load('./shared/utils/schemas.ts', 'schemas')
const { PLANS, MAX_PLAN_ARTICLES } = await load('./shared/utils/plans.ts', 'plans')

// ---------- Each website's number ----------
// Websites are given oldest first. `chosen`: the number its owner chose, null when not chosen.
const site = (id, chosen = null, autopilot = true) => ({ id, chosen, autopilot })
const shares = (quota, sites) => Object.fromEntries(articleShares(quota, sites))
const total = (quota, sites) => [...articleShares(quota, sites).values()].reduce((a, b) => a + b, 0)

const accelerate = PLANS.agency.articlesPerMonth
assert.equal(accelerate, 40)

// The example in the plan: A chose 10, B chose 6, the other three share the 24 nobody chose.
const five = [site('a', 10), site('b', 6), site('c'), site('d'), site('e')]
assert.deepEqual(shares(accelerate, five), { a: 10, b: 6, c: 8, d: 8, e: 8 })
assert.equal(total(accelerate, five), 40)

// Before this change one website could take all 40. Now a website nobody set up yet keeps its part.
assert.deepEqual(shares(accelerate, [site('a'), site('b'), site('c'), site('d'), site('e')]), { a: 8, b: 8, c: 8, d: 8, e: 8 })
assert.deepEqual(shares(accelerate, [site('only')]), { only: 40 }, 'one website gets the whole plan, as before')

// What does not divide evenly goes to the oldest websites, one each.
assert.deepEqual(shares(12, [site('a'), site('b'), site('c'), site('d'), site('e')]), { a: 3, b: 3, c: 2, d: 2, e: 2 })
assert.deepEqual(shares(4, [site('a'), site('b'), site('c')]), { a: 2, b: 1, c: 1 })

// Autopilot paused and no number: nothing, and it does not take part in the split. A chosen number is kept.
assert.deepEqual(shares(12, [site('a'), site('paused', null, false), site('c')]), { a: 6, paused: 0, c: 6 })
assert.deepEqual(shares(12, [site('a'), site('paused', 5, false), site('c')]), { a: 4, paused: 5, c: 3 })
assert.deepEqual(shares(12, [site('paused', null, false)]), { paused: 0 })

// Choosing 0 means none, and is not the same as not choosing.
assert.deepEqual(shares(12, [site('a', 0), site('b')]), { a: 0, b: 12 })
assert.deepEqual(shares(12, [site('a', 12), site('b')]), { a: 12, b: 0 }, 'nothing left over to split')

// Numbers that add up to more than the plan (the plan was made smaller): the oldest websites are served first.
assert.deepEqual(shares(12, [site('a', 20), site('b', 6), site('c')]), { a: 12, b: 0, c: 0 })
assert.deepEqual(shares(12, [site('a', 8), site('b', 8), site('c', 8)]), { a: 8, b: 4, c: 0 })
assert.deepEqual(shares(12, [site('a', -3), site('b', 2.9)]), { a: 0, b: 2 }, 'a bad stored number never goes negative or fractional')
assert.deepEqual(shares(0, [site('a', 5), site('b')]), { a: 0, b: 0 })
assert.deepEqual(shares(12, []), {})

// Whatever is chosen, the websites together never get more than the plan includes, and never less when someone can take it.
for (const quota of Object.values(PLANS).map(p => p.articlesPerMonth)) {
  for (const sites of [
    [site('a')], [site('a', 3), site('b')], [site('a', 99), site('b', 99)], [site('a', 1), site('b', null, false), site('c'), site('d', 2)],
    [site('a'), site('b'), site('c'), site('d'), site('e'), site('f'), site('g')]
  ]) {
    assert.ok(total(quota, sites) <= quota, `over the plan with ${quota}`)
    if (sites.some(s => s.chosen === null && s.autopilot)) assert.equal(total(quota, sites), quota, `the whole plan is shared out with ${quota}`)
  }
}

// ---------- The box on a website's calendar ----------
assert.deepEqual(shareSummary(accelerate, five, 'a'), { chosen: 10, effective: 10, others: 30, assignedToOthers: 6, unassigned: 24 })
// C chose nothing: it has its equal part, and could have up to 8 + 16 = 24 (the plan less what A and B chose).
const c = shareSummary(accelerate, five, 'c')
assert.deepEqual(c, { chosen: null, effective: 8, others: 32, assignedToOthers: 16, unassigned: 16 })
assert.equal(c.effective + c.unassigned, accelerate - 16)
assert.deepEqual(shareSummary(accelerate, [site('only')], 'only'), { chosen: null, effective: 40, others: 0, assignedToOthers: 0, unassigned: 0 })
// A number the plan no longer has room for is shown as what the website really gets.
assert.deepEqual(shareSummary(12, [site('a', 20), site('b', 6)], 'a'), { chosen: 12, effective: 12, others: 0, assignedToOthers: 0, unassigned: 0 })
assert.deepEqual(shareSummary(12, [site('a', 20), site('b', 6)], 'b'), { chosen: 0, effective: 0, others: 12, assignedToOthers: 12, unassigned: 0 })
assert.deepEqual(shareSummary(12, [site('a', 4)], 'gone'), { chosen: null, effective: 0, others: 12, assignedToOthers: 4, unassigned: 8 })

// ---------- Days ----------
// 11 December 2026 is a Friday; December has 31 days.
assert.deepEqual([isoWeekday('2026-12-11'), isoWeekday('2026-12-13'), isoWeekday('2026-12-14')], [5, 7, 1])
assert.deepEqual([lastDayOfMonth('2026-12'), lastDayOfMonth('2027-02'), lastDayOfMonth('2028-02'), lastDayOfMonth('2027-04')], ['2026-12-31', '2027-02-28', '2028-02-29', '2027-04-30'])
const december = { from: '2026-12-11', to: '2026-12-31' }

// ---------- Chosen days of the week ----------
const monWedFri = { type: 'weekdays', days: [1, 3, 5] }
// Today counts when it is one of the days.
assert.deepEqual(articleDates(monWedFri, { ...december, count: 3 }), ['2026-12-11', '2026-12-14', '2026-12-16'])
// More wanted than the month has days for: only the ones that fit are planned.
assert.deepEqual(articleDates(monWedFri, { ...december, count: 20 }),
  ['2026-12-11', '2026-12-14', '2026-12-16', '2026-12-18', '2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'])
assert.deepEqual(articleDates(monWedFri, { from: '2026-12-20', to: '2026-12-31', count: 10 }), ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'])
// A day that already has an article of this website is left out, and the next fitting day is used.
assert.deepEqual(articleDates(monWedFri, { ...december, count: 3, busy: ['2026-12-14', '2026-12-15'] }), ['2026-12-11', '2026-12-16', '2026-12-18'])
assert.deepEqual(articleDates({ type: 'weekdays', days: [7] }, { ...december, count: 9 }), ['2026-12-13', '2026-12-20', '2026-12-27'])
assert.deepEqual(articleDates({ type: 'weekdays', days: [1, 2, 3, 4, 5, 6, 7] }, { from: '2026-12-29', to: '2026-12-31', count: 9 }), ['2026-12-29', '2026-12-30', '2026-12-31'])

// ---------- Every N days ----------
const weekly = { type: 'interval', every: 7 }
// No earlier article: it starts today.
assert.deepEqual(articleDates(weekly, { ...december, count: 5 }), ['2026-12-11', '2026-12-18', '2026-12-25'])
assert.deepEqual(articleDates(weekly, { ...december, count: 2 }), ['2026-12-11', '2026-12-18'])
// It carries on from the website's latest article, so the rhythm holds...
assert.deepEqual(articleDates(weekly, { ...december, count: 5, last: '2026-12-08' }), ['2026-12-15', '2026-12-22', '2026-12-29'])
// ...also into a new month...
assert.deepEqual(articleDates(weekly, { from: '2027-01-01', to: '2027-01-31', count: 10, last: '2026-12-29' }), ['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26'])
// ...but an article from long ago does not hold it back.
assert.deepEqual(articleDates(weekly, { ...december, count: 2, last: '2026-11-01' }), ['2026-12-11', '2026-12-18'])
assert.deepEqual(articleDates(weekly, { ...december, count: 2, last: '2026-12-04' }), ['2026-12-11', '2026-12-18'], 'exactly N days ago: today')
// A taken day is skipped, not moved, so the rhythm stays.
assert.deepEqual(articleDates(weekly, { from: '2026-12-01', to: '2026-12-31', count: 5, busy: ['2026-12-08'] }), ['2026-12-01', '2026-12-15', '2026-12-22', '2026-12-29'])
// Pressed again later in the month, after a first planning on the 1st, 8th, 15th and 22nd: it adds the 29th, not days in between.
assert.deepEqual(articleDates(weekly, { from: '2026-12-03', to: '2026-12-31', count: 3, busy: ['2026-12-08', '2026-12-15', '2026-12-22'], last: '2026-12-01' }), ['2026-12-29'])
assert.deepEqual(articleDates({ type: 'interval', every: 2 }, { from: '2026-12-27', to: '2026-12-31', count: 9 }), ['2026-12-27', '2026-12-29', '2026-12-31'])
assert.deepEqual(articleDates({ type: 'interval', every: 30 }, { from: '2026-12-01', to: '2026-12-31', count: 9 }), ['2026-12-01', '2026-12-31'])

// ---------- One a day ----------
const daily = { type: 'daily' }
assert.deepEqual(articleDates(daily, { ...december, count: 3 }), ['2026-12-11', '2026-12-12', '2026-12-13'])
assert.deepEqual(articleDates(daily, { from: '2026-12-29', to: '2026-12-31', count: 5 }), ['2026-12-29', '2026-12-30', '2026-12-31'], 'the month ends')
assert.deepEqual(articleDates(daily, { from: '2026-12-29', to: '2026-12-31', count: 5, busy: new Set(['2026-12-30']) }), ['2026-12-29', '2026-12-31'])
assert.equal(articleDates(daily, { from: '2026-12-01', to: '2026-12-31', count: 40 }).length, 31, 'one a day is never two a day')
// The last article does not matter for these two.
assert.deepEqual(articleDates(daily, { ...december, count: 1, last: '2026-12-10' }), ['2026-12-11'])
assert.deepEqual(articleDates(monWedFri, { ...december, count: 1, last: '2026-12-10' }), ['2026-12-11'])

// ---------- Nothing to plan ----------
for (const s of [monWedFri, weekly, daily, null]) {
  assert.deepEqual(articleDates(s, { ...december, count: 0 }), [])
  assert.deepEqual(articleDates(s, { ...december, count: -2 }), [])
}
// The person's today is already in the next month: no day of a schedule is left in this one.
for (const s of [monWedFri, weekly, daily]) assert.deepEqual(articleDates(s, { from: '2027-01-01', to: '2026-12-31', count: 3 }), [])
// Every date is in the month and none is given twice.
for (const s of [monWedFri, weekly, daily, { type: 'interval', every: 3 }, { type: 'weekdays', days: [2, 6] }]) {
  for (let d = 1; d <= 31; d++) {
    const from = `2026-12-${String(d).padStart(2, '0')}`
    const dates = articleDates(s, { from, to: '2026-12-31', count: 40, last: '2026-11-28' })
    assert.ok(dates.every(x => x >= from && x <= '2026-12-31'), `${scheduleText(s)} from ${from}`)
    assert.equal(new Set(dates).size, dates.length)
    assert.deepEqual(dates, [...dates].sort())
  }
}

// ---------- No schedule: the even spread planning always used ----------
// From tomorrow (the 12th) to the 31st is 20 days; 4 articles land in the middle of each quarter.
assert.deepEqual(articleDates(null, { from: '2026-12-12', to: '2026-12-31', count: 4 }), ['2026-12-14', '2026-12-19', '2026-12-24', '2026-12-29'])
assert.deepEqual(articleDates(null, { from: '2026-12-02', to: '2026-12-31', count: 1 }), ['2026-12-17'])
// The spread gives every date asked for, as before, also when the month is nearly over.
assert.deepEqual(articleDates(null, { from: '2026-12-31', to: '2026-12-31', count: 3 }), ['2026-12-31', '2026-12-31', '2026-12-31'])
assert.deepEqual(articleDates(null, { from: '2027-01-01', to: '2026-12-31', count: 2 }), ['2026-12-31', '2026-12-31'], 'tomorrow is next month: the last day')
// The same dates as the function it replaces (spreadDates in articles.service.ts), for every day of a month.
const oldSpread = (now, n) => {
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
  let first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
  if (first > last) first = last
  const days = Math.round((last.getTime() - first.getTime()) / 86400_000) + 1
  return Array.from({ length: n }, (_, i) => new Date(first.getTime() + Math.floor((i + 0.5) * days / n) * 86400_000).toISOString().slice(0, 10))
}
for (const month of ['2026-12', '2027-02', '2028-02']) {
  const to = lastDayOfMonth(month)
  for (let d = 1; d <= Number(to.slice(8)); d++) {
    const now = new Date(`${month}-${String(d).padStart(2, '0')}T15:00:00Z`)
    const tomorrow = new Date(now.getTime() + 86400_000).toISOString().slice(0, 10)
    for (const n of [1, 4, 12, 40]) assert.deepEqual(articleDates(null, { from: tomorrow, to, count: n }), oldSpread(now, n), `${month}-${d}, ${n} articles`)
  }
}

// ---------- A stored schedule ----------
assert.deepEqual(cleanSchedule({ type: 'weekdays', days: [5, 1, 3, 3] }), { type: 'weekdays', days: [1, 3, 5] })
assert.deepEqual(cleanSchedule({ type: 'interval', every: 7 }), { type: 'interval', every: 7 })
assert.deepEqual(cleanSchedule({ type: 'daily', extra: 1 }), { type: 'daily' })
for (const bad of [null, undefined, '', 'daily', 7, [], {}, { type: 'weekly' }, { type: 'weekdays' }, { type: 'weekdays', days: [] }, { type: 'weekdays', days: [0, 8, 1.5] },
  { type: 'interval' }, { type: 'interval', every: 1 }, { type: 'interval', every: 31 }, { type: 'interval', every: 2.5 }, { type: 'interval', every: 'x' }]) {
  assert.equal(cleanSchedule(bad), null, JSON.stringify(bad))
}
assert.deepEqual(ARTICLE_INTERVAL, { min: 2, max: 30 })

assert.equal(scheduleText(monWedFri), 'every Monday, Wednesday and Friday')
assert.equal(scheduleText({ type: 'weekdays', days: [2] }), 'every Tuesday')
assert.equal(scheduleText({ type: 'weekdays', days: [6, 7] }), 'every Saturday and Sunday')
assert.equal(scheduleText(weekly), 'every 7 days')
assert.equal(scheduleText(daily), 'one a day')
assert.equal(scheduleText(null), 'spread evenly over the month')

// The schedule the step starts from for a website that has none: the number spread over the month.
assert.deepEqual(suggestSchedule(4, 30), { type: 'interval', every: 7 })
assert.deepEqual(suggestSchedule(12, 31), { type: 'interval', every: 2 })
assert.deepEqual(suggestSchedule(8, 31), { type: 'interval', every: 3 })
assert.deepEqual(suggestSchedule(16, 31), { type: 'daily' })
assert.deepEqual(suggestSchedule(40, 31), { type: 'daily' })
assert.deepEqual(suggestSchedule(1, 31), { type: 'interval', every: 30 })
assert.deepEqual(suggestSchedule(0, 30), { type: 'interval', every: 30 })
for (let n = 0; n <= 40; n++) assert.deepEqual(cleanSchedule(suggestSchedule(n, 28)), suggestSchedule(n, 28), 'always a schedule that can be saved')

// ---------- What the step sends ----------
const ok = v => articleShareSchema.safeParse(v)
const body = { domain: 'https://www.Shop.com/', articles: 10, schedule: { type: 'weekdays', days: [5, 1, 3, 1] } }
assert.deepEqual(ok(body).data, { domain: 'shop.com', articles: 10, schedule: { type: 'weekdays', days: [1, 3, 5] } })
assert.deepEqual(ok({ ...body, articles: 0, schedule: { type: 'daily' } }).data.schedule, { type: 'daily' })
assert.deepEqual(ok({ ...body, schedule: { type: 'interval', every: 7 } }).data.schedule, { type: 'interval', every: 7 })
assert.equal(ok({ ...body, articles: MAX_PLAN_ARTICLES }).success, true)
const refused = (v, message) => {
  const r = ok(v)
  assert.equal(r.success, false, JSON.stringify(v))
  if (message) assert.equal(r.error.issues[0].message, message)
}
refused({ ...body, articles: MAX_PLAN_ARTICLES + 1 }, `No plan includes more than ${MAX_PLAN_ARTICLES} articles a month.`)
refused({ ...body, articles: -1 }, 'Please enter a whole number of articles.')
refused({ ...body, articles: 2.5 }, 'Please enter a whole number of articles.')
refused({ ...body, articles: '5' }, 'Please enter a whole number of articles.')
refused({ ...body, schedule: { type: 'weekdays', days: [] } }, 'Pick at least one day of the week.')
refused({ ...body, schedule: { type: 'weekdays', days: [0] } })
refused({ ...body, schedule: { type: 'weekdays', days: [8] } })
refused({ ...body, schedule: { type: 'interval', every: 1 } }, 'Choose a number of days from 2 to 30.')
refused({ ...body, schedule: { type: 'interval', every: 31 } }, 'Choose a number of days from 2 to 30.')
refused({ ...body, schedule: { type: 'interval' } }, 'Choose a number of days from 2 to 30.')
refused({ ...body, schedule: { type: 'monthly' } }, 'Please choose a schedule.')
refused({ ...body, schedule: null })
refused({ domain: 'shop.com', articles: 4 })
// Everything the schema lets through is a schedule the planner understands.
for (const schedule of [{ type: 'weekdays', days: [7, 1] }, { type: 'interval', every: 2 }, { type: 'interval', every: 30 }, { type: 'daily' }]) {
  const parsed = ok({ ...body, schedule }).data.schedule
  assert.deepEqual(cleanSchedule(parsed), parsed)
}

// "Plan my month" sends the person's own today; the other buttons that share this schema send none.
assert.deepEqual(planArticlesSchema.parse({ domain: 'shop.com', from: '2026-12-11' }), { domain: 'shop.com', keywords: [], from: '2026-12-11' })
assert.deepEqual(planArticlesSchema.parse({ domain: 'shop.com', keywords: ['baby stroller'] }), { domain: 'shop.com', keywords: ['baby stroller'] })
assert.equal(planArticlesSchema.safeParse({ domain: 'shop.com', from: 'today' }).success, false)

// ---------- "Add to calendar" in the keyword picker: a schedule that runs over several months ----------
// It looks 120 days ahead of the person's today. 11 December 2026 + 120 days is 10 April 2027.
assert.equal(KEYWORD_PLAN_DAYS, 120)
const ahead = { from: '2026-12-11', to: '2027-04-10' }
assert.deepEqual(monthsBetween(ahead.from, ahead.to), ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04'])
assert.deepEqual(monthsBetween('2026-12-01', '2026-12-31'), ['2026-12'])
assert.deepEqual(monthsBetween('2026-11-30', '2027-01-01'), ['2026-11', '2026-12', '2027-01'])
assert.deepEqual(monthsBetween('2027-01-01', '2026-12-31'), [])

// What a month still takes: the website's own number less what it has, and never more than the plan has free.
assert.equal(monthRoom(10, 4, 40, 20), 6)
assert.equal(monthRoom(10, 4, 40, 38), 2, 'the plan has only 2 free')
assert.equal(monthRoom(10, 12, 40, 20), 0, 'the website is over its number')
assert.equal(monthRoom(10, 0, 40, 45), 0, 'the plan is over (a testing account)')
assert.equal(monthRoom(0, 0, 40, 0), 0, 'no number set aside')

// The owner's own example: 8 keywords, every 7 days from today. "Plan my month" would fit 3 before the month ends;
// here the schedule carries on into January.
const plenty = { '2026-12': 20, '2027-01': 20, '2027-02': 20, '2027-03': 20, '2027-04': 20 }
assert.deepEqual(articleDates(weekly, { ...ahead, count: 8, room: plenty }),
  ['2026-12-11', '2026-12-18', '2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29'])
// A month takes no more than it has room for; the rest go to the next month with room.
assert.deepEqual(articleDates(daily, { ...ahead, count: 8, room: { '2026-12': 3, '2027-01': 10 } }),
  ['2026-12-11', '2026-12-12', '2026-12-13', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
// A full month in between is skipped.
assert.deepEqual(articleDates(daily, { ...ahead, count: 4, room: { '2026-12': 0, '2027-01': 2, '2027-02': 0, '2027-03': 5 } }),
  ['2027-01-01', '2027-01-02', '2027-03-01', '2027-03-02'])
// "Every N days" keeps its rhythm across a full month: the days it would have used there are skipped, not moved.
assert.deepEqual(articleDates(weekly, { ...ahead, count: 5, room: { '2026-12': 2, '2027-01': 0, '2027-02': 3 } }),
  ['2026-12-11', '2026-12-18', '2027-02-05', '2027-02-12', '2027-02-19'])
// Chosen weekdays; a month that is not listed takes nothing, so fewer dates than asked come back.
assert.deepEqual(articleDates(monWedFri, { ...ahead, count: 6, room: { '2026-12': 2, '2027-01': 2 } }),
  ['2026-12-11', '2026-12-14', '2027-01-01', '2027-01-04'])
// The days ahead end: every 30 days fits 5 times in 120 days, whatever the room.
assert.deepEqual(articleDates({ type: 'interval', every: 30 }, { ...ahead, count: 8, room: plenty }),
  ['2026-12-11', '2027-01-10', '2027-02-09', '2027-03-11', '2027-04-10'])
// A day that already has an article is skipped and takes none of the month's room.
assert.deepEqual(articleDates(daily, { ...ahead, count: 5, busy: ['2026-12-12'], room: { '2026-12': 2 } }), ['2026-12-11', '2026-12-13'])
assert.deepEqual(articleDates(daily, { ...ahead, count: 3, room: {} }), [], 'no month has room')
// The room that is passed in is not changed, and without a schedule it is not read.
const given = { '2026-12': 1, '2027-01': 1 }
articleDates(daily, { ...ahead, count: 2, room: given })
assert.deepEqual(given, { '2026-12': 1, '2027-01': 1 })
assert.deepEqual(articleDates(null, { from: '2026-12-12', to: '2026-12-31', count: 4, room: {} }), ['2026-12-14', '2026-12-19', '2026-12-24', '2026-12-29'])
// With room every date is still inside the days ahead, in order, and no month gets more than its room.
for (const s of [monWedFri, weekly, daily, { type: 'interval', every: 3 }]) {
  const room = { '2026-12': 4, '2027-01': 0, '2027-02': 7, '2027-03': 1, '2027-04': 2 }
  const dates = articleDates(s, { ...ahead, count: 10, last: '2026-12-09', busy: ['2026-12-14', '2027-02-01'], room })
  assert.ok(dates.every(x => x >= ahead.from && x <= ahead.to))
  assert.deepEqual(dates, [...new Set(dates)].sort())
  for (const [month, n] of Object.entries(room)) assert.ok(dates.filter(d => d.startsWith(month)).length <= n, `${scheduleText(s)} in ${month}`)
  assert.ok(!dates.includes('2026-12-14') && !dates.includes('2027-02-01'))
}

// What the step and the server both work the days out from.
const roomOf = (months, more = {}) => ({ ...ahead, months: months.map(([month, room]) => ({ month, room, number: 10, taken: 10 - room })), busy: [], last: null, schedule: null, ...more })
const decemberNearlyFull = roomOf([['2026-12', 3], ['2027-01', 10], ['2027-02', 10], ['2027-03', 10], ['2027-04', 10]], { busy: ['2026-12-12'], last: '2026-12-08' })
assert.deepEqual(keywordDates(daily, decemberNearlyFull, 8),
  ['2026-12-11', '2026-12-13', '2026-12-14', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
// "Every 7 days" carries on from the website's latest article (the 8th), also here.
assert.deepEqual(keywordDates(weekly, decemberNearlyFull, 5), ['2026-12-15', '2026-12-22', '2026-12-29', '2027-01-05', '2027-01-12'])
assert.deepEqual(keywordDates(monWedFri, decemberNearlyFull, 1), ['2026-12-11'], 'one keyword: the first day of the schedule')
assert.deepEqual(keywordDates(daily, roomOf([['2026-12', 0], ['2027-01', 0]]), 8), [], 'every coming month is full')
assert.deepEqual(keywordDates(daily, roomOf([['2026-12', 0], ['2027-01', 2]]), 8), ['2027-01-01', '2027-01-02'], 'only what fits')

// ---------- The schedule picker's form ----------
assert.deepEqual(scheduleForm(null), { type: 'daily', days: [1, 3, 5], every: 7 })
assert.deepEqual(scheduleForm(null, 'interval'), { type: 'interval', days: [1, 3, 5], every: 7 })
assert.deepEqual(scheduleForm({ type: 'weekdays', days: [2, 4] }), { type: 'weekdays', days: [2, 4], every: 7 })
assert.deepEqual(scheduleForm({ type: 'interval', every: 3 }), { type: 'interval', days: [1, 3, 5], every: 3 })
for (const s of [monWedFri, weekly, daily, { type: 'interval', every: 30 }, { type: 'weekdays', days: [7] }]) {
  assert.deepEqual(formSchedule(scheduleForm(s)), s)
  assert.equal(scheduleFormError(scheduleForm(s)), '')
}
// What is typed for the other choices does not matter.
assert.deepEqual(formSchedule({ type: 'interval', days: [], every: 3 }), { type: 'interval', every: 3 })
assert.deepEqual(formSchedule({ type: 'weekdays', days: [5, 1, 5], every: 99 }), { type: 'weekdays', days: [1, 5] })
assert.deepEqual(formSchedule({ type: 'daily', days: [], every: 0 }), { type: 'daily' })
// Not a schedule yet: no day ticked, or the box emptied or out of range.
assert.equal(formSchedule({ type: 'weekdays', days: [], every: 7 }), null)
assert.equal(scheduleFormError({ type: 'weekdays', days: [], every: 7 }), 'Pick at least one day of the week.')
for (const every of ['', 0, 1, 31, 2.5]) {
  assert.equal(formSchedule({ type: 'interval', days: [1], every }), null, `every ${every}`)
  assert.equal(scheduleFormError({ type: 'interval', days: [1], every }), 'Choose a number of days from 2 to 30.')
}
// The tick box "use this schedule every month" is only offered when the choice differs from the saved one.
assert.equal(sameSchedule(monWedFri, { type: 'weekdays', days: [5, 3, 1] }), true)
assert.equal(sameSchedule(weekly, { type: 'interval', every: 7 }), true)
assert.equal(sameSchedule(null, null), true)
assert.equal(sameSchedule(daily, null), false)
assert.equal(sameSchedule(weekly, { type: 'interval', every: 3 }), false)
assert.equal(sameSchedule(monWedFri, weekly), false)

// ---------- What the "Add to calendar" step sends ----------
const kw = { domain: 'Shop.com', keywords: [' baby stroller '], schedule: { type: 'daily' } }
assert.deepEqual(keywordArticlesSchema.parse(kw), { domain: 'shop.com', keywords: ['baby stroller'], schedule: { type: 'daily' }, remember: false })
assert.deepEqual(keywordArticlesSchema.parse({ ...kw, schedule: { type: 'weekdays', days: [5, 1] }, from: '2026-12-11', remember: true }),
  { domain: 'shop.com', keywords: ['baby stroller'], schedule: { type: 'weekdays', days: [1, 5] }, from: '2026-12-11', remember: true })
const kwRefused = (v, message) => {
  const r = keywordArticlesSchema.safeParse(v)
  assert.equal(r.success, false, JSON.stringify(v))
  if (message) assert.equal(r.error.issues[0].message, message)
}
kwRefused({ ...kw, keywords: [] }, 'Pick at least one keyword.')
kwRefused({ ...kw, keywords: Array.from({ length: 11 }, (_, i) => `keyword ${i}`) }, 'Add up to 10 keywords at a time.')
kwRefused({ domain: 'shop.com', keywords: ['baby stroller'] })
kwRefused({ ...kw, schedule: { type: 'interval', every: 1 } }, 'Choose a number of days from 2 to 30.')
kwRefused({ ...kw, schedule: { type: 'weekdays', days: [] } }, 'Pick at least one day of the week.')
kwRefused({ ...kw, from: 'today' }, 'Please pick a date.')
kwRefused({ ...kw, remember: 'yes' })
assert.deepEqual(articleRoomQuerySchema.parse({ domain: 'shop.com' }), { domain: 'shop.com' })
assert.deepEqual(articleRoomQuerySchema.parse({ domain: 'shop.com', from: '2026-12-11' }), { domain: 'shop.com', from: '2026-12-11' })
assert.equal(articleRoomQuerySchema.safeParse({ domain: 'shop.com', from: '11/12/2026' }).success, false)

console.log('article share: all checks passed')
