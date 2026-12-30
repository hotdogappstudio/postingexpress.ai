/**
 * Accounts sold in modules, for the admin area: what such an account brings in per month, the report by module and
 * size, and the rules of the staff action "Move a module down". Plain logic without a database, checked in
 * scripts/test-module-stats.mjs. The database only counts (see the `module_stats` migration); the prices live in
 * modules.ts, so the money is worked out here.
 */
import { monthlyValueCents } from './adminRange'
import {
  MODULE_IDS, coveredSiteIds, entitlementsOf, isModuleAccount, largestSize, seatedMemberIds,
  type EntitlementRow, type ModuleId, type SeatRow, type SiteCoverRow
} from './entitlements'
import {
  MODULES, MODULES_ON_SALE, cleanPick, comingPick, entitlementsOfPick, modulePartName, modulePrice, pickChange,
  pickMonthlyPrice, pickName, pickOf, pickParts, pickProblem, samePick, waitingPick, type ModulePick, type WaitingPickRow
} from './modules'
import { PLANS, isPlanId, type BillingCycle, type PlanId } from './plans'
import type { AdminCustomerModules, AdminModuleReport, AdminModuleSizeRow } from '../types/admin'

/**
 * The name the accounts sold in modules go by, together, in a table that lists plans (a plan, a billing cycle, a
 * number): their `plan` column only holds the largest size they hold, which says nothing about what they pay.
 */
export const MODULES_ROW = 'modules'

const SIZES = Object.keys(PLANS) as PlanId[]
const cycleOf = (v: unknown): BillingCycle => (v === 'yearly' ? 'yearly' : 'monthly')
const num = (v: unknown) => Number(v ?? 0) || 0
/** How many months one charge pays for. */
const monthsPaid = (cycle: BillingCycle) => (cycle === 'yearly' ? 12 : 1)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// ---------- What an account brings in per month ----------

/** What is read of a `subscriptions` row to know what the account pays per month. */
export interface PricedRow extends EntitlementRow { billing_cycle?: unknown; monthly_price_cents?: unknown }

/** The modules an account sold in modules holds. Null on a plan sold before the modules. */
export const modulesHeld = (row: EntitlementRow | null | undefined): ModulePick | null =>
  (isModuleAccount(row) ? pickOf(entitlementsOf(row)) : null)

/**
 * What an account brings in per month, in cents, before any discount. A yearly payer is charged 12 of them at once.
 * - On a plan sold before the modules: the plan's list price, as always (monthlyValueCents).
 * - Sold in modules: the price written on the account when it was last charged or changed (`monthly_price_cents`),
 *   so a price the owner changes later does not change what an account that has not been charged it brings in. A
 *   module account without that number (none should exist) counts at today's list price of what it holds.
 * Whether the account is paying at all is the caller's question: this is the price of what it holds.
 */
export function accountMonthlyCents(row: PricedRow | null | undefined): number {
  const cycle = cycleOf(row?.billing_cycle)
  const pick = modulesHeld(row)
  if (!pick) return isPlanId(row?.plan) ? monthlyValueCents(row.plan, cycle) : 0
  const saved = row?.monthly_price_cents
  if (saved !== null && saved !== undefined && Number.isFinite(Number(saved)) && Number(saved) >= 0) return Math.round(Number(saved))
  return pickMonthlyPrice(pick, cycle) * 100
}

// ---------- What the database counted ----------

/**
 * Accounts sold in modules that hold the same modules at the same sizes, pay by the same cycle and stand the same
 * (see admin_module_stats). `cents` and `renewingCents` are per month.
 */
export interface ModuleGroup {
  pick: ModulePick
  cycle: BillingCycle
  status: string
  /** Set to end at the period end. */
  canceling: boolean
  provider: string
  n: number
  /** What these accounts pay per month together, before any discount. */
  cents: number
  /** Of `n`, on a free trial that ends within a few days. */
  endingSoon: number
  /** Of `n`, paying and charged again within the coming weeks, and what those pay per month together. */
  renewing: number
  renewingCents: number
}

