import type { ScanLevel } from '../../../shared/types/scan'

/**
 * How long a scan may take, so it always finishes with a report instead of being cut off half-way.
 *
 * A scan runs inside one server function. On Vercel a function is stopped without warning once it has run for
 * `maxDuration` seconds (nitro.vercel.functions in nuxt.config.ts): the scan then stays "running" and later turns
 * into "This scan took too long". So the scan keeps its own clock and gives up the slow parts early instead:
 * the AI questions stop being asked at `aiStop`, and nothing is waited for past `end`.
 *
 * SCAN_TIME_LIMIT_S must be the same number as `maxDuration` in nuxt.config.ts (scripts/test-health.mjs checks it).
 * 800 is the most Vercel's Pro plan allows (with Fluid compute on, which is Vercel's default); Hobby stops at 300.
 */
export const SCAN_TIME_LIMIT_S = 800

/** A full scan still waiting in line (scan/queue.ts) after this long is stopped as stuck: the line itself must be broken. */
export const QUEUE_GIVE_UP_MS = 6 * 3600_000

/** Kept free at the very end for saving the pages, the AI answers and the report. */
const SAVE_S = 25
/**
 * Kept free after the AI questions for the written analysis, which is one or two long AI answers. A full report's SEO
 * part takes 2.5 to 3 minutes on GPT-6.3 Astra (measured December 2026), so 4 minutes are kept: with the 125 seconds
 * kept before, a scan whose questions ran to the end could not have had its SEO part at all.
 */
const ANALYSIS_S: Record<ScanLevel, number> = { lite: 50, trial: 240, full: 240 }
/** An AI question already on its way when the questions stop may still finish within this long. */
export const AI_GRACE_S = 15

export interface ScanClock {
  /** After this moment no new AI question is asked. */
  aiStop: number
  /** After this moment nothing is waited for any more: the report is written with what there is. */
  end: number
}

/** The scan's deadlines, as Date.now() moments, from when it started. */
export function scanClock(startedAt: number, level: ScanLevel, limitSeconds = SCAN_TIME_LIMIT_S): ScanClock {
  const end = startedAt + (limitSeconds - SAVE_S) * 1000
  return { end, aiStop: end - ANALYSIS_S[level] * 1000 }
}
