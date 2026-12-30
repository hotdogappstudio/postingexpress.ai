/** A scan older than this was stopped by the server, even if its row still says running (the layout uses the same). */
const SCAN_WINDOW_MS = 30 * 60_000

/**
 * The latest finished scan of the selected website, for the dashboard pages that show its numbers.
 *
 * mode:
 *   'loading'  until we know;
 *   'real'     a finished scan exists and its report is on hand;
 *   'none'     the website has never been scanned: the page says so and asks for a scan;
 *   'error'    a finished scan exists, but its report could not be loaded: the page says so and offers to try again.
 * A page never shows example numbers in place of a report it does not have.
 *
 * fullScan: the newest finished scan that is not a quick one. A quick scan (Autopilot's monthly check-up, the
 * "Quick refresh" button) asks no AI assistant and writes no keyword plan, so a page that shows those parts reads
 * them from this scan instead of going empty until the next full scan. When it is another scan than the latest one
 * it costs a second request, so it is only loaded for a page that asks for it: `useSiteScan({ full: true })`.
 * Without that, `fullScan` is only set when the latest scan is itself a full one.
 *
 * `off`: the page is locked (the account does not hold its module, see useTabLock), so no report is asked for and
 * `mode` is 'none'.
 */
export const useSiteScan = (opts: { full?: boolean; off?: boolean } = {}) => {
  const { selected } = useCurrentSite()
  // The same list the app layout refreshes while a scan runs.
  const { data: scans, loaded: listLoaded } = useScanList()
  const latest = computed(() => scans.value.find(s => s.domain === selected.value && s.status === 'done') ?? null)
  const id = computed(() => opts.off ? '' : latest.value?.id ?? '')
  /** The scan of this website that is waiting or running right now. */
  const running = computed(() => scans.value.find(s => s.domain === selected.value
    && (s.status === 'queued' || s.status === 'running') && Date.now() - new Date(s.createdAt).getTime() < SCAN_WINDOW_MS) ?? null)

  const request = useRequestFetch()
  const { data: scan, status: scanStatus, refresh } = useAsyncData(
    'site-scan',
    () => id.value ? request<ScanView>(`/api/scans/${id.value}`, { query: { detail: '1' } }) : Promise.resolve(null),
    { watch: [id], default: () => null, lazy: true }
  )

  const mode = computed<'loading' | 'real' | 'none' | 'error'>(() => {
    // Also while another website's list is on its way: its numbers are not known yet, so nothing is said about them.
    if (!listLoaded.value) return 'loading'
    if (!id.value) return 'none'
    // Keep showing the previous scan while a newer one loads.
    if (scan.value?.report && scan.value.domain === selected.value) return 'real'
    return scanStatus.value === 'error' ? 'error' : 'loading'
  })

  const report = computed(() => mode.value === 'real' ? scan.value?.report ?? null : null)
  const scores = computed(() => mode.value === 'real' ? scan.value?.scores ?? null : null)
  /** Free-trial reports blur everything after the first 50% of each list, the same rule as the report page. */
  const blur = (index: number, total: number) => scan.value?.locked && index >= visibleCount(total) ? 'locked-blur' : ''
  /** Asks for the report again, after it could not be loaded. */
  const reload = () => refresh()

  // ---------- The last full scan (see `fullScan` above) ----------
  const fullLatest = computed(() => scans.value.find(s => s.domain === selected.value && s.status === 'done' && s.level !== 'lite') ?? null)
  /** Empty when the latest scan is the full one: its view is already on hand in `scan`. */
  const fullId = computed(() => !opts.off && fullLatest.value && fullLatest.value.id !== id.value ? fullLatest.value.id : '')
  const earlier = opts.full
    ? useAsyncData(
        'site-full-scan',
        () => fullId.value ? request<ScanView>(`/api/scans/${fullId.value}`, { query: { detail: '1' } }) : Promise.resolve(null),
        { watch: [fullId], default: () => null, lazy: true }
      ).data
    : ref<ScanView | null>(null)
  const fullScan = computed(() => {
    const full = fullLatest.value
    if (!full) return null
    // Whichever request holds it. Like `scan`, never a view of another website, nor of another scan than the list names.
    const view = [scan.value, earlier.value].find(s => s?.id === full.id)
    return view?.report && view.domain === selected.value ? view : null
  })

  return { scan, fullScan, report, scores, mode, latest, running, blur, reload }
}
