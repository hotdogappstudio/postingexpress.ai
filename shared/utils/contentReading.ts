import { coveredSiteIds, type Entitlements, type SiteCoverRow } from './entitlements'
import { phrase } from './phrases'

/**
 * The content reading: what AI Content knows about a website that SEO & GEO Scan does not work on.
 *
 * The article writer, the topic ideas, the keyword picker and Brand DNA were all built on the report of a full scan.
 * An account that holds AI Content without SEO & GEO Scan (or holds Scan for fewer websites) has no full scan of the
 * website, so the website gets a cheaper reading of its own: the pages, the measured keywords, and one AI request
 * that writes only what those four read (see server/services/content/reading.ts, and the table `content_readings`).
 *
 * This file holds the rules, with no database and no network, so they can be tested alone:
 * who gets a reading (needsContentReading), when the next one is due (readingDue), and where each one stops spending.
 */

/**
 * The columns of `sites` that say which modules work on a website, read wherever the rule below is asked:
 * its age, and the marks the customer sets when a module works on fewer websites than the account has
 * (migration 20270209000100, applied on 29 December 2026; see SiteCoverRow in entitlements.ts).
 */
export const SITE_COVER_COLUMNS = 'id, created_at, scan_covered, content_covered'

/**
 * What one run does.
 * - first: everything. The pages, the keyword numbers, the AI part, and Brand DNA when the website has none.
 * - weekly: the pages are read again (free) and the keyword numbers refreshed. No AI.
 * - monthly: everything again, Brand DNA included.
 */
export type ReadingMode = 'first' | 'weekly' | 'monthly'

const DAY_MS = 86400_000
/** The pages and the keyword numbers are this old at most, on a paid plan. */
export const READING_WEEKLY_DAYS = 7
/** The AI part and Brand DNA are this old at most, on a paid plan. */
export const READING_MONTHLY_DAYS = 30

/** How many pages a reading opens. The writer is shown 25 of them to link to, and Brand DNA reads 18. */
export const READING_PAGES = 40

/**
 * Most one run may spend, in USD, counting failed and repeated calls: no paid step starts once it is reached.
 * A little above what a run costs when everything goes badly. Planned, not measured (nothing had run when this was
 * written, December 2026): keyword data about $0.03, the AI part about $0.12 a try (two tries at most), Brand DNA
 * about $0.08 a try. The real numbers are on the admin Costs page, under "Content reading".
 */
export const READING_COST_CEILING: Record<ReadingMode, number> = { first: 0.6, weekly: 0.1, monthly: 0.6 }
/**
 * Most one website's readings may spend in a calendar month (UTC), in USD, all runs together. A normal month is one
 * monthly run and three or four weekly ones, about $0.35. Past this, nothing more is read until the next month:
 * a website that keeps failing cannot keep spending.
 */
export const READING_MONTH_CEILING = 1.5

/** A failed run is tried again by itself this many times in a row, READING_RETRY_MINUTES apart. After that, a week later. */
export const READING_MAX_TRIES = 3
export const READING_RETRY_MINUTES = 60
/**
 * A run that has been "running" for longer than this was cut off (the server stopped before it could save how it
 * ended). It counts as a failed try. Longer than the time a run gives itself (READING_TIME_LIMIT_S).
 */
export const READING_STUCK_MINUTES = 20
/**
 * How long one run gives itself, in seconds: the AI part and Brand DNA are not waited for past it. It must stay
 * under the server's own limit for one function (maxDuration in nuxt.config.ts, 800 seconds).
 */
export const READING_TIME_LIMIT_S = 600
/**
 * The most runs one hourly round starts (the task content:read). They run side by side and the round waits for
 * them, so they must all fit in the server's time limit. `full` is first and monthly runs, which wait for the AI;
 * `weekly` ones only read pages and keyword numbers. A website that does not get its turn gets it an hour later.
 */
export const READINGS_PER_ROUND = { full: 4, weekly: 8 } as const

/** The calendar month (UTC) a moment is in, as '2027-02': the month a website's spending is counted in. */
export const readingMonth = (now: number): string => new Date(now).toISOString().slice(0, 7)
/** What a website's readings have spent in the month of `now`. Its row counts one month at a time. */
export const readingMonthSpent = (reading: { month?: string | null; month_cost_usd?: number | string | null } | null | undefined, now: number): number =>
  reading?.month === readingMonth(now) ? Number(reading.month_cost_usd) || 0 : 0

/** What the rule reads of an account: what it holds, whether it is billed by module, and whether it pays or is in a running trial. */
export interface ReadingAccount extends Entitlements {
  /** A module account (see isModuleAccount in entitlements.ts). A plan sold before the modules holds every module on every website. */
  modules: boolean
  paid: boolean
  trial: boolean
}

/**
 * The websites of an account that get a content reading: the ones AI Content works on and SEO & GEO Scan does not.
 * The account has to pay or be in a running free trial, and hold AI Content. An account on a plan sold before the
 * modules never has one: Scan works on all its websites, and they keep working from their full scans.
 */
