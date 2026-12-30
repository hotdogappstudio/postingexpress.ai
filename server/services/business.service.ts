import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import {
  BUSINESS_PROFILE_LIVE, cleanLocalReply, GBP_LOCATION_FIELDS, localAddress, localChecks, localKeywords, localKeywordsQuery, localReplyPrompt, localScore, localStats,
  localStatsQuery, pickLocalLocation, toLocalLocation, toLocalReply, toLocalReview,
  type GbpDailySeries, type GbpKeywordCount, type GbpLocation, type GbpReview, type GbpReviewReply
} from '../../shared/utils/localProfile'
import { giveBackAction, takeAction } from './allowance.service'
import { AI_OFF_MESSAGE, loadSetup } from './contentSetup.service'
import { accessToken, apiOffError, BUSINESS_SCOPE, GoogleAccessError, googleConfigured, hasScope, loadConnection } from './google.service'
import { MODELS } from './scan/models'
import { AiUnavailableError, chat } from './scan/openrouter'
import { scanMayUseAi } from './scan/quota'
import { siteByDomain } from './sites.service'

// Google Business Profile for the Local tab: how complete the profile is, how many people found it on Google Search
// and Maps, and the reviews, with replies the owner approves. Uses the account's Google connection (google.service.ts)
// with the Business Profile permission. We read the profile and post approved review replies; nothing else is changed.
//
// Google only lets an app call these APIs after it approves an access request for our Cloud project. Until then every
// call is refused (the project's quota is 0), which the Local tab shows as "awaiting-approval".
// Docs: https://developers.google.com/my-business/content/prereqs  and  /my-business/reference/rest

const ACCOUNTS_API = 'https://mybusinessaccountmanagement.googleapis.com/v1'
const INFO_API = 'https://mybusinessbusinessinformation.googleapis.com/v1'
const PERFORMANCE_API = 'https://businessprofileperformance.googleapis.com/v1'
// Reviews, photos and posts are still on Google's older API.
const V4_API = 'https://mybusiness.googleapis.com/v4'

const BUSINESS_APIS = [
  { name: 'My Business Account Management API', id: 'mybusinessaccountmanagement.googleapis.com' },
  { name: 'My Business Business Information API', id: 'mybusinessbusinessinformation.googleapis.com' },
  { name: 'Business Profile Performance API', id: 'businessprofileperformance.googleapis.com' },
  { name: 'Google My Business API', id: 'mybusiness.googleapis.com' }
]

/**
 * Every request for this feature starts here, so nothing reaches Google while the feature is switched off. Until it
 * is switched on for everyone, only an account the owner tries new tabs on gets through (see utils/earlyTabs.ts).
 */
async function requireLive(event: H3Event, accountId: string) {
  if (BUSINESS_PROFILE_LIVE || await isEarlyTabsAccount(accountId, event)) return
  throw createError({ statusCode: 404, message: 'Google Business Profile is not available yet.' })
}

/** Google refused for lack of quota. Before our access request is approved that is every call. */
class NoQuotaError extends GoogleAccessError {}

async function gbp<T>(token: string, url: string, put?: unknown): Promise<T> {
  const res = await loggedFetch('google', url, {
    method: put ? 'PUT' : 'GET',
    headers: { authorization: `Bearer ${token}`, ...(put ? { 'content-type': 'application/json' } : {}) },
    body: put ? JSON.stringify(put) : undefined,
    signal: AbortSignal.timeout(30_000)
  })
  const json = await res.json().catch(() => ({})) as T & { error?: { message?: string; status?: string } }
  if (!res.ok) {
    const message = json.error?.message ?? filledPhrase('Google answered with {status}.', { status: res.status })
    if (/has not been used|is disabled/i.test(message)) throw apiOffError(phrase('A Google Business Profile API is not turned on for this app yet.'), message, BUSINESS_APIS)
    if (res.status === 429 || json.error?.status === 'RESOURCE_EXHAUSTED') throw new NoQuotaError(message)
    throw new GoogleAccessError(message)
  }
  return json
}

// ---------- The businesses the Google account manages ----------

interface Listed { account: string; loc: GbpLocation }

const listCache = new Map<string, { at: number; list: Listed[] }>()
const CACHE_MS = 10 * 60_000
const MAX_ACCOUNTS = 20
const MAX_PAGES = 3

