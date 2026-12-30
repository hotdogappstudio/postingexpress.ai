import type { z } from 'zod'
import { largestSize } from '../../../shared/utils/entitlements'
import {
  OLD_PLANS_ON_SALE, pickChargeAmount, pickColumns, pickMonthlyPrice, pickName, pickNow, pickProblem, samePick, waitingPick, type ModulePick
} from '../../../shared/utils/modules'
import { MODULES_IN_DATABASE, MODULE_BILLING_COLUMNS, moduleValues } from '../../utils/standing'
import type { BillingProvider } from './index'
import { firstPaymentCodeOnly, fullChargeCents, heldPick, modulesBuyable, noCreditsWithModules, plansHaveChanged, refusePick, wrongKindOfPlan } from './picks'
import { grantCredits, walletFullError } from '../credits.service'
import { discountEndsAt, findUsableCode, loadDiscountCode, recordRedemption, termsOf, type DiscountCodeRow } from '../discounts.service'

// Card used in tests to simulate a decline, same as Stripe's test card.
const DECLINE_CARD = '4000000000000002'
const DAY = 86400_000

type Card = z.output<typeof cardSchema>

const addCycle = (from: number, cycle: BillingCycle) => {
  const d = new Date(from)
  if (cycle === 'yearly') d.setFullYear(d.getFullYear() + 1)
  else d.setMonth(d.getMonth() + 1)
  return d.toISOString()
}

const declined = () => createError({ statusCode: 402, message: 'Your card was declined. Please check the details or use another card.' })

async function loadSub(userId: string) {
  const { data, error } = await useAdminSupabase().from('subscriptions')
    .select(`plan, status, billing_cycle, current_period_end, grace_until, card_last4, discount_code_id, discount_ends_at, pending_plan, pending_from${MODULE_BILLING_COLUMNS}`).eq('user_id', userId).single()
  if (error) dbError(error, 'load subscription')
  return data
}

const NO_DISCOUNT = { discount_code_id: null, discount_ends_at: null }

/**
 * A payment taken now for a plan that may have a discount code on it: what it comes to, what the billing history says
 * about the code, and what to write on the plan afterwards. The code is taken off (`columns`) when it was for the
 * first payment only, or when the next payment (at `nextPeriodEnd`) falls after its end. Renewals do the same sum in
 * the database (process_billing_renewals). `full` is the full price of the payment in cents: the plan's, or the sum
 * of the modules held (fullChargeCents).
 */
function chargeWithCode(full: number, cycle: BillingCycle, code: DiscountCodeRow | null, endsAt: string | null, nextPeriodEnd: string) {
  if (!code || !discountApplies({ endsAt }, new Date().toISOString())) return { cents: full, detail: null, columns: NO_DISCOUNT }
  const cents = discountedCents(full, termsOf(code), cycle)
  const keep = code.duration !== 'once' && discountApplies({ endsAt }, nextPeriodEnd)
  return { cents, detail: cents < full ? discountDetail(code.code, full - cents) : null, columns: keep ? {} : NO_DISCOUNT }
}

/** The note of a billing history entry for an account that holds modules: their names, then anything else to say. */
const noteOf = (pick: ModulePick | null, detail: string | null): string | null => [pick ? pickName(pick) : null, detail].filter(Boolean).join(', ') || null

/** What the admin's subscription analysis is counted from: the cycle the plan was on, what a changed plan was before, what a pack was. */
interface EventFacts {
  billing_cycle?: BillingCycle | null; from_plan?: PlanId | null; from_cycle?: BillingCycle | null
  credit_kind?: CreditKind; credit_qty?: number
}
const cycleOf = (v: unknown): BillingCycle | null => (v === 'monthly' || v === 'yearly' ? v : null)

async function logEvent(userId: string, type: BillingEvent['type'], plan: PlanId | null, amountCents = 0, cardLast4: string | null = null, detail: string | null = null, facts: EventFacts = {}) {
  const { error } = await useAdminSupabase().from('billing_events')
    .insert({ user_id: userId, type, plan, amount_cents: amountCents, card_last4: cardLast4, detail, ...facts })
  if (error) dbError(error, 'log billing event')
}

// Only the brand and last 4 digits are kept. The full number and code are never stored or logged.
const cardColumns = (card?: Card, wallet?: 'apple' | 'google') => card
  ? { card_brand: cardBrand(card.number), card_last4: card.number.slice(-4), sim_card_ok: card.number !== DECLINE_CARD }
  : { card_brand: wallet === 'apple' ? 'Apple Pay' : 'Google Pay', card_last4: null, sim_card_ok: true }

