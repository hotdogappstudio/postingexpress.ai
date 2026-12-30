import type { H3Event } from 'h3'
import { listSites } from './sites.service'

// One Google connection per account. It covers three things:
// Google Search Console (real visits from Google) and Google Analytics 4 (every visit; see analytics.service.ts), both
// read-only, and Google Business Profile (the Local tab; see business.service.ts), which can also post review replies.
// Docs: https://developers.google.com/webmaster-tools/v1/searchanalytics/query

export const SEARCH_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'
export const ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
/** Google has no read-only permission for Business Profile: this one permission covers reading and replying. */
export const BUSINESS_SCOPE = 'https://www.googleapis.com/auth/business.manage'
const SCOPES = ['openid', 'email', SEARCH_SCOPE, ANALYTICS_SCOPE]
// Asked for only from the Local tab, so connecting Search Console never asks to manage someone's business listing.
// Permissions given earlier are kept (see include_granted_scopes below).
const BUSINESS_SCOPES = ['openid', 'email', BUSINESS_SCOPE]

/** Whether the saved permissions include `scope`. Rows saved before Analytics existed only ever had Search Console. */
export const hasScope = (granted: string | null | undefined, scope: string) =>
  granted ? granted.split(' ').includes(scope) : scope === SEARCH_SCOPE

export const googleConfigured = (event?: H3Event) => {
  const { clientId, clientSecret } = useRuntimeConfig(event).google
  return !!clientId && !!clientSecret
}

export const googleRedirectUri = (event: H3Event) =>
  `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}/api/google/callback`

export function googleAuthUrl(event: H3Event, state: string, service: 'data' | 'business' = 'data'): string {
  const params = new URLSearchParams({
    client_id: useRuntimeConfig(event).google.clientId,
    redirect_uri: googleRedirectUri(event),
    response_type: 'code',
    scope: (service === 'business' ? BUSINESS_SCOPES : SCOPES).join(' '),
    // offline + consent make Google hand back a refresh token every time, so we can read data later.
    // select_account shows the account picker so users can connect a different Google account.
    access_type: 'offline',
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
    state
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

interface TokenResponse { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; id_token?: string; error?: string; error_description?: string }

async function tokenRequest(event: H3Event, body: Record<string, string>): Promise<TokenResponse> {
  const { clientId, clientSecret } = useRuntimeConfig(event).google
  const res = await loggedFetch('google', 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...body }),
    signal: AbortSignal.timeout(15_000)
  })
  return await res.json() as TokenResponse
}

/** The email in Google's ID token. It comes straight from Google over HTTPS, so it needs no extra check. */
const emailFromIdToken = (idToken?: string): string | null => {
  try {
    return JSON.parse(Buffer.from(idToken!.split('.')[1]!, 'base64url').toString()).email ?? null
  } catch {
    return null
  }
}

export type ConnectResult = 'connected' | 'denied' | 'missing-scope' | 'failed'

/** Finishes the Google sign-in: swaps the code for tokens and stores the refresh token (encrypted). */
export async function connectGoogle(event: H3Event, accountId: string, code: string): Promise<ConnectResult> {
  const tokens = await tokenRequest(event, { code, grant_type: 'authorization_code', redirect_uri: googleRedirectUri(event) })
  if (!tokens.access_token || !tokens.refresh_token) return 'failed'
  // Google lets people untick individual permissions. With none of the three there is nothing to read.
  if (![SEARCH_SCOPE, ANALYTICS_SCOPE, BUSINESS_SCOPE].some(s => hasScope(tokens.scope ?? '', s))) return 'missing-scope'

  const { error } = await useAdminSupabase(event).from('google_connections').upsert({
    user_id: accountId,
    email: emailFromIdToken(tokens.id_token),
    refresh_token: sealSecret(tokens.refresh_token),
    scope: tokens.scope
  })
  if (error) dbError(error, 'save Google connection')
  accessTokens.set(accountId, { token: tokens.access_token, expires: Date.now() + (tokens.expires_in ?? 3600) * 1000 - 60_000 })
  trafficCache.clear()
  return 'connected'
}

export async function loadConnection(event: H3Event, accountId: string) {
  const { data, error } = await useAdminSupabase(event).from('google_connections')
    .select('email, refresh_token, scope').eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load Google connection')
  return data
}

