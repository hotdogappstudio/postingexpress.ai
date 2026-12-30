import type { H3Event } from 'h3'
import { ANALYTICS_SCOPE, accessToken, apiOffError, GoogleAccessError, googleConfigured, hasScope, loadConnection } from './google.service'
import { listSites } from './sites.service'

// Google Analytics 4: every visit to a website, whatever sent it. Uses the account's Google connection (read-only).
// Docs: https://developers.google.com/analytics/devguides/reporting/data/v1  and  /analytics/devguides/config/admin/v1

/** Google Analytics 4 has no numbers from before this day, and refuses a question about earlier ones. */
const ANALYTICS_FIRST_DAY = '2015-08-14'
const bare = (host: string) => host.toLowerCase().replace(/^www\./, '')

interface GaProperty { property: string; name: string; hosts: string[] }

async function gaFetch<T>(api: 'Admin' | 'Data', token: string, url: string, body?: unknown): Promise<T> {
  const res = await loggedFetch('google', url, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000)
  })
  const json = await res.json().catch(() => ({})) as T & { error?: { message?: string } }
  if (!res.ok) {
    const message = json.error?.message ?? filledPhrase('Google answered with {status}.', { status: res.status })
    if (/has not been used|is disabled/i.test(message)) {
      // Both are needed, so link both: otherwise turning on one just surfaces the other next.
      const off = api === 'Admin'
        ? phrase('The Google Analytics Admin API is not turned on for this app yet.')
        : phrase('The Google Analytics Data API is not turned on for this app yet.')
      throw apiOffError(off, message, [
        { name: 'Google Analytics Admin API', id: 'analyticsadmin.googleapis.com' },
        { name: 'Google Analytics Data API', id: 'analyticsdata.googleapis.com' }
      ])
    }
    throw new GoogleAccessError(message)
  }
  return json
}

// ---------- Which GA4 property belongs to which website ----------

const propertyCache = new Map<string, { at: number; list: GaProperty[] }>()
const PROPERTY_CACHE_MS = 30 * 60_000
const MAX_PROPERTIES = 40

/** Every GA4 property the Google account can see, with the website addresses of its web data streams. */
async function listProperties(token: string, cacheKey: string): Promise<GaProperty[]> {
  const hit = propertyCache.get(cacheKey)
  if (hit && Date.now() - hit.at < PROPERTY_CACHE_MS) return hit.list

  const summaries: { property: string; displayName?: string }[] = []
  let pageToken = ''
  for (let page = 0; page < 3; page++) {
    const res = await gaFetch<{ accountSummaries?: { propertySummaries?: { property: string; displayName?: string }[] }[]; nextPageToken?: string }>(
      'Admin', token, `https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`)
    for (const account of res.accountSummaries ?? []) summaries.push(...(account.propertySummaries ?? []))
    if (!res.nextPageToken) break
    pageToken = res.nextPageToken
  }

  const list = await Promise.all(summaries.slice(0, MAX_PROPERTIES).map(async (p): Promise<GaProperty> => {
    try {
      const { dataStreams = [] } = await gaFetch<{ dataStreams?: { type?: string; webStreamData?: { defaultUri?: string } }[] }>(
        'Admin', token, `https://analyticsadmin.googleapis.com/v1beta/${p.property}/dataStreams?pageSize=50`)
      const hosts = dataStreams
        .filter(s => s.type === 'WEB_DATA_STREAM' && s.webStreamData?.defaultUri)
        .map((s) => { try { return bare(new URL(s.webStreamData!.defaultUri!).hostname) } catch { return '' } })
        .filter(Boolean)
      return { property: p.property, name: p.displayName ?? p.property, hosts }
    } catch {
      // One property we can't read (no access to its streams) shouldn't hide the others.
      return { property: p.property, name: p.displayName ?? p.property, hosts: [] }
    }
  }))
  propertyCache.set(cacheKey, { at: Date.now(), list })
  return list
}

// ---------- Reports ----------

interface ReportRow { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }

/** Visit sources that are AI assistants, so a person can see how many visitors AI sends them. */
const AI_SOURCES: [string, RegExp][] = [
  ['ChatGPT', /chatgpt|openai/i],
  ['Perplexity', /perplexity/i],
  ['Gemini', /gemini|bard\.google/i],
  ['Claude', /claude\.ai|anthropic/i],
  ['Copilot', /copilot/i],
  ['DeepSeek', /deepseek/i],
  ['Grok', /grok|x\.ai/i],
  ['Meta AI', /meta\.ai/i]
]

