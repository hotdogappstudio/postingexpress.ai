import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { SITE_COVER_COLUMNS } from '../../shared/utils/contentReading'
import { entitlementsOf, isModuleAccount, type SiteCoverRow } from '../../shared/utils/entitlements'
import { newSiteMarks, type CoverAccount } from '../../shared/utils/planCover'
import { cleanScanRoutine, type ScanRoutineId } from '../../shared/utils/scanRoutine'
import { MODULE_COLUMNS } from '../utils/standing'

const SITE_COLUMNS = 'id, domain, created_at, autopilot, auto_publish, autopilot_checked_at, guide_platform, scan_routine'

interface SiteRow { id: string; domain: string; created_at: string; autopilot: boolean; auto_publish: boolean; autopilot_checked_at: string | null; guide_platform: GuidePlatform | null; scan_routine: string | null }

/** What the account's scans and articles say about its websites: which have a finished scan, which a written article. */
interface SiteFacts { reported: Set<string>; written: Set<string> }

const toSite = (row: SiteRow, facts: SiteFacts): Site => ({
  id: row.id, domain: row.domain, createdAt: row.created_at, hasReport: facts.reported.has(row.domain),
  hasArticle: facts.written.has(row.id),
  autopilot: row.autopilot, autoPublish: row.auto_publish, autopilotCheckedAt: row.autopilot_checked_at,
  platform: row.guide_platform, scanRoutine: cleanScanRoutine(row.scan_routine)
})

// `accountId` is the account owner's id (see server/utils/workspace.ts). Callers check the member's permission first.

/** Domains with at least one finished scan, across all of the account's scans (not only the recent ones). */
async function reportedDomains(db: SupabaseClient, accountId: string): Promise<Set<string>> {
  const { data, error } = await db.from('scans').select('domain').eq('user_id', accountId).eq('status', 'done').not('report', 'is', null)
  if (error) dbError(error, 'list finished scans')
  return new Set(data.map(r => r.domain as string))
}

/**
 * The ids of the websites that have at least one written article. An article that is only planned (Autopilot fills
 * the calendar by itself) or that failed does not count: nobody has seen the writer work yet.
 *
 * It only decides whether the dashboard still points to the Content tab, so it never stops a page: if it cannot be
 * read, no website counts as having one.
 */
async function writtenSites(db: SupabaseClient, accountId: string): Promise<Set<string>> {
  const { data, error } = await db.from('articles').select('site_id').eq('user_id', accountId).in('status', WRITTEN_ARTICLE_STATUSES)
  if (error) { console.warn('[sites] written articles', error.message); return new Set() }
  return new Set(data.map(r => r.site_id as string))
}

const siteFacts = async (db: SupabaseClient, accountId: string): Promise<SiteFacts> => {
  const [reported, written] = await Promise.all([reportedDomains(db, accountId), writtenSites(db, accountId)])
  return { reported, written }
}

export async function listSites(event: H3Event, accountId: string): Promise<Site[]> {
  const db = useServerSupabase(event)
  const [{ data, error }, facts] = await Promise.all([
    db.from('sites').select(SITE_COLUMNS).eq('user_id', accountId).order('created_at'),
    siteFacts(db, accountId)
  ])
  if (error) dbError(error, 'list sites')
  return (data as SiteRow[]).map(r => toSite(r, facts))
}

/** The account's website with this address, or a 404. */
export async function siteByDomain(event: H3Event, accountId: string, domain: string): Promise<Site> {
  const site = (await listSites(event, accountId)).find(s => s.domain === domain)
  if (!site) throw createError({ statusCode: 404, message: 'Website not found.' })
  return site
}

/**
 * Adds a website. The account has room while its largest size has (the same for every account).
 *
 * On an account sold in modules each plan works on as many websites as its own size: a plan that is full does not
 * work on the new website. It is added all the same, marked as not covered by that plan, and `notCovered` names the
 * plan so the person is told at once (see newSiteMarks in shared/utils/planCover.ts). Empty for everyone else.
 */
export async function addSite(event: H3Event, accountId: string, domain: string): Promise<AddedSite> {
  const db = useAdminSupabase(event)
  const [{ data: sub, error: subError }, { count, error: countError }, { data: settings, error: settingsError }] = await Promise.all([
    db.from('subscriptions').select(`plan, status, cancel_at_period_end, pending_plan, pending_from${MODULE_COLUMNS}`).eq('user_id', accountId).maybeSingle(),
    db.from('sites').select('id', { count: 'exact', head: true }).eq('user_id', accountId),
    db.from('account_settings').select('autopilot_default').eq('account_id', accountId).maybeSingle()
  ])
  if (subError) dbError(subError, 'load plan')
  if (countError) dbError(countError, 'count sites')
  if (settingsError) dbError(settingsError, 'load settings')

  // How many websites an account can have follows the largest size it holds.
  const plan = PLANS[entitlementsOf(sub).account]
  if ((count ?? 0) >= plan.siteLimit && !await isUnlimitedAccount(accountId, event)) {
    throw plan.siteLimit > 1
      ? sayError(403, 'Your {name} plan includes {limit} websites. Upgrade to add more.', { name: plan.name, limit: plan.siteLimit })
      : sayError(403, 'Your {name} plan includes {limit} website. Upgrade to add more.', { name: plan.name, limit: plan.siteLimit })
  }
  // A smaller plan starts at the renewal (see planChangeWaits): the account must still fit inside it on that day.
  const coming = comingPlan(sub)
  if (coming && (count ?? 0) >= PLANS[coming].siteLimit && !await isUnlimitedAccount(accountId, event)) {
    throw sayError(403, 'Your plan is set to change to {name}, which has no room for another website. Keep your current plan on the Plan & billing page first.', { name: PLANS[coming].name })
  }

  // Websites are counted per plan: a plan of an account sold in modules that has no room left does not work on the
  // new website. A plan sold before the modules works on every website, and nothing is read or written for it.
  const account: CoverAccount = { ...entitlementsOf(sub), modules: isModuleAccount(sub) }
  let marks: ReturnType<typeof newSiteMarks> | null = null
  if (account.modules) {
    const { data: others, error: othersError } = await db.from('sites').select(SITE_COVER_COLUMNS).eq('user_id', accountId)
    if (othersError) dbError(othersError, 'load websites')
    marks = newSiteMarks(account, (others ?? []) as unknown as SiteCoverRow[], await isUnlimitedAccount(accountId, event))
  }

  // Every new website starts on "wait for my approval": nothing goes live on a blog until a person on the account
  // chooses "publish on their date" for that website (Content page and Settings, see updateSite).
  const { data, error } = await db.from('sites').insert({
    user_id: accountId, domain,
    autopilot: settings?.autopilot_default ?? true,
    auto_publish: false,
    ...(marks ? { scan_covered: marks.scan_covered, content_covered: marks.content_covered } : {})
  }).select(SITE_COLUMNS).single()
  if (error?.code === '23505') throw sayError(409, '{domain} is already in your account.', { domain })
  if (error) dbError(error, 'add site')
  // A website removed and added again keeps its old scans.
  return {
    ...toSite(data as SiteRow, await siteFacts(db, accountId)),
    // A plan the account does not hold works on no website: its tabs are locked as "not part of your plan".
    cover: marks ? { scan: account.scan !== null && marks.scan_covered, content: account.content !== null && marks.content_covered } : { scan: true, content: true },
    notCovered: marks?.full ?? []
  }
}

