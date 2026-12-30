import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { SITE_COVER_COLUMNS } from '../../shared/utils/contentReading'
import { siteCovered, type SiteCoverRow } from '../../shared/utils/entitlements'
import { SCAN_QUOTAS } from '../../shared/utils/plans'
import { scanRoutineDue } from '../../shared/utils/scanRoutine'
import type { SubscriptionRow } from '../utils/access'
import { moduleNotHeld } from '../utils/moduleRefusal'
import { scanRoutineOpen } from '../utils/routineOpen'
import { STANDING_COLUMNS, readStanding, standingOf, type Standing } from '../utils/standing'
import { wrongKindOfPlan } from './billing/picks'
import { loadSetup } from './contentSetup.service'
import { runScan } from './scan/run'
import { scanUsage } from './scan/quota'

/**
 * The scan routine: for each website with Autopilot on and a routine chosen (twice a month, every 10 days, weekly),
 * the hourly `autopilot:run` task starts a quick refresh when one is due. The rules of when are in
 * shared/utils/scanRoutine.ts.
 *
 * It is the customer's own quick refresh (`paid_with = 'plan'`): counted in the account's quick refreshes of the
 * month exactly like one started by hand, and never started once they are used up. That is the difference from the
 * free monthly check-up (autopilot.service.ts), which is paid by us, is not counted, and is left as it is.
 */

// ---------- Switching it on ----------

/**
 * Stops the request when this website cannot have a routine: it is not open yet (a request made by hand, since no
 * page offers it), the account does not hold SEO & GEO Scan, or, on an account sold in modules, SEO & GEO Scan
 * does not work on this website. Switching a routine off needs none of this and never comes here.
 */
export async function requireScanRoutine(event: H3Event, accountId: string, siteId: string): Promise<void> {
  if (!scanRoutineOpen()) throw wrongKindOfPlan()
  const db = useAdminSupabase(event)
  const { standing, error } = await readStanding(db, accountId)
  if (error) dbError(error, 'load plan')
  if (!standing.scan) throw moduleNotHeld('scan', 403)
  // A plan sold before the modules holds SEO & GEO Scan on every website.
  if (standing.billingModel !== 'modules') return
  const { data, error: sitesError } = await db.from('sites').select(`domain, ${SITE_COVER_COLUMNS}`).eq('user_id', accountId)
  if (sitesError) dbError(sitesError, 'load websites')
  const sites = (data ?? []) as unknown as (SiteCoverRow & { domain: string })[]
  const site = sites.find(s => s.id === siteId)
  if (!site) throw createError({ statusCode: 404, message: 'Website not found.' })
  if (!siteCovered(siteId, sites, 'scan', standing, await isUnlimitedAccount(accountId, event))) {
    throw sayError(403, 'SEO & GEO Scan does not work on {domain} in your plan, so it cannot have a scan routine.', { domain: site.domain })
  }
}

// ---------- The hourly run ----------

interface RoutineSite {
  id: string; user_id: string; domain: string
  scan_routine: string
  /** When the routine last ran for the website, and when its free monthly check-up last started. */
  scan_routine_at: string | null; autopilot_checked_at: string | null
}

/** One run of the routines. In a trial run (`dryRun`) nothing is started and nothing is saved: the websites are only listed. */
export interface RoutineRun {
  dryRun: boolean
  /** The moment the run looks at, in milliseconds. */
  now: number
  /** The websites whose quick refresh was started (in a trial run: would have been). */
  started: string[]
}

const PAGE = 1000
/** How many ids one question to the database names at most, so its address stays short. */
const IDS_PER_QUESTION = 100
/**
 * The most quick refreshes one run starts. They run side by side while the articles are written, and the run waits
 * for them, so they must all fit in the server's time limit. A website that does not get its turn stays due: the
 * next run, an hour later, starts it (the one that has waited longest goes first).
 */
export const MAX_ROUTINE_SCANS_PER_RUN = 5
/** A scan that started less than this long ago is still running: the routine waits for it instead of scanning beside it. */
const BUSY_MS = 30 * 60_000

/** Every website with Autopilot on and a routine chosen. */
async function routineSites(db: SupabaseClient): Promise<RoutineSite[]> {
  const sites: RoutineSite[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('sites').select('id, user_id, domain, scan_routine, scan_routine_at, autopilot_checked_at')
      .eq('autopilot', true).neq('scan_routine', 'off').order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(`scan routine sites: ${error.message}`)
    sites.push(...(data as RoutineSite[]))
    if (data.length < PAGE) break
  }
  return sites
}

