import type { User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { MODELS } from './scan/models'
import { chat } from './scan/openrouter'

// Facts saved for the admin's future Analysis tab, because they cannot be worked out afterwards: where an account
// signed up from, how it found us, when it was last active, what kind of business each website is, and why a plan
// was canceled. Nothing here may ever break the page or the scan that triggered it.

const SOURCE_COOKIE = 'sx_src'
const SEEN_COOKIE = 'sx_seen'
const DAY = 86400_000
const cookie = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: !import.meta.dev }

/**
 * A visitor's very first page: the campaign tags on the link, the site they came from and the page they landed on.
 * Kept in a cookie for 90 days and copied to the account when they sign up. Never overwritten by later visits.
 */
export function rememberFirstVisit(event: H3Event) {
  if (event.method !== 'GET' || getCookie(event, SOURCE_COOKIE)) return
  try {
    const visit = firstVisit({
      query: getQuery(event), referrer: getRequestHeader(event, 'referer'), path: event.path,
      host: getRequestHost(event, { xForwardedHost: true })
    })
    setCookie(event, SOURCE_COOKIE, JSON.stringify(visit), { ...cookie, maxAge: 90 * 86400 })
  } catch (err) {
    console.warn('[insights] first visit', (err as Error).message)
  }
}

const VISIT_COOKIE = 'sx_visit'

/**
 * Counts visits to the website for the admin's trend chart. A visit is a person opening a page when they were not
 * here in the last 30 minutes; a cookie holding nothing but the time of their last request tells the two apart.
 * Only counts go into the database (per hour, country, source, landing page and kind of device), never anything
 * that identifies the visitor.
 * Visits to a developer's local copy are marked as tests and stay out of the live numbers.
 */
export function countVisit(event: H3Event, page: boolean) {
  try {
    const now = Date.now()
    const step = visitStep({
      page, method: event.method, path: event.path, last: getCookie(event, VISIT_COOKIE), now,
      userAgent: getRequestHeader(event, 'user-agent'), accept: getRequestHeader(event, 'accept'),
      fetchDest: getRequestHeader(event, 'sec-fetch-dest'),
      purpose: getRequestHeader(event, 'sec-purpose') ?? getRequestHeader(event, 'purpose')
    })
    if (step === 'skip') return
    setCookie(event, VISIT_COOKIE, String(now), { ...cookie, maxAge: VISIT_GAP_MS / 1000 })
    if (step === 'keep') return
    // Where this visit came from, for the Marketing page: read the same way as a sign-up's first visit, so the two
    // always land in the same channel.
    const seen = firstVisit({
      query: getQuery(event), referrer: getRequestHeader(event, 'referer'), path: event.path,
      host: getRequestHost(event, { xForwardedHost: true })
    })
    const from = classifyVisit(seen)
    const job = Promise.resolve(useAdminSupabase(event).rpc('count_web_visit', {
      p_country: cleanCountry(getRequestHeader(event, 'x-vercel-ip-country')) || '', p_test: import.meta.dev,
      p_channel: from.channel, p_source: from.source, p_campaign: seen.campaign, p_landing: landingKey(seen.landing),
      p_device: deviceOf(getRequestHeader(event, 'user-agent'))
    })).then(({ error }) => { if (error) console.warn('[insights] visit', error.message) })
      .catch(err => console.warn('[insights] visit', (err as Error).message))
    event.waitUntil?.(job)
  } catch (err) {
    console.warn('[insights] visit', (err as Error).message)
  }
}

const seenMark = (user: User) => `${user.id}.${new Date().toISOString().slice(0, 10)}`
/** False once this browser has been noted for this person today, so the caller can skip looking up the account. */
export const touchDue = (event: H3Event, user: User) => getCookie(event, SEEN_COOKIE) !== seenMark(user)

/**
 * Called on every request a logged-in person makes, and does its work at most once a day per browser (a cookie remembers):
 * marks the account as active today and, for the owner, fills in where they signed up from (the hosting platform's
 * country header, an estimate) and how they found us (only in an account's first week, so an old account's source is
 * never made up from a visit long after it signed up). The page does not wait for it.
 */
export function touchAccount(event: H3Event, user: User, seat: { accountId: string; isOwner: boolean }) {
  try {
    if (!touchDue(event, user)) return
    setCookie(event, SEEN_COOKIE, seenMark(user), { ...cookie, maxAge: 2 * 86400 })

    const owner = seat.isOwner
    const isNew = owner && Date.now() - new Date(user.created_at).getTime() < 7 * DAY
    const visit = isNew ? parseFirstVisit(getCookie(event, SOURCE_COOKIE)) : null
    const job = Promise.resolve(useAdminSupabase(event).rpc('touch_account_insight', {
      p_account: seat.accountId,
      p_country: owner ? cleanCountry(getRequestHeader(event, 'x-vercel-ip-country')) || null : null,
      p_source: visit?.source || null, p_medium: visit?.medium || null, p_campaign: visit?.campaign || null,
      p_referrer: visit?.referrer || null, p_landing: visit?.landing ?? null, p_first_visit: visit?.at ?? null
    })).then(({ error }) => { if (error) console.warn('[insights] touch', error.message) })
      .catch(err => console.warn('[insights] touch', (err as Error).message))
    event.waitUntil?.(job)
  } catch (err) {
    console.warn('[insights] touch', (err as Error).message)
  }
}

// ---------- What kind of business a website is ----------

const categorySchema = z.object({ category: z.enum(SITE_CATEGORY_IDS), sellingModel: z.enum(SELLING_MODEL_IDS) })

interface SiteToClassify { siteId: string; accountId: string; scanId: string }

/**
 * Picks the website's category and how it sells, from the two fixed lists, with one small AI call on what the scan
 * already read (no new crawl). The cost is ours, recorded under Internal. Throws when the AI call fails.
 */