export function contentReadingSiteIds(account: ReadingAccount, sites: readonly SiteCoverRow[], unlimited = false): Set<string> {
  if (!account.modules || !(account.paid || account.trial) || !account.content) return new Set()
  const scanned = coveredSiteIds(sites, 'scan', account, unlimited)
  return new Set([...coveredSiteIds(sites, 'content', account, unlimited)].filter(id => !scanned.has(id)))
}
/** Whether this one website gets a content reading. */
export const needsContentReading = (siteId: string, account: ReadingAccount, sites: readonly SiteCoverRow[], unlimited = false): boolean =>
  contentReadingSiteIds(account, sites, unlimited).has(siteId)

/** What the timing reads of a website's row in `content_readings`. */
export interface ReadingTimes {
  status: 'running' | 'done' | 'failed'
  /** When the last run started, and when it ended. */
  started_at: string | null
  finished_at: string | null
  /** How many runs failed in a row. */
  attempts: number
  pages_read_at: string | null
  keywords_at: string | null
  ai_at: string | null
}

const ageMs = (iso: string | null | undefined, now: number) => (iso ? now - new Date(iso).getTime() : Infinity)

/** A run that is still marked as running, but started too long ago to be alive. */
export const readingStuck = (reading: Pick<ReadingTimes, 'status' | 'started_at'>, now: number): boolean =>
  reading.status === 'running' && ageMs(reading.started_at, now) > READING_STUCK_MINUTES * 60_000

/**
 * The run a website is due, or null when there is nothing to do now. `reading` is its row, null when it was never read.
 * - Never read, or the AI part was never written: the first reading.
 * - After that, on a paid plan only (`paid`): the AI part is rewritten once it is READING_MONTHLY_DAYS old, and the
 *   pages and keyword numbers are refreshed once either is READING_WEEKLY_DAYS old. A free trial lasts 7 days, so
 *   it gets its first reading and no refresh.
 * - A run that is going on is left alone. One that failed, or was cut off, is tried again READING_RETRY_MINUTES
 *   later, READING_MAX_TRIES times in a row, and after that once a week.
 */
export function readingDue(reading: ReadingTimes | null | undefined, now: number, paid = true): ReadingMode | null {
  if (!reading) return 'first'
  const stuck = readingStuck(reading, now)
  if (reading.status === 'running' && !stuck) return null
  const mode: ReadingMode | null = !reading.ai_at
    ? 'first'
    : !paid
        ? null
        : ageMs(reading.ai_at, now) >= READING_MONTHLY_DAYS * DAY_MS
          ? 'monthly'
          : Math.max(ageMs(reading.pages_read_at, now), ageMs(reading.keywords_at, now)) >= READING_WEEKLY_DAYS * DAY_MS
            ? 'weekly'
            : null
  if (!mode || reading.status === 'done') return mode
  // The last run did not end well: wait before the next try.
  const endedAgo = stuck
    ? ageMs(reading.started_at, now) - READING_STUCK_MINUTES * 60_000
    : ageMs(reading.finished_at ?? reading.started_at, now)
  const wait = reading.attempts < READING_MAX_TRIES ? READING_RETRY_MINUTES * 60_000 : READING_WEEKLY_DAYS * DAY_MS
  return endedAgo >= wait ? mode : null
}

/**
 * Where a website's reading stands, for the person looking at the Content pages:
 * `ready` once there is an AI part to work from (a refresh that fails later does not take that away),
 * `reading` while the first one runs or is about to start, `failed` when the first one did not end well.
 */
export type ReadingStatus = 'reading' | 'ready' | 'failed'
export function readingStatus(reading: ReadingTimes | null | undefined, now: number): ReadingStatus {
  if (reading?.ai_at) return 'ready'
  if (!reading || (reading.status === 'running' && !readingStuck(reading, now))) return 'reading'
  return 'failed'
}

// ---------- What the customer is told ----------
// phrase(...) marks a sentence that is kept here and shown later in the reader's language (see phrases.ts).

/** Shown while the first reading runs. */
export const READING_RUNNING = phrase('We are reading your website. This takes a few minutes.')
/** Saved on a reading that failed because the website itself could not be opened. */
export const READING_SITE_DOWN = phrase('We could not open your website. Please check that it is online, then try again.')
/** Saved on a reading that failed for any other reason. What really went wrong is kept beside it for staff. */
export const READING_FAILED = phrase('We could not finish reading your website. Please try again in a few minutes.')
/** The writer and the topic ideas, asked for while the first reading runs. */
export const READING_WAIT_TO_WRITE = phrase('We are still reading your website, so we do not know what to write about yet. Please try again in a few minutes.')
/** The writer and the topic ideas, asked for after the first reading failed. */
export const READING_NEEDED_TO_WRITE = phrase('We have not been able to read your website yet, so we do not know what to write about. Try reading it again first.')
/** A keyword of the owner's own, typed before there is a reading to show it with. */
export const READING_WAIT_FOR_KEYWORDS = phrase('We have not finished reading your website yet. You can add your own keywords once that is done.')
/** "Try again", once the website's readings have reached READING_MONTH_CEILING. */
export const READING_TRIED_ENOUGH = phrase('We have tried to read your website several times without success. Please contact us so we can help.')