export async function updateSite(event: H3Event, accountId: string, id: string, patch: { autopilot?: boolean; autoPublish?: boolean }): Promise<Site> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('sites').update({
    ...(patch.autopilot !== undefined ? { autopilot: patch.autopilot } : {}),
    ...(patch.autoPublish !== undefined ? { auto_publish: patch.autoPublish } : {})
  }).eq('id', id).eq('user_id', accountId).select(SITE_COLUMNS).maybeSingle()
  if (error) dbError(error, 'update site')
  if (!data) throw createError({ statusCode: 404, message: 'Website not found.' })
  return toSite(data as SiteRow, await siteFacts(db, accountId))
}

/**
 * Keeps how often Autopilot starts a quick refresh for the website by itself (see shared/utils/scanRoutine.ts).
 * Whether the website may have a routine is the caller's to check first (requireScanRoutine).
 *
 * Switching a routine on writes this moment as its last run, so the first quick refresh comes one interval later,
 * not within the hour. Changing from one routine to another keeps the time of the last run, and so does switching
 * it off.
 */
export async function setSiteRoutine(event: H3Event, accountId: string, id: string, routine: ScanRoutineId): Promise<Site> {
  const db = useAdminSupabase(event)
  let row: SiteRow | null = null
  if (routine !== 'off') {
    // Only a website whose routine is off is "switched on": the database changes the row only while it still is.
    const { data, error } = await db.from('sites').update({ scan_routine: routine, scan_routine_at: new Date().toISOString() })
      .eq('id', id).eq('user_id', accountId).eq('scan_routine', 'off').select(SITE_COLUMNS).maybeSingle()
    if (error) dbError(error, 'switch scan routine on')
    row = data as SiteRow | null
  }
  if (!row) {
    const { data, error } = await db.from('sites').update({ scan_routine: routine }).eq('id', id).eq('user_id', accountId).select(SITE_COLUMNS).maybeSingle()
    if (error) dbError(error, 'set scan routine')
    row = data as SiteRow | null
  }
  if (!row) throw createError({ statusCode: 404, message: 'Website not found.' })
  return toSite(row, await siteFacts(db, accountId))
}

/**
 * Keeps the tool a website is built with, as a person chose it, so its report, fix pack and PDF show that tool's
 * steps. `null` takes the choice away: the steps follow what the scan found again (see sitePlatform).
 */
export async function setSitePlatform(event: H3Event, accountId: string, id: string, platform: GuidePlatform | null): Promise<Site> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('sites').update({ guide_platform: platform })
    .eq('id', id).eq('user_id', accountId).select(SITE_COLUMNS).maybeSingle()
  if (error) dbError(error, 'set site platform')
  if (!data) throw createError({ statusCode: 404, message: 'Website not found.' })
  return toSite(data as SiteRow, await siteFacts(db, accountId))
}

/** The tool chosen for the account's website with this address. Null when nobody chose one, or the website was removed. */
export async function chosenPlatform(event: H3Event, accountId: string, domain: string): Promise<GuidePlatform | null> {
  const { data, error } = await useServerSupabase(event).from('sites').select('guide_platform').eq('user_id', accountId).eq('domain', domain).maybeSingle()
  if (error) dbError(error, 'load site platform')
  return (data?.guide_platform as GuidePlatform | null | undefined) ?? null
}

/** Adds the site unless the account already has it. Returns nothing if the plan has no room left. */
export async function ensureSite(event: H3Event, accountId: string, domain: string): Promise<void> {
  if ((await listSites(event, accountId)).some(s => s.domain === domain)) return
  try {
    await addSite(event, accountId, domain)
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    if (status !== 403 && status !== 409) throw err
  }
}

export async function removeSite(event: H3Event, accountId: string, id: string): Promise<string> {
  const { data, error } = await useAdminSupabase(event)
    .from('sites').delete().eq('id', id).eq('user_id', accountId).select('id, domain')
  if (error) dbError(error, 'remove site')
  if (!data.length) throw createError({ statusCode: 404, message: 'Website not found.' })
  return data[0]!.domain as string
}
