import type { H3Event } from 'h3'
import { savedLanguageOfEmail, sendScanFinishedEmail, jobSiteUrl } from '../email.service'
import { runScan } from './run'

/**
 * The waiting line for full scans (see supabase/migrations/20270121000100_scan_queue.sql).
 *
 * Only `scanMaxRunning` full scans run at the same time. One more waits, and its report page says so. A waiting scan
 * starts when a running one ends (`kickScanQueue`, called at the end of every full scan) or, should that call be lost,
 * within a minute through the timed job /api/cron/scan-queue. When a scan that waited is finished, the person who
 * asked for it gets an email. Quick refreshes never wait: they ask no AI assistants.
 */

/** How many full scans may run at the same time (NUXT_SCAN_MAX_RUNNING). */
export const scanPlaces = () => Math.max(1, Number(useRuntimeConfig().scanMaxRunning) || 25)

/** 0: the scan may start now. Above 0: its place in the line, and it now waits. Never refuses: on an error it starts. */
export async function takeScanPlace(scanId: string): Promise<number> {
  const { data, error } = await useAdminSupabase().rpc('scan_take_place', { p_scan: scanId, p_limit: scanPlaces() })
  if (error) {
    console.warn('[scan queue] take place', error.message)
    return 0
  }
  return typeof data === 'number' ? data : 0
}

/** The scan's place in the line (1 = next), or null when it is not waiting. */
export async function queuePosition(scan: { id: string; status: string; queued_at: string | null; started_at: string | null }): Promise<number | null> {
  if (scan.status !== 'queued' || !scan.queued_at || scan.started_at) return null
  const { count, error } = await useAdminSupabase().from('scans').select('id', { count: 'exact', head: true })
    .eq('status', 'queued').not('queued_at', 'is', null).is('started_at', null).lte('queued_at', scan.queued_at)
  if (error) {
    console.warn('[scan queue] position', error.message)
    return 1
  }
  return Math.max(1, count ?? 1)
}

/** Starts the scans that waited longest, as many as there are free places. Each one keeps running after the answer. */
export async function startWaitingScans(event: H3Event): Promise<number> {
  const { data, error } = await useAdminSupabase().rpc('scan_next_waiting', { p_limit: scanPlaces() })
  if (error) {
    console.warn('[scan queue] next', error.message)
    return 0
  }
  const picked = (data ?? []) as { scan_id: string; scan_domain: string; scan_level: ScanLevel; scan_survey: ScanSurvey | null }[]
  for (const s of picked) {
    const job = runScan(s.scan_id, s.scan_domain, s.scan_level, s.scan_survey ?? undefined)
      .catch(err => console.error('[scan queue] job', err))
      .then(() => tellScanFinished(s.scan_id))
    event.waitUntil?.(job)
  }
  return picked.length
}

/**
 * Asks the timed job to start the next waiting scans now, in a server function of its own: the scan that calls this
 * has used up most of its own time. Does nothing when nobody waits. Never fails the caller.
 */
export async function kickScanQueue(): Promise<void> {
  try {
    const { count } = await useAdminSupabase().from('scans').select('id', { count: 'exact', head: true })
      .eq('status', 'queued').not('queued_at', 'is', null).is('started_at', null)
    if (!count) return
    const base = jobSiteUrl()
    const secret = process.env.CRON_SECRET
    if (!base || !secret) return
    await fetch(`${base}/api/cron/scan-queue`, { headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(20_000) })
  } catch (err) {
    console.warn('[scan queue] kick', (err as Error).message)
  }
}

/** The email to the person who asked for a scan that had to wait: its report is ready, or it could not finish. */
async function tellScanFinished(scanId: string): Promise<void> {
  try {
    const db = useAdminSupabase()
    const { data: scan } = await db.from('scans').select('id, domain, status, requested_by').eq('id', scanId).maybeSingle()
    if (!scan?.requested_by || (scan.status !== 'done' && scan.status !== 'failed')) return
    const { data: login } = await db.auth.admin.getUserById(scan.requested_by as string)
    const to = login?.user?.email
    const base = jobSiteUrl()
    if (!to || !base) return
    await sendScanFinishedEmail({
      to, domain: scan.domain as string, done: scan.status === 'done', link: `${base}/app/report/${scan.id}`
    }, await savedLanguageOfEmail(undefined, to))
  } catch (err) {
    console.warn('[scan queue] email', (err as Error).message)
  }
}