export async function googleStatus(event: H3Event, accountId: string): Promise<GoogleStatus> {
  const configured = googleConfigured(event)
  const row = configured ? await loadConnection(event, accountId) : null
  return {
    configured,
    connected: !!row,
    email: row?.email ?? null,
    searchConsole: !!row && hasScope(row.scope, SEARCH_SCOPE),
    analytics: !!row && hasScope(row.scope, ANALYTICS_SCOPE),
    business: !!row && hasScope(row.scope, BUSINESS_SCOPE)
  }
}

export async function disconnectGoogle(event: H3Event, accountId: string): Promise<void> {
  const row = await loadConnection(event, accountId)
  const db = useAdminSupabase(event)
  const { error } = await db.from('google_connections').delete().eq('user_id', accountId)
  if (error) dbError(error, 'remove Google connection')
  accessTokens.delete(accountId)
  trafficCache.clear()
  if (row) {
    // Tell Google too, so the app disappears from the person's Google account permissions. Best effort.
    await loggedFetch('google', 'https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: openSecret(row.refresh_token) }),
      signal: AbortSignal.timeout(10_000)
    }).catch(() => {})
  }
}

export class GoogleAccessError extends Error {
  enableApis?: GoogleApiLink[]
}

/** Google answered that an API is off in our Cloud project. Links to turn on every API the feature needs, in that same project. */
export function apiOffError(text: string, googleMessage: string, apis: { name: string; id: string }[]): GoogleAccessError {
  const project = googleMessage.match(/project[ =](\d+)/)?.[1]
  const err = new GoogleAccessError(text)
  err.enableApis = apis.map(a => ({ name: a.name, url: `https://console.cloud.google.com/apis/library/${a.id}${project ? `?project=${project}` : ''}` }))
  return err
}

const accessTokens = new Map<string, { token: string; expires: number }>()

export async function accessToken(event: H3Event, accountId: string, refreshToken: string): Promise<string> {
  const cached = accessTokens.get(accountId)
  if (cached && cached.expires > Date.now()) return cached.token
  const tokens = await tokenRequest(event, { grant_type: 'refresh_token', refresh_token: openSecret(refreshToken) })
  if (tokens.error === 'invalid_grant') {
    // The person removed our access in their Google account, or it expired. Forget it so they can reconnect.
    await useAdminSupabase(event).from('google_connections').delete().eq('user_id', accountId)
    throw new GoogleAccessError(phrase('Google access was removed. Connect Google again.'))
  }
  if (!tokens.access_token) throw new GoogleAccessError(phrase('Google did not accept the connection. Try connecting again.'))
  accessTokens.set(accountId, { token: tokens.access_token, expires: Date.now() + (tokens.expires_in ?? 3600) * 1000 - 60_000 })
  return tokens.access_token
}

