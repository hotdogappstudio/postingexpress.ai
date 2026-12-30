interface LighthouseAudit { numericValue?: number; title?: string; details?: { type?: string; overallSavingsMs?: number } }

const score = (v: number | null | undefined) => (typeof v === 'number' ? Math.round(v * 100) : null)

/** A test usually takes 15 to 40 seconds. One that has not answered by now will not fit in the scan's time. */
const WAIT_MS = 75_000
/** A refusal that came back quicker than this was not a slow test, so asking once more is worth it. */
const QUICK_FAILURE_MS = 20_000

export interface PageSpeedOutcome {
  /** Null when Google could not test the page. */
  result: PerformanceResult | null
  /** Why not, in Google's or the network's own words. For the health log, never shown to the customer. */
  error: string | null
}

/**
 * Google PageSpeed Insights (Lighthouse) for one URL. A quick refusal (Google busy, a dropped connection) is asked
 * once more; a test that timed out is not, because the scan has no time for a second long wait.
 */
export async function runPageSpeed(url: string, strategy: 'mobile' | 'desktop', only: SpeedTestOptions = {}): Promise<PageSpeedOutcome> {
  const started = Date.now()
  const first = await testOnce(url, strategy, only)
  if (first.result || Date.now() - started > QUICK_FAILURE_MS || first.final) return { result: first.result, error: first.error }
  await new Promise(r => setTimeout(r, 2000))
  const second = await testOnce(url, strategy, only)
  return { result: second.result, error: second.result ? null : second.error ?? first.error }
}

/**
 * A scan leaves these out and gets the whole test. The free homepage check before sign-up asks for the speed score
 * only and waits less, because a visitor is watching (server/services/scan/quick.ts).
 */
export interface SpeedTestOptions {
  /** How long to wait for Google, in milliseconds. */
  waitMs?: number
  /** Which of Google's four marks to ask for. The ones left out come back as null. */
  categories?: readonly ('performance' | 'accessibility' | 'best-practices' | 'seo')[]
}

/** `final` marks an answer that asking again cannot change: Google understood the request and refused it. */
async function testOnce(url: string, strategy: 'mobile' | 'desktop', { waitMs = WAIT_MS, categories = ['performance', 'accessibility', 'best-practices', 'seo'] }: SpeedTestOptions): Promise<PageSpeedOutcome & { final?: boolean }> {
  const key = useRuntimeConfig().pagespeedApiKey
  const params = new URLSearchParams({ url, strategy })
  for (const c of categories) params.append('category', c)
  if (key) params.set('key', key)

  try {
    const res = await loggedFetch('pagespeed', `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, { signal: AbortSignal.timeout(waitMs) })
    if (!res.ok) {
      const body = await res.json().catch(() => null) as { error?: { message?: string } } | null
      const error = `Google answered ${res.status} for the ${strategy} test${body?.error?.message ? `: ${body.error.message.slice(0, 300)}` : ''}`
      console.warn(`[pagespeed] ${error}`)
      // 400 to 499: a bad address, a wrong key or a used-up quota. The same request gets the same answer.
      return { result: null, error, final: res.status >= 400 && res.status < 500 }
    }
    const json = await res.json() as { lighthouseResult?: { categories: Record<string, { score: number | null }>; audits: Record<string, LighthouseAudit> } }
    const lh = json.lighthouseResult
    if (!lh) return { result: null, error: `Google sent no result for the ${strategy} test` }
    const a = (id: string) => lh.audits[id]?.numericValue ?? null
    const result: PerformanceResult = {
      url,
      strategy,
      performance: score(lh.categories.performance?.score),
      accessibility: score(lh.categories.accessibility?.score),
      bestPractices: score(lh.categories['best-practices']?.score),
      seo: score(lh.categories.seo?.score),
      lcpMs: a('largest-contentful-paint'),
      cls: a('cumulative-layout-shift'),
      tbtMs: a('total-blocking-time'),
      fcpMs: a('first-contentful-paint'),
      speedIndexMs: a('speed-index'),
      opportunities: Object.values(lh.audits)
        .filter(x => x.details?.type === 'opportunity' && (x.details.overallSavingsMs ?? 0) > 100)
        .sort((x, y) => (y.details!.overallSavingsMs ?? 0) - (x.details!.overallSavingsMs ?? 0))
        .slice(0, 6)
        .map(x => ({ title: x.title ?? '', savingsMs: Math.round(x.details!.overallSavingsMs ?? 0) }))
    }
    return { result, error: null }
  } catch (err) {
    const slow = (err as Error)?.name === 'TimeoutError'
    const error = slow ? `No answer from Google after ${waitMs / 1000} seconds (${strategy} test)` : `The ${strategy} test could not reach Google: ${(err as Error).message}`
    console.warn(`[pagespeed] ${error}`)
    return { result: null, error }
  }
}