export const simulatedBilling: BillingProvider = {
  async startTrial(accountId: string, input) {
    if (input.card?.number === DECLINE_CARD) throw declined()
    // What is started: a pick of modules, or (while they are still on sale) one of the plans from before the modules.
    const pick: ModulePick | null = input.modules ?? null
    if (pick) { const problem = pickProblem(pick); if (problem) refusePick(problem) }
    const plan = pick ? largestSize([pick.scan, pick.content]) : input.plan
    if (!plan || (!pick && !OLD_PLANS_ON_SALE)) throw plansHaveChanged()
    // Modules can be bought once they are released to customers (and, before that, everywhere but on the live website).
    if (pick && !modulesBuyable()) throw plansHaveChanged()
    const full = (pick ? pickChargeAmount(pick, input.cycle) : chargeAmount(plan, input.cycle)) * 100
    const sub = await loadSub(accountId)
    const { access } = accessFor(sub)
    if (access === 'full' || access === 'grace') {
      throw createError({ statusCode: 409, message: 'You already have an active plan. Manage it from Plan & billing.' })
    }

    // One free trial per account. Coming back after a lapse starts a paid plan straight away.
    const { count } = await useAdminSupabase().from('billing_events')
      .select('id', { count: 'exact', head: true }).eq('user_id', accountId).eq('type', 'trial_started')
    // Skipping the trial, or coming back after having had one, starts the paid plan straight away.
    const hadTrial = (count ?? 0) > 0 || input.subscribeNow
    const now = Date.now()
    const card = cardColumns(input.card, input.wallet)

    // The one discount code typed at checkout. It is refused here, with the reason, when it cannot be used, and it
    // counts as used from this moment (for a free trial too): a second one is refused by the database itself.
    const code = input.promoCode ? await findUsableCode(accountId, input.promoCode) : null
    if (pick) firstPaymentCodeOnly(code)
    if (code) await recordRedemption(code.id, accountId, `sim:${accountId}:${now}`, true)
    // The discount counts from the start of the plan. "First payment only" has no end date: the first payment takes it off.
    const endsAt = code && code.duration !== 'once' ? discountEndsAt(code, now) : null
    const periodEnd = hadTrial ? addCycle(now, input.cycle) : new Date(now + 7 * DAY).toISOString()
    const charge = hadTrial ? chargeWithCode(full, input.cycle, code, endsAt, periodEnd) : null

    const { error } = await useAdminSupabase().from('subscriptions').update({
      plan,
      // What the account holds, module by module. One of the old plans holds every module at its own size.
      ...moduleValues(pick
        ? { ...pickColumns(pick), pending_modules: null, monthly_price_cents: pickMonthlyPrice(pick, input.cycle) * 100 }
        : { billing_model: 'plan', scan_size: null, content_size: null, social_held: false, pending_modules: null, monthly_price_cents: planMonthlyPrice(plan, input.cycle) * 100 }),
      billing_cycle: input.cycle,
      status: hadTrial ? 'active' : 'trialing',
      trial_end: hadTrial ? null : periodEnd,
      current_period_end: periodEnd,
      grace_until: null,
      cancel_at_period_end: false,
      // A new plan starts clean: nothing an earlier plan left waiting comes with it.
      pending_plan: null,
      pending_from: null,
      provider: 'simulated',
      // A plan started without a code has none, whatever an earlier plan of this account had.
      discount_code_id: code?.id ?? null,
      discount_ends_at: endsAt,
      ...charge?.columns,
      ...card,
      updated_at: new Date(now).toISOString()
    }).eq('user_id', accountId)
    if (error) dbError(error, 'start trial')

    // The billing history names the modules in its note: `plan` alone only says the largest size.
    await logEvent(accountId, hadTrial ? 'subscribed' : 'trial_started', plan,
      charge?.cents ?? 0, card.card_last4, noteOf(pick, charge?.detail ?? null), { billing_cycle: input.cycle })
  },

  async updateCard(accountId: string, card: Card) {
    const columns = cardColumns(card)
    if (!columns.sim_card_ok) throw declined()
    const sub = await loadSub(accountId)
    const { error } = await useAdminSupabase().from('subscriptions')
      .update({ ...columns, updated_at: new Date().toISOString() }).eq('user_id', accountId)
    if (error) dbError(error, 'update card')
    await logEvent(accountId, 'card_updated', null, 0, columns.card_last4)
    if (sub.status !== 'past_due') return

    // The last charge failed: retry it right away with the new card.
    const plan = isPlanId(sub.plan) ? sub.plan : 'starter'
    const cycle = sub.billing_cycle as BillingCycle
    const periodEnd = addCycle(Date.now(), cycle)
    const charge = chargeWithCode(fullChargeCents(sub), cycle, await loadDiscountCode(sub.discount_code_id), sub.discount_ends_at, periodEnd)
    const { error: chargeErr } = await useAdminSupabase().from('subscriptions').update({
      status: 'active', grace_until: null, current_period_end: periodEnd, ...charge.columns, updated_at: new Date().toISOString()
    }).eq('user_id', accountId)
    if (chargeErr) dbError(chargeErr, 'retry charge')
    await logEvent(accountId, 'renewed', plan, charge.cents, columns.card_last4, noteOf(heldPick(sub), charge.detail), { billing_cycle: cycle })
  },

  async subscribeNow(accountId: string) {
    const { data: sub, error: loadErr } = await useAdminSupabase().from('subscriptions')
      .select(`plan, status, billing_cycle, sim_card_ok, card_last4, discount_code_id, discount_ends_at${MODULE_BILLING_COLUMNS}`).eq('user_id', accountId).single()
    if (loadErr) dbError(loadErr, 'load subscription')
    if (sub.status !== 'trialing') {
      throw createError({ statusCode: 409, message: 'Only a free trial can be turned into a paid plan.' })
    }
    if (!sub.sim_card_ok) throw declined()

    const plan = isPlanId(sub.plan) ? sub.plan : 'starter'
    const cycle = sub.billing_cycle as BillingCycle
    const periodEnd = addCycle(Date.now(), cycle)
    const charge = chargeWithCode(fullChargeCents(sub), cycle, await loadDiscountCode(sub.discount_code_id), sub.discount_ends_at, periodEnd)
    const { error } = await useAdminSupabase().from('subscriptions').update({
      status: 'active', trial_end: null, grace_until: null, cancel_at_period_end: false,
      current_period_end: periodEnd, ...charge.columns, updated_at: new Date().toISOString()
    }).eq('user_id', accountId)
    if (error) dbError(error, 'subscribe now')
    await logEvent(accountId, 'subscribed', plan, charge.cents, sub.card_last4, noteOf(heldPick(sub), charge.detail), { billing_cycle: cycle })
  },

  async setCancel(accountId: string, cancel: boolean) {
    const { error } = await useAdminSupabase().from('subscriptions')
      .update({ cancel_at_period_end: cancel, updated_at: new Date().toISOString() }).eq('user_id', accountId)
    if (error) dbError(error, 'cancel plan')
  },

  async changePlan(accountId: string, plan: PlanId, cycle: BillingCycle) {
    const sub = await loadSub(accountId)
    if (heldPick(sub)) throw wrongKindOfPlan()
    const { access } = accessFor(sub)
    if (access !== 'full') {
      throw createError({ statusCode: 409, message: 'Fix your payment or start a plan first. Plans can only be changed while your plan is running.' })
    }
    const waiting = waitingPlan(sub)
    const same = sub.plan === plan && sub.billing_cycle === cycle
    if (same && !waiting) {
      throw createError({ statusCode: 409, message: 'You are already on this plan.' })
    }
    // Asked again for the plan that is already waiting: there is nothing to do.
    if (waiting === plan && sub.billing_cycle === cycle) return 'renewal'
    const db = useAdminSupabase()
    // A smaller plan on the same cycle waits for the renewal: the account keeps the plan it paid for until then
    // (see planChangeWaits). Asking for the plan the account is on drops a change that was waiting.
    if (same || planChangeWaits(sub.status, sub.plan, sub.billing_cycle, plan, cycle)) {
      const { error } = await db.from('subscriptions').update({
        pending_plan: same ? null : plan, pending_from: same ? null : sub.current_period_end, updated_at: new Date().toISOString()
      }).eq('user_id', accountId)
      if (error) dbError(error, 'change plan')
      return same ? 'kept' : 'renewal'
    }
    // Anything else starts now. The new price is charged from the next renewal, so nobody is billed twice for the same days.
    const { error } = await db.from('subscriptions')
      .update({ plan, billing_cycle: cycle, pending_plan: null, pending_from: null, updated_at: new Date().toISOString() }).eq('user_id', accountId)
    if (error) dbError(error, 'change plan')
    await logEvent(accountId, 'plan_changed', plan, 0, sub.card_last4, null, {
      billing_cycle: cycle, from_plan: isPlanId(sub.plan) ? sub.plan : null, from_cycle: cycleOf(sub.billing_cycle)
    })
    return 'now'
  },

  /**
   * The same rules as with real payments (see changeModules in ./stripe.ts): what is added or moved up a size starts
   * now, what is removed or set a size smaller waits for the renewal, and during a free trial, or with a move between
   * monthly and yearly, everything starts now.
   * Nothing is charged here for the days left: the new price is charged from the next renewal, as changePlan does in
   * test mode.
   */
  async changeModules(accountId: string, to: ModulePick, cycle: BillingCycle) {
    const sub = await loadSub(accountId)
    const from = heldPick(sub)
    if (!from) throw wrongKindOfPlan()
    const { access } = accessFor(sub)
    if (access !== 'full') {
      throw createError({ statusCode: 409, message: 'Fix your payment or start a plan first. Plans can only be changed while your plan is running.' })
    }
    const problem = pickProblem(to)
    if (problem) refusePick(problem)
    const fromCycle: BillingCycle = sub.billing_cycle === 'yearly' ? 'yearly' : 'monthly'
    const waiting = waitingPick(sub)
    const same = samePick(from, to) && fromCycle === cycle
    if (same && !waiting) throw createError({ statusCode: 409, message: 'You already have these plans.' })
    // Asked again for what is already waiting: there is nothing to do.
    if (waiting && samePick(waiting, to) && fromCycle === cycle) return 'renewal'
    const today = sub.status === 'trialing' || fromCycle !== cycle ? to : pickNow(from, to)
    const startsNow = !samePick(today, from) || fromCycle !== cycle
    const later = !samePick(today, to)
    const { error } = await useAdminSupabase().from('subscriptions').update({
      ...pickColumns(today), billing_cycle: cycle, monthly_price_cents: pickMonthlyPrice(today, cycle) * 100,
      pending_plan: null, pending_modules: later ? to : null, pending_from: later ? sub.current_period_end : null,
      updated_at: new Date().toISOString()
    }).eq('user_id', accountId)
    if (error) dbError(error, 'change modules')
    if (startsNow) {
      await logEvent(accountId, 'plan_changed', largestSize([today.scan, today.content]), 0, sub.card_last4, pickName(today), {
        billing_cycle: cycle, from_plan: isPlanId(sub.plan) ? sub.plan : null, from_cycle: cycleOf(sub.billing_cycle)
      })
    }
    return same ? 'kept' : startsNow ? 'now' : 'renewal'
  },

  async buyCredits(accountId: string, kind: CreditKind, qty: number) {
    const { data: sub, error: loadErr } = await useAdminSupabase().from('subscriptions')
      .select(`plan, status, billing_cycle, current_period_end, grace_until, sim_card_ok, card_last4${MODULE_BILLING_COLUMNS}`).eq('user_id', accountId).single()
    if (loadErr) dbError(loadErr, 'load subscription')
    // Extra credits are sold with the plans from before the modules only.
    if (heldPick(sub)) throw noCreditsWithModules()
    // The price of an extra full scan follows the plan the account is on, read here on the server (see creditPacks).
    const plan = isPlanId(sub.plan) ? sub.plan : 'starter'
    const pack = findCreditPack(kind, qty, plan)
    if (!pack) throw createError({ statusCode: 400, message: 'That pack is not available.' })
    const { access } = accessFor(sub)
    // A trial may not buy credits (its full scan only unlocks with the first real payment), and a plan that is
    // behind on payment must fix its card first.
    if (access === 'grace') throw createError({ statusCode: 402, message: 'Your last payment failed. Update your card first, then you can buy extra credits.' })
    if (!canUseCredits(sub.status as PlanStatus, access)) {
      throw createError({
        statusCode: 409,
        message: sub.status === 'trialing' ? 'Extra credits are for paid plans. Subscribe first, then you can buy more.' : 'Extra credits need an active plan. Start a plan first.'
      })
    }
    if (!sub.sim_card_ok) throw declined()

    // The wallet refuses (atomically) a purchase that would take it over the limit, so a double click cannot overfill it.
    const balance = await grantCredits(accountId, kind, qty, pack.price * 100)
    if (balance === null) {
      throw walletFullError(kind)
    }
    await logEvent(accountId, 'credit_purchased', plan, pack.price * 100, sub.card_last4, creditName(kind, qty), {
      billing_cycle: cycleOf(sub.billing_cycle), credit_kind: kind, credit_qty: qty
    })
    return { balance, price: pack.price }
  },

  async processRenewals() {
    // First, so that a renewal that is due today is charged at the price of the plan that starts today.
    const started = await startWaitingPlans() + await startWaitingPicks()
    const { data, error } = await useAdminSupabase().rpc('process_billing_renewals')
    if (error) dbError(error, 'process renewals')
    return (data as number) + started
  }
}