async function classifySite(site: SiteToClassify, trigger: 'system' | 'staff') {
  const db = useAdminSupabase()
  const [scan, pages, setup] = await Promise.all([
    db.from('scans').select('host:report->>host, brand:report->>brand, platform:report->facts->>platform').eq('id', site.scanId).maybeSingle(),
    db.from('scan_pages').select('title:data->>title, description:data->>metaDescription').eq('scan_id', site.scanId).order('id').limit(15),
    db.from('site_content_profiles').select('summary:profile->>summary, businessType:profile->>businessType').eq('site_id', site.siteId).maybeSingle()
  ])
  if (scan.error) dbError(scan.error, 'load scan for category')
  const s = scan.data as { host: string | null; brand: string | null; platform: string | null } | null
  if (!s?.host) throw new Error('The scan has no report to read.')
  const rows = (pages.data ?? []) as { title: string | null; description: string | null }[]
  const profile = setup.data as { summary: string | null; businessType: string | null } | null
  const list = (items: readonly { id: string; label: string; hint: string }[]) => items.map(i => `- ${i.id}: ${i.label} (${i.hint})`).join('\n')

  return withUsage({ accountId: site.accountId, siteId: site.siteId, feature: 'category', refKind: 'scan', refId: site.scanId, trigger, paidWith: 'internal' }, async () => {
    const res = await chat({
      usage: { section: 'internal', step: 'category' },
      model: MODELS.helper, schema: categorySchema, schemaName: 'site_category', temperature: 0, maxTokens: 1500,
      system: 'You sort small-business websites into fixed categories. Use only what the website shows. Reply with ids from the lists, nothing else.',
      prompt: `Website: ${s.host}${s.brand ? ` (${s.brand})` : ''}${s.platform ? `. Built with ${s.platform}` : ''}.
Home page title: ${rows[0]?.title ?? '(none)'}
Home page description: ${rows[0]?.description ?? '(none)'}
${profile?.summary ? `What it sells, read from the website earlier: ${profile.summary}${profile.businessType ? ` (business type: ${profile.businessType})` : ''}\n` : ''}Titles of its other pages: ${JSON.stringify(rows.slice(1).map(r => r.title).filter(Boolean))}

1. category: the ONE category that best describes what this business sells or does.
${list(SITE_CATEGORIES)}

2. sellingModel: the ONE way it mainly sells.
${list(SELLING_MODELS)}`
    })
    const { error } = await db.from('site_insights').upsert({
      site_id: site.siteId, account_id: site.accountId, category: res.data.category, selling_model: res.data.sellingModel,
      scan_id: site.scanId, classified_at: new Date().toISOString()
    })
    if (error) dbError(error, 'save site category')
    return res.data
  })
}

/**
 * After a scan has finished: gives the website its category if it has none yet. Once per website, and never for an
 * account that has not paid (the rule that such an account never costs AI money holds here too; the staff fill-in
 * below covers those websites when wanted). Never throws, so it can never fail a scan.
 */
export async function classifyAfterScan(scanId: string, owner: { accountId: string | null; siteId: string | null; aiAllowed: boolean }) {
  if (!owner.aiAllowed || !owner.accountId || !owner.siteId) return
  try {
    const db = useAdminSupabase()
    const [{ data: done }, { data: scan }] = await Promise.all([
      db.from('site_insights').select('site_id').eq('site_id', owner.siteId).maybeSingle(),
      db.from('scans').select('status').eq('id', scanId).maybeSingle()
    ])
    if (done || scan?.status !== 'done') return
    await classifySite({ siteId: owner.siteId, accountId: owner.accountId, scanId }, 'system')
  } catch (err) {
    console.warn('[insights] category', (err as Error).message)
  }
}

/**
 * The one-off fill-in, started by a super admin: works through scanned websites that have no category yet, a batch
 * at a time. Returns how many were done and how many are still waiting.
 */
export async function fillSiteCategories(limit = 20): Promise<{ done: number; failed: number; left: number }> {
  const { data, error } = await useAdminSupabase().rpc('admin_sites_without_category', { p_limit: limit })
  if (error) dbError(error, 'list websites without a category')
  const rows = (data ?? []) as { site_id: string; account_id: string; scan_id: string | null; total: number }[]
  let done = 0
  let failed = 0
  for (const r of rows) {
    if (!r.scan_id) { failed++; continue }
    try {
      await classifySite({ siteId: r.site_id, accountId: r.account_id, scanId: r.scan_id }, 'staff')
      done++
    } catch (err) {
      failed++
      console.warn('[insights] category fill-in', (err as Error).message)
    }
  }
  return { done, failed, left: Math.max(0, Number(rows[0]?.total ?? 0) - done) }
}

/** How many scanned websites still have no category. */
export async function sitesWithoutCategory(): Promise<number> {
  const { data, error } = await useAdminSupabase().rpc('admin_sites_without_category', { p_limit: 1 })
  if (error) dbError(error, 'count websites without a category')
  return Number((data as { total: number }[] | null)?.[0]?.total ?? 0)
}

// ---------- Why a plan was canceled ----------

/** Saves the optional answer to "why are you canceling?". Never stops the cancellation itself. */
export async function saveCancelFeedback(event: H3Event, accountId: string, account: Account, reason: CancelReasonId, comment: string) {
  try {
    const { error } = await useAdminSupabase(event).from('cancel_feedback').insert({
      account_id: accountId, plan: account.plan, billing_cycle: account.billingCycle, status: account.status, reason, comment
    })
    if (error) console.warn('[insights] cancel feedback', error.message)
  } catch (err) {
    console.warn('[insights] cancel feedback', (err as Error).message)
  }
}
