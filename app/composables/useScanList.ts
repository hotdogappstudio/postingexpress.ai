interface SiteScans { domain: string | null; scans: ScanListItem[] }

const NO_SCANS: ScanListItem[] = []

/**
 * The selected website's recent scans, newest first. One shared request: the layout refreshes it and every page
 * reads it.
 *
 * The answer is kept together with the website it was asked for. While another website's list is on its way,
 * `data` is empty and `loaded` is false, so a page never shows the last website's scans under the new one.
 *
 * While scans are switched off (shared/utils/seoFeatures.ts) nothing is asked for and the list stays empty.
 */
export const useScanList = () => {
  const { selected } = useCurrentSite()
  const request = useRequestFetch()
  const load = useAsyncData<SiteScans>(
    'scan-list',
    async () => {
      const domain = selected.value
      return { domain, scans: SEO_FEATURES_LIVE && domain ? await request<ScanListItem[]>('/api/scans', { query: { domain } }) : [] }
    },
    { watch: [selected], default: () => ({ domain: null, scans: [] }) }
  )

  /** The list on hand is the selected website's. */
  const loaded = computed(() => load.data.value.domain === selected.value)
  const data = computed(() => loaded.value ? load.data.value.scans : NO_SCANS)

  const list = { data, loaded, refresh: () => load.refresh() }
  // Like Nuxt's own requests: use it straight away, or `await` it to wait for the first answer.
  return Object.assign(load.then(() => list), list)
}