/**
 * Moves every test-mode account whose period has ended to the smaller plan that was waiting for that day (see
 * planChangeWaits), and writes "Plan changed" in its billing history. With Stripe this happens when Stripe's notice
 * of the renewal is copied (syncSubscription). A plan that is set to end is left alone: it never reaches a renewal.
 * Returns how many accounts changed.
 */
async function startWaitingPlans(): Promise<number> {
  const db = useAdminSupabase()
  const { data, error } = await db.from('subscriptions')
    .select('user_id, plan, billing_cycle, pending_plan, card_last4')
    .neq('provider', 'stripe').eq('status', 'active').eq('cancel_at_period_end', false)
    .not('pending_plan', 'is', null).lte('pending_from', new Date().toISOString())
  if (error) dbError(error, 'load waiting plans')
  let started = 0
  for (const row of data) {
    if (!isPlanId(row.pending_plan)) continue
    // Only while the same plan is still waiting: the customer may have changed their mind a moment ago.
    const { data: moved, error: moveError } = await db.from('subscriptions')
      .update({ plan: row.pending_plan, pending_plan: null, pending_from: null, updated_at: new Date().toISOString() })
      .eq('user_id', row.user_id).eq('pending_plan', row.pending_plan).select('user_id')
    if (moveError) dbError(moveError, 'start waiting plan')
    if (!moved.length) continue
    await logEvent(row.user_id, 'plan_changed', row.pending_plan, 0, row.card_last4, null, {
      billing_cycle: cycleOf(row.billing_cycle), from_plan: isPlanId(row.plan) ? row.plan : null, from_cycle: cycleOf(row.billing_cycle)
    })
    started++
  }
  return started
}

