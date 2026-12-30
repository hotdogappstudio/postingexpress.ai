/**
 * "Your best chances on Google" on the Google Search tab: the selected website's search words of the last 28 days
 * that sit near the top of Google, each with the page Google shows (see shared/utils/searchChances.ts).
 *
 * `state` tells the card what to show: 'loading', 'ok' (use `chances`), or the reason there is no list
 * ('not-configured', 'not-connected', 'no-property', 'error'), with `message` to explain.
 * Loads in the browser only, so a slow Google answer never holds up the page.
 */
export const useSearchChances = () => {
  const { selected } = useCurrentSite()
  const { data, status } = useFetch<SearchChancesResult | null>('/api/google/chances', {
    key: 'search-chances',
    query: computed(() => ({ domain: selected.value })),
    server: false,
    lazy: true,
    default: () => null
  })
  const state = computed<SearchChancesResult['status'] | 'loading'>(() => {
    if (data.value) return data.value.status
    return status.value === 'error' ? 'error' : 'loading'
  })
  const chances = computed(() => state.value === 'ok' ? data.value?.data?.rows ?? [] : [])
  const message = computed(() => data.value?.message ?? '')
  return { state, chances, message }
}
