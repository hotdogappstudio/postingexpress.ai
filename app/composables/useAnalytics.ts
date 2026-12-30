/**
 * Real visitor numbers for the selected website, from Google Analytics 4.
 *
 * `state` tells a page what to show: 'loading', 'ok' (use `data`), or the reason there are no numbers
 * ('not-configured', 'not-connected', 'needs-permission', 'no-property', 'error'), with `message` to explain.
 * Loads in the browser only, so a slow Google answer never holds up the page.
 *
 * Without `period` the numbers are for the last 28 days. The Traffic & Rivals page hands over the period its
 * visitor picked (see useTrafficPeriod): the numbers are then loaded again each time it changes, and `pending`
 * is true while the new ones are on their way (the old ones stay on screen until then).
 */
export const useAnalytics = (period?: Ref<TrafficPeriod>) => {
  const { selected } = useCurrentSite()
  const { data, status, refresh } = useFetch<AnalyticsResult | null>('/api/google/analytics', {
    // The page with a period keeps its own copy, so the other pages never show numbers of another period as "28 days".
    key: period ? 'analytics-period' : 'analytics',
    query: computed(() => ({ domain: selected.value, ...(period ? periodQuery(period.value) : {}) })),
    server: false,
    lazy: true,
    default: () => null
  })

  const state = computed<AnalyticsResult['status'] | 'loading'>(() => {
    if (data.value) return data.value.status
    return status.value === 'error' ? 'error' : 'loading'
  })
  const analytics = computed(() => state.value === 'ok' ? data.value?.data ?? null : null)
  const message = computed(() => data.value?.message ?? '')
  const enableApis = computed(() => data.value?.enableApis ?? [])
  const pending = computed(() => status.value === 'pending')

  /** Visits over the period, and the change against the same length of time before. */
  const change = computed(() => analytics.value ? changePct(analytics.value.totals.sessions, analytics.value.previous.sessions) : null)

  /** Visits for a chart (one point a day, or a week when the period is long), with up to 5 dates along the bottom. */
  const chart = computed(() => {
    const a = analytics.value
    if (!a) return { series: [], labels: [] as string[], weekly: false }
    const { weekly, values, labels } = trafficChartOf(a.daily.map(d => ({ date: d.date, value: d.sessions })))
    return { series: [{ name: tx('All visits'), values, color: '#f59e0b' }], labels, weekly }
  })

  return { state, analytics, message, enableApis, change, chart, pending, refresh }
}