/**
 * The same for accounts that are sold in modules: every test-mode account whose period has ended gets the modules that
 * were waiting for that day (a module the customer removed, or a size staff set smaller), at their price. With Stripe
 * this happens when Stripe's notice of the renewal is copied (syncSubscription). Returns how many accounts changed.
 */
async function startWaitingPicks(): Promise<number> {
  if (!MODULES_IN_DATABASE) return 0
  const db = useAdminSupabase()
  const { data, error } = await db.from('subscriptions')
    .select('user_id, plan, billing_cycle, pending_modules, pending_from, card_last4')
    .neq('provider', 'stripe').eq('status', 'active').eq('cancel_at_period_end', false).eq('billing_model', 'modules')
    .not('pending_modules', 'is', null).lte('pending_from', new Date().toISOString())
  if (error) dbError(error, 'load waiting modules')
  let started = 0
  for (const row of data) {
    const pick = waitingPick(row)
    if (!pick) continue
    const cycle: BillingCycle = row.billing_cycle === 'yearly' ? 'yearly' : 'monthly'
    // Only while a change is still waiting from that same day: the customer may have changed their mind a moment ago.
    const { data: moved, error: moveError } = await db.from('subscriptions')
      .update({ ...pickColumns(pick), monthly_price_cents: pickMonthlyPrice(pick, cycle) * 100, pending_modules: null, pending_from: null, updated_at: new Date().toISOString() })
      .eq('user_id', row.user_id).eq('pending_from', row.pending_from).not('pending_modules', 'is', null).select('user_id')
    if (moveError) dbError(moveError, 'start waiting modules')
    if (!moved.length) continue
    await logEvent(row.user_id, 'plan_changed', largestSize([pick.scan, pick.content]), 0, row.card_last4, pickName(pick), {
      billing_cycle: cycle, from_plan: isPlanId(row.plan) ? row.plan : null, from_cycle: cycle
    })
    started++
  }
  return started
}