async function gsc<T>(token: string, path: string, body?: unknown): Promise<T> {
  const res = await loggedFetch('google', `https://www.googleapis.com/webmasters/v3/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000)
  })
  const json = await res.json().catch(() => ({})) as T & { error?: { message?: string } }
  if (!res.ok) {
    // Google's own words stay as Google wrote them. Our own sentence is remembered (filledPhrase), so it can be translated where it is shown.
    const message = json.error?.message ?? filledPhrase('Google answered with {status}.', { status: res.status })
    if (/has not been used|is disabled/i.test(message)) {
      throw apiOffError(phrase('The Google Search Console API is not turned on for this app yet.'), message, [{ name: 'Google Search Console API', id: 'searchconsole.googleapis.com' }])
    }
    throw new GoogleAccessError(message)
  }
  return json
}

/** The Search Console property for a website: a "Domain" property first, then the plain address versions. */
function pickProperty(host: string, entries: { siteUrl: string; permissionLevel: string }[]): string | null {
  const bare = host.replace(/^www\./, '')
  const usable = entries.filter(e => e.permissionLevel !== 'siteUnverifiedUser').map(e => e.siteUrl)
  const wanted = [`sc-domain:${bare}`, `https://${bare}/`, `https://www.${bare}/`, `http://${bare}/`, `http://www.${bare}/`]
  return wanted.find(w => usable.includes(w)) ?? null
}

/** A row of Search Console's answer. Google leaves the position out for its AI answers. */
interface Row { keys?: string[]; clicks: number; impressions: number; ctr: number; position?: number }
type SearchQuery = (body: Record<string, unknown>) => Promise<Row[]>

/** Asks Search Console about one property: `body` says which days and how the rows are grouped. */
const searchQuery = (token: string, property: string): SearchQuery => {
  const path = `sites/${encodeURIComponent(property)}/searchAnalytics/query`
  return async body => (await gsc<{ rows?: Row[] }>(token, path, body)).rows ?? []
}

/** Rows grouped by date as the numbers of every day of a range (0 for a day Google has no row for), and their totals. */
function dailyNumbers(rows: Row[], range: DayRange) {
  const byDate = new Map(rows.map(r => [r.keys![0]!, r]))
  const daily = daysIn(range).map((date) => {
    const r = byDate.get(date)
    return { date, clicks: r?.clicks ?? 0, impressions: r?.impressions ?? 0 }
  })
  return { daily, clicks: daily.reduce((s, d) => s + d.clicks, 0), impressions: daily.reduce((s, d) => s + d.impressions, 0) }
}
const totalsOf = (rows: Row[], range: DayRange) => {
  const { clicks, impressions } = dailyNumbers(rows, range)
  return { clicks, impressions }
}
const onePlace = (n: number) => Math.round(n * 10) / 10

/**
 * The part of a website's Google numbers that came from Google's AI answers: AI Overviews and AI Mode, which Google
 * counts together (`scope: 'generativeAi'`, in the Search Console API since December 2026). Google has them from
 * GOOGLE_AI_SINCE on, so a period from before that day is all zeros, and the change is only shown against a period
 * that lies wholly after it. Null when Google did not answer: the page then leaves these numbers out and shows the rest.
 */
async function fetchAiNumbers(query: SearchQuery, range: DayRange, earliest: string): Promise<SearchTraffic['ai']> {
  if (range.end < GOOGLE_AI_SINCE) return { ...totalsOf([], range), previous: null, daily: dailyNumbers([], range).daily }
  const before = priorRange(range, earliest > GOOGLE_AI_SINCE ? earliest : GOOGLE_AI_SINCE)
  try {
    const rows = await query({ startDate: (before ?? range).start, endDate: range.end, dimensions: ['date'], type: 'web', scope: 'generativeAi', rowLimit: dayCount(range) * 2 })
    const now = dailyNumbers(rows, range)
    return { clicks: now.clicks, impressions: now.impressions, previous: before ? totalsOf(rows, before) : null, daily: now.daily }
  } catch (err) {
    console.warn('[google] AI answers:', err instanceof Error ? err.message : err)
    return null
  }
}

/**
 * How many search words or pages Google is asked for when a list is put in order here (see mostVisited and mostSeen):
 * far more than are shown, because Google gives rows with the same visits in no order that means anything.
 */
const ROWS_ASKED = 5000

async function fetchTraffic(token: string, property: string, period: TrafficPeriod): Promise<SearchTraffic> {
  // Search Console data runs about 2 days behind, so a ready-made period ends 2 days ago.
  const now = Date.now()
  const earliest = earliestTrafficDay(now)
  const range = periodRange(period, SEARCH_LAG_DAYS, now)
  const before = priorRange(range, earliest)
  const query = searchQuery(token, property)
  const top = (dimension: string, rowLimit: number) => query({ startDate: range.start, endDate: range.end, dimensions: [dimension], rowLimit })

  const [dates, queries, pages, devices, ai] = await Promise.all([
    // One question for the period and the one before it.
    query({ startDate: (before ?? range).start, endDate: range.end, dimensions: ['date'], rowLimit: dayCount(range) * 2 }),
    top('query', ROWS_ASKED), top('page', ROWS_ASKED), top('device', 5),
    fetchAiNumbers(query, range, earliest)
  ])

  const { daily, clicks, impressions } = dailyNumbers(dates, range)
  const weighted = dates.filter(r => r.keys![0]! >= range.start).reduce((s, r) => s + (r.position ?? 0) * r.impressions, 0)

  return {
    property,
    range,
    totals: {
      clicks, impressions,
      ctr: impressions ? onePlace(clicks / impressions * 100) : 0,
      position: impressions ? onePlace(weighted / impressions) : 0
    },
    previous: before ? totalsOf(dates, before) : null,
    daily,
    queries: mostVisited(queries, TRAFFIC_TOP_ROWS).map(r => ({ query: r.keys![0]!, clicks: r.clicks, impressions: r.impressions, position: onePlace(r.position ?? 0) })),
    pages: mostVisited(pages, TRAFFIC_TOP_ROWS).map(r => ({ page: r.keys![0]!, clicks: r.clicks, impressions: r.impressions })),
    devices: devices.map(r => ({ name: r.keys![0]!.toLowerCase(), clicks: r.clicks })),
    ai
  }
}

// ---------- Reading Search Console for one of the account's websites ----------

/** What a read is handed: the way in, the Search Console property of the website, and the website itself. */
interface SearchAccess { token: string; property: string; site: Site }
type SearchAnswer<T> = Omit<SearchTrafficResult, 'data'> & { data?: T }

const trafficCache = new Map<string, { at: number; result: SearchAnswer<unknown> }>()
const CACHE_MS = 10 * 60_000
/** A person can pick any two dates, so the saved answers are thinned out before there are too many. */
const CACHE_MAX = 500

/**
 * What every read of Search Console has in common: the checks (Google is set up, the website is in this account,
 * the account connected Search Console and has the website in it), the answers for when one of them fails, and
 * keeping an answer for ten minutes. `what` names the read, so each kind and each period has its own saved answer.
 * Never throws for expected cases; see SearchTrafficResult.
 */
async function readSearch<T>(event: H3Event, accountId: string, domain: string, what: string, read: (access: SearchAccess) => Promise<T>): Promise<SearchAnswer<T>> {
  if (!googleConfigured(event)) return { status: 'not-configured' }
  // Only websites in this account, so nobody can use the connection to look up someone else's domain.
  const site = (await listSites(event, accountId)).find(s => s.domain === domain)
  if (!site) throw createError({ statusCode: 404, message: 'Website not found.' })

  const row = await loadConnection(event, accountId)
  if (!row || !hasScope(row.scope, SEARCH_SCOPE)) return { status: 'not-connected' }

  // One copy per language: the message of a website that is not in Search Console is in the reader's words.
  const cacheKey = `${accountId}:${domain}:${requestUiLanguage(event)}:${what}`
  const hit = trafficCache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.result as SearchAnswer<T>

  let result: SearchAnswer<T>
  try {
    const token = await accessToken(event, accountId, row.refresh_token)
    const { siteEntry = [] } = await gsc<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>(token, 'sites')
    const property = pickProperty(domain, siteEntry)
    result = property
      ? { status: 'ok', email: row.email ?? undefined, data: await read({ token, property, site }) }
      : {
          status: 'no-property', email: row.email ?? undefined,
          message: row.email != null
            ? st(event, '{email} doesn\'t have {domain} in Search Console.', { email: row.email, domain })
            : st(event, 'This Google account doesn\'t have {domain} in Search Console.', { domain })
        }
  } catch (err) {
    if (!(err instanceof GoogleAccessError)) throw err
    // The status is read from the English message; the page gets the message in the reader's language.
    return { status: err.message.includes('removed') ? 'not-connected' : 'error', message: st(event, err.message), enableApis: err.enableApis }
  }
  if (trafficCache.size >= CACHE_MAX) {
    for (const [key, saved] of trafficCache) if (Date.now() - saved.at >= CACHE_MS) trafficCache.delete(key)
    if (trafficCache.size >= CACHE_MAX) trafficCache.clear()
  }
  trafficCache.set(cacheKey, { at: Date.now(), result })
  return result
}

/**
 * Real Google visits for one of the account's websites, for the usual 28 days or the period picked on the Traffic &
 * Rivals page.
 */
export const searchTraffic = (event: H3Event, accountId: string, domain: string, period: TrafficPeriod = { days: TRAFFIC_DEFAULT_DAYS }): Promise<SearchTrafficResult> =>
  readSearch(event, accountId, domain, `traffic:${periodKey(period)}`, ({ token, property }) => fetchTraffic(token, property, period))

/** "Most seen": the pages Google was asked for (see ROWS_ASKED), put in order by times shown. */
const mostSeen = (rows: Row[]) => [...rows].sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks).slice(0, TRAFFIC_ROWS_MAX)

