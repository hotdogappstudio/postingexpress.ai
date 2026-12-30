import type { ArticleRoom, ArticleSchedule, ArticleShare, ScheduleForm } from '../types/content'
import { addDays } from './adminRange'
import { fillPhrase, phrase, type Say } from './phrases'
import { listInWords } from './wordList'

/**
 * How the articles a plan includes each month are shared between an account's websites, and which days a website's
 * planned articles go on. Each website keeps a number and a schedule (see `sites.articles_per_month` and
 * `sites.article_schedule`), and "Plan my month" and Autopilot both follow them, so one website can no longer take
 * the whole month and leave the others with nothing.
 *
 * Nothing here reads a database or a clock: the server plans with these functions and the "Plan my month" step shows
 * its preview with the same ones, so what the step shows is what gets planned. Days are 'YYYY-MM-DD' strings.
 */

/** "Every N days": the smallest and the largest N. One a day is its own choice (`daily`). */
export const ARTICLE_INTERVAL = { min: 2, max: 30 } as const

export const WEEKDAY_NAMES = [phrase('Monday'), phrase('Tuesday'), phrase('Wednesday'), phrase('Thursday'), phrase('Friday'), phrase('Saturday'), phrase('Sunday')] as const

// The sentences below take `say`, which puts a sentence into words (see Say in ./phrases). Left out, they are in
// English (the server and the activity log). A page hands over tx(), so they are in the reader's language.

/** The day of the week of a date: 1 is Monday, 7 is Sunday. */
export const isoWeekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7

