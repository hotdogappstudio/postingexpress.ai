/**
 * The reports a customer gets by email. The rules are here, away from the database and the emails themselves, so
 * they can be tried without either (scripts/test-progress-report.mjs).
 *
 *   - Daily report: at 8:00 in the account's own time zone, the article work of the last 24 hours.
 *   - Weekly report: on Monday at 8:00, the article work of the last 7 days. It is sent instead of that Monday's
 *     daily report.
 *   - Monthly check-up: in the first days of each month a quick refresh runs for every website with Autopilot on,
 *     at our own cost. Its email holds the result and what to fix.
 *
 * A daily or weekly report is only sent when something was done. They carry no scan results.
 * Each person on an account has their own three switches (see ReportSwitches).
 *
 * The emails are put together in server/services/reports.service.ts (daily and weekly) and
 * server/services/autopilot.service.ts (the monthly check-up).
 */
import type { FixItem } from './fixPack'

const HOUR_MS = 3600_000
const DAY_MS = 24 * HOUR_MS

// ---------- The time where the customer is ----------

/** The reports go out at this hour of the account's own time zone. */
export const REPORT_HOUR = 8
/** A morning that was missed (the server was away) is still handled until this hour, and not after it. */
export const REPORT_LAST_HOUR = 12

/** The time zone as saved in Settings, or UTC when it is empty or not one this server knows. */
export function cleanTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

/** A moment as the clock and the calendar show it in one time zone. */
export interface LocalMoment {
  /** The day, as 2027-01-31. */
  date: string
  /** The month, as 2027-01. */
  month: string
  /** The day of the month, from 1. */
  day: number
  /** 1 is Monday, 7 is Sunday. */
  weekday: number
  /** 0 to 23. */
  hour: number
  minute: number
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }
const clocks = new Map<string, Intl.DateTimeFormat>()

export function localMoment(at: number | string | Date, timeZone: string | null | undefined): LocalMoment {
  const zone = cleanTimeZone(timeZone)
  let clock = clocks.get(zone)
  if (!clock) {
    clock = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    })
    clocks.set(zone, clock)
  }
  const part: Record<string, string> = {}
  for (const p of clock.formatToParts(new Date(at))) part[p.type] = p.value
  const month = `${part.year}-${part.month}`
  return {
    date: `${month}-${part.day}`, month, day: Number(part.day), weekday: WEEKDAYS[part.weekday!] ?? 1,
    // Some systems write midnight as 24.
    hour: Number(part.hour) % 24, minute: Number(part.minute)
  }
}

/**
 * Whether it is time to look at an account's morning report: it is between 8:00 and 12:00 where the account is, and
 * this morning was not looked at yet. `checkedAt` is when the account was last looked at.
 */
export function reportDue(now: number, timeZone: string | null | undefined, checkedAt: string | null | undefined): boolean {
  const local = localMoment(now, timeZone)
  if (local.hour < REPORT_HOUR || local.hour >= REPORT_LAST_HOUR) return false
  return !checkedAt || localMoment(checkedAt, timeZone).date !== local.date
}

// ---------- Each person's own switches ----------

export const REPORT_KINDS = ['daily', 'weekly', 'monthly'] as const
export type ReportKind = typeof REPORT_KINDS[number]
/** Which of the three reports a person gets. */
export type ReportSwitches = Record<ReportKind, boolean>

export const ALL_REPORTS: ReportSwitches = { daily: true, weekly: true, monthly: true }

/** The switches as saved on a seat. A report is on unless it was turned off, so a new kind of report starts on. */
export function cleanReportSwitches(saved: unknown): ReportSwitches {
  const s = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {}
  return { daily: s.daily !== false, weekly: s.weekly !== false, monthly: s.monthly !== false }
}

// ---------- Who gets a report ----------

/** A person with a login on the account. */
export interface ReportSeat {
  email: string
  owner: boolean
  /** The language saved on their login. Empty is English. */
  language: string | null
  switches: ReportSwitches
}

export interface ReportReader {
  email: string
  language: string | null
  switches: ReportSwitches
  /**
   * For an address under "Send reports to" in Settings: the owner's email, who is the one to ask to take it off.
   * Null for a person with a login, who has their own switches.
   */
  addedBy: string | null
  /** For an address under "Send reports to": a signed link where it takes itself off the list (set by the server). */
  stopUrl?: string | null
}

