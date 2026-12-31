import type Stripe from 'stripe'
import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import type { BillingProvider } from './index'
import { creditBalances, walletFullError } from '../credits.service'
import { entitlementsOf, isModuleAccount, largestSize, type ModuleId } from '../../../shared/utils/entitlements'
import {
  OLD_PLANS_ON_SALE, billedLine, moduleLookupKey, modulePartName, modulePrice, pickChargeAmount, pickMetadata, pickNow, pickOf, pickParts, pickProblem,
  samePick, waitingPick, type ModulePick
} from '../../../shared/utils/modules'
import { MODULE_BILLING_COLUMNS } from '../../utils/standing'
import { findUsableCode, loadDiscountCode, stripeCouponForAmount } from '../discounts.service'
import { siteUrl } from '../email.service'
import { syncSubscription } from './fulfil'
import { refundLeftover, refundUncredited } from './leftover'
import { firstPaymentCodeOnly, modulesBuyable, noCreditsWithModules, plansHaveChanged, refusePick, wrongKindOfPlan } from './picks'

const TRIAL_DAYS = 7

async function loadSub(accountId: string) {
  const { data, error } = await useAdminSupabase().from('subscriptions')
    .select(`plan, status, billing_cycle, current_period_end, grace_until, provider_customer_id, provider_subscription_id, pending_plan, pending_from${MODULE_BILLING_COLUMNS}`).eq('user_id', accountId).single()
  if (error) dbError(error, 'load subscription')
  return data
}

/** Writes on the account the smaller plan that waits for its renewal and the day it starts, or clears it (see planChangeWaits). */
async function setWaitingPlan(accountId: string, plan: PlanId | null, from: string | null = null) {
  const { error } = await useAdminSupabase().from('subscriptions')
    .update({ pending_plan: plan, pending_from: plan ? from : null, updated_at: new Date().toISOString() }).eq('user_id', accountId)
  if (error) dbError(error, 'save waiting plan')
}

/**
 * Writes on the account the modules it holds from its renewal on and the day that is, or clears it (a module the
 * customer removed, or a size staff set smaller: see changeModules).
 */
async function setWaitingPick(accountId: string, pick: ModulePick | null, from: string | null = null) {
  const { error } = await useAdminSupabase().from('subscriptions')
    .update({ pending_modules: pick, pending_from: pick ? from : null, updated_at: new Date().toISOString() }).eq('user_id', accountId)
  if (error) dbError(error, 'save waiting modules')
}

/**
 * A Stripe price, created the first time it is needed. Its lookup key finds it again later. If the amount in the
 * code changes, a new Stripe price takes over the key. `metadata` says on the price itself what it is for, so a
 * price that has lost its key to a newer one can still be read (see billedLine in shared/utils/modules.ts).
 */
async function priceIdFor(lookupKey: string, cents: number, cycle: BillingCycle, name: string, metadata: Record<string, string>): Promise<string> {
  const stripe = useStripe()
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 })
  const current = found.data[0]
  if (current && current.unit_amount === cents && current.currency === 'usd') return current.id
  const created = await stripe.prices.create({
    currency: 'usd', unit_amount: cents, lookup_key: lookupKey, transfer_lookup_key: true,
    recurring: { interval: cycle === 'yearly' ? 'year' : 'month' },
    product_data: { name: `PostingExpress.ai ${name}` },
    metadata
  })
  return created.id
}

/**
 * The Stripe price for one of the plans sold before the modules, on a billing cycle. Its lookup key is for example
 * `growth_yearly`. Prices come from PLANS, the only place they live. A yearly plan is billed once for 12 months.
 */
const planPriceId = (plan: PlanId, cycle: BillingCycle): Promise<string> =>
  priceIdFor(`${plan}_${cycle}`, chargeAmount(plan, cycle) * 100, cycle, PLANS[plan].name, { plan, cycle })

/**
 * The Stripe price for one module at a size, on a billing cycle. Its lookup key is for example `scan_growth_yearly`.
 * Prices come from MODULES (shared/utils/modules.ts), the only place they live. Yearly is billed once for 12 months.
 */