/**
 * The accounts among these that pay for SEO & GEO Scan, each with where it stands: the same reading of the
 * `subscriptions` row as the monthly check-up's (paidAccounts in autopilot.service.ts). A trial's scans are for the
 * person to use, and an ended plan has none, so the routine only runs on paid plans.
 */
async function scanPayers(db: SupabaseClient, accountIds: string[], now: number): Promise<Map<string, Standing>> {
  const payers = new Map<string, Standing>()
  for (let i = 0; i < accountIds.length; i += IDS_PER_QUESTION) {
    const { data, error } = await db.from('subscriptions').select(`user_id, ${STANDING_COLUMNS}`).in('user_id', accountIds.slice(i, i + IDS_PER_QUESTION))
    if (error) throw new Error(`plans: ${error.message}`)
    for (const sub of data ?? []) {
      const standing = standingOf(sub as SubscriptionRow, now)
      if (standing.paid && standing.scan !== null) payers.set(sub.user_id as string, standing)
    }
  }
  return payers
}

/**
 * How many of the month's quick refreshes the account has left for the routine: the same count a quick refresh
 * started by hand is held to (scanUsage). A testing account with no limits is held to its plan's own number here,
 * like Autopilot's articles (`planLimitOnly` in allowance.service.ts), so it is not scanned without end by itself.
 * Below zero: more were started than the plan has.
 */
async function refreshesLeft(db: SupabaseClient, accountId: string, standing: Standing): Promise<number> {
  const usage = await scanUsage(db, accountId, { access: standing.access, status: standing.status, modules: standing, billingModel: standing.billingModel })
  if (!usage.allowed || !usage.lite || !standing.scan) return 0
  return Math.min(usage.lite.limit, SCAN_QUOTAS[standing.scan].lite) - usage.lite.used
}

/**
 * Only the run that changes the website's row starts its quick refresh, so two servers at work never start it
 * twice. The row must also still say what was read: Autopilot on and the same routine, so a routine the customer
 * switched off a moment ago is not run once more.
 */
async function claimRoutine(db: SupabaseClient, site: RoutineSite, now: number): Promise<boolean> {
  const claim = db.from('sites').update({ scan_routine_at: new Date(now).toISOString() }).eq('id', site.id)
    .eq('autopilot', true).eq('scan_routine', site.scan_routine)
  const { data, error } = await (site.scan_routine_at ? claim.eq('scan_routine_at', site.scan_routine_at) : claim.is('scan_routine_at', null)).select('id')
  if (error) console.warn('[routine] claim', site.domain, error.message)
  return !!data?.length
}

/** Puts the time back when nothing was started after all, so the website stays due for the next run. */
async function releaseRoutine(db: SupabaseClient, site: RoutineSite, now: number): Promise<void> {
  const { error } = await db.from('sites').update({ scan_routine_at: site.scan_routine_at }).eq('id', site.id).eq('scan_routine_at', new Date(now).toISOString())
  if (error) console.warn('[routine] release', site.domain, error.message)
}

/**
 * Starts the quick refreshes that are due and returns them still running: the caller waits for them. The domains
 * are added to `run.started`. In a trial run nothing is started: the domains are only listed.
 *
 * A website is passed over, and looked at again by the next run, when: the account has not paid or does not hold
 * SEO & GEO Scan; on an account sold in modules, SEO & GEO Scan does not work on it; it was never scanned, or a
 * scan of it is queued or running; its country is not known; or the month's quick refreshes are used up. Nothing
 * is written for it, so it stays due and looking again costs nothing.
 */