/**
 * Everyone an account's reports go to. Each person with a login has their own switches and language. The addresses
 * under "Send reports to" have no login, so they get what the owner gets, in the owner's language. An address is
 * only in the list once: a person with a login who is also under "Send reports to" follows their own switches.
 */
export function reportReaders(seats: ReportSeat[], extra: string[]): ReportReader[] {
  const readers: ReportReader[] = []
  const seen = new Set<string>()
  const add = (reader: ReportReader) => {
    const email = reader.email.trim()
    const key = email.toLowerCase()
    if (!email || seen.has(key)) return
    seen.add(key)
    readers.push({ ...reader, email })
  }
  const owner = seats.find(s => s.owner)
  for (const seat of [...seats].sort((a, b) => Number(b.owner) - Number(a.owner))) {
    add({ email: seat.email, language: seat.language, switches: seat.switches, addedBy: null })
  }
  for (const email of extra) {
    add({ email, language: owner?.language ?? null, switches: owner?.switches ?? ALL_REPORTS, addedBy: owner?.email.trim() || null })
  }
  return readers
}

// ---------- The daily and the weekly report ----------

export type WrapUpKind = 'daily' | 'weekly'

/**
 * Which report a person gets this morning. On Monday it is the weekly one, which takes the place of the daily one.
 * A person who turned the weekly report off still gets Monday's daily report.
 */
export function wrapUpFor(local: Pick<LocalMoment, 'weekday'>, switches: ReportSwitches): WrapUpKind | null {
  if (local.weekday === 1 && switches.weekly) return 'weekly'
  return switches.daily ? 'daily' : null
}

export interface ReportWindow {
  /** From this moment (not counted) to `to` (counted), in milliseconds. */
  from: number
  to: number
  /** True when a daily report covers more than a day, because it starts where the one before ended. */
  sinceLast: boolean
}

/**
 * The time a report covers.
 * - Weekly: the last 7 days.
 * - Daily: from where the last morning's report ended, so nothing is left out and nothing is told twice when one
 *   morning is handled a few minutes earlier or later than the one before. That is about 24 hours. When the last
 *   morning is too long ago (more than two days, or never), it is the last 24 hours.
 */
export function wrapUpWindow(kind: WrapUpKind, now: number, checkedAt: string | null | undefined): ReportWindow {
  if (kind === 'weekly') return { from: now - 7 * DAY_MS, to: now, sinceLast: false }
  const last = checkedAt ? new Date(checkedAt).getTime() : NaN
  const chained = Number.isFinite(last) && now - last >= 12 * HOUR_MS && now - last <= 2 * DAY_MS
  const from = chained ? last : now - DAY_MS
  return { from, to: now, sinceLast: now - from > 25 * HOUR_MS }
}

/** A website of the account, for the reports. */
export interface ReportSite {
  id: string
  domain: string
  /** True when a written article goes to the blog on its date by itself: the website publishes automatically and a blog is connected. */
  fullAutopilot: boolean
}

/** An article as the database holds it: only what the reports read. */
export interface ReportArticle {
  id: string
  site_id: string
  topic: string
  title: string | null
  status: string
  created_at: string
  updated_at: string
  written_at: string | null
  published_at: string | null
  published_url: string | null
}

/** What was done for one website in the time a report covers. */
export interface WrapUpSite {
  domain: string
  /** Articles that went live. `url` is empty for one the customer posted by hand. */
  published: { title: string; url: string | null }[]
  /** Articles that were written and are not live yet. `waits` is true when it waits for the customer to press Publish. */
  written: { title: string; waits: boolean }[]
  /** How many new topics were added to the calendar (and are not one of the articles above). */
  planned: number
  /** Articles that could not be written. */
  failed: { title: string }[]
}

const inWindow = (at: string | null | undefined, w: ReportWindow) => {
  if (!at) return false
  const t = new Date(at).getTime()
  return t > w.from && t <= w.to
}

/**
 * What was done on an account in the time a report covers, website by website. A website where nothing was done is
 * left out, so an empty list means: no report this morning.
 */
