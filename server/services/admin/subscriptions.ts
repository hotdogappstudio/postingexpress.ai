import type { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { getCohorts } from './marketing'
import { moduleGroups } from './modules'
import { resolveRange, type adminRangeQuery } from './reports'

/**
 * The admin's Subscriptions page: what the free trials and the paying plans are worth right now (the two boxes), and
 * how people behave over a period (the Analysis tab). Postgres counts (see the `subscription_analysis` migration);
 * prices live in shared/utils/plans.ts, so shared/utils/subscriptionStats.ts turns the counts into money.
 * Money is only put in an answer for roles that may see company revenue.
 */

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const text = (v: unknown) => (typeof v === 'string' ? v : '')
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v as Row[] : [])
/** A number that may be missing: an average over nobody is null, not 0. */
const maybe = (v: unknown) => (v === null || v === undefined ? null : num(v))

async function rpc(event: H3Event, fn: string, args: Row): Promise<Row> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) dbError(error, fn)
  return (data ?? {}) as Row
}

/**
 * With real payments on, a plan that was not started through Stripe is a test or seeded account: it is left out of
 * every number here, as it is left out of MRR on the Overview.
 */
const realOnly = (event: H3Event) => useRuntimeConfig(event).billingProvider === 'stripe'

// ---------- Right now ----------

export async function getMomentum(event: H3Event, staff: Staff): Promise<AdminMomentum> {
  const [j, groups] = await Promise.all([
    rpc(event, 'admin_subscription_momentum', {
      p_real_only: realOnly(event), p_trial_days: MOMENTUM_TRIAL_DAYS, p_ahead_days: MOMENTUM_AHEAD_DAYS, p_soon_days: TRIAL_ENDING_DAYS
    }),
    // The accounts sold in modules are counted apart, each at the price it pays (nobody until the `module_stats`
    // migration is on the database: the count above then still holds them, at the list price of their largest size).
    moduleGroups(event)
  ])
  return buildMomentum({
    modules: groups.filter(g => !realOnly(event) || g.provider === 'stripe'),
    trials: rows(j.trials).map(r => ({
      plan: text(r.plan), cycle: text(r.billing_cycle), canceling: r.canceling === true, n: num(r.n), endingSoon: num(r.ending_soon)
    })),
    paying: rows(j.paying).map(r => ({
      plan: text(r.plan), cycle: text(r.billing_cycle), status: text(r.status), canceling: r.canceling === true,
      n: num(r.n), renewing: num(r.renewing)
    })),
    trialsConverted: num(j.trials_converted), trialsDropped: num(j.trials_dropped),
    addonCents: num(j.addon_cents), addonBuyers: num(j.addon_buyers)
  }, staff.can('revenue.view'))
}

// ---------- Over a period ----------

const reasons = (v: unknown): AdminReasonCount[] =>
  rows(v).map(r => ({ reason: text(r.reason), n: num(r.n) })).sort((a, b) => b.n - a.n)

const planRank = (plan: string) => { const i = PLAN_ORDER.indexOf(plan as PlanId); return i < 0 ? PLAN_ORDER.length : i }
/** Cheapest plan first, monthly before yearly, a cycle that was not recorded last. */
const byPlanOrder = <T extends { plan: string; cycle?: string }>(list: T[]) =>
  list.sort((a, b) => planRank(a.plan) - planRank(b.plan) || (a.cycle || 'z').localeCompare(b.cycle || 'z'))

const toTrials = (j: Row): AdminTrialOutcomes => ({
  started: num(j.started), converted: num(j.converted), dropped: num(j.dropped), running: num(j.running),
  avgDaysToPay: maybe(j.avg_days_to_pay),
  byPlan: byPlanOrder(rows(j.by_plan).map(r => ({
    plan: text(r.plan), cycle: text(r.cycle), started: num(r.started), converted: num(r.converted), dropped: num(r.dropped), running: num(r.running)
  }))),
  reasons: reasons(j.reasons)
})

const toChurn = (j: Row, money: boolean): AdminChurn => ({
  payingStart: num(j.paying_start), joined: num(j.joined), joinedBack: num(j.joined_back),
  left: num(j.left), leftFailed: num(j.left_failed), payingEnd: num(j.paying_end), subscribers: num(j.subscribers),
  byPlan: byPlanOrder(rows(j.by_plan).map(r => ({ plan: text(r.plan), cycle: text(r.cycle), subscribers: num(r.subscribers), left: num(r.left) }))),
  stay: {
    leftAvgDays: maybe(j.left_avg_days), leftMedianDays: maybe(j.left_median_days), currentAvgDays: maybe(j.current_avg_days),
    kept: rows(j.kept).map(r => ({ months: num(r.months), reached: num(r.reached), kept: num(r.kept) }))
  },
  lifetime: money ? { accounts: num(j.ever_paid), netCents: num(j.lifetime_cents) } : null,
  reasons: reasons(j.reasons)
})