/** Every business the Google account can manage, under its own account and under the groups it belongs to. */
async function listLocations(token: string, cacheKey: string): Promise<Listed[]> {
  const hit = listCache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.list

  const accounts: string[] = []
  let pageToken = ''
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await gbp<{ accounts?: { name: string }[]; nextPageToken?: string }>(
      token, `${ACCOUNTS_API}/accounts?pageSize=20${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`)
    accounts.push(...(res.accounts ?? []).map(a => a.name))
    if (!res.nextPageToken) break
    pageToken = res.nextPageToken
  }

  const perAccount = await Promise.all(accounts.slice(0, MAX_ACCOUNTS).map(async (account): Promise<Listed[]> => {
    const out: Listed[] = []
    let next = ''
    try {
      for (let page = 0; page < MAX_PAGES; page++) {
        const res = await gbp<{ locations?: GbpLocation[]; nextPageToken?: string }>(
          token, `${INFO_API}/${account}/locations?pageSize=100&readMask=${GBP_LOCATION_FIELDS}${next ? `&pageToken=${encodeURIComponent(next)}` : ''}`)
        out.push(...(res.locations ?? []).map(loc => ({ account, loc })))
        if (!res.nextPageToken) break
        next = res.nextPageToken
      }
    } catch (err) {
      // One group we can't read shouldn't hide the others. A switched-off API or no quota is our problem, so it goes up.
      if (!(err instanceof GoogleAccessError) || err instanceof NoQuotaError || err.enableApis) throw err
    }
    return out
  }))

  // A business can show under the person's own account and under a group. Keep the first.
  const seen = new Set<string>()
  const list = perAccount.flat().filter(l => !seen.has(l.loc.name) && !!seen.add(l.loc.name))
  listCache.set(cacheKey, { at: Date.now(), list })
  return list
}

async function savedLocation(event: H3Event, siteId: string): Promise<string | null> {
  const { data, error } = await useAdminSupabase(event).from('site_business_locations').select('location').eq('site_id', siteId).maybeSingle()
  if (error) dbError(error, 'load business location')
  return (data?.location as string | undefined) ?? null
}

// ---------- One business: profile, numbers, reviews ----------

/** A part Google refuses (an unverified business has no reviews or numbers) is left out; the rest still shows. */
const part = <T>(p: Promise<T>): Promise<T | null> => p.catch((err) => {
  if (err instanceof GoogleAccessError && !err.enableApis) return null
  throw err
})

async function fetchProfile(token: string, account: string, loc: GbpLocation, say: Say): Promise<LocalProfile> {
  const v4 = `${V4_API}/${account}/${loc.name}`
  const [series, keywords, reviews, media, posts] = await Promise.all([
    part(gbp<{ multiDailyMetricTimeSeries?: { dailyMetricTimeSeries?: GbpDailySeries[] }[] }>(
      token, `${PERFORMANCE_API}/${loc.name}:fetchMultiDailyMetricsTimeSeries?${localStatsQuery()}`)),
    part(gbp<{ searchKeywordsCounts?: GbpKeywordCount[] }>(token, `${PERFORMANCE_API}/${loc.name}/searchkeywords/impressions/monthly?${localKeywordsQuery()}`)),
    part(gbp<{ reviews?: GbpReview[]; averageRating?: number; totalReviewCount?: number }>(token, `${v4}/reviews?pageSize=20&orderBy=${encodeURIComponent('updateTime desc')}`)),
    part(gbp<{ totalMediaItemCount?: number }>(token, `${v4}/media?pageSize=1`)),
    part(gbp<{ localPosts?: { createTime?: string }[] }>(token, `${v4}/localPosts?pageSize=20`))
  ])

  const newestPost = (posts?.localPosts ?? []).map(p => p.createTime ?? '').sort().at(-1) || null
  const checks = localChecks(loc, { photos: media ? media.totalMediaItemCount ?? 0 : null, lastPostAt: posts ? newestPost : undefined })
  const words = keywords ? localKeywords(keywords.searchKeywordsCounts ?? []) : null
  return {
    location: loc.name,
    account,
    title: loc.title?.trim() || 'Unnamed business',
    address: localAddress(loc, say),
    category: loc.categories?.primaryCategory?.displayName ?? null,
    mapsUrl: loc.metadata?.mapsUri ?? null,
    reviewUrl: loc.metadata?.newReviewUri ?? null,
    score: localScore(checks),
    checks,
    stats: series ? localStats((series.multiDailyMetricTimeSeries ?? []).flatMap(m => m.dailyMetricTimeSeries ?? [])) : null,
    keywords: words?.items.length ? words : null,
    reviews: reviews
      ? { rating: reviews.averageRating ? Math.round(reviews.averageRating * 10) / 10 : null, total: reviews.totalReviewCount ?? 0, items: (reviews.reviews ?? []).map(toLocalReview) }
      : null
  }
}

