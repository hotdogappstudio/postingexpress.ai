/**
 * The maths behind the admin's Subscriptions page: what the free trials and the paying plans are worth right now.
 * The database only counts (see the `subscription_analysis` migration); prices live in plans.ts, so the money is
 * worked out here. Plain logic without a database, checked in scripts/test-subscriptions.mjs.
 */
import { monthlyValueCents, mrrCents, type PlanCount } from './adminRange'
import { moduleMomentum, moduleReport, type ModuleGroup } from './moduleStats'
import { chargeAmount, isPlanId, PLANS, type BillingCycle, type PlanId } from './plans'
import type { AdminMomentum, AdminMomentumPlan } from '../types/admin'

/** The plans from the cheapest to the dearest: a move to the right is a move to a higher plan. */
export const PLAN_ORDER = (Object.keys(PLANS) as PlanId[]).sort((a, b) => PLANS[a].monthly - PLANS[b].monthly)

/** "Recent" trials, for the conversion rate the expected value is worked out with: started in the last 90 days. */
export const MOMENTUM_TRIAL_DAYS = 90
/** How far the boxes look ahead for renewals, and back for extra credit packs. */
export const MOMENTUM_AHEAD_DAYS = 30
/** A trial that ends within this many days is "ending soon". */
export const TRIAL_ENDING_DAYS = 3
/** A conversion rate from fewer finished trials than this says too little, so no expected value is shown. */
export const MIN_TRIALS_FOR_RATE = 5

/** What the database counted for the two boxes (see admin_subscription_momentum). */
export interface MomentumFacts {
  trials: { plan: string; cycle: string; canceling: boolean; n: number; endingSoon: number }[]
  paying: { plan: string; cycle: string; status: string; canceling: boolean; n: number; renewing: number }[]
  /** Of the trials started in the last MOMENTUM_TRIAL_DAYS days: how many have paid, and how many left without paying. */
  trialsConverted: number
  trialsDropped: number
  /** Extra credit packs bought in the last MOMENTUM_AHEAD_DAYS days. */
  addonCents: number
  addonBuyers: number
  /**
   * The accounts sold in modules (see admin_module_stats). They are not in `trials` and `paying`, which count the
   * plans sold before the modules, and they are valued at what each of them pays, not at a plan's list price.
   */
  modules?: ModuleGroup[]
}

// ---------- Rates ----------

/**
 * How free trials ended. Only trials that are over count: one that is still running has not decided yet, so counting
 * it as "not converted" would make a busy week look like a bad one. `success` + `dropOut` is always 100.
 */
export function trialRates(t: { converted: number; dropped: number }): { over: number; success: number | null; dropOut: number | null } {
  const over = t.converted + t.dropped
  return { over, success: over ? t.converted / over * 100 : null, dropOut: over ? t.dropped / over * 100 : null }
}

/** Which way a plan change went: 1 to a dearer plan, -1 to a cheaper one, 0 the same plan (or one the app does not know). */
export function planStep(from: string, to: string): -1 | 0 | 1 {
  const a = PLAN_ORDER.indexOf(from as PlanId)
  const b = PLAN_ORDER.indexOf(to as PlanId)
  return a < 0 || b < 0 || a === b ? 0 : b > a ? 1 : -1
}

/** A length of stay in words: "12 days", "3.4 months", "1.5 years". A month is a twelfth of a year. */
export function stayText(days: number | null | undefined): string {
  if (days === null || days === undefined) return '–'
  if (days < 1) return 'under a day'
  if (days < 60) return `${Math.round(days)} ${Math.round(days) === 1 ? 'day' : 'days'}`
  const months = days / (365.25 / 12)
  if (months < 24) return `${months.toFixed(1)} months`
  return `${(months / 12).toFixed(1)} years`
}

// ---------- The two boxes ----------

const cycleOf = (cycle: string): BillingCycle => (cycle === 'yearly' ? 'yearly' : 'monthly')
/** What one plan adds to MRR, and what it is charged at a time. A plan the app does not know is worth nothing here. */
const monthly = (plan: string, cycle: string) => (isPlanId(plan) ? monthlyValueCents(plan, cycleOf(cycle)) : 0)
const charge = (plan: string, cycle: string) => (isPlanId(plan) ? chargeAmount(plan, cycleOf(cycle)) * 100 : 0)

