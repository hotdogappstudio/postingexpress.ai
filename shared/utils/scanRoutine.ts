import { MODULE_PLANS_RELEASED } from './modules'
import { phrase } from './phrases'

/**
 * The scan routine: quick refreshes Autopilot starts for a website by itself, as often as the customer chose.
 * A setting of each website, beside its Autopilot switch (`sites.scan_routine`, `sites.scan_routine_at`).
 *
 * Each run is the customer's own quick refresh: it is counted in the account's quick refreshes of the month, like
 * one started by hand. The free monthly check-up (see progressReport.ts) is something else and stays as it is.
 *
 * This file holds the rules, with no database and no network, so they can be tested alone. What starts the scans
 * is in server/services/scanRoutine.service.ts.
 */
export const SCAN_ROUTINE_IDS = ['off', 'twice_monthly', 'every_10_days', 'weekly'] as const
export type ScanRoutineId = typeof SCAN_ROUTINE_IDS[number]
export const isScanRoutine = (v: unknown): v is ScanRoutineId => typeof v === 'string' && (SCAN_ROUTINE_IDS as readonly string[]).includes(v)
/** A routine read from outside (the database, a form). Anything that is not one counts as off. */
export const cleanScanRoutine = (v: unknown): ScanRoutineId => (isScanRoutine(v) ? v : 'off')

/** What the customer picks from, and how many days lie between two runs (`days`; none for off). */
export const SCAN_ROUTINES: Record<ScanRoutineId, { label: string; days: number | null }> = {
  off: { label: phrase('Off'), days: null },
  twice_monthly: { label: phrase('Twice a month'), days: 15 },
  every_10_days: { label: phrase('Every 10 days'), days: 10 },
  weekly: { label: phrase('Weekly'), days: 7 }
}
/** The same as a list, in the order the box shows them. */
export const SCAN_ROUTINE_CHOICES = SCAN_ROUTINE_IDS.map(id => ({ id, ...SCAN_ROUTINES[id] }))

const DAY_MS = 86400_000
/** The routine leaves this long after the free monthly check-up, so a website is not scanned twice in a day. */
export const SCAN_ROUTINE_CHECKUP_GAP_MS = DAY_MS

/**
 * Whether a website's routine is due at `now`.
 * - `ranAt`: when the routine last ran. Switching a routine on writes that moment there, so the first run comes one
 *   interval later. A routine with no time at all (set some other way than through the website) has never run: it is due.
 * - `checkedAt`: when the free monthly check-up last started for the website. For a day after it the routine waits.
 */
export function scanRoutineDue(routine: unknown, ranAt: string | null | undefined, now: number, checkedAt?: string | null): boolean {
  const days = SCAN_ROUTINES[cleanScanRoutine(routine)].days
  if (!days) return false
  if (checkedAt && now - new Date(checkedAt).getTime() < SCAN_ROUTINE_CHECKUP_GAP_MS) return false
  return !ranAt || now - new Date(ranAt).getTime() >= days * DAY_MS
}

/**
 * Whether the routine is open to customers. It is released together with the module plans: on the live website
 * only once they are (MODULE_PLANS_RELEASED in modules.ts), everywhere else always, so it can be rehearsed before.
 * `live`: this server is the live website. The server decides and tells the page (see scanRoutineOpen in
 * server/services/scanRoutine.service.ts): a page never works it out by itself.
 */
export const scanRoutineReleased = (live: boolean, released: boolean = MODULE_PLANS_RELEASED): boolean => released || !live