/** Reads the answer of admin_module_stats. An account without a saved price counts at the list price of what it holds. */
export function readModuleGroups(raw: unknown): ModuleGroup[] {
  if (!Array.isArray(raw)) return []
  return (raw as Record<string, unknown>[]).flatMap((r): ModuleGroup[] => {
    const n = num(r.n)
    if (n <= 0) return []
    const pick = cleanPick({ scan: r.scan_size, content: r.content_size, social: r.social_held })
    const cycle = cycleOf(r.billing_cycle)
    const list = pickMonthlyPrice(pick, cycle) * 100
    return [{
      pick, cycle, status: String(r.status ?? ''), canceling: r.canceling === true, provider: String(r.provider ?? ''), n,
      cents: num(r.cents) + num(r.unpriced) * list,
      endingSoon: num(r.ending_soon), renewing: num(r.renewing),
      renewingCents: num(r.renewing_cents) + num(r.renewing_unpriced) * list
    }]
  })
}

const isPaying = (g: ModuleGroup) => g.status === 'active' || g.status === 'past_due'

/**
 * The module accounts added up the way the plans sold before the modules are (see mrrCents in adminRange.ts): trials
 * have not paid yet and add nothing to the money; a failed payment still counts until the plan is canceled; `atRisk`
 * is the part that may not come back (set to cancel, or the last payment failed).
 */
export function moduleTotals(groups: readonly ModuleGroup[]) {
  const t = { active: 0, trialing: 0, pastDue: 0, canceling: 0, canceled: 0, free: 0, mrr: 0, atRisk: 0 }
  for (const g of groups) {
    if (g.status === 'active') t.active += g.n
    else if (g.status === 'trialing') t.trialing += g.n
    else if (g.status === 'past_due') t.pastDue += g.n
    else if (g.status === 'canceled') t.canceled += g.n
    else if (g.status === 'free') t.free += g.n
    if (g.canceling && (g.status === 'active' || g.status === 'trialing')) t.canceling += g.n
    if (isPaying(g)) {
      t.mrr += g.cents
      if (g.status === 'past_due' || g.canceling) t.atRisk += g.cents
    }
  }
  return t
}

/**
 * Shares what a group pays per month between its modules, in proportion to their list prices, to the cent: the
 * parts always add up to `cents`. (An account pays one price for everything it holds. A discount, or a price that
 * was changed since, is spread the same way.)
 */
export function splitByModule(pick: ModulePick, cycle: BillingCycle, cents: number): { module: ModuleId; size: PlanId; cents: number }[] {
  const parts = pickParts(pick)
  const weights = parts.map(p => modulePrice(p.module, p.size, cycle))
  const whole = weights.reduce((a, b) => a + b, 0)
  let left = cents
  return parts.map((p, i) => {
    const share = i === parts.length - 1 ? left : whole > 0 ? Math.round(cents * weights[i]! / whole) : Math.round(cents / parts.length)
    left -= share
    return { ...p, cents: share }
  })
}

/**
 * The report by module and size: how many paying and trial accounts hold each module at each size, and what each
 * brings in per month. Every module on sale is listed at every size, also at zero; a module that is not on sale
 * only when somebody holds it. Money a role may not see (`money` false) is never put in the answer.
 */
export function moduleReport(groups: readonly ModuleGroup[], money: boolean): AdminModuleReport {
  const rows = new Map<string, AdminModuleSizeRow & { cents: number }>()
  const rowOf = (module: ModuleId, size: PlanId) => {
    const key = `${module}/${size}`
    if (!rows.has(key)) rows.set(key, { module, size, paying: 0, trialing: 0, mrrCents: null, cents: 0 })
    return rows.get(key)!
  }
  for (const module of MODULES_ON_SALE) for (const size of SIZES) rowOf(module, size)
  let paying = 0
  let trialing = 0
  let cents = 0
  for (const g of groups) {
    if (isPaying(g)) {
      paying += g.n
      cents += g.cents
      for (const part of splitByModule(g.pick, g.cycle, g.cents)) {
        const row = rowOf(part.module, part.size)
        row.paying += g.n
        row.cents += part.cents
      }
    } else if (g.status === 'trialing') {
      trialing += g.n
      for (const part of pickParts(g.pick)) rowOf(part.module, part.size).trialing += g.n
    }
  }
  return {
    paying, trialing, mrrCents: money ? cents : null,
    rows: [...rows.values()]
      .sort((a, b) => MODULE_IDS.indexOf(a.module) - MODULE_IDS.indexOf(b.module) || SIZES.indexOf(a.size) - SIZES.indexOf(b.size))
      .map(({ cents: value, ...row }) => ({ ...row, mrrCents: money ? value : null }))
  }
}