const modulePriceId = (module: ModuleId, size: PlanId, cycle: BillingCycle): Promise<string> =>
  priceIdFor(moduleLookupKey(module, size, cycle), modulePrice(module, size, cycle) * (cycle === 'yearly' ? 12 : 1) * 100, cycle, modulePartName(module, size), { module, size, cycle })

/**
 * The lines a Stripe subscription must have to bill a pick of modules. The line of a module the subscription already
 * bills is changed where it is, so Stripe works out what is owed for that module alone; a module that is new gets a
 * line; every other line (a module that is no longer in the pick, or the old plan at a switch) is taken off.
 */
export async function moduleItems(current: Stripe.Subscription, pick: ModulePick, cycle: BillingCycle): Promise<Stripe.SubscriptionUpdateParams.Item[]> {
  const left = [...current.items.data]
  const items: Stripe.SubscriptionUpdateParams.Item[] = []
  for (const part of pickParts(pick)) {
    const price = await modulePriceId(part.module, part.size, cycle)
    const at = left.findIndex((item) => { const line = billedLine(item.price); return line?.kind === 'module' && line.module === part.module })
    const existing = at >= 0 ? left.splice(at, 1)[0] : undefined
    items.push(existing ? { id: existing.id, price } : { price, quantity: 1 })
  }
  for (const gone of left) items.push({ id: gone.id, deleted: true })
  return items
}

/** Reuse the Stripe customer when there is one. A new customer is created by Checkout itself, with the account's email. */
async function customerFields(event: H3Event, ws: Workspace, existing: string | null): Promise<Pick<Stripe.Checkout.SessionCreateParams, 'customer' | 'customer_email'>> {
  if (existing) return { customer: existing }
  // Stripe's page opens with the account's email filled in, so nobody types it a second time. That goes for people
  // who came in through Google, Facebook, LINE... too: each of those logins hands us a real email address, and
  // typing it again was one more box between them and the trial. The receipt goes to that email.
  const { data } = await useAdminSupabase(event).auth.admin.getUserById(ws.accountId)
  return data.user?.email ? { customer_email: data.user.email } : {}
}

/**
 * Stripe can show a price in the visitor's own money, at its own rate plus a fee for converting. A plan our page
 * showed as US$49 (about ₩65,000) was ₩68,111 on Stripe's page: a third price, on the last page before the card.
 * Switched off, so Stripe's page shows the US dollar price the visitor has just read on ours, and charges that.
 * To let Stripe convert again, set `enabled: true`.
 */
const SAME_PRICE_AS_OUR_PAGE = { adaptive_pricing: { enabled: false } } as const

/**
 * Our own line above the button on Stripe's page, for a free trial: nothing is paid today, and the day the first
 * payment is taken. Stripe does not let its button say "Start trial" (it says "Subscribe"), and the size of the
 * letters is Stripe's too: bold is the most it allows (`**…**`).
 */
function trialNote(event: H3Event, timeZone?: string): Pick<Stripe.Checkout.SessionCreateParams, 'custom_text'> {
  const date = trialFirstPaymentDay(new Date(), TRIAL_DAYS, uiLanguageTag(requestUiLanguage(event)), timeZone)
  return { custom_text: { submit: { message: st(event, '**Today you pay $0. Your first payment is on {date}.** Cancel before then and you pay nothing.', { date }) } } }
}