/** The long list behind a tile of the Traffic & Rivals page (see SearchRowsBy), for the period the page shows. */
export const searchRows = (event: H3Event, accountId: string, domain: string, by: SearchRowsBy, period: TrafficPeriod): Promise<SearchRowsResult> =>
  readSearch(event, accountId, domain, `rows:${by}:${periodKey(period)}`, async ({ token, property }) => {
    const range = periodRange(period, SEARCH_LAG_DAYS)
    const query = searchQuery(token, property)
    const days = { startDate: range.start, endDate: range.end }
    let rows: Row[]
    if (by === 'query') rows = mostVisited(await query({ ...days, dimensions: ['query'], rowLimit: ROWS_ASKED }), TRAFFIC_ROWS_MAX)
    else if (by === 'page') rows = mostSeen(await query({ ...days, dimensions: ['page'], rowLimit: ROWS_ASKED }))
    // Google has no AI numbers from before GOOGLE_AI_SINCE, and gives neither positions nor search words for them.
    else rows = range.end < GOOGLE_AI_SINCE ? [] : mostSeen(await query({ ...days, dimensions: ['page'], type: 'web', scope: 'generativeAi', rowLimit: ROWS_ASKED }))
    return {
      by, range,
      rows: rows.map(r => ({ key: r.keys![0]!, clicks: r.clicks, impressions: r.impressions, position: by === 'ai' || r.position == null ? null : onePlace(r.position) }))
    }
  })