async function fetchTraffic(token: string, property: GaProperty, period: TrafficPeriod): Promise<AnalyticsTraffic> {
  // Explicit dates (read in the property's own time zone) so every day of the period is accounted for. A ready-made
  // period ends yesterday: today is not over yet.
  const range = periodRange(period, ANALYTICS_LAG_DAYS)
  // Analytics keeps its totals for years, so the period before is always there to compare with.
  const before = priorRange(range, ANALYTICS_FIRST_DAY)!
  const current = { startDate: range.start, endDate: range.end }

  const run = async (body: Record<string, unknown>): Promise<ReportRow[]> =>
    (await gaFetch<{ rows?: ReportRow[] }>('Data', token, `https://analyticsdata.googleapis.com/v1beta/${property.property}:runReport`, body)).rows ?? []
  const byMetric = (metric: string, limit: number) => ({ metrics: [{ name: metric }], orderBys: [{ metric: { metricName: metric }, desc: true }], limit })
  const dim = (name: string, metric: string, limit: number) => run({ dateRanges: [current], dimensions: [{ name }], ...byMetric(metric, limit) })
  const num = (row: ReportRow | undefined, i: number) => Number(row?.metricValues?.[i]?.value ?? 0) || 0

  const [totalRows, dailyRows, channelRows, pageRows, countryRows, deviceRows, sourceRows] = await Promise.all([
    run({
      dateRanges: [{ ...current, name: 'current' }, { startDate: before.start, endDate: before.end, name: 'previous' }],
      metrics: ['activeUsers', 'sessions', 'screenPageViews', 'engagementRate', 'averageSessionDuration', 'screenPageViewsPerSession'].map(name => ({ name }))
    }),
    run({ dateRanges: [current], dimensions: [{ name: 'date' }], metrics: [{ name: 'sessions' }], orderBys: [{ dimension: { dimensionName: 'date' } }], limit: dayCount(range) + 2 }),
    dim('sessionDefaultChannelGroup', 'sessions', 8),
    dim('pagePath', 'screenPageViews', 10),
    dim('country', 'activeUsers', 6),
    dim('deviceCategory', 'sessions', 5),
    dim('sessionSource', 'sessions', 250)
  ])

  const totalsOf = (name: string) => totalRows.find(r => r.dimensionValues?.[0]?.value === name) ?? (totalRows.length === 1 && name === 'current' ? totalRows[0] : undefined)
  const now = totalsOf('current')
  const earlier = totalsOf('previous')

  const dailyByDate = new Map(dailyRows.map(r => [r.dimensionValues![0]!.value, num(r, 0)]))
  const daily = daysIn(range).map(date => ({ date, sessions: dailyByDate.get(date.replaceAll('-', '')) ?? 0 }))

  const named = (rows: ReportRow[]) => rows
    .map(r => ({ name: r.dimensionValues![0]!.value, value: num(r, 0) }))
    .filter(r => r.name && r.name !== '(not set)')

  const ai = new Map<string, number>()
  for (const { name: source, value } of named(sourceRows)) {
    const match = AI_SOURCES.find(([, re]) => re.test(source))
    if (match) ai.set(match[0], (ai.get(match[0]) ?? 0) + value)
  }

  return {
    property: property.property,
    propertyName: property.name,
    range,
    totals: {
      users: num(now, 0),
      sessions: num(now, 1),
      pageViews: num(now, 2),
      engagementRate: Math.round(num(now, 3) * 1000) / 10,
      avgSeconds: Math.round(num(now, 4)),
      pagesPerVisit: Math.round(num(now, 5) * 10) / 10
    },
    previous: { users: num(earlier, 0), sessions: num(earlier, 1) },
    daily,
    channels: named(channelRows).map(r => ({ name: r.name, sessions: r.value })),
    pages: named(pageRows).map(r => ({ path: r.name, views: r.value })),
    countries: named(countryRows).map(r => ({ name: r.name, users: r.value })),
    devices: named(deviceRows).map(r => ({ name: r.name.toLowerCase(), sessions: r.value })),
    ai: [...ai.entries()].map(([name, sessions]) => ({ name, sessions })).sort((a, b) => b.sessions - a.sessions)
  }
}

const cache = new Map<string, { at: number; result: AnalyticsResult }>()
const CACHE_MS = 10 * 60_000
const CACHE_MAX = 500

/**
 * Real Google Analytics numbers for one of the account's websites, for the usual 28 days or the period picked on the
 * Traffic & Rivals page. Never throws for expected cases; see AnalyticsResult.
 */
export async function analyticsTraffic(event: H3Event, accountId: string, domain: string, period: TrafficPeriod = { days: TRAFFIC_DEFAULT_DAYS }): Promise<AnalyticsResult> {
  if (!googleConfigured(event)) return { status: 'not-configured' }
  // Only websites in this account, so nobody can use the connection to look up someone else's domain.
  if (!(await listSites(event, accountId)).some(s => s.domain === domain)) throw createError({ statusCode: 404, message: 'Website not found.' })

  const row = await loadConnection(event, accountId)
  if (!row) return { status: 'not-connected' }
  const email = row.email ?? undefined
  if (!hasScope(row.scope, ANALYTICS_SCOPE)) {
    return { status: 'needs-permission', email, message: st(event, 'Google Analytics was not allowed yet. Connect Google again and keep the Analytics box ticked.') }
  }

  // One copy per language: the message of a website without an Analytics property is in the reader's words.
  const cacheKey = `${accountId}:${row.email ?? ''}:${domain}:${requestUiLanguage(event)}:${periodKey(period)}`
  const hit = cache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.result

  let result: AnalyticsResult
  try {
    const token = await accessToken(event, accountId, row.refresh_token)
    const wanted = bare(domain)
    const property = (await listProperties(token, `${accountId}:${row.email ?? ''}`)).find(p => p.hosts.includes(wanted))
    result = property
      ? { status: 'ok', email, data: await fetchTraffic(token, property, period) }
      : {
          status: 'no-property', email,
          message: row.email != null
            ? st(event, '{email} has no Google Analytics 4 property for {domain}.', { email: row.email, domain })
            : st(event, 'This Google account has no Google Analytics 4 property for {domain}.', { domain })
        }
  } catch (err) {
    if (!(err instanceof GoogleAccessError)) throw err
    // The status is read from the English message; the page gets the message in the reader's language.
    return { status: err.message.includes('removed') ? 'not-connected' : 'error', message: st(event, err.message), enableApis: err.enableApis }
  }
  // A person can pick any two dates, so the saved answers are thinned out before there are too many.
  if (cache.size >= CACHE_MAX) {
    for (const [key, saved] of cache) if (Date.now() - saved.at >= CACHE_MS) cache.delete(key)
    if (cache.size >= CACHE_MAX) cache.clear()
  }
  cache.set(cacheKey, { at: Date.now(), result })
  return result
}
