/**
 * Dates on the Traffic & Rivals page and on the charts of Google's numbers, written the way the reader's language
 * writes them. The days themselves are worked out in shared/utils/trafficPeriod.ts.
 */

/** A day written YYYY-MM-DD as "3 Oct 2026", or "3 Oct" without the year. */
export const trafficDay = (iso: string, year = true) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' })

/**
 * Up to five dates for along the bottom of a chart, spread evenly from its first point to its last. A chart with
 * fewer than five points gets one date for each. The year is only written on a chart of most of a year or more,
 * where "3 Jan" could be this year's or last year's.
 */
export function chartDayLabels(dates: string[]): string[] {
  const last = dates.length - 1
  if (last < 0) return []
  const long = dayCount({ start: dates[0]!, end: dates[last]! }) > 300
  return [...new Set([0, 1, 2, 3, 4].map(i => Math.round(i * last / 4)))].map(i => trafficDay(dates[i]!, long))
}

/** A chart's points and the dates under it, from the numbers of each day (see trafficChart for the weekly points of a long period). */
export function trafficChartOf(daily: { date: string; value: number }[]): { weekly: boolean; values: number[]; labels: string[] } {
  const { weekly, points } = trafficChart(daily)
  return { weekly, values: points.map(p => p.value), labels: chartDayLabels(points.map(p => p.date)) }
}