const profileCache = new Map<string, { at: number; result: LocalProfileResult }>()

/** The Google Business Profile for one of the account's websites. Never throws for expected cases; see LocalProfileResult. */
export async function localProfile(event: H3Event, accountId: string, domain: string): Promise<LocalProfileResult> {
  await requireLive(event, accountId)
  if (!googleConfigured(event)) return { status: 'not-configured' }
  // Only websites in this account, so nobody can use the connection for someone else's domain.
  const site = await siteByDomain(event, accountId, domain)

  const row = await loadConnection(event, accountId)
  if (!row) return { status: 'not-connected' }
  const email = row.email ?? undefined
  if (!hasScope(row.scope, BUSINESS_SCOPE)) return { status: 'needs-permission', email }

  // One copy per language: the address of a business without a shopfront ("Serves Kowloon") is in the reader's words.
  const cacheKey = `${accountId}:${row.email ?? ''}:${site.id}:${requestUiLanguage(event)}`
  const hit = profileCache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.result

  let result: LocalProfileResult
  try {
    const token = await accessToken(event, accountId, row.refresh_token)
    const listed = await listLocations(token, `${accountId}:${row.email ?? ''}`)
    const locations = listed.map(l => toLocalLocation(l.account, l.loc, domain, sayFor(event)))
    const chosen = pickLocalLocation(locations, await savedLocation(event, site.id))
    const found = chosen && listed.find(l => l.loc.name === chosen.location)
    result = found
      ? { status: 'ok', email, data: await fetchProfile(token, found.account, found.loc, sayFor(event)) }
      : { status: 'no-location', email, locations }
  } catch (err) {
    if (!(err instanceof GoogleAccessError)) throw err
    if (err instanceof NoQuotaError) return { status: 'awaiting-approval', email, message: st(event, err.message) }
    // The status is read from the English message; the page gets the message in the reader's language.
    return { status: err.message.includes('removed') ? 'not-connected' : 'error', email, message: st(event, err.message), enableApis: err.enableApis }
  }
  profileCache.set(cacheKey, { at: Date.now(), result })
  return result
}

// ---------- Things the owner does ----------

/** A Google refusal while doing something, as an answer the page can show. */
function refused(err: unknown): never {
  if (err instanceof NoQuotaError) throw createError({ statusCode: 503, message: 'Google is not letting this app use Business Profile yet. Please try again later.' })
  if (err instanceof GoogleAccessError) throw createError({ statusCode: 502, message: err.message })
  throw err
}

async function connectionToken(event: H3Event, accountId: string) {
  await requireLive(event, accountId)
  const row = await loadConnection(event, accountId)
  if (!row || !hasScope(row.scope, BUSINESS_SCOPE)) throw createError({ statusCode: 409, message: 'Connect your Google Business Profile first.' })
  return { token: await accessToken(event, accountId, row.refresh_token), email: row.email ?? '' }
}

/** The businesses to choose from for a website, and the one linked now. */
export async function businessLocations(event: H3Event, accountId: string, domain: string): Promise<{ locations: LocalLocation[]; current: string | null }> {
  const site = await siteByDomain(event, accountId, domain)
  try {
    const { token, email } = await connectionToken(event, accountId)
    const locations = (await listLocations(token, `${accountId}:${email}`)).map(l => toLocalLocation(l.account, l.loc, domain, sayFor(event)))
    return { locations, current: pickLocalLocation(locations, await savedLocation(event, site.id))?.location ?? null }
  } catch (err) {
    refused(err)
  }
}

