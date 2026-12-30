/**
 * Real Google visits for the selected website, from Google Search Console.
 *
 * `state` tells a page what to show: 'loading', 'ok' (use `data`), or the reason there are no numbers
 * ('not-configured', 'not-connected', 'no-property', 'error'), with `message` to explain.
 * Loads in the browser only, so a slow Google answer never holds up the page.
 *
 * Without `period` the numbers are for the last 28 days. The Traffic & Rivals page hands over the period its
 * visitor picked (see useTrafficPeriod): the numbers are then loaded again each time it changes, and `pending`
 * is true while the new ones are on their way (the old ones stay on screen until then).
 *
 * `off`: the page is showing the lock card in place of its content (see useTabLock), so Google is not asked for
 * numbers nobody will see, now or when another website is picked.
 */
export const useSearchTraffic = (period?: Ref<TrafficPeriod>, opts: { off?: boolean } = {}) => {
  const { selected } = useCurrentSite()
  const { data, status, refresh } = useFetch<SearchTrafficResult | null>('/api/google/traffic', {
    ...(opts.off ? { immediate: false, watch: false as const } : {}),
    // The page with a period keeps its own copy, so the other pages never show numbers of another period as "28 days".
    key: period ? 'search-traffic-period' : 'search-traffic',
    query: computed(() => ({ domain: selected.value, ...(period ? periodQuery(period.value) : {}) })),
    server: false,
    lazy: true,
    default: () => null
  })

  const state = computed<SearchTrafficResult['status'] | 'loading'>(() => {
    if (data.value) return data.value.status
    return status.value === 'error' ? 'error' : 'loading'
  })
  const traffic = computed(() => state.value === 'ok' ? data.value?.data ?? null : null)
  const message = computed(() => data.value?.message ?? '')
  const enableApis = computed(() => data.value?.enableApis ?? [])
  const pending = computed(() => status.value === 'pending')

  /** Visits from Google over the period, and the change against the same length of time before. */
  const change = computed(() => traffic.value ? changePct(traffic.value.totals.clicks, traffic.value.previous?.clicks) : null)

  /** Visits for a chart (one point a day, or a week when the period is long), with up to 5 dates along the bottom. */
  const chart = computed(() => {
    const t = traffic.value
    if (!t) return { series: [], labels: [] as string[], weekly: false }
    const { weekly, values, labels } = trafficChartOf(t.daily.map(d => ({ date: d.date, value: d.clicks })))
    return { series: [{ name: tx('Visits from Google'), values, color: '#6c47ff' }], labels, weekly }
  })

  return { state, traffic, message, enableApis, change, chart, pending, refresh }
}

/** Sends the person to Google to allow read-only access to Search Console, then back to `next`. */
export const connectGoogle = (next = '/app/apps') =>
  navigateTo(`/api/google/connect?next=${encodeURIComponent(next)}`, { external: true })
