import { PLANS, type BillingCycle, type PlanId } from './plans'

/**
 * Date ranges and money maths for the admin reports. Days are plain 'YYYY-MM-DD' strings in the staff member's own
 * time zone, both ends included, so "today" and "this month" mean what the person looking at the screen expects.
 */
export type AdminBucket = 'day' | 'week' | 'month'
export const ADMIN_BUCKETS = ['day', 'week', 'month'] as const satisfies readonly AdminBucket[]
export const ADMIN_BUCKET_LABELS: Record<AdminBucket, string> = { day: 'Daily', week: 'Weekly', month: 'Monthly' }

export const ADMIN_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'year', label: 'This year' },
  { id: '12m', label: 'Last 12 months' }
] as const
export type AdminPreset = typeof ADMIN_PRESETS[number]['id'] | 'custom'
export const isAdminPreset = (v: unknown): v is AdminPreset => v === 'custom' || ADMIN_PRESETS.some(p => p.id === v)

export interface AdminRange { from: string; to: string }

/** The longest period one report may cover. */
export const ADMIN_MAX_RANGE_DAYS = 1830
/** More daily points than this are unreadable, so longer periods are shown by week or month. */
const MAX_DAILY_POINTS = 92
const MAX_WEEKLY_POINTS = 110

const toUtc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y!, m! - 1, d!)
}
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** A real calendar day written as YYYY-MM-DD (so not 2026-02-31). */
export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && fromUtc(toUtc(v)) === v

export const addDays = (day: string, n: number) => fromUtc(toUtc(day) + n * 86400_000)
/** How many days the range covers, counting both ends. */
export const rangeDays = (r: AdminRange) => Math.round((toUtc(r.to) - toUtc(r.from)) / 86400_000) + 1

/** Today's date in a time zone (IANA name, e.g. 'Asia/Hong_Kong'). */
export const todayIn = (tz: string, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

export const isTimeZone = (tz: unknown): tz is string => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false }
}

export function presetRange(preset: Exclude<AdminPreset, 'custom'>, today: string): AdminRange {
  const [y, m] = today.split('-').map(Number) as [number, number]
  switch (preset) {
    case 'today': return { from: today, to: today }
    case 'yesterday': return { from: addDays(today, -1), to: addDays(today, -1) }
    case '7d': return { from: addDays(today, -6), to: today }
    case '30d': return { from: addDays(today, -29), to: today }
    case '90d': return { from: addDays(today, -89), to: today }
    case 'month': return { from: fromUtc(Date.UTC(y, m - 1, 1)), to: today }
    case 'last_month': return { from: fromUtc(Date.UTC(y, m - 2, 1)), to: fromUtc(Date.UTC(y, m - 1, 0)) }
    case 'year': return { from: `${y}-01-01`, to: today }
    case '12m': return { from: fromUtc(Date.UTC(y - 1, m, 1)), to: today }
  }
}

/** The period of the same length that ends the day before this one starts. Used for "vs previous period". */
export function previousRange(r: AdminRange): AdminRange {
  const to = addDays(r.from, -1)
  return { from: addDays(to, -(rangeDays(r) - 1)), to }
}

/** Which groupings make sense for a period, most detailed first. */
export function allowedBuckets(r: AdminRange): AdminBucket[] {
  const days = rangeDays(r)
  const out: AdminBucket[] = []
  if (days <= MAX_DAILY_POINTS) out.push('day')
  if (days >= 14 && days / 7 <= MAX_WEEKLY_POINTS) out.push('week')
  if (days >= 60) out.push('month')
  return out.length ? out : ['day']
}

export function defaultBucket(r: AdminRange): AdminBucket {
  const days = rangeDays(r)
  const pick: AdminBucket = days <= 31 ? 'day' : days <= 182 ? 'week' : 'month'
  const allowed = allowedBuckets(r)
  return allowed.includes(pick) ? pick : allowed[0]!
}

/** The trend chart can also go hour by hour. */
export type TrendBucket = AdminBucket | 'hour'
/** One or two days are drawn hour by hour: one point per day would not show a trend. */
export const trendBucket = (r: AdminRange, bucket: AdminBucket): TrendBucket => (rangeDays(r) <= 2 ? 'hour' : bucket)

// ---------- Money ----------

export interface RevenueParts { subscriptionCents: number; creditsCents: number; refundsCents: number }
/** What was kept: plan payments plus credit packs, minus refunds (refunds are stored as positive amounts). */
export const netRevenueCents = (p: RevenueParts) => p.subscriptionCents + p.creditsCents - p.refundsCents

/** What one subscriber is worth per month. A yearly plan is charged once for 12 months, so it counts as a twelfth. */
export const monthlyValueCents = (plan: PlanId, cycle: BillingCycle) =>
  (cycle === 'yearly' ? PLANS[plan].yearly : PLANS[plan].monthly) * 100

export interface PlanCount { plan: string; billingCycle: string; status: string; canceling: boolean; n: number }

/**
 * Monthly recurring revenue from the plans that are running right now. Trials have not paid yet and are left out.
 * A plan whose last payment failed still counts until it is canceled. `atRisk` is the part of the total that may not
 * come back: plans set to cancel, and plans whose last payment failed.
 */
export function mrrCents(rows: PlanCount[]): { mrr: number; atRisk: number } {
  let mrr = 0
  let atRisk = 0
  for (const r of rows) {
    if (!(r.plan in PLANS) || (r.status !== 'active' && r.status !== 'past_due')) continue
    const value = monthlyValueCents(r.plan as PlanId, r.billingCycle === 'yearly' ? 'yearly' : 'monthly') * r.n
    mrr += value
    if (r.status === 'past_due' || r.canceling) atRisk += value
  }
  return { mrr, atRisk }
}

/** Change from `prev` to `cur` in percent. Null when there is nothing to compare with. */
export const pctChange = (cur: number, prev: number): number | null =>
  prev === 0 ? (cur === 0 ? 0 : null) : (cur - prev) / Math.abs(prev) * 100