export async function startRoutineScans(db: SupabaseClient, run: RoutineRun): Promise<Promise<void>[]> {
  if (!scanRoutineOpen()) return []
  const ranAt = (s: RoutineSite) => (s.scan_routine_at ? new Date(s.scan_routine_at).getTime() : 0)
  const due = (await routineSites(db)).filter(s => scanRoutineDue(s.scan_routine, s.scan_routine_at, run.now, s.autopilot_checked_at))
    // The website that has waited longest first, so none is left behind by the limit of one run.
    .sort((a, b) => ranAt(a) - ranAt(b) || a.id.localeCompare(b.id))
  if (!due.length) return []
  const payers = await scanPayers(db, [...new Set(due.map(s => s.user_id))], run.now)
  /** The websites SEO & GEO Scan works on, for each account sold in modules that was looked at. */
  const covered = new Map<string, SiteCoverRow[]>()
  /** Accounts whose quick refreshes are used up, or could not be counted: nothing more is looked at for them in this run. */
  const usedUp = new Set<string>()

  const jobs: Promise<void>[] = []
  for (const site of due) {
    if (jobs.length >= MAX_ROUTINE_SCANS_PER_RUN) break
    const standing = payers.get(site.user_id)
    if (!standing || usedUp.has(site.user_id)) continue
    try {
      if (standing.billingModel === 'modules') {
        if (!covered.has(site.user_id)) {
          const { data, error } = await db.from('sites').select(SITE_COVER_COLUMNS).eq('user_id', site.user_id)
          if (error) throw new Error(`websites: ${error.message}`)
          covered.set(site.user_id, (data ?? []) as unknown as SiteCoverRow[])
        }
        if (!siteCovered(site.id, covered.get(site.user_id)!, 'scan', standing, await isUnlimitedAccount(site.user_id))) continue
      }
      const { data: scans, error: scansError } = await db.from('scans').select('id, status, created_at').eq('user_id', site.user_id).eq('domain', site.domain)
        .neq('status', 'failed').order('created_at', { ascending: false }).limit(1)
      if (scansError) throw new Error(`scans: ${scansError.message}`)
      const last = scans?.[0]
      // As for the check-up: the first scan of a website is always the person's own.
      if (!last) continue
      if ((last.status === 'queued' || last.status === 'running') && run.now - new Date(last.created_at).getTime() < BUSY_MS) continue
      // A scan started by hand is refused until the owner has said which country the business serves (see createScan):
      // the keyword data depends on it. The routine waits for that answer too.
      if (!(await loadSetup(db, site.id)).business?.country) continue
      // Counted before anything is written, so a website whose account is used up stays due.
      if (await refreshesLeft(db, site.user_id, standing) <= 0) {
        usedUp.add(site.user_id)
        continue
      }
    } catch (err) {
      // What could not be read is not started unchecked. The next run looks again.
      console.warn('[routine]', site.domain, (err as Error).message)
      continue
    }
    if (run.dryRun) {
      run.started.push(site.domain)
      jobs.push(Promise.resolve())
      continue
    }
    if (!await claimRoutine(db, site, run.now)) continue
    // The customer's own quick refresh: `plan` counts it in the account's allowance, and no extra credit is ever spent.
    const { data: scan, error } = await db.from('scans').insert({ user_id: site.user_id, site_id: site.id, domain: site.domain, level: 'lite', paid_with: 'plan' }).select('id').single()
    if (error) {
      console.warn('[routine] scan', site.domain, error.message)
      await releaseRoutine(db, site, run.now)
      continue
    }
    // Counted once more, now with this scan in it: when another scan took the last quick refresh in the same moment
    // (a second server, or the person pressing the button), this one is taken away again before it has done anything.
    const left = await refreshesLeft(db, site.user_id, standing).catch(() => 0)
    if (left < 0) {
      const { error: removeError } = await db.from('scans').delete().eq('id', scan.id)
      if (removeError) console.warn('[routine] remove', site.domain, removeError.message)
      else {
        await releaseRoutine(db, site, run.now)
        usedUp.add(site.user_id)
        continue
      }
    }
    run.started.push(site.domain)
    jobs.push(runScan(scan.id, site.domain, 'lite', undefined, 'autopilot').catch(err => console.error('[routine] scan job', err)))
  }
  return jobs
}

/**
 * The routines' part of the hourly Autopilot run. Never throws: the articles are written whatever happens here.
 * `jobs` are the quick refreshes it started, still running; the caller waits for them before the run ends.
 * `now` is the moment to look at (for trying a moment that is not now, in a trial run).
 */
export async function startScanRoutines(options: { dryRun?: boolean; now?: number } = {}): Promise<{ dryRun: boolean; started: string[]; jobs: Promise<void>[] }> {
  const run: RoutineRun = { dryRun: !!options.dryRun, now: options.now ?? Date.now(), started: [] }
  try {
    const jobs = await startRoutineScans(useAdminSupabase(), run)
    return { dryRun: run.dryRun, started: run.started, jobs }
  } catch (err) {
    console.error('[routine]', (err as Error).message)
    return { dryRun: run.dryRun, started: run.started, jobs: [] }
  }
}