/** Adds the rows up per plan and cycle, cheapest plan first, monthly before yearly. Only `valued` rows add to the money. */
function byPlan(rows: { plan: string; cycle: string; n: number; atRisk: boolean; valued: boolean }[], money: boolean): AdminMomentumPlan[] {
  const out = new Map<string, AdminMomentumPlan & { value: number }>()
  for (const r of rows) {
    const key = `${r.plan}/${r.cycle}`
    const row = out.get(key) ?? { plan: r.plan, cycle: r.cycle, n: 0, atRisk: 0, mrrCents: null, value: 0 }
    row.n += r.n
    if (r.atRisk) row.atRisk += r.n
    if (r.valued) row.value += monthly(r.plan, r.cycle) * r.n
    out.set(key, row)
  }
  const rank = (plan: string) => { const i = PLAN_ORDER.indexOf(plan as PlanId); return i < 0 ? PLAN_ORDER.length : i }
  return [...out.values()]
    .sort((a, b) => rank(a.plan) - rank(b.plan) || a.cycle.localeCompare(b.cycle))
    .map(({ value, ...row }) => ({ ...row, mrrCents: money ? value : null }))
}

/**
 * Puts the two boxes together. A trial that is already set to cancel is shown but not valued: it will not pay.
 * Money a role may not see (`money` false) is never put in the answer.
 */
export function buildMomentum(f: MomentumFacts, money: boolean): AdminMomentum {
  const staying = f.trials.filter(t => !t.canceling)
  const potential = staying.reduce((sum, t) => sum + monthly(t.plan, t.cycle) * t.n, 0)
  const firstPayments = staying.reduce((sum, t) => sum + charge(t.plan, t.cycle) * t.n, 0)
  const finished = f.trialsConverted + f.trialsDropped
  const rate = finished >= MIN_TRIALS_FOR_RATE ? f.trialsConverted / finished * 100 : null

  const counts: PlanCount[] = f.paying.map(p => ({ plan: p.plan, billingCycle: p.cycle, status: p.status, canceling: p.canceling, n: p.n }))
  const { mrr, atRisk } = mrrCents(counts)
  const renewing = f.paying.filter(p => p.renewing > 0)
  // The accounts sold in modules, added to every number below. Their rows come after the plans in the two tables.
  const groups = f.modules ?? []
  const m = moduleMomentum(groups)
  const moduleRows = (list: { plan: string; cycle: string; n: number; atRisk: number; cents: number }[]): AdminMomentumPlan[] =>
    list.map(({ cents, ...row }) => ({ ...row, mrrCents: money ? cents : null }))

  return {
    trials: {
      total: f.trials.reduce((n, t) => n + t.n, 0) + m.trials.total,
      canceling: f.trials.reduce((n, t) => n + (t.canceling ? t.n : 0), 0) + m.trials.canceling,
      endingSoon: staying.reduce((n, t) => n + t.endingSoon, 0) + m.trials.endingSoon,
      soonDays: TRIAL_ENDING_DAYS,
      byPlan: [
        ...byPlan(f.trials.map(t => ({ plan: t.plan, cycle: t.cycle, n: t.n, atRisk: t.canceling, valued: !t.canceling })), money),
        ...moduleRows(m.trials.byCycle)
      ],
      potentialMrrCents: money ? potential + m.trials.potentialCents : null,
      firstPaymentsCents: money ? firstPayments + m.trials.firstPaymentsCents : null,
      recent: { days: MOMENTUM_TRIAL_DAYS, converted: f.trialsConverted, dropped: f.trialsDropped, rate },
      expectedMrrCents: money && rate !== null ? Math.round((potential + m.trials.potentialCents) * rate / 100) : null
    },
    paying: {
      total: f.paying.reduce((n, p) => n + p.n, 0) + m.paying.total,
      pastDue: f.paying.reduce((n, p) => n + (p.status === 'past_due' ? p.n : 0), 0) + m.paying.pastDue,
      canceling: f.paying.reduce((n, p) => n + (p.status === 'active' && p.canceling ? p.n : 0), 0) + m.paying.canceling,
      byPlan: [
        ...byPlan(f.paying.map(p => ({ plan: p.plan, cycle: p.cycle, n: p.n, atRisk: p.status === 'past_due' || p.canceling, valued: true })), money),
        ...moduleRows(m.paying.byCycle)
      ],
      mrrCents: money ? mrr + m.paying.mrrCents : null,
      atRiskMrrCents: money ? atRisk + m.paying.atRiskCents : null,
      renewals: {
        days: MOMENTUM_AHEAD_DAYS,
        n: renewing.reduce((n, p) => n + p.renewing, 0) + m.paying.renewing,
        cents: money ? renewing.reduce((sum, p) => sum + charge(p.plan, p.cycle) * p.renewing, 0) + m.paying.renewingCents : null
      },
      addons: { days: MOMENTUM_AHEAD_DAYS, buyers: f.addonBuyers, cents: money ? f.addonCents : null }
    },
    modules: moduleReport(groups, money)
  }
}