const urls = (event: H3Event, cancelPath = '/app/billing?checkout=canceled') => ({
  success_url: `${siteUrl(event)}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
  cancel_url: `${siteUrl(event)}${cancelPath}`
})

/**
 * Stripe's own name for each language of the website (shared/utils/uiLanguages.ts), so its payment page and its card
 * page open in the language the customer is reading our website in. English is not in the list on purpose: for an
 * English reader Stripe is told nothing, as before, and picks the language from the customer's browser itself.
 */
const STRIPE_LOCALES: Partial<Record<UiLanguageCode, 'zh-TW' | 'zh' | 'ja' | 'ko' | 'th' | 'ms' | 'vi' | 'id' | 'fil'>> = {
  'zh-tw': 'zh-TW', 'zh-cn': 'zh', jp: 'ja', kr: 'ko', th: 'th', ms: 'ms', vi: 'vi', id: 'id', tl: 'fil'
}
/** The language to open Stripe's page in, for the person who made this request. Nothing for English. */
const stripeLocale = (event: H3Event) => {
  const locale = STRIPE_LOCALES[requestUiLanguage(event)]
  return locale ? { locale } : {}
}

/**
 * Stripe's page for starting a plan: a 7-day free trial the first time, or an immediate charge. Returns the page's address.
 * `promoCode` is the one discount code the customer typed on our page. Stripe's own promo code box stays off
 * (`allow_promotion_codes` is not set), so no second discount can be added on Stripe's page.
 */
export async function createPlanCheckout(event: H3Event, ws: Workspace, input: { plan?: PlanId; modules?: ModulePick; cycle: BillingCycle; subscribeNow: boolean; domain?: string; promoCode?: string; timeZone?: string }): Promise<string> {
  // What is bought: a pick of modules. The plans sold before them are closed to new sign-ups (OLD_PLANS_ON_SALE).
  const pick = input.modules ?? null
  if (pick) { const problem = pickProblem(pick); if (problem) refusePick(problem) }
  const plan = pick ? largestSize([pick.scan, pick.content]) : input.plan
  if (!plan || (!pick && !OLD_PLANS_ON_SALE)) throw plansHaveChanged()
  // Modules can be bought once they are released to customers (and, before that, everywhere but on the live website).
  if (pick && !modulesBuyable()) throw plansHaveChanged()
  const fullCents = (pick ? pickChargeAmount(pick, input.cycle) : chargeAmount(plan, input.cycle)) * 100
  const sub = await loadSub(ws.accountId)
  const { access } = accessFor(sub)
  if (access === 'full' || access === 'grace') {
    throw createError({ statusCode: 409, message: 'You already have an active plan. Manage it from Plan & billing.' })
  }
  // One free trial per account. Coming back after a lapse starts a paid plan straight away.
  const { count } = await useAdminSupabase().from('billing_events')
    .select('id', { count: 'exact', head: true }).eq('user_id', ws.accountId).eq('type', 'trial_started')
  const trial = !input.subscribeNow && (count ?? 0) === 0
  // Refused here, with the reason, when the code cannot be used. It counts as used once the checkout is completed.
  const code = input.promoCode ? await findUsableCode(ws.accountId, input.promoCode) : null
  if (pick) firstPaymentCodeOnly(code)
  // The code's id travels with the payment and with the plan, so fulfil.ts knows which code a payment was made with.
  const codeMeta: Record<string, string> = code ? { discount_code_id: code.id } : {}
  // What is bought is written on the subscription too: every invoice made from it carries a copy (see billedOnInvoice).
  const bought: Record<string, string> = pick ? { ...pickMetadata(pick, input.cycle), plan } : { kind: 'plan', plan, cycle: input.cycle }

  const meta = { user_id: ws.accountId, ...bought, domain: input.domain ?? '', trial: trial ? '1' : '0', ...codeMeta }
  // Back from Stripe without paying: return to the scan result when we still know the site, not an empty billing page.
  const cancelPath = input.domain
    ? `/scan?site=${encodeURIComponent(input.domain)}&social=1`
    : '/app/billing?checkout=canceled'
  try {
    const session = await useStripe().checkout.sessions.create({
      mode: 'subscription',
      line_items: pick
        ? await Promise.all(pickParts(pick).map(async part => ({ price: await modulePriceId(part.module, part.size, input.cycle), quantity: 1 })))
        : [{ price: await planPriceId(plan, input.cycle), quantity: 1 }],
      ...(code ? { discounts: [{ coupon: await stripeCouponForAmount(code, fullCents, input.cycle) }] } : {}),
      payment_method_collection: 'always',
      // A subscription that holds modules carries no `plan` of its own: it must never be read as one of the old plans.
      subscription_data: { ...(trial ? { trial_period_days: TRIAL_DAYS } : {}), metadata: { user_id: ws.accountId, ...(pick ? pickMetadata(pick, input.cycle) : bought), ...codeMeta } },
      client_reference_id: ws.accountId,
      metadata: meta,
      ...SAME_PRICE_AS_OUR_PAGE,
      ...(trial ? trialNote(event, input.timeZone) : {}),
      ...await customerFields(event, ws, sub.provider_customer_id),
      ...stripeLocale(event),
      ...urls(event, cancelPath)
    })
    if (!session.url) throw new Error('Stripe returned no checkout address')
    return session.url
  } catch (err) {
    return stripeError(err, phrase('We could not open the secure payment page. Please try again.'))
  }
}

/** Stripe's page for paying a pack of extra credits. The credits are added once the payment succeeds. */
export async function createCreditCheckout(event: H3Event, ws: Workspace, kind: CreditKind, qty: number): Promise<string> {
  const sub = await loadSub(ws.accountId)
  // Extra credits are sold with the plans from before the modules only. A module that is used up is moved up a size.
  if (isModuleAccount(sub)) throw noCreditsWithModules()
  // The price of an extra full scan follows the plan the account is on, read here on the server (see creditPacks).
  const pack = findCreditPack(kind, qty, isPlanId(sub.plan) ? sub.plan : 'starter')
  if (!pack) throw createError({ statusCode: 400, message: 'That pack is not available.' })
  const { access } = accessFor(sub)
  // A trial may not buy credits, and a plan that is behind on payment must fix its card first (same rules as always).
  if (access === 'grace') throw createError({ statusCode: 402, message: 'Your last payment failed. Update your card first, then you can buy extra credits.' })
  if (!canUseCredits(sub.status as PlanStatus, access)) {
    throw createError({
      statusCode: 409,
      message: sub.status === 'trialing' ? 'Extra credits are for paid plans. Subscribe first, then you can buy more.' : 'Extra credits need an active plan. Start a plan first.'
    })
  }
  const held = (await creditBalances(useAdminSupabase(event), ws.accountId))[kind]
  if (held + qty > CREDITS[kind].max) {
    throw walletFullError(kind)
  }

  const meta = { user_id: ws.accountId, kind: 'credits', credit_kind: kind, qty: String(qty) }
  const name = creditName(kind, qty)
  try {
    const session = await useStripe().checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price_data: { currency: 'usd', unit_amount: pack.price * 100, product_data: { name: `${name} (extra credits)` } }, quantity: 1 }],
      // The invoice (a downloadable PDF) is what the customer's receipt and the Plan & billing download come from.
      invoice_creation: { enabled: true, invoice_data: { description: `${name} (extra credits)`, metadata: meta } },
      client_reference_id: ws.accountId,
      metadata: meta,
      ...SAME_PRICE_AS_OUR_PAGE,
      ...(sub.provider_customer_id ? { customer: sub.provider_customer_id } : { customer_creation: 'always' as const, ...await customerFields(event, ws, null) }),
      ...stripeLocale(event),
      ...urls(event)
    })
    if (!session.url) throw new Error('Stripe returned no checkout address')
    return session.url
  } catch (err) {
    return stripeError(err, phrase('We could not open the secure payment page. Please try again.'))
  }
}

/** Stripe's page where the customer updates their card and sees their invoices. */
export async function createPortalSession(event: H3Event, ws: Workspace): Promise<string> {
  const sub = await loadSub(ws.accountId)
  if (!sub.provider_customer_id) throw createError({ statusCode: 409, message: 'There is no card on file yet. Start a plan first.' })
  try {
    const session = await useStripe().billingPortal.sessions.create({ customer: sub.provider_customer_id, return_url: `${siteUrl(event)}/app/billing`, ...stripeLocale(event) })
    return session.url
  } catch (err) {
    return stripeError(err, phrase('We could not open the card page. Please try again.'))
  }
}

async function stripeSubscriptionId(accountId: string): Promise<string> {
  const sub = await loadSub(accountId)
  if (!sub.provider_subscription_id) throw createError({ statusCode: 409, message: 'You do not have a running plan to change.' })
  return sub.provider_subscription_id
}

const needCheckout = () => createError({ statusCode: 400, message: 'Please use the secure payment page to do this.' })

/**
 * A move between monthly and yearly starts a new billing period today, as the Terms and the Plan & billing page say:
 * the whole new price is charged, less the unused days of the period that was running, and the next charge is a full
 * month or year from today. Stripe has to be told: on its own it keeps the old charge day, so a move to yearly was
 * charged for the days up to that day only and renewed a year from the last charge, not from today (found in the
 * rehearsal of 30 December 2026). Never sent in a free trial: there nothing is charged and the trial keeps its end.
 */
const newPeriod = (starts: boolean): Pick<Stripe.SubscriptionUpdateParams, 'billing_cycle_anchor'> =>
  (starts ? { billing_cycle_anchor: { type: 'now' } } : {})

/**
 * What happens to a "first month" code when the plan it is on is changed. Such a code is a different Stripe coupon on
 * each plan and billing cycle (see stripeCouponFor): a percentage on a monthly plan, a fixed amount on a yearly one.
 * Left alone, the coupon of the old plan would discount the new one: a trial started on a monthly plan and switched to
 * yearly would get its percentage off the whole year.
 *   - Still in the free trial (nothing was paid yet): the coupon of the new plan takes its place.
 *   - After the first payment the code has done its work, so it is taken off.
 * Nothing is changed for a plan without a code, or with any other kind of code.
 */
async function firstMonthCodeAfterChange(current: Stripe.Subscription, fullCents: number, cycle: BillingCycle): Promise<Pick<Stripe.SubscriptionUpdateParams, 'discounts'>> {
  if (!current.discounts?.length) return {}
  const code = await loadDiscountCode(current.metadata?.discount_code_id)
  if (!code?.first_month) return {}
  return { discounts: current.status === 'trialing' ? [{ coupon: await stripeCouponForAmount(code, fullCents, cycle) }] : '' }
}

export const stripeBilling: BillingProvider = {
  // Starting a plan and buying credits go through Stripe's own pages (createPlanCheckout / createCreditCheckout).
  startTrial: async () => { throw needCheckout() },
  updateCard: async () => { throw needCheckout() },
  buyCredits: async () => { throw needCheckout() },

  /** Ends the free trial now. Stripe charges the saved card at once; a refused card keeps the trial and says why. */
  async subscribeNow(accountId) {
    const sub = await loadSub(accountId)
    if (sub.status !== 'trialing') throw createError({ statusCode: 409, message: 'Only a free trial can be turned into a paid plan.' })
    const subscriptionId = await stripeSubscriptionId(accountId)
    try {
      await useStripe().subscriptions.update(subscriptionId, { trial_end: 'now', payment_behavior: 'error_if_incomplete' })
    } catch (err) {
      return stripeError(err, phrase('We could not charge your card. Please update your card and try again.'))
    }
    await syncSubscription(subscriptionId)
  },

  async setCancel(accountId, cancel) {
    const subscriptionId = await stripeSubscriptionId(accountId)
    try {
      await useStripe().subscriptions.update(subscriptionId, { cancel_at_period_end: cancel })
    } catch (err) {
      return stripeError(err, phrase('We could not change your plan. Please try again.'))
    }
    await syncSubscription(subscriptionId)
  },

  /**
   * A bigger plan on the same billing cycle starts now and the difference for the rest of the period is charged now:
   * otherwise its larger allowances could be used for a month and dropped again before renewal, paying only the small
   * plan. Switching between monthly and yearly starts a new billing period, so it is charged now, minus the unused
   * days of the current one.
   *
   * A smaller plan on the same cycle waits for the renewal (planChangeWaits): the customer keeps the plan they paid
   * for until the period ends, and nothing is refunded. Stripe gets the smaller plan's price at once, without any
   * charge or credit, so the renewal charges it. Our own row keeps the bigger plan and notes the smaller one as
   * waiting (`pending_plan`, `pending_from`); syncSubscription moves the account to it when the renewal comes.
   * The note is written before Stripe is told, because Stripe's notice of the change can reach the webhook before
   * this function has finished, and must find it.
   *
   * While a smaller plan waits, asking for the plan the account is on drops the change. Any other change that starts
   * at once first puts the price of the plan that was paid for back in Stripe (again without charge), so that what
   * Stripe charges or credits is worked out from the plan the customer really has.
   *
   * During the free trial nothing of this is charged and nothing waits: the trial goes on to the same day, and the
   * new plan is what is charged when it ends. Stripe is told so in as many words (`trial_end` is sent again), because
   * on its own it starts a new billing period, and charges it, when a plan goes from monthly to yearly. The
   * Plan & billing page says the same before the change (switchQuestion in app/pages/app/billing.vue).
   */
  async changePlan(accountId, plan, cycle) {
    const sub = await loadSub(accountId)
    if (isModuleAccount(sub)) throw wrongKindOfPlan()
    const { access } = accessFor(sub)
    if (access !== 'full') {
      throw createError({ statusCode: 409, message: 'Fix your payment or start a plan first. Plans can only be changed while your plan is running.' })
    }
    const waiting = waitingPlan(sub)
    const same = sub.plan === plan && sub.billing_cycle === cycle
    if (same && !waiting) throw createError({ statusCode: 409, message: 'You are already on this plan.' })
    // Asked again for the plan that is already waiting: there is nothing to do.
    if (waiting === plan && sub.billing_cycle === cycle) return 'renewal'
    const waits = planChangeWaits(sub.status, sub.plan, sub.billing_cycle, plan, cycle)
    const subscriptionId = await stripeSubscriptionId(accountId)
    let noted = false
    // The subscription as it is after a move from yearly to monthly, outside a trial (see the end of this function).
    let leftoverOf: Stripe.Subscription | null = null
    try {
      const stripe = useStripe()
      const current = await stripe.subscriptions.retrieve(subscriptionId)
      const item = current.items.data[0]
      if (!item) throw new Error('subscription has no item')
      const trialEnd = current.status === 'trialing' ? current.trial_end : null
      if (waiting && isPlanId(sub.plan) && !waits) {
        await stripe.subscriptions.update(subscriptionId, {
          items: [{ id: item.id, price: await planPriceId(sub.plan, sub.billing_cycle as BillingCycle) }],
          proration_behavior: 'none',
          metadata: { user_id: accountId, plan: sub.plan, cycle: sub.billing_cycle }
        })
        await setWaitingPlan(accountId, null)
      }
      if (!same) {
        if (waits) {
          await setWaitingPlan(accountId, plan, new Date(item.current_period_end * 1000).toISOString())
          noted = true
        }
        const updated = await stripe.subscriptions.update(subscriptionId, {
          items: [{ id: item.id, price: await planPriceId(plan, cycle) }],
          ...await firstMonthCodeAfterChange(current, chargeAmount(plan, cycle) * 100, cycle),
          ...(trialEnd ? { trial_end: trialEnd } : {}),
          ...newPeriod(!trialEnd && sub.billing_cycle !== cycle),
          proration_behavior: trialEnd || (sub.billing_cycle === cycle && !isUpgrade(sub.plan, plan, cycle)) ? 'none' : 'always_invoice',
          payment_behavior: 'error_if_incomplete',
          metadata: { user_id: accountId, plan, cycle }
        })
        if (!trialEnd && sub.billing_cycle === 'yearly' && cycle === 'monthly') leftoverOf = updated
      }
    } catch (err) {
      // Stripe did not take the smaller price: put the note back to what it was, so the account is not left waiting for nothing.
      if (noted) await setWaitingPlan(accountId, waiting, sub.pending_from).catch(e => console.error('[stripe] could not undo the waiting plan', accountId, (e as Error).message))
      return stripeError(err, phrase('We could not change your plan. Please try again.'))
    }
    await syncSubscription(subscriptionId)
    // Yearly to monthly: what is left over of the year goes back to the card (see ./leftover.ts). It never throws.
    // After our row is written: Stripe's own notices of the change arrive meanwhile and must find it done.
    if (leftoverOf) await refundLeftover(accountId, leftoverOf)
    return same ? 'kept' : waits ? 'renewal' : 'now'
  },

  /**
   * Changes the modules an account holds, or their billing cycle. One Stripe subscription bills them all, on one
   * charge day.
   *
   * What is added or moved up a size starts now, and is charged now for the days left until the renewal (Stripe
   * works the amount out: the new price for those days, less what was paid for them already). The renewal day does
   * not move. A refused card leaves everything as it was. Where Stripe leaves out what was paid already (a plan that
   * had been removed and was kept after all: Stripe no longer holds its payment), the unused days of the smaller size
   * are refunded to the card straight after the charge (see refundUncredited in ./leftover.ts).
   *
   * What is removed or set a size smaller waits for the renewal, and nothing is refunded. It works the way a smaller
   * old plan waits (see changePlan): Stripe gets the coming prices at once, without any charge or credit, so the
   * renewal charges them; our own row keeps what was paid for and notes what is coming (`pending_modules`,
   * `pending_from`); syncSubscription moves the account over when the renewal comes. The note is written before
   * Stripe is told, because Stripe's notice can reach the webhook first and must find it.
   *
   * One request can do both (AI Content added, Scan removed). The part that starts now is done and copied to our row
   * first, so the note of what is coming is made from what the account really holds.
   *
   * A move between monthly and yearly starts a new billing period for everything, charged now less the unused days.
   * Nothing waits then either: the new period starts with exactly what was asked for, so a plan removed in the same
   * step ends that day and its unused days come off the new price like the rest (the owner, 30 December 2026).
   * Were it to wait for the renewal, which has just moved a whole period away, a customer who moves to yearly and
   * drops a plan would pay a year of the plan they dropped.
   * During the free trial nothing is charged and nothing waits: the trial goes on to the same day.
   */
  async changeModules(accountId, to, cycle) {
    const sub = await loadSub(accountId)
    if (!isModuleAccount(sub)) throw wrongKindOfPlan()
    const { access } = accessFor(sub)
    if (access !== 'full') {
      throw createError({ statusCode: 409, message: 'Fix your payment or start a plan first. Plans can only be changed while your plan is running.' })
    }
    const problem = pickProblem(to)
    if (problem) refusePick(problem)
    const from = pickOf(entitlementsOf(sub))
    const fromCycle: BillingCycle = sub.billing_cycle === 'yearly' ? 'yearly' : 'monthly'
    const waiting = waitingPick(sub)
    const same = samePick(from, to) && fromCycle === cycle
    if (same && !waiting) throw createError({ statusCode: 409, message: 'You already have these plans.' })
    // Asked again for what is already waiting: there is nothing to do.
    if (waiting && samePick(waiting, to) && fromCycle === cycle) return 'renewal'
    const trial = sub.status === 'trialing'
    // What the account holds from today, and whether something is left for the renewal.
    // In a trial, and with a move between monthly and yearly (a new period for everything), that is all of it.
    const today = trial || fromCycle !== cycle ? to : pickNow(from, to)
    const startsNow = !samePick(today, from) || fromCycle !== cycle
    const later = !samePick(today, to)
    const subscriptionId = await stripeSubscriptionId(accountId)
    const stripe = useStripe()
    // How far the change got, for putting things back when a step fails.
    let noted = false
    let putBack = false
    let started = false
    let current: Stripe.Subscription | null = null
    try {
      current = await stripe.subscriptions.retrieve(subscriptionId)
      const trialEnd = current.status === 'trialing' ? current.trial_end : null
      if (startsNow) {
        // A change was waiting, so Stripe bills the coming prices: put back what was paid for first (no charge), so
        // that what Stripe charges for the change is worked out from what the customer really has.
        if (waiting) {
          current = await stripe.subscriptions.update(subscriptionId, {
            items: await moduleItems(current, from, fromCycle), proration_behavior: 'none', metadata: { user_id: accountId, ...pickMetadata(from, fromCycle) }
          })
          await setWaitingPick(accountId, null)
          putBack = true
        }
        current = await stripe.subscriptions.update(subscriptionId, {
          items: await moduleItems(current, today, cycle),
          ...await firstMonthCodeAfterChange(current, pickChargeAmount(today, cycle) * 100, cycle),
          ...(trialEnd ? { trial_end: trialEnd } : {}),
          ...newPeriod(!trialEnd && fromCycle !== cycle),
          proration_behavior: trialEnd ? 'none' : 'always_invoice',
          payment_behavior: 'error_if_incomplete',
          metadata: { user_id: accountId, ...pickMetadata(today, cycle) }
        })
        started = true
        // Our row must hold what starts today before anything is noted as coming.
        await syncSubscription(subscriptionId)
        // Yearly to monthly: what is left over of the year goes back to the card (see ./leftover.ts). It never throws.
        // After our row is written: Stripe's own notices of the change arrive meanwhile and must find it done, or
        // the change would be written in the billing history twice.
        if (!trialEnd && fromCycle === 'yearly' && cycle === 'monthly') await refundLeftover(accountId, current)
        // Either way round: the unused days of a plan Stripe no longer held a payment for (removed earlier to end at
        // the renewal) were left out of the bill, and go back to the card too. It never throws either.
        if (!trialEnd && fromCycle !== cycle) await refundUncredited(accountId, current)
        // The same within the period, for a plan moved up a size after it had been removed and kept after all:
        // Stripe charged the bigger size for the days left without taking off what was paid for the smaller one.
        // Only the plans that ended at their old size: one that simply goes on has nothing to give back.
        const ended = pickParts(from).filter(p => pickParts(today).some(now => now.module === p.module && now.size !== p.size))
        if (!trialEnd && fromCycle === cycle && ended.length) await refundUncredited(accountId, current, ended)
      }
      if (later) {
        const periodEnd = current.items.data[0]?.current_period_end
        if (!periodEnd) throw new Error('subscription has no item')
        await setWaitingPick(accountId, to, new Date(periodEnd * 1000).toISOString())
        noted = true
        await stripe.subscriptions.update(subscriptionId, {
          items: await moduleItems(current, to, cycle), proration_behavior: 'none', metadata: { user_id: accountId, ...pickMetadata(to, cycle) }
        })
      } else if (waiting && !startsNow) {
        // Asked for what the account holds while a change was waiting: the change is dropped, Stripe bills what is held.
        await stripe.subscriptions.update(subscriptionId, {
          items: await moduleItems(current, from, fromCycle), proration_behavior: 'none', metadata: { user_id: accountId, ...pickMetadata(from, fromCycle) }
        })
        await setWaitingPick(accountId, null)
      }
    } catch (err) {
      const undo = (e: unknown) => console.error('[stripe] could not undo a change of modules', accountId, (e as Error).message)
      // Stripe did not take the coming prices: the note goes back to what it was (the change that was waiting before,
      // which Stripe still bills, or nothing), so the account is not left waiting for something Stripe does not know.
      if (noted) await setWaitingPick(accountId, started || !waiting ? null : waiting, sub.pending_from).catch(undo)
      // The card was refused for what was to start today, after the change that was waiting had been put back: that
      // change waits again, exactly as before. Without this a module the customer had removed would be charged again.
      if (putBack && !started && waiting && current) {
        try {
          await setWaitingPick(accountId, waiting, sub.pending_from)
          await stripe.subscriptions.update(subscriptionId, {
            items: await moduleItems(current, waiting, fromCycle), proration_behavior: 'none', metadata: { user_id: accountId, ...pickMetadata(waiting, fromCycle) }
          })
        } catch (e) {
          await setWaitingPick(accountId, null).catch(undo)
          undo(e)
        }
      }
      // Whatever Stripe holds now is what our row must say (a first step may have gone through before the one that failed).
      await syncSubscription(subscriptionId).catch(e => console.error('[stripe] could not copy the subscription after a failed change', accountId, (e as Error).message))
      return stripeError(err, phrase('We could not change your plan. Please try again.'))
    }
    await syncSubscription(subscriptionId)
    return same ? 'kept' : startsNow ? 'now' : 'renewal'
  },

  // Renewals are charged by Stripe, and arrive through the webhook.
  processRenewals: async () => 0
}
