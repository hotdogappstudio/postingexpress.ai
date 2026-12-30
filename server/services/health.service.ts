import { HEALTH_CAUSES, HEALTH_ERROR_MAX, healthAlert, type HealthCause } from '../../shared/utils/health'

/**
 * The health log: one row in `health_events` each time a scan fails, or finishes with a part of the report missing.
 * It keeps what the customer never sees: the real error, the step the scan was on and the model involved, so staff
 * can tell afterwards what went wrong (see /admin/health).
 */
export interface HealthNote {
  cause: HealthCause
  /** The real error, in the provider's or the code's own words. */
  error?: string | null
  /** Who was asked: 'openrouter', 'dataforseo', 'pagespeed'. */
  provider?: string
  /** The model or data source involved, when the problem is about one. */
  model?: string
  /** The AI assistant, when the problem is about one assistant's answers. */
  engine?: string
  /** Who started the scan. */
  trigger?: string | null
}

/**
 * Writes one problem of one scan to the log. The scan's own row says whose it is and how far it got.
 * It never throws and never changes the scan: by the time this runs, the customer's report is already decided.
 * A scan has one row per cause (and assistant), so finding the same stuck scan twice does not count twice.
 */
export async function recordHealth(scanId: string, note: HealthNote): Promise<void> {
  try {
    const db = useAdminSupabase()
    const { data: scan, error: readError } = await db.from('scans').select('user_id, domain, level, paid_with, stage, progress').eq('id', scanId).maybeSingle()
    if (readError) throw new Error(readError.message)
    if (!scan) return
    const error = note.error ? String(note.error).slice(0, HEALTH_ERROR_MAX) : null
    const { error: writeError } = await db.from('health_events').upsert({
      area: 'scan',
      severity: HEALTH_CAUSES[note.cause].severity,
      cause: note.cause,
      alert: healthAlert(note.cause, error),
      provider: note.provider ?? '',
      model: (note.model ?? '').slice(0, 120),
      engine: note.engine ?? '',
      stage: scan.stage ?? null,
      progress: scan.progress ?? null,
      error,
      scan_id: scanId,
      account_id: scan.user_id ?? null,
      domain: scan.domain ?? null,
      level: scan.level ?? null,
      paid_with: scan.paid_with ?? null,
      trigger: note.trigger ?? null
    }, { onConflict: 'scan_id,cause,engine', ignoreDuplicates: true })
    if (writeError) throw new Error(writeError.message)
  } catch (err) {
    console.warn(`[health] could not record "${note.cause}" for scan ${scanId}:`, (err as Error).message)
  }
}