/** A report with nobody in it: what is shown until the `module_stats` migration is on the database. */
export const emptyModuleReport = (money: boolean): AdminModuleReport => moduleReport([], money)

/**
 * What the module accounts add to the two boxes at the top of the Subscriptions page (see buildMomentum in
 * subscriptionStats.ts), by the same rules as the plans sold before the modules: a trial that is set to cancel is
 * counted but not valued, and a renewal is charged 12 months at once on a yearly cycle.
 */
export function moduleMomentum(groups: readonly ModuleGroup[]) {
  const trials = groups.filter(g => g.status === 'trialing')
  const staying = trials.filter(g => !g.canceling)
  const paying = groups.filter(isPaying)
  const totals = moduleTotals(groups)
  const sum = <T>(list: readonly T[], pick: (x: T) => number) => list.reduce((n, x) => n + pick(x), 0)
  /** One row per billing cycle, monthly first, for the tables that list plans. */
  const byCycle = (list: readonly ModuleGroup[], atRisk: (g: ModuleGroup) => boolean, valued: (g: ModuleGroup) => boolean) =>
    (['monthly', 'yearly'] as const).flatMap((cycle) => {
      const of = list.filter(g => g.cycle === cycle)
      return of.length ? [{ plan: MODULES_ROW, cycle, n: sum(of, g => g.n), atRisk: sum(of.filter(atRisk), g => g.n), cents: sum(of.filter(valued), g => g.cents) }] : []
    })
  return {
    trials: {
      total: totals.trialing, canceling: sum(trials.filter(g => g.canceling), g => g.n), endingSoon: sum(staying, g => g.endingSoon),
      potentialCents: sum(staying, g => g.cents),
      firstPaymentsCents: sum(staying, g => g.cents * monthsPaid(g.cycle)),
      byCycle: byCycle(trials, g => g.canceling, g => !g.canceling)
    },
    paying: {
      total: totals.active + totals.pastDue, pastDue: totals.pastDue, canceling: sum(paying.filter(g => g.status === 'active' && g.canceling), g => g.n),
      mrrCents: totals.mrr, atRiskCents: totals.atRisk,
      renewing: sum(paying, g => g.renewing), renewingCents: sum(paying, g => g.renewingCents * monthsPaid(g.cycle)),
      byCycle: byCycle(paying, g => g.status === 'past_due' || g.canceling, () => true)
    }
  }
}

// ---------- One account: what it holds, and who is on it ----------

/** A website of the account, and a person of the account (the owner is one of them), as far as the modules go. */
export interface ModuleSite extends SiteCoverRow { domain: string }
export interface ModuleMember extends SeatRow { email: string }

/** What is read of a `subscriptions` row to show what a module account holds. */
export interface ModuleAccountRow extends PricedRow, WaitingPickRow {}

/** The websites and the people on one module of an account, by name: websites oldest first, the owner first. */
export function moduleUse(module: ModuleId, pick: ModulePick, sites: readonly ModuleSite[], members: readonly ModuleMember[]) {
  const e = entitlementsOfPick(pick)
  const covered = coveredSiteIds(sites, module, e)
  const seated = seatedMemberIds(members, module, e)
  const oldestFirst = <T extends { created_at?: string | null; id: string }>(a: T, b: T) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id)
  return {
    sites: sites.filter(s => covered.has(s.id)).sort(oldestFirst).map(s => s.domain),
    people: members.filter(m => seated.has(m.id)).sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || oldestFirst(a, b)).map(m => m.email)
  }
}

