/**
 * The period the Traffic & Rivals page shows, and the days it stands for.
 *
 * A person picks a ready-made period ("3 months") or two dates on a calendar. Google's numbers arrive late (Search
 * Console about two days, Analytics one), so the same choice ends on a slightly different day for each of them, and
 * a page always says which days its numbers are for.
 *
 * Also here: the two stretches of time the "Since your first article" card compares.
 *
 * Everything is plain logic with no Google and no database in it, so it can be tested on its own
 * (scripts/test-traffic-period.mjs). Days are written YYYY-MM-DD and compared as text.
 */
import { addDays, isDay } from './adminRange'
import { phrase } from './phrases'

/** What every page showed before there was a choice, and what the other dashboard pages still show. */
export const TRAFFIC_DEFAULT_DAYS = 28
/** Search Console keeps 16 months of numbers. A little less, so the first day asked for is never just out of reach. */
export const TRAFFIC_HISTORY_DAYS = 480
/** Search Console's numbers are about two days behind, Analytics' one. */
export const SEARCH_LAG_DAYS = 2
export const ANALYTICS_LAG_DAYS = 1
/** Google has numbers for its AI answers (AI Overviews and AI Mode) from this day on, and none before it. */
export const GOOGLE_AI_SINCE = '2026-05-18'
/** The longest list a detail view shows. */
export const TRAFFIC_ROWS_MAX = 500
/** How many rows a card of the page shows ("Top search keywords", "Top pages"). */
export const TRAFFIC_TOP_ROWS = 10
/** A chart of this many days or more has one point a week: a point a day would be a thick blur. */
export const TRAFFIC_WEEKLY_FROM = 120
/** The "Since your first article" card compares this many days before the article with the latest ones. */
export const IMPACT_DAYS = 28

/**
 * The ready-made periods. "1 month" is 28 days (four whole weeks), so its numbers are the ones the rest of the
 * dashboard shows as "last 28 days".
 */
export const TRAFFIC_PRESETS = [
  { days: 7, label: phrase('1 week') },
  { days: 28, label: phrase('1 month') },
  { days: 90, label: phrase('3 months') },
  { days: 180, label: phrase('6 months') },
  { days: 365, label: phrase('1 year') }
] as const

/** What the person chose: the latest so many days, or the days between two dates (both counted). */
export type TrafficPeriod = { days: number } | { start: string; end: string }
export interface DayRange { start: string; end: string }

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10)
const later = (a: string, b: string) => (a > b ? a : b)
const earlier = (a: string, b: string) => (a < b ? a : b)