/** The last day of a month: '2026-12' gives '2026-12-31'. */
export const lastDayOfMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** A schedule as it is stored, checked: anything that is not one of the three choices counts as "no schedule". */
export function cleanSchedule(v: unknown): ArticleSchedule | null {
  if (!v || typeof v !== 'object') return null
  const s = v as { type?: unknown; days?: unknown; every?: unknown }
  if (s.type === 'daily') return { type: 'daily' }
  if (s.type === 'interval') {
    const every = Number(s.every)
    return Number.isInteger(every) && every >= ARTICLE_INTERVAL.min && every <= ARTICLE_INTERVAL.max ? { type: 'interval', every } : null
  }
  if (s.type === 'weekdays' && Array.isArray(s.days)) {
    const days = [...new Set(s.days.map(Number).filter(d => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
    return days.length ? { type: 'weekdays', days } : null
  }
  return null
}

/** A schedule in words: "every Monday, Wednesday and Friday", "every 7 days", "one a day". */
export function scheduleText(schedule: ArticleSchedule | null, say: Say = fillPhrase): string {
  if (!schedule) return say(phrase('spread evenly over the month'))
  if (schedule.type === 'daily') return say(phrase('one a day'))
  if (schedule.type === 'interval') return say(phrase('every {count} days'), { count: schedule.every })
  const names = schedule.days.map(d => say(WEEKDAY_NAMES[d - 1]!))
  // Several days are put in a list first ("Monday, Wednesday and Friday"), which each language joins its own way.
  return names.length > 1 ? say(phrase('every {days}'), { days: listInWords(names, say) }) : say(phrase('every {day}'), { day: names[0]! })
}

/** What the sharing needs to know of a website. `chosen`: the articles a month its owner chose, null when not chosen. */
export interface ShareSite { id: string; chosen: number | null; autopilot: boolean }

/**
 * Each website's number of plan articles for a month. `sites` are all the account's websites, oldest first.
 * - A website with a chosen number gets that number. If the chosen numbers add up to more than the plan includes
 *   (the plan was made smaller), the oldest websites are served first and the rest get what is left.
 * - What nobody chose is split equally between the websites that have Autopilot on and no number. When it does not
 *   divide evenly, the oldest of them get one more.
 * - A website with Autopilot paused and no number gets none until its owner chooses one.
 */
export function articleShares(quota: number, sites: ShareSite[]): Map<string, number> {
  const shares = new Map<string, number>()
  let free = Math.max(0, Math.floor(quota))
  for (const s of sites) {
    if (s.chosen === null) continue
    const n = Math.min(Math.max(0, Math.floor(s.chosen)), free)
    shares.set(s.id, n)
    free -= n
  }
  const open = sites.filter(s => s.chosen === null && s.autopilot)
  open.forEach((s, i) => shares.set(s.id, Math.floor(free / open.length) + (i < free % open.length ? 1 : 0)))
  for (const s of sites) if (!shares.has(s.id)) shares.set(s.id, 0)
  return shares
}

/** One website's part of the plan and what that leaves for the others, for the box on its calendar. */
export function shareSummary(quota: number, sites: ShareSite[], siteId: string): Pick<ArticleShare, 'chosen' | 'effective' | 'others' | 'assignedToOthers' | 'unassigned'> {
  const shares = articleShares(quota, sites)
  const effective = shares.get(siteId) ?? 0
  const site = sites.find(s => s.id === siteId)
  const assignedToOthers = sites.filter(s => s.id !== siteId && s.chosen !== null).reduce((n, s) => n + shares.get(s.id)!, 0)
  const others = Math.max(0, Math.floor(quota)) - effective
  // A chosen number the plan no longer has room for is shown as what the website really gets.
  return { chosen: site && site.chosen !== null ? effective : null, effective, others, assignedToOthers, unassigned: others - assignedToOthers }
}

export interface ArticleDateOptions {
  /** The first day an article may go on. */
  from: string
  /** The last day: the end of the month being planned. */
  to: string
  /** How many dates are wanted. */
  count: number
  /** Days that already have an article of this website. A schedule leaves them out. */
  busy?: Iterable<string>
  /** The website's latest article before `from`. "Every N days" carries on from it, so the rhythm holds across months. */
  last?: string | null
  /**
   * How many more articles each month ('2026-12') takes. A day in a month with none left, or in a month that is
   * not listed, is skipped. Only read with a schedule. Left out: no month is ever full.
   */
  room?: Record<string, number>
}

/**
 * The days a website's new topics go on, earliest first.
 *
 * With a schedule: one article on each day that fits, from `from` to `to`, leaving out the days this website already
 * has an article on. So there can be fewer dates than `count` (Monday, Wednesday and Friday chosen on the 20th): the
 * articles that do not fit are simply not planned, and stay free in the account.
 * "Every N days" starts on `from`, or N days after `last` when that is later, and then keeps its rhythm: a day that
 * is taken is skipped, not moved.
 * With `room` (the keyword picker's "Add to calendar", which runs over several months): a month takes no more dates
 * than it has room for, and the schedule carries on in the next month that has room.
 *
 * Without a schedule: `count` dates spread evenly from `from` to `to`, as planning always did. Here every date is
 * given, also when that puts two on one day near the end of a month.
 */
export function articleDates(schedule: ArticleSchedule | null, { from, to, count, busy, last, room }: ArticleDateOptions): string[] {
  if (count <= 0) return []
  if (!schedule) {
    const first = from > to ? to : from
    const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400_000) + 1
    return Array.from({ length: count }, (_, i) => addDays(first, Math.floor((i + 0.5) * days / count)))
  }
  const taken = new Set(busy ?? [])
  const step = schedule.type === 'interval' ? schedule.every : 1
  let day = from
  if (schedule.type === 'interval' && last && addDays(last, step) > from) day = addDays(last, step)
  const left = room ? { ...room } : null
  const dates: string[] = []
  for (; day <= to && dates.length < count; day = addDays(day, step)) {
    if (taken.has(day)) continue
    if (schedule.type === 'weekdays' && !schedule.days.includes(isoWeekday(day))) continue
    if (left) {
      const month = day.slice(0, 7)
      if (!(left[month]! > 0)) continue
      left[month]!--
    }
    dates.push(day)
  }
  return dates
}

// ---------- "Add to calendar" in the keyword picker ----------
// It places one topic per picked keyword on a schedule the owner chooses in its own step. Unlike "Plan my month" it
// is not held to the running month: when this month is full or over, the schedule carries on in the next ones.

/** How many days ahead, counted from today, "Add to calendar" may place a topic. */
export const KEYWORD_PLAN_DAYS = 120

/** Every month from the one `from` is in to the one `to` is in: ['2026-12', '2027-01', ...]. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = []
  let [y, m] = from.split('-').map(Number) as [number, number]
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = `${y}-${String(m).padStart(2, '0')}`) {
    months.push(month)
    if (++m > 12) { m = 1; y++ }
  }
  return months
}

/**
 * How many more articles a website takes in a month: its own number less what it already has there, and never more
 * than the account's plan still has free in that month.
 */
export const monthRoom = (number: number, taken: number, quota: number, used: number) => Math.max(0, Math.min(number - taken, quota - used))

/**
 * The days the picked keywords' topics go on, earliest first: the chosen schedule, from the person's today, over the
 * coming months as far as each one has room. Fewer dates than `count` when the months ahead cannot take them all.
 * The server places the topics with this and the step shows its preview with it.
 */
export function keywordDates(schedule: ArticleSchedule, room: ArticleRoom, count: number): string[] {
  return articleDates(schedule, {
    from: room.from, to: room.to, count, busy: room.busy, last: room.last,
    room: Object.fromEntries(room.months.map(m => [m.month, m.room]))
  })
}

// ---------- The schedule picker's form ----------
// Both steps (the website's number, and "Add to calendar") show the same three choices. The form keeps what was
// typed for each of them, also while it is not yet a schedule that can be saved.

/** The form as it starts for a schedule; without one, the days and the number of days are just a first suggestion. */
export function scheduleForm(schedule: ArticleSchedule | null, fallback: ArticleSchedule['type'] = 'daily'): ScheduleForm {
  return {
    type: schedule?.type ?? fallback,
    days: schedule?.type === 'weekdays' ? [...schedule.days] : [1, 3, 5],
    every: schedule?.type === 'interval' ? schedule.every : 7
  }
}

/** The schedule a form stands for, or null while it is not complete (no day ticked, or a number of days out of range). */
export function formSchedule(form: ScheduleForm): ArticleSchedule | null {
  if (form.type === 'daily') return { type: 'daily' }
  if (form.type === 'interval') return cleanSchedule({ type: 'interval', every: form.every })
  return cleanSchedule({ type: 'weekdays', days: form.days })
}

/** What is wrong with a form, in plain words, or '' when it is a schedule. */
export function scheduleFormError(form: ScheduleForm, say: Say = fillPhrase): string {
  if (formSchedule(form)) return ''
  return form.type === 'weekdays' ? say(phrase('Pick at least one day of the week.')) : say(phrase('Choose a number of days from {min} to {max}.'), { min: ARTICLE_INTERVAL.min, max: ARTICLE_INTERVAL.max })
}

/** Two schedules that put articles on the same days. */
export const sameSchedule = (a: ArticleSchedule | null, b: ArticleSchedule | null) => JSON.stringify(cleanSchedule(a)) === JSON.stringify(cleanSchedule(b))

/**
 * A schedule to start from for a website that has none: `count` articles spread over a month of `days` days.
 * 4 articles in 30 days is every 7 days, 12 is every 2 days, and 16 or more is one a day.
 */
export function suggestSchedule(count: number, days = 30): ArticleSchedule {
  const every = Math.min(ARTICLE_INTERVAL.max, Math.floor(days / Math.max(1, count)))
  return every >= ARTICLE_INTERVAL.min ? { type: 'interval', every } : { type: 'daily' }
}