/**
 * What an account sold in modules holds and pays, for the admin customer page: each module with its size, its list
 * price, and the websites and people on it against what the size allows; what the account pays per month; and a
 * change that waits for the renewal. Null on a plan sold before the modules.
 */
export function accountModules(row: ModuleAccountRow | null | undefined, sites: readonly ModuleSite[], members: readonly ModuleMember[]): AdminCustomerModules | null {
  const pick = modulesHeld(row)
  if (!row || !pick) return null
  const cycle = cycleOf(row.billing_cycle)
  const coming = comingPick(row)
  const comingParts = coming ? pickParts(coming) : []
  return {
    name: pickName(pick),
    parts: pickParts(pick).map((p) => {
      const next = comingParts.find(c => c.module === p.module)
      return {
        module: p.module, name: modulePartName(p.module, p.size), size: p.size, monthlyCents: modulePrice(p.module, p.size, cycle) * 100,
        ...moduleUse(p.module, pick, sites, members), siteLimit: PLANS[p.size].siteLimit, seatLimit: PLANS[p.size].seatLimit,
        coming: !coming ? null : !next ? 'removed' : next.size === p.size ? null : next.size
      }
    }),
    monthlyCents: accountMonthlyCents(row),
    waiting: coming ? { name: pickName(coming), from: String(row.pending_from), monthlyCents: pickMonthlyPrice(coming, cycle) * 100 } : null
  }
}

// ---------- The staff action "Move a module down" ----------

/**
 * The modules staff can move to a smaller size. Social Publish has no size of its own: it is always the size of AI
 * Content, so it moves with AI Content and is never moved alone.
 */
export type MoveDownModule = 'scan' | 'content'
export const MOVE_DOWN_MODULES: readonly MoveDownModule[] = ['scan', 'content']

/** The sizes below a size, largest first: what a module on `size` can be moved down to. */
export const sizesBelow = (size: PlanId): PlanId[] => SIZES.slice(0, SIZES.indexOf(size)).reverse()

export type MoveDownAnswer = { ok: true; target: ModulePick } | { ok: false; message: string }
const refuse = (message: string): MoveDownAnswer => ({ ok: false, message })

/**
 * What the account holds from its next renewal when staff move `module` down to `size`, or why that cannot be done.
 * The words are for staff.
 *
 * A move down never starts at once and nothing is refunded: the account keeps what it paid for until the renewal.
 * So it needs a plan that is paid, running and will be renewed:
 * - not a free trial (nothing is paid yet, and a change during a trial starts at once: the customer can pick the
 *   smaller size themselves),
 * - not behind on a payment, and not set to end at the renewal (then there is no renewal to start at).
 * Anything else that already waits for the renewal (another module moved down or removed) is kept.
 */
export function moveDownTarget(row: ModuleAccountRow | null | undefined, module: MoveDownModule, size: PlanId): MoveDownAnswer {
  const held = modulesHeld(row)
  if (!row || !held) return refuse('This account is on a plan sold before the modules, which has no modules to move. Use "Change plan" for it.')
  if (row.status === 'trialing') return refuse('This account is on a free trial. Nothing is paid yet, so there is no renewal to wait for: the customer can pick the smaller size on their Plan & billing page, and it starts at once.')
  if (row.status === 'past_due') return refuse('The last payment of this account failed. A module can be moved down once the payment has gone through.')
  if (row.status !== 'active') return refuse('This account has no running plan.')
  if (row.cancel_at_period_end === true) return refuse('This plan is set to end on its renewal day, so there is no renewal for a smaller size to start at. Keep the plan first, then move the module down.')
  const name = MODULES[module].name
  const now = held[module]
  if (!now) return refuse(`${name} is not part of this account's plan.`)
  if (SIZES.indexOf(size) >= SIZES.indexOf(now)) {
    return refuse(sizesBelow(now).length
      ? `${name} is on ${PLANS[now].name}. Pick a smaller size.`
      : `${name} is on ${PLANS[now].name}, the smallest size. It cannot be moved down.`)
  }
  const waiting = waitingPick(row)
  if (waiting && !waiting[module]) return refuse(`${name} is already set to be removed at the renewal.`)
  if (waiting && waiting[module] === size) return refuse(`${name} is already set to move down to ${PLANS[size].name} at the renewal.`)
  const base = waiting ?? held
  const target: ModulePick = { ...base, [module]: size }
  // Nothing in it may start today: a move down only ever waits. (A change that was waiting and no longer fits what
  // the account holds would start something; that is for a developer to look at, not for this button.)
  const change = pickChange(held, target)
  if (change.now || !change.later || samePick(held, target)) return refuse('The change that already waits for this account\'s renewal does not fit what it holds now. Please ask a developer to look at it.')
  if (pickProblem(target) === 'not-on-sale') return refuse('This account holds a module that is not on sale yet, so its plan cannot be changed from here.')
  return { ok: true, target }
}