/**
 * "Your best chances on Google" on the Google Search tab: the search words of the last 28 days that sit near the top,
 * each with the page Google shows (see bestChances). Like every read here it is shown and forgotten: it is never
 * saved and never handed to the AI model, which the privacy policy promises for Search Console data.
 */
export const searchChances = (event: H3Event, accountId: string, domain: string): Promise<SearchChancesResult> =>
  readSearch(event, accountId, domain, 'chances', async ({ token, property }): Promise<SearchChances> => {
    const range = periodRange({ days: TRAFFIC_DEFAULT_DAYS }, SEARCH_LAG_DAYS)
    const rows = await searchQuery(token, property)({ startDate: range.start, endDate: range.end, dimensions: ['query', 'page'], rowLimit: ROWS_ASKED })
    return {
      range,
      rows: bestChances(rows.map(r => ({ query: r.keys![0]!, page: r.keys![1]!, clicks: r.clicks, impressions: r.impressions, position: onePlace(r.position ?? 0) })))
    }
  })

/** The day a website's first article went live: published on its blog (by us or marked by the customer) or switched on for its embed. */
async function firstArticleDay(event: H3Event, siteId: string): Promise<string | null> {
  const db = useAdminSupabase(event)
  const [published, embedded] = await Promise.all([
    db.from('articles').select('published_at').eq('site_id', siteId).eq('status', 'published').not('published_at', 'is', null).order('published_at').limit(1),
    db.from('articles').select('embed_published_at').eq('site_id', siteId).not('embed_published_at', 'is', null).order('embed_published_at').limit(1)
  ])
  if (published.error) dbError(published.error, 'find first published article')
  if (embedded.error) dbError(embedded.error, 'find first embedded article')
  const moments = [published.data[0]?.published_at, embedded.data[0]?.embed_published_at].filter((at): at is string => typeof at === 'string')
  return moments.map(at => new Date(at).toISOString().slice(0, 10)).sort()[0] ?? null
}

/**
 * The "Since your first article" card of the Traffic & Rivals page: visits from Google in the latest 28 days against
 * the 28 days before the website's first article went live (see impactWindows).
 */
export const searchImpact = (event: H3Event, accountId: string, domain: string): Promise<SearchImpactResult> =>
  readSearch(event, accountId, domain, 'impact', async ({ token, property, site }): Promise<SearchImpact> => {
    const firstArticle = await firstArticleDay(event, site.id)
    if (!firstArticle) return { state: 'no-article', days: IMPACT_DAYS }
    const windows = impactWindows(firstArticle)
    if (windows.state === 'waiting') return { state: 'waiting', days: IMPACT_DAYS, firstArticle, readyOn: windows.readyOn }
    if (windows.state === 'too-old') return { state: 'too-old', days: IMPACT_DAYS, firstArticle }
    const query = searchQuery(token, property)
    // Without a grouping Google answers with one row: the total of the days.
    const visits = async (range: DayRange) => (await query({ startDate: range.start, endDate: range.end }))[0]?.clicks ?? 0
    const [before, now] = await Promise.all([visits(windows.before), visits(windows.now)])
    return { state: 'ok', days: IMPACT_DAYS, firstArticle, before: { ...windows.before, clicks: before }, now: { ...windows.now, clicks: now } }
  })
