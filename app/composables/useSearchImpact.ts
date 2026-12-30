/**
 * The "Since your first article" card of the Traffic & Rivals page: the selected website's visits from Google in the
 * latest 28 days, against the 28 days before its first article went live (see impactWindows).
 *
 * `impact` is null while it loads and whenever there is nothing to say: Google Search Console is not connected, the
 * website is not in it, or Google could not be read. The page explains those cases further down already.
 * Loads in the browser only, so a slow Google answer never holds up the page.
 */
export const useSearchImpact = () => {
  const { selected } = useCurrentSite()
  const { data } = useFetch<SearchImpactResult | null>('/api/google/impact', {
    key: 'search-impact',
    query: computed(() => ({ domain: selected.value })),
    server: false,
    lazy: true,
    default: () => null
  })
  const impact = computed(() => data.value?.status === 'ok' ? data.value.data ?? null : null)
  return { impact }
}