const names = (list: readonly string[]) => list.join(', ')

/**
 * What stands in the way of moving `module` down: one sentence for staff about each thing that does not fit the
 * smaller size, with the websites and people by name. Empty when everything fits.
 *
 * - The websites the module works on today, and the people who use it, against what the smaller size allows. When
 *   AI Content moves, Social Publish moves with it, so the people who use Social Publish are checked as well (its
 *   websites are the ones of AI Content).
 * - When the move makes the largest size the account holds smaller: every website and every person of the account
 *   against that size, the same rule the customer's own plan change follows (see assertFitsPlan in team.service.ts).
 */
export function moveDownBlockers(held: ModulePick, target: ModulePick, module: MoveDownModule, sites: readonly ModuleSite[], members: readonly ModuleMember[]): string[] {
  const size = target[module]
  if (!size) return []
  const limit = PLANS[size]
  const out: string[] = []
  const checkSites = (m: ModuleId) => {
    const on = moduleUse(m, held, sites, members).sites
    if (on.length <= limit.siteLimit) return
    out.push(`${modulePartName(m, size)} works on ${plural(limit.siteLimit, 'website', 'websites')}, and ${MODULES[m].name} works on ${on.length} now: ${names(on)}. The customer has to take ${plural(on.length - limit.siteLimit, 'website', 'websites')} off ${MODULES[m].name} first.`)
  }
  const checkPeople = (m: ModuleId) => {
    const on = moduleUse(m, held, sites, members).people
    if (on.length <= limit.seatLimit) return
    out.push(`${modulePartName(m, size)} has ${plural(limit.seatLimit, 'seat', 'seats')}, and ${plural(on.length, 'person uses', 'people use')} ${MODULES[m].name} now: ${names(on)}. The customer has to take ${plural(on.length - limit.seatLimit, 'person', 'people')} off ${MODULES[m].name} first.`)
  }
  checkSites(module)
  checkPeople(module)
  if (module === 'content' && held.social && target.social) checkPeople('social')

  const top = largestSize([target.scan, target.content])
  if (SIZES.indexOf(top) < SIZES.indexOf(largestSize([held.scan, held.content]))) {
    const all = PLANS[top]
    if (sites.length > all.siteLimit) {
      out.push(`${all.name} would be the largest size the account holds, which allows ${plural(all.siteLimit, 'website', 'websites')} in all, and the account has ${sites.length}: ${names(sites.map(s => s.domain))}. The customer has to remove ${plural(sites.length - all.siteLimit, 'website', 'websites')} first.`)
    }
    // A seat is taken by everyone who is active or invited (see countSeats in team.service.ts).
    const seats = members.filter(m => m.role === 'owner' || m.status === 'active' || m.status === 'invited')
    if (seats.length > all.seatLimit) {
      out.push(`${all.name} would be the largest size the account holds, which has ${plural(all.seatLimit, 'seat', 'seats')} in all, and ${seats.length} are in use: ${names(seats.map(m => m.email))}. The customer has to remove or turn off ${plural(seats.length - all.seatLimit, 'team member', 'team members')} first.`)
    }
  }
  return out
}
