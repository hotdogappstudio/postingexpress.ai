// Checks the period of the Traffic & Rivals page (shared/utils/trafficPeriod.ts): which days a ready-made period or
// two picked dates stand for, the stretch before them that the change is shown against, the weekly points of a long
// chart, the two stretches the "Since your first article" card compares, and what the server accepts in the address.
// No Google, no database and no AI are used. Run: npm run test:traffic
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'traffic-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

const {
  TRAFFIC_DEFAULT_DAYS, TRAFFIC_HISTORY_DAYS, SEARCH_LAG_DAYS, ANALYTICS_LAG_DAYS, GOOGLE_AI_SINCE, TRAFFIC_PRESETS, TRAFFIC_WEEKLY_FROM, IMPACT_DAYS,
  TRAFFIC_ROWS_MAX, TRAFFIC_TOP_ROWS,
  dayCount, daysIn, earliestTrafficDay, periodQuery, periodOf, periodKey, cleanCustomPeriod, periodRange, priorRange, changePct, trafficChart, impactWindows, mostVisited
} = await load('./shared/utils/trafficPeriod.ts', 'trafficPeriod')
const { trafficPeriodQuerySchema, trafficRowsQuerySchema } = await load('./shared/utils/schemas.ts', 'schemas')

// Every check happens "on" 28 December 2026, in the afternoon.
const NOW = Date.parse('2026-12-28T15:00:00Z')