export function wrapUpItems(sites: ReportSite[], articles: ReportArticle[], window: ReportWindow): WrapUpSite[] {
  const found: WrapUpSite[] = []
  for (const site of sites) {
    const item: WrapUpSite = { domain: site.domain, published: [], written: [], planned: 0, failed: [] }
    const mine = articles.filter(a => a.site_id === site.id)
      .sort((a, b) => (a.published_at ?? a.written_at ?? a.created_at).localeCompare(b.published_at ?? b.written_at ?? b.created_at))
    for (const a of mine) {
      const title = (a.title || a.topic || '').trim()
      if (a.status === 'published' && inWindow(a.published_at, window)) {
        item.published.push({ title, url: a.published_url || null })
      } else if ((a.status === 'draft' || a.status === 'publishing') && inWindow(a.written_at, window)) {
        item.written.push({ title, waits: !site.fullAutopilot })
      } else if (a.status === 'failed' && inWindow(a.updated_at, window)) {
        item.failed.push({ title })
      } else if (inWindow(a.created_at, window)) {
        // A new topic that was also written in this time is told once, as the article it became.
        item.planned++
      }
    }
    if (item.published.length || item.written.length || item.planned || item.failed.length) found.push(item)
  }
  return found
}

/** The most articles one list of a report names. The rest is counted: "and 3 more". */
export const REPORT_LIST_MAX = 8

/** The first rows of a list, and how many were left out. */
export function shortList<T>(rows: T[], max = REPORT_LIST_MAX): { shown: T[]; more: number } {
  return { shown: rows.slice(0, max), more: Math.max(0, rows.length - max) }
}

// ---------- The monthly check-up ----------

/** A website's check-up starts on the 1st where the account is. One that was missed is caught until this day. */
export const CHECKUP_LAST_DAY = 3

/**
 * Whether a website's monthly check-up should start now: it is one of the first days of the month where the account
 * is, and the website was not checked this month. `checkedAt` is when its last check-up started. `failed` says that
 * check-up could not finish: it is then tried once more on a later day, while the first days last.
 */
export function checkupDue(now: number, timeZone: string | null | undefined, checkedAt: string | null | undefined, failed = false): boolean {
  const local = localMoment(now, timeZone)
  if (local.day > CHECKUP_LAST_DAY) return false
  if (!checkedAt) return true
  const last = localMoment(checkedAt, timeZone)
  if (last.month !== local.month) return true
  return failed && last.date !== local.date
}

/** The check-up's email goes out once its scan is done, and not before 8:00 where the account is. */
export function checkupEmailDue(now: number, timeZone: string | null | undefined): boolean {
  return localMoment(now, timeZone).hour >= REPORT_HOUR
}

/** How a score moved since the check-up before: "+4", "-2", or "0" when it stayed the same. */
export const scoreChange = (now: number, before: number): string => {
  const change = Math.round(now) - Math.round(before)
  return change > 0 ? `+${change}` : `${change}`
}

/** The most fixes the monthly email names. */
export const CHECKUP_FIXES_MAX = 5

const IMPACT_ORDER: Record<FixItem['impact'], number> = { high: 0, medium: 1, low: 2 }
const EFFORT_ORDER: Record<FixItem['effort'], number> = { easy: 0, medium: 1, hard: 2 }

/**
 * The fixes the monthly email names: the ones that help the most first and, among those, the easiest first. Fixes
 * the customer ticked as done are left out. `more` is how many others are waiting in the fix pack.
 */
export function fixesToList<T extends Pick<FixItem, 'key' | 'impact' | 'effort' | 'locked'>>(pack: T[], done: Iterable<string>, max = CHECKUP_FIXES_MAX): { top: T[]; more: number } {
  const ticked = new Set(done)
  const open = pack
    .map((fix, i) => ({ fix, i }))
    .filter(({ fix }) => !fix.locked && !ticked.has(fix.key))
    .sort((a, b) => IMPACT_ORDER[a.fix.impact] - IMPACT_ORDER[b.fix.impact] || EFFORT_ORDER[a.fix.effort] - EFFORT_ORDER[b.fix.effort] || a.i - b.i)
    .map(({ fix }) => fix)
  return { top: open.slice(0, max), more: Math.max(0, open.length - max) }
}
