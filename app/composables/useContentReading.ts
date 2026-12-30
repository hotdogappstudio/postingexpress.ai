/**
 * "Try again" after the first content reading of a website failed, for every part of the dashboard that shows where
 * the reading stands (the note is DashContentReading).
 *
 * A website that AI Content works on without SEO & GEO Scan has no full scan: it is read for the writer instead
 * (server/services/content/reading.ts). The server says where that reading stands on the answers the Content page
 * and Home already load (`reading`: null for every website that works from its full scans, which is every website
 * of an account on a plan sold before the separate plans).
 *
 * The answer to "Try again" is kept here, for the website it was asked for, until the page has loaded a newer one
 * from the server (`forget`). So all the notes on a page change together, and none of them asks twice.
 */
export const useContentReading = () => {
  const { selected } = useCurrentSite()
  const retried = useState<{ domain: string; reading: ContentReadingState | null } | null>('content-reading-retried', () => null)
  const busy = useState('content-reading-busy', () => false)
  const error = useState('content-reading-error', () => '')

  /** Where the reading of the website on screen stands: the answer to "Try again" when there is one, else what the page loaded. */
  const stateOf = (loaded: ContentReadingState | null | undefined): ContentReadingState | null =>
    retried.value && retried.value.domain === selected.value ? retried.value.reading : loaded ?? null

  async function retry() {
    const domain = selected.value
    if (!domain || busy.value) return
    busy.value = true
    error.value = ''
    try {
      const res = await $fetch<{ reading: ContentReadingState | null }>('/api/content/reading', { method: 'POST', body: { domain } })
      retried.value = { domain, reading: res.reading }
    } catch (err) {
      error.value = apiErrorMessage(err)
    } finally {
      busy.value = false
    }
  }

  /** The page has a newer answer from the server. */
  function forget() {
    retried.value = null
    error.value = ''
  }

  return { stateOf, retry, forget, busy, error }
}

/** How often a page looks again while a website is being read, in milliseconds. A reading takes a few minutes. */
export const READING_LOOK_AGAIN_MS = 20_000
/**
 * Brand DNA is written at the end of a first reading, a little after the reading counts as done (see readingJob).
 * For this long after it, a page waits for that Brand DNA instead of asking for one of its own.
 */
export const READING_BRAND_WAIT_MS = 4 * 60_000