/** Links one of the Google account's businesses to a website. Only a business that account really manages is accepted. */
export async function chooseLocation(event: H3Event, ws: Workspace, domain: string, location: string): Promise<LocalProfileResult> {
  const site = await siteByDomain(event, ws.accountId, domain)
  let picked: Listed | undefined
  let email = ''
  try {
    const conn = await connectionToken(event, ws.accountId)
    email = conn.email
    picked = (await listLocations(conn.token, `${ws.accountId}:${email}`)).find(l => l.loc.name === location)
  } catch (err) {
    refused(err)
  }
  if (!picked) throw createError({ statusCode: 404, message: 'That business is not in the Google account you connected.' })

  const title = picked.loc.title?.trim() || 'Unnamed business'
  const { error } = await useAdminSupabase(event).from('site_business_locations').upsert({
    site_id: site.id, user_id: ws.accountId, account: picked.account, location: picked.loc.name, title, updated_at: new Date().toISOString()
  })
  if (error) dbError(error, 'save business location')
  // The copy kept for this website is thrown away, in every language it was read in.
  const kept = `${ws.accountId}:${email}:${site.id}:`
  for (const key of [...profileCache.keys()]) if (key.startsWith(kept)) profileCache.delete(key)
  await logActivity(event, ws, 'local.link', `Linked ${title} on Google to ${site.domain}`)
  return localProfile(event, ws.accountId, domain)
}

/** The linked business with its latest reviews, and the review asked about. */
async function reviewOf(event: H3Event, accountId: string, domain: string, reviewId: string) {
  const result = await localProfile(event, accountId, domain)
  if (result.status !== 'ok' || !result.data) throw createError({ statusCode: 409, message: 'Connect your Google Business Profile first.' })
  // The id is only ever used after it matched one of this business's own reviews.
  const review = result.data.reviews?.items.find(r => r.id === reviewId)
  if (!review) throw createError({ statusCode: 404, message: 'That review is not among your latest reviews any more. Refresh the page and try again.' })
  return { profile: result.data, review }
}

/**
 * An AI draft of a reply, for the owner to read, change and approve. Nothing is posted here.
 * Recorded as "Review reply": the customer's plan pays, or their trial when nothing has been paid yet.
 * It needs a running trial or a paid plan, and each draft is one of the month's `review_reply` uses (see
 * ACTION_LIMITS), given back when no draft came out.
 */
export async function draftReviewReply(event: H3Event, ws: Workspace, domain: string, reviewId: string): Promise<{ reply: string }> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const { profile, review } = await reviewOf(event, ws.accountId, domain, reviewId)
  const voice = (await loadSetup(useAdminSupabase(event), site.id)).brief?.voice ?? ''
  const { system, prompt } = localReplyPrompt({ business: profile.title, category: profile.category, voice, review })
  const paidWith = await scanMayUseAi(ws.accountId) ? 'plan' : 'trial'
  // Taken last, once the review is found and nothing else can refuse.
  const taken = await takeAction(ws.accountId, 'review_reply', event)
  try {
    const reply = await withUsage({ accountId: ws.accountId, siteId: site.id, feature: 'review_reply', paidWith }, async () => {
      const res = await chat({ model: MODELS.helper, system, prompt, temperature: 0.5, maxTokens: 500, usage: { section: 'content', step: 'review_reply' } })
      return cleanLocalReply(res.text)
    })
    if (!reply) throw new Error('empty draft')
    return { reply }
  } catch (err) {
    await giveBackAction(ws.accountId, 'review_reply', taken.period)
    console.warn('[local] reply draft', (err as Error).message)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not write a draft just now. Please try again, or write the reply yourself.' })
  }
}

/** Posts the reply the owner approved to Google, in place of an earlier reply if there was one. */
export async function postReviewReply(event: H3Event, ws: Workspace, domain: string, reviewId: string, comment: string): Promise<LocalReview> {
  const { profile, review } = await reviewOf(event, ws.accountId, domain, reviewId)
  let sent: GbpReviewReply
  try {
    const { token } = await connectionToken(event, ws.accountId)
    sent = await gbp<GbpReviewReply>(token, `${V4_API}/${profile.account}/${profile.location}/reviews/${encodeURIComponent(review.id)}/reply`, { comment })
  } catch (err) {
    refused(err)
  }
  // The profile kept for 10 minutes is the same object, so the page shows the reply on its next load too.
  review.reply = toLocalReply({ comment, ...sent }) ?? { text: comment, at: new Date().toISOString(), state: 'pending' }
  await logActivity(event, ws, 'local.reply', `Replied to ${review.name}'s Google review for ${domain}`)
  return review
}
