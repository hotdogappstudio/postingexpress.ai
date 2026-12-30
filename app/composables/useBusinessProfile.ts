/**
 * The Google Business Profile linked to the selected website, for the Local tab.
 *
 * `state` tells the page what to show: 'loading', 'ok' (use `profile`), or the reason there is nothing yet
 * ('not-configured', 'not-connected', 'needs-permission', 'awaiting-approval', 'no-location', 'error').
 * While the feature is switched off (BUSINESS_PROFILE_LIVE) it is always 'coming-soon' and the server is not asked,
 * except on an account the owner tries new tabs on (see useEarlyTabs), where it works as if it were switched on.
 * Loads in the browser only, so a slow Google answer never holds up the page.
 */
export const useBusinessProfile = () => {
  const { selected } = useCurrentSite()
  const open = BUSINESS_PROFILE_LIVE || useEarlyTabs().value
  const { data, status, refresh } = useFetch<LocalProfileResult | null>('/api/google/business', {
    key: 'business-profile',
    query: computed(() => ({ domain: selected.value })),
    server: false,
    lazy: true,
    immediate: open,
    ...(open ? {} : { watch: false as const }),
    default: () => null
  })

  // While another website's answer is on its way, the page must not keep showing the last website's business.
  const state = computed<LocalProfileResult['status'] | 'loading' | 'coming-soon'>(() => {
    if (!open) return 'coming-soon'
    if (status.value === 'pending' || status.value === 'idle') return 'loading'
    if (status.value === 'error' || !data.value) return 'error'
    return data.value.status
  })
  const profile = computed(() => state.value === 'ok' ? data.value?.data ?? null : null)
  const message = computed(() => data.value?.message ?? '')
  const email = computed(() => data.value?.email ?? '')
  const enableApis = computed(() => data.value?.enableApis ?? [])
  const locations = computed(() => data.value?.locations ?? [])

  return { data, state, profile, message, email, enableApis, locations, refresh }
}

/** Sends the person to Google to allow access to their Business Profile, then back to `next`. */
export const connectGoogleBusiness = (next = '/app/local') =>
  navigateTo(`/api/google/connect?service=business&next=${encodeURIComponent(next)}`, { external: true })