// ---------- Counting days ----------
assert.equal(dayCount({ start: '2026-12-01', end: '2026-12-01' }), 1)
assert.equal(dayCount({ start: '2026-12-01', end: '2026-12-28' }), 28)
assert.equal(dayCount({ start: '2024-02-28', end: '2024-03-01' }), 3, 'a leap day is counted')
assert.deepEqual(daysIn({ start: '2026-12-30', end: '2027-01-02' }), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
assert.deepEqual(daysIn({ start: '2026-12-02', end: '2026-12-01' }), [], 'a range the wrong way round has no days')
assert.equal(earliestTrafficDay(NOW), '2025-09-04')
assert.equal(dayCount({ start: earliestTrafficDay(NOW), end: '2026-12-28' }), TRAFFIC_HISTORY_DAYS + 1)

// ---------- The ready-made periods ----------
assert.deepEqual(TRAFFIC_PRESETS.map(p => p.days), [7, 28, 90, 180, 365])
assert.deepEqual(TRAFFIC_PRESETS.map(p => p.label), ['1 week', '1 month', '3 months', '6 months', '1 year'])
assert.ok(TRAFFIC_PRESETS.some(p => p.days === TRAFFIC_DEFAULT_DAYS), 'the usual period is one of the choices')
// Search Console is two days behind, Analytics one: the same choice ends on another day for each.
assert.deepEqual(periodRange({ days: 28 }, SEARCH_LAG_DAYS, NOW), { start: '2026-11-29', end: '2026-12-26' })
assert.deepEqual(periodRange({ days: 28 }, ANALYTICS_LAG_DAYS, NOW), { start: '2026-11-30', end: '2026-12-27' })
assert.deepEqual(periodRange({ days: 7 }, SEARCH_LAG_DAYS, NOW), { start: '2026-12-20', end: '2026-12-26' })
for (const { days } of TRAFFIC_PRESETS) {
  const range = periodRange({ days }, SEARCH_LAG_DAYS, NOW)
  assert.equal(dayCount(range), days)
  assert.ok(range.start >= earliestTrafficDay(NOW), `${days} days start inside what Google keeps`)
}
// More days than Google keeps: as many as it has, and never a day before the first one.
const all = periodRange({ days: 5000 }, SEARCH_LAG_DAYS, NOW)
assert.equal(all.start, earliestTrafficDay(NOW))
assert.equal(all.end, '2026-12-26')
assert.equal(dayCount(periodRange({ days: 0 }, SEARCH_LAG_DAYS, NOW)), 1)

// ---------- Two picked dates ----------
assert.deepEqual(periodRange({ start: '2026-12-01', end: '2026-12-20' }, SEARCH_LAG_DAYS, NOW), { start: '2026-12-01', end: '2026-12-20' })
// A day without numbers yet is left out; a day Google no longer keeps too.
assert.deepEqual(periodRange({ start: '2026-12-01', end: '2026-12-28' }, SEARCH_LAG_DAYS, NOW), { start: '2026-12-01', end: '2026-12-26' })
assert.deepEqual(periodRange({ start: '2026-12-01', end: '2026-12-28' }, ANALYTICS_LAG_DAYS, NOW), { start: '2026-12-01', end: '2026-12-27' })
assert.deepEqual(periodRange({ start: '2020-01-01', end: '2026-01-31' }, SEARCH_LAG_DAYS, NOW), { start: '2025-09-04', end: '2026-01-31' })
// Both dates after the last day with numbers: that one day.
assert.deepEqual(periodRange({ start: '2026-12-27', end: '2026-12-28' }, SEARCH_LAG_DAYS, NOW), { start: '2026-12-26', end: '2026-12-26' })
// Both dates too long ago: the first day Google keeps.
assert.deepEqual(periodRange({ start: '2020-01-01', end: '2020-02-01' }, SEARCH_LAG_DAYS, NOW), { start: '2025-09-04', end: '2025-09-04' })

assert.deepEqual(cleanCustomPeriod('2026-12-01', '2026-12-20', NOW), { start: '2026-12-01', end: '2026-12-20' })
assert.deepEqual(cleanCustomPeriod('2026-12-20', '2026-12-20', NOW), { start: '2026-12-20', end: '2026-12-20' }, 'one day is a period')
assert.deepEqual(cleanCustomPeriod('2020-01-01', '2027-06-01', NOW), { start: '2025-09-04', end: '2026-12-28' }, 'kept to the days Google can have')
assert.equal(cleanCustomPeriod('2026-12-20', '2026-12-01', NOW), null, 'the start after the end')
assert.equal(cleanCustomPeriod('', '2026-12-01', NOW), null)
assert.equal(cleanCustomPeriod('2026-02-31', '2026-12-01', NOW), null, 'not a real day')
assert.equal(cleanCustomPeriod(undefined, undefined, NOW), null)

// ---------- To the server and back ----------
assert.deepEqual(periodQuery({ days: 90 }), { days: 90 })
assert.deepEqual(periodQuery({ start: '2026-12-01', end: '2026-12-20' }), { start: '2026-12-01', end: '2026-12-20' })
assert.deepEqual(periodOf({}), { days: TRAFFIC_DEFAULT_DAYS }, 'no period asked for is the usual 28 days')
assert.deepEqual(periodOf({ days: 7 }), { days: 7 })
assert.deepEqual(periodOf({ days: 99999 }), { days: TRAFFIC_HISTORY_DAYS })
assert.deepEqual(periodOf({ days: 0 }), { days: TRAFFIC_DEFAULT_DAYS })
assert.deepEqual(periodOf({ days: 2.5 }), { days: TRAFFIC_DEFAULT_DAYS })
assert.deepEqual(periodOf({ start: '2026-12-01', end: '2026-12-20' }), { start: '2026-12-01', end: '2026-12-20' })
assert.deepEqual(periodOf({ days: 7, start: '2026-12-01', end: '2026-12-20' }), { start: '2026-12-01', end: '2026-12-20' }, 'picked dates win')
assert.deepEqual(periodOf({ start: '2026-12-20', end: '2026-12-01' }), { days: TRAFFIC_DEFAULT_DAYS })
assert.deepEqual(periodOf({ start: '2026-12-01' }), { days: TRAFFIC_DEFAULT_DAYS })
assert.equal(periodKey({ days: 28 }), 'd28')
assert.notEqual(periodKey({ days: 28 }), periodKey({ days: 90 }))
assert.notEqual(periodKey({ start: '2026-12-01', end: '2026-12-20' }), periodKey({ start: '2026-12-01', end: '2026-12-21' }))

const ask = (schema, query) => schema.safeParse(query)
assert.deepEqual(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com' }).data, { domain: 'yourshop.com' }, 'the other pages send no period')
assert.deepEqual(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', days: '90' }).data, { domain: 'yourshop.com', days: 90 }, 'an address holds text')
assert.deepEqual(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', start: '2026-12-01', end: '2026-12-20' }).data, { domain: 'yourshop.com', start: '2026-12-01', end: '2026-12-20' })
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', days: '0' }).success, false)
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', days: 'many' }).success, false)
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', days: String(TRAFFIC_HISTORY_DAYS + 1) }).success, false)
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', start: '2026-12-01' }).success, false, 'one date alone')
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', start: '2026-12-20', end: '2026-12-01' }).success, false)
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', start: '2026-02-31', end: '2026-12-01' }).success, false)
assert.equal(ask(trafficPeriodQuerySchema, { domain: 'yourshop.com', start: '2026-12-01\' or 1=1', end: '2026-12-20' }).success, false)
assert.equal(ask(trafficPeriodQuerySchema, { start: '2026-12-01', end: '2026-12-20' }).success, false, 'a website is always needed')
for (const by of ['query', 'page', 'ai']) assert.equal(ask(trafficRowsQuerySchema, { domain: 'yourshop.com', by, days: '28' }).data.by, by)
assert.equal(ask(trafficRowsQuerySchema, { domain: 'yourshop.com', days: '28' }).success, false, 'a list must say which one')
assert.equal(ask(trafficRowsQuerySchema, { domain: 'yourshop.com', by: 'country', days: '28' }).success, false)
assert.equal(ask(trafficRowsQuerySchema, { domain: 'yourshop.com', by: 'page', start: '2026-12-01' }).success, false)

// ---------- The stretch before, for the change ----------
const month = periodRange({ days: 28 }, SEARCH_LAG_DAYS, NOW)
assert.deepEqual(priorRange(month, earliestTrafficDay(NOW)), { start: '2026-11-01', end: '2026-11-28' })
assert.equal(dayCount(priorRange(month, earliestTrafficDay(NOW))), 28)
// A year has no year before it that Google still keeps: no change is shown rather than a wrong one.
assert.equal(priorRange(periodRange({ days: 365 }, SEARCH_LAG_DAYS, NOW), earliestTrafficDay(NOW)), null)
assert.deepEqual(priorRange(periodRange({ days: 180 }, SEARCH_LAG_DAYS, NOW), earliestTrafficDay(NOW)), { start: '2026-01-01', end: '2026-06-29' })
// Google's AI numbers start on one day: a stretch that reaches back before it cannot be compared with.
assert.equal(GOOGLE_AI_SINCE, '2026-05-18')
assert.deepEqual(priorRange({ start: '2026-06-15', end: '2026-07-12' }, GOOGLE_AI_SINCE), { start: '2026-05-18', end: '2026-06-14' }, 'starts on the very first day')
assert.equal(priorRange({ start: '2026-06-14', end: '2026-07-11' }, GOOGLE_AI_SINCE), null, 'one day too early')

assert.equal(changePct(150, 100), 50)
assert.equal(changePct(50, 100), -50)
assert.equal(changePct(100, 100), 0)
assert.equal(changePct(104, 99), 5)
assert.equal(changePct(10, 0), null, 'nothing before: no percent')
assert.equal(changePct(10, null), null)
assert.equal(changePct(10, undefined), null)

// ---------- The order of search words and pages ----------
// Like Google's answer for a small website: few words with visits, and the words without any in an order that says
// nothing about how often they were shown.
const asGoogleGave = [
  { key: 'postingexpress', clicks: 8, impressions: 50 },
  { key: 'ai crawler diagnostic tool', clicks: 0, impressions: 1 },
  { key: 'ai seo agency pricing', clicks: 0, impressions: 19 },
  { key: 'check seo', clicks: 0, impressions: 1 },
  { key: 'seo', clicks: 0, impressions: 35 },
  { key: 'seo express', clicks: 1, impressions: 24 }
]
assert.deepEqual(mostVisited(asGoogleGave, 4).map(r => r.key), ['postingexpress', 'seo express', 'seo', 'ai seo agency pricing'], 'visits first, then times shown')
assert.deepEqual(mostVisited(asGoogleGave, 10).slice(-2).map(r => r.key), ['ai crawler diagnostic tool', 'check seo'], 'rows that are equal keep the order Google gave them')
assert.equal(mostVisited(asGoogleGave, 10).length, 6, 'never more rows than there are')
assert.equal(asGoogleGave[1].key, 'ai crawler diagnostic tool', 'the list handed over is left as it was')
assert.deepEqual(mostVisited([], TRAFFIC_TOP_ROWS), [])
assert.ok(TRAFFIC_TOP_ROWS <= TRAFFIC_ROWS_MAX)

// ---------- The points of a chart ----------
const dailyOf = count => daysIn({ start: '2026-01-01', end: '2026-12-31' }).slice(0, count).map((date, i) => ({ date, value: i + 1 }))
const short = trafficChart(dailyOf(90))
assert.equal(short.weekly, false)
assert.equal(short.points.length, 90)
assert.equal(trafficChart(dailyOf(TRAFFIC_WEEKLY_FROM - 1)).weekly, false)
assert.deepEqual(trafficChart([]), { weekly: false, points: [] })

const half = trafficChart(dailyOf(180))
assert.equal(half.weekly, true)
assert.equal(half.points.length, 25, '180 days are 25 whole weeks and 5 days')
assert.equal(half.points.at(-1).date, '2026-06-23', 'a week is named after its first day, and the last week ends on the last day')
assert.equal(half.points.at(-1).value, 174 + 175 + 176 + 177 + 178 + 179 + 180)
assert.equal(half.points[0].date, '2026-01-06', 'the 5 days left over at the start are not drawn')
assert.equal(half.points.reduce((s, p) => s + p.value, 0), dailyOf(180).slice(5).reduce((s, d) => s + d.value, 0))
const year = trafficChart(dailyOf(365))
assert.equal(year.points.length, 52)
assert.equal(year.points[0].date, '2026-01-02')
assert.equal(trafficChart(dailyOf(TRAFFIC_WEEKLY_FROM)).weekly, true)

// ---------- "Since your first article" ----------
assert.equal(IMPACT_DAYS, 28)
// The latest 28 days (29 November to 26 December) must all lie after the day the article went live.
const ready = impactWindows('2026-11-28', NOW)
assert.equal(ready.state, 'ok')
assert.deepEqual(ready.before, { start: '2026-10-31', end: '2026-11-27' })
assert.deepEqual(ready.now, { start: '2026-11-29', end: '2026-12-26' })
assert.equal(dayCount(ready.before), IMPACT_DAYS)
assert.equal(dayCount(ready.now), IMPACT_DAYS)
assert.ok(ready.before.end < '2026-11-28' && ready.now.start > '2026-11-28', 'the day of the article is on neither side')

// One day later and the latest 28 days still hold the article's own day.
assert.deepEqual(impactWindows('2026-11-29', NOW), { state: 'waiting', readyOn: '2026-12-29' })
assert.deepEqual(impactWindows('2026-12-27', NOW), { state: 'waiting', readyOn: '2027-01-26' })
// On the day it says, the comparison is there.
assert.equal(impactWindows('2026-11-29', Date.parse('2026-12-29T00:30:00Z')).state, 'ok')
assert.equal(impactWindows('2026-11-29', Date.parse('2026-12-28T23:30:00Z')).state, 'waiting')

// Long ago, but the 28 days before it are still kept.
const old = impactWindows('2025-10-02', NOW)
assert.equal(old.state, 'ok')
assert.deepEqual(old.before, { start: '2025-09-04', end: '2025-10-01' })
assert.deepEqual(old.now, ready.now, 'the latest days do not depend on the article')
// One day earlier and Google no longer has the first of those days.
assert.deepEqual(impactWindows('2025-10-01', NOW), { state: 'too-old' })
assert.deepEqual(impactWindows('2024-01-01', NOW), { state: 'too-old' })

console.log('Traffic period: ready-made periods, picked dates, the stretch before, weekly chart points, the first-article comparison and the address checks OK')