const toMoves = (j: Row): AdminPlanMoves => ({
  moves: rows(j.moves)
    .map(r => ({ fromPlan: text(r.from_plan), fromCycle: text(r.from_cycle), plan: text(r.plan), cycle: text(r.cycle), n: num(r.n) }))
    .sort((a, b) => b.n - a.n || planRank(a.fromPlan) - planRank(b.fromPlan) || planRank(a.plan) - planRank(b.plan)),
  up: { events: num(j.up), accounts: num(j.up_accounts) },
  down: { events: num(j.down), accounts: num(j.down_accounts) },
  toYearly: { events: num(j.to_yearly), accounts: num(j.to_yearly_accounts) },
  toMonthly: { events: num(j.to_monthly), accounts: num(j.to_monthly_accounts) },
  unknown: num(j.unknown), duringTrial: num(j.during_trial),
  // Both are missing (and read as none) until the `module_stats` migration is on the database.
  switched: {
    events: num(j.switched), accounts: num(j.switched_accounts),
    from: rows(j.switched_from)
      .map(r => ({ fromPlan: text(r.from_plan), fromCycle: text(r.from_cycle), n: num(r.n) }))
      .sort((a, b) => b.n - a.n || planRank(a.fromPlan) - planRank(b.fromPlan))
  },
  moduleChanges: { events: num(j.module_changes), accounts: num(j.module_change_accounts) }
})

function toAddons(j: Row, money: boolean): AdminAddons {
  const cents = (v: unknown) => (money ? num(v) : null)
  return {
    buyers: num(j.buyers),
    kinds: rows(j.kinds).flatMap((k): AdminAddon[] => {
      const kind = text(k.kind)
      if (kind !== 'scan_full' && kind !== 'article') return []
      return [{
        kind, buyers: num(k.buyers), repeatBuyers: num(k.repeat_buyers), packs: num(k.packs), units: num(k.units),
        cents: cents(k.cents), refundedCents: cents(k.refunded_cents),
        bySize: rows(k.by_size).map(r => ({ qty: num(r.qty), packs: num(r.packs), cents: cents(r.cents) })),
        byPlan: byPlanOrder(rows(k.by_plan).map(r => ({
          plan: text(r.plan), buyers: num(r.buyers), packs: num(r.packs), units: num(r.units), cents: cents(r.cents), subscribers: num(r.subscribers)
        }))),
        used: num(k.used), held: num(k.held)
      }]
    })
  }
}

async function period(event: H3Event, range: AdminRange, tz: string, money: boolean): Promise<AdminSubscriptionPeriod> {
  const args = { p_from: range.from, p_to: range.to, p_tz: tz, p_real_only: realOnly(event) }
  const [trials, churn, moves, addons] = await Promise.all([
    rpc(event, 'admin_trial_outcomes', args),
    rpc(event, 'admin_subscriber_churn', args),
    rpc(event, 'admin_plan_moves', { ...args, p_plan_order: PLAN_ORDER }),
    rpc(event, 'admin_addon_stats', args)
  ])
  return { trials: toTrials(trials), churn: toChurn(churn, money), moves: toMoves(moves), addons: toAddons(addons, money) }
}

export async function getSubscriptionAnalysis(event: H3Event, staff: Staff, q: z.output<typeof adminRangeQuery>): Promise<AdminSubscriptionAnalysis> {
  const { range, previous, tz, compare } = resolveRange(q)
  const money = staff.can('revenue.view')
  const [now, before] = await Promise.all([
    period(event, range, tz, money),
    compare ? period(event, previous, tz, money) : null
  ])
  return { range, previous, ...now, before }
}

/**
 * The month-by-month grid: of the accounts that first paid in a month, how many still had a paid plan in each month
 * since. The same grid as on the Marketing page, kept per channel there and added up on the Subscriptions page.
 */
export const getPaidCohorts = (event: H3Event, tz: string): Promise<AdminMarketingCohorts> =>
  getCohorts(event, { basis: 'paid', tz, countries: [] }, realOnly(event))