/** How many days a range covers, counting both ends. */
export const dayCount = (range: DayRange) => Math.round((Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / 86400_000) + 1
/** Every day of a range, the oldest first. */
export const daysIn = (range: DayRange): string[] => Array.from({ length: Math.max(0, dayCount(range)) }, (_, i) => addDays(range.start, i))
/** The first day Google still has numbers for. */
export const earliestTrafficDay = (now = Date.now()) => addDays(dayOf(now), -TRAFFIC_HISTORY_DAYS)

/** The choice as the page sends it to the server, and as the server reads it back. Anything unclear is the usual 28 days. */
export const periodQuery = (period: TrafficPeriod): { days: number } | { start: string; end: string } =>
  'days' in period ? { days: period.days } : { start: period.start, end: period.end }
export function periodOf(query: { days?: number; start?: string; end?: string }): TrafficPeriod {
  if (isDay(query.start) && isDay(query.end) && query.start <= query.end) return { start: query.start, end: query.end }
  return { days: Number.isInteger(query.days) && query.days! >= 1 ? Math.min(query.days!, TRAFFIC_HISTORY_DAYS) : TRAFFIC_DEFAULT_DAYS }
}
/** A short name for a choice, to tell the saved answers of different periods apart. */
export const periodKey = (period: TrafficPeriod) => ('days' in period ? `d${period.days}` : `${period.start}_${period.end}`)

/**
 * Two dates picked on the calendar, kept to the days Google can have numbers for: not before the first day it still
 * keeps, not after today. Null when they are not two dates in the right order.
 */
export function cleanCustomPeriod(start: unknown, end: unknown, now = Date.now()): { start: string; end: string } | null {
  if (!isDay(start) || !isDay(end) || start > end) return null
  const last = earlier(end, dayOf(now))
  const first = earlier(later(start, earliestTrafficDay(now)), last)
  return { start: first, end: last }
}

/**
 * The days a choice stands for, for numbers that are `lag` days behind. A ready-made period ends on the latest day
 * there are numbers for. Two picked dates are kept, except a day that has no numbers yet or is too long ago.
 */
export function periodRange(period: TrafficPeriod, lag: number, now = Date.now()): DayRange {
  const latest = addDays(dayOf(now), -lag)
  const earliest = earliestTrafficDay(now)
  if ('days' in period) {
    const days = Math.min(Math.max(1, Math.round(period.days)), TRAFFIC_HISTORY_DAYS - lag + 1)
    return { start: addDays(latest, -(days - 1)), end: latest }
  }
  const end = later(earlier(period.end, latest), earliest)
  return { start: earlier(later(period.start, earliest), end), end }
}

/**
 * The stretch of the same length right before a range, to show the change against. Null when it starts before
 * `earliest`, the first day there are numbers for: a change against half a period would be wrong.
 */
export function priorRange(range: DayRange, earliest: string): DayRange | null {
  const end = addDays(range.start, -1)
  const start = addDays(end, -(dayCount(range) - 1))
  return start < earliest ? null : { start, end }
}

/**
 * The first `keep` search words or pages: the most visits first, then the most often shown.
 * Google lists rows by visits and gives rows with the same visits in no order that means anything. On a website
 * where most search words brought no visit, a "top 10" straight from Google was the one word with visits and nine
 * picked by chance (measured on our own website in December 2026: they had been shown 83 times, the real top 10
 * had been shown 250 times). So far more rows than are shown are asked for, and put in order here.
 */
export const mostVisited = <T extends { clicks: number; impressions: number }>(rows: T[], keep: number): T[] =>
  [...rows].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, keep)

/** The change from `before` to `now` in whole percent. Null when there is nothing to compare with. */
export const changePct = (now: number, before: number | null | undefined): number | null =>
  before ? Math.round((now - before) / before * 100) : null

/**
 * The points of a chart. A short period has one a day. A long one has one a week (the total of seven days), counted
 * back from the last day, so every point is a whole week; the few days left over at the start are not drawn.
 */
export function trafficChart(daily: { date: string; value: number }[]): { weekly: boolean; points: { date: string; value: number }[] } {
  if (daily.length < TRAFFIC_WEEKLY_FROM) return { weekly: false, points: daily }
  const points: { date: string; value: number }[] = []
  for (let end = daily.length; end - 7 >= 0; end -= 7) {
    const week = daily.slice(end - 7, end)
    points.unshift({ date: week[0]!.date, value: week.reduce((sum, d) => sum + d.value, 0) })
  }
  return { weekly: true, points }
}

/**
 * The "Since your first article" card: Google visits of the latest 28 days against the 28 days before the website's
 * first article went live.
 *   waiting   the latest 28 days still hold days from before the article (or its own day); `readyOn` is the first
 *             day the comparison can be made.
 *   too-old   the article is so long ago that Google no longer has the days before it.
 */
export type ImpactWindows =
  | { state: 'waiting'; readyOn: string }
  | { state: 'too-old' }
  | { state: 'ok'; before: DayRange; now: DayRange }

export function impactWindows(firstArticleDay: string, now = Date.now()): ImpactWindows {
  const latest = periodRange({ days: IMPACT_DAYS }, SEARCH_LAG_DAYS, now)
  if (latest.start <= firstArticleDay) return { state: 'waiting', readyOn: addDays(firstArticleDay, IMPACT_DAYS + SEARCH_LAG_DAYS) }
  const before = { start: addDays(firstArticleDay, -IMPACT_DAYS), end: addDays(firstArticleDay, -1) }
  if (before.start < earliestTrafficDay(now)) return { state: 'too-old' }
  return { state: 'ok', before, now: latest }
}
