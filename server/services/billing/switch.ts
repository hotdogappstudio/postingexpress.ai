import type Stripe from 'stripe'
import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import { addMonths } from '../../../shared/utils/discounts'
import { formatUsd } from '../../../shared/utils/displayCurrency'
import { largestSize } from '../../../shared/utils/entitlements'
import { pickChargeAmount, pickColumns, pickMetadata, pickMonthlyPrice, pickName, pickProblem, type ModulePick } from '../../../shared/utils/modules'
import {
  SWITCH_TERMS_VERSION, switchDeadline, switchOfferState, switchQuote,
  type SwitchAgreement, type SwitchFacts, type SwitchOffer, type SwitchPayment, type SwitchQuote, type SwitchResult
} from '../../../shared/utils/planSwitch'
import { SWITCH_IN_DATABASE, SWITCH_NOTICE_COLUMN } from '../../utils/standing'
import { getUiLanguage } from '../account.service'
import { loadDiscountCode, stripeCouponForAmount, termsOf } from '../discounts.service'
import { escapeHtml, jobSiteUrl, sendEmail, sendPlanSwitchedEmail } from '../email.service'
import { handleInvoicePaid, receiptRecipient, refundInvoice, stripeEmailOf, syncSubscription } from './fulfil'
import { modulesBuyable, refusePick, wrongKindOfPlan } from './picks'
import { moduleItems } from './stripe'

/**
 * The switch from one of the plans sold before the modules to the modules. The rules and the amounts are in
 * shared/utils/planSwitch.ts; this reads what they are worked out from, stores the customer's agreement, takes the
 * payment, and gives the unused part of the old payment back.
 *
 * The order is fixed, so that money never goes back before the new payment is in:
 *   1. the agreement is stored (`plan_switches`, status 'started');
 *   2. the same subscription gets the modules and a new billing period that starts now, charged in full. A refused
 *      card changes nothing: the agreement is marked 'failed' and the account stays on its plan;
 *   3. the unused part of each payment of the old period is refunded to the card it came from. A refund that does
 *      not go through leaves the agreement as 'refund_owed' and emails the owner, who refunds it by hand.
 * In a free trial there is no step 3, and step 2 charges nothing: the trial runs on to the same day.
 */

const MINUTE = 60_000
const DAY = 86400_000
/** A started switch that never finished (the server stopped halfway) is closed after this long, so the customer can try again. */
const STALE_AFTER = 10 * MINUTE
/** What is written on such a switch. Only staff read it (the admin's Switch offer page), so it is plain English. */
const STOPPED_HALFWAY = 'Not finished: the server stopped before the payment was taken.'
/** A payment is written in the billing history a moment after the period it pays for has started: never before it. */
const PERIOD_SLACK = 5 * MINUTE

const COLUMNS = `plan, status, billing_cycle, current_period_end, trial_end, grace_until, cancel_at_period_end, provider, provider_customer_id, provider_subscription_id, card_brand, card_last4, sim_card_ok, discount_code_id, discount_ends_at, billing_model${SWITCH_NOTICE_COLUMN}` as const
interface Sub {
  plan: string; status: PlanStatus; billing_cycle: string | null; current_period_end: string | null; trial_end: string | null
  grace_until: string | null; cancel_at_period_end: boolean; provider: string | null; provider_customer_id: string | null
  provider_subscription_id: string | null; card_brand: string | null; card_last4: string | null; sim_card_ok: boolean | null
  discount_code_id: string | null; discount_ends_at: string | null; billing_model: string | null; switch_notice_at?: string | null
}

async function loadSub(accountId: string): Promise<Sub | null> {
  const { data, error } = await useAdminSupabase().from('subscriptions').select(COLUMNS).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load subscription')
  return data as unknown as Sub | null
}

const onStripe = (sub: Sub): sub is Sub & { provider_subscription_id: string } => sub.provider === 'stripe' && !!sub.provider_subscription_id
const cycleOf = (sub: Sub): BillingCycle => (sub.billing_cycle === 'yearly' ? 'yearly' : 'monthly')
const stripeId = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null)

// ---------- What the amounts are worked out from ----------

/** The period that is running: Stripe's own dates for a plan paid through Stripe, our row's for a test account. */
async function runningPeriod(sub: Sub): Promise<{ start: string; end: string }> {
  if (onStripe(sub)) {
    const item = (await useStripe().subscriptions.retrieve(sub.provider_subscription_id)).items.data[0]
    if (item) return { start: new Date(item.current_period_start * 1000).toISOString(), end: new Date(item.current_period_end * 1000).toISOString() }
  }
  const end = sub.current_period_end ?? new Date().toISOString()
  const start = sub.status === 'trialing' ? new Date(new Date(end).getTime() - 7 * DAY).toISOString() : addMonths(end, cycleOf(sub) === 'yearly' ? -12 : -1)
  return { start, end }
}

/** A payment for the plan, with where its refunds are filed in the billing history. */
type PaymentRow = SwitchPayment & { invoiceId: string | null }
/** The key every refund of a payment is filed under: see handleChargeRefunded (Stripe) and adminRefund (test mode). */
const refundPrefix = (p: { id: number; invoiceId: string | null }) => (p.invoiceId ? `refund:${p.invoiceId}:` : `refund:sim:${p.id}:`)

/**
 * The payments made for the plan in the running period, each with what was already given back of it. Extra credits
 * are not part of the plan and stay with the account, so their payments are left out.
 */
async function periodPayments(accountId: string, sub: Sub, periodStart: string): Promise<PaymentRow[]> {
  const db = useAdminSupabase()
  const since = new Date(new Date(periodStart).getTime() - PERIOD_SLACK).toISOString()
  const [paid, back] = await Promise.all([
    db.from('billing_events').select('id, amount_cents, created_at, stripe_invoice_id')
      .eq('user_id', accountId).in('type', ['subscribed', 'renewed']).gt('amount_cents', 0).gte('created_at', since).order('created_at'),
    db.from('billing_events').select('amount_cents, stripe_invoice_id').eq('user_id', accountId).eq('type', 'refunded').like('stripe_invoice_id', 'refund:%')
  ])
  if (paid.error) dbError(paid.error, 'load payments')
  if (back.error) dbError(back.error, 'load refunds')
  const refunds = (back.data ?? []) as { amount_cents: number; stripe_invoice_id: string }[]
  return ((paid.data ?? []) as { id: number; amount_cents: number; created_at: string; stripe_invoice_id: string | null }[])
    // A plan paid through Stripe is refunded through Stripe, so only its Stripe invoices count; a test account has none.
    .filter(p => (onStripe(sub) ? !!p.stripe_invoice_id?.startsWith('in_') : !p.stripe_invoice_id))
    .map((p) => {
      const row = { id: p.id, invoiceId: p.stripe_invoice_id, amountCents: p.amount_cents, paidAt: p.created_at }
      const prefix = refundPrefix(row)
      return { ...row, refundedCents: refunds.filter(r => r.stripe_invoice_id.startsWith(prefix)).reduce((sum, r) => sum + r.amount_cents, 0) }
    })
}

interface Loaded { facts: SwitchFacts; payments: PaymentRow[]; endingCode: string | null }

/** Everything a switch's amounts are worked out from, for an account on one of the old plans. */
async function loadFacts(accountId: string, sub: Sub): Promise<Loaded> {
  const trial = sub.status === 'trialing'
  const period = await runningPeriod(sub)
  const payments = trial ? [] : await periodPayments(accountId, sub, period.start)
  // A code only ever lowers the first payment of the modules. So a "first payment only" code on a trial (nothing
  // was paid yet) stays for that first payment; every other code ends with the old plan.
  const code = await loadDiscountCode(sub.discount_code_id)
  const stays = !!code && trial && code.duration === 'once'
  return {
    facts: {
      plan: isPlanId(sub.plan) ? sub.plan : 'starter', cycle: cycleOf(sub), trial, periodStart: period.start, periodEnd: period.end,
      payments: payments.map(({ id, amountCents, refundedCents, paidAt }) => ({ id, amountCents, refundedCents, paidAt })),
      firstPaymentDiscount: code && stays ? { ...termsOf(code), endsAt: null } : null
    },
    payments,
    endingCode: code && !stays ? code.code : null
  }
}

/** What the switch page shows (GET /api/billing/switch). */
export async function loadSwitchOffer(ws: Workspace): Promise<SwitchOffer> {
  const sub = await loadSub(ws.accountId)
  const state = switchOfferState(sub, modulesBuyable())
  const none: SwitchOffer = { state, ready: SWITCH_IN_DATABASE, deadline: switchDeadline(sub?.switch_notice_at), facts: null, setToEnd: false, paymentFailed: false, endingCode: null }
  if (!sub || state !== 'open') return none
  const { facts, endingCode } = await loadFacts(ws.accountId, sub)
  return { ...none, facts, setToEnd: sub.cancel_at_period_end, paymentFailed: accessFor(sub).access !== 'full', endingCode }
}

// ---------- The switch ----------

const closed = () => createError({ statusCode: 409, message: 'This offer has ended. Please write to support@postingexpress.ai and we will help you.' })
const notYet = () => createError({ statusCode: 409, message: 'The new plans are not open for switching yet. Please try again later.' })

/**
 * Moves the account to the modules the customer picked, on the terms they agreed to. `agreed` names the two amounts
 * the page showed: they are worked out again here, and nothing is charged when they are no longer the same (a day
 * has passed, the plan was changed in another tab), so nobody pays or is refunded an amount they did not agree to.
 */
export async function switchToModules(event: H3Event, ws: Workspace, agreed: SwitchAgreement): Promise<SwitchResult> {
  if (!SWITCH_IN_DATABASE || !modulesBuyable()) throw notYet()
  const problem = pickProblem(agreed.modules)
  if (problem) refusePick(problem)
  if (agreed.termsVersion !== SWITCH_TERMS_VERSION) {
    throw createError({ statusCode: 409, message: 'The terms have changed. Please reload the page and read them again.' })
  }
  const sub = await loadSub(ws.accountId)
  const state = switchOfferState(sub, true)
  if (!sub || state === 'none') throw wrongKindOfPlan()
  if (state === 'ended') throw closed()
  if (accessFor(sub).access !== 'full') {
    throw createError({ statusCode: 402, message: 'Your last payment failed. Update your card first, then you can switch.' })
  }
  const { facts, payments } = await loadFacts(ws.accountId, sub)
  const quote = switchQuote(facts, agreed.modules, agreed.cycle)
  if (quote.chargeCents !== agreed.chargeCents || quote.refundCents !== agreed.refundCents) {
    throw createError({ statusCode: 409, message: 'The amounts have changed. Please check the new amounts and confirm again.' })
  }

  const db = useAdminSupabase(event)
  // A switch that was started and never finished no longer blocks a new one. (When its payment did go through, the
  // account is on the modules by now and never gets this far.)
  await db.from('plan_switches').update({ status: 'failed', error: STOPPED_HALFWAY, finished_at: new Date().toISOString() })
    .eq('user_id', ws.accountId).eq('status', 'started').lt('agreed_at', new Date(Date.now() - STALE_AFTER).toISOString())
  const { data: row, error: startError } = await db.from('plan_switches').insert({
    user_id: ws.accountId, agreed_by: ws.user.id, agreed_email: ws.user.email ?? null, terms_version: agreed.termsVersion,
    from_plan: facts.plan, from_cycle: facts.cycle, to_modules: agreed.modules, to_cycle: agreed.cycle, trial: facts.trial,
    charge_cents: quote.chargeCents, refund_cents: quote.refundCents, refunds: quote.refunds
  }).select('id').single()
  // 23505: another press is taking the payment right now.
  if (startError?.code === '23505') throw createError({ statusCode: 409, message: 'Your switch is already being made. Please wait a moment, then reload the page.' })
  if (startError) dbError(startError, 'store the agreement')
  const switchId = row.id as number
  const finish = async (values: Record<string, unknown>) => {
    const { error } = await db.from('plan_switches').update({ ...values, finished_at: new Date().toISOString() }).eq('id', switchId)
    if (error) console.error('[switch] could not close the record', switchId, error.message)
  }

  let chargedCents: number
  try {
    chargedCents = onStripe(sub)
      ? await chargeOnStripe(ws.accountId, sub, agreed.modules, agreed.cycle, facts, switchId)
      : await chargeInTestMode(ws.accountId, sub, agreed.modules, agreed.cycle, facts, quote)
  } catch (err) {
    await finish({ status: 'failed', error: (err as { message?: string }).message ?? 'unknown error' })
    throw err
  }

  // The new payment is in. Now the unused part of the old one goes back, payment by payment.
  let refundedCents = 0
  const failures: string[] = []
  for (const part of quote.refunds) {
    const payment = payments.find(p => p.id === part.paymentId)!
    try {
      refundedCents += payment.invoiceId
        ? await refundInvoice(payment.invoiceId, part.cents, { metadata: { plan_switch: String(switchId), billing_event: String(payment.id) }, idempotencyKey: `switch-refund:${switchId}:${payment.id}` })
        : await refundInTestMode(ws.accountId, payment, part.cents, facts.plan)
    } catch (err) {
      failures.push(`payment ${payment.id} (${usd(part.cents)}): ${(err as { message?: string }).message ?? 'unknown error'}`)
    }
  }
  const owed = quote.refundCents - refundedCents
  await finish({ status: failures.length ? 'refund_owed' : 'done', charged_cents: chargedCents, refunded_cents: refundedCents, error: failures.join('; ') || null })
  if (failures.length) await alertRefundOwed(ws.accountId, switchId, owed, failures)

  const name = pickName(agreed.modules)
  await logActivity(event, ws, 'plan.switch', `Switched from ${PLANS[facts.plan].name} (${facts.cycle}) to ${name} (${agreed.cycle}). Agreed to the terms of ${agreed.termsVersion}: ${usd(quote.chargeCents)} charged today, ${usd(quote.refundCents)} refunded`)
  const result: SwitchResult = { trial: facts.trial, chargedCents, refundCents: quote.refundCents, nextPaymentCents: quote.nextPaymentCents, nextPaymentAt: quote.nextPaymentAt }
  // The confirmation never undoes a switch that is made: when it cannot be sent, the customer still has the page.
  await emailSwitched(ws.accountId, sub, facts.plan, name, agreed.cycle, result)
    .catch(err => console.error('[switch] confirmation email failed', ws.accountId, (err as Error).message))
  return result
}

const usd = (cents: number) => formatUsd(cents / 100, 'en', { cents: true })

/**
 * Step 2 with real payments. The account's one Stripe subscription gets the module prices in place of the plan's.
 * - Paying: a new billing period starts now and is charged in full (`billing_cycle_anchor` of type 'now'), with nothing
 *   taken off for the old period (`proration_behavior: 'none'`): the unused part of the old payment is refunded to
 *   the card instead, which the customer can see. `error_if_incomplete` makes Stripe refuse the whole change when
 *   the card is refused, so nothing is half done.
 * - In a trial: the trial keeps its end and nothing is charged.
 * A plan that was set to end keeps running: the customer has just chosen what to pay for next.
 * Returns what was taken from the card, in cents.
 */
async function chargeOnStripe(accountId: string, sub: Sub & { provider_subscription_id: string }, pick: ModulePick, cycle: BillingCycle, facts: SwitchFacts, switchId: number): Promise<number> {
  const stripe = useStripe()
  const subscriptionId = sub.provider_subscription_id
  let updated: Stripe.Subscription
  try {
    const current = await stripe.subscriptions.retrieve(subscriptionId)
    const trialEnd = current.status === 'trialing' ? current.trial_end : null
    if (facts.trial !== !!trialEnd) throw createError({ statusCode: 409, message: 'The amounts have changed. Please check the new amounts and confirm again.' })
    // The code that stays for the first payment is a different Stripe coupon on every price (see stripeCouponFor).
    const code = facts.firstPaymentDiscount ? await loadDiscountCode(sub.discount_code_id) : null
    const discounts = code ? [{ coupon: await stripeCouponForAmount(code, pickChargeAmount(pick, cycle) * 100, cycle) }] : ''
    const change: Stripe.SubscriptionUpdateParams = {
      items: await moduleItems(current, pick, cycle),
      proration_behavior: 'none',
      payment_behavior: 'error_if_incomplete',
      cancel_at_period_end: false,
      metadata: { user_id: accountId, ...pickMetadata(pick, cycle), plan_switch: String(switchId) }
    }
    if (current.discounts?.length || code) change.discounts = discounts
    if (trialEnd) change.trial_end = trialEnd
    else change.billing_cycle_anchor = { type: 'now' }
    updated = await stripe.subscriptions.update(subscriptionId, change, { idempotencyKey: `plan-switch:${switchId}` })
  } catch (err) {
    if ((err as { statusCode?: number; type?: string }).statusCode && !(err as { type?: string }).type) throw err // One of our own refusals.
    return stripeError(err, phrase('We could not charge your card, so nothing was changed. Please update your card and try again.'))
  }
  // From here on the account is on the modules and has paid: whatever goes wrong below must not be answered as a
  // failed switch. Stripe's own notices (the webhook) write down anything that could not be written now.
  await syncSubscription(subscriptionId).catch(err => console.error('[switch] could not copy the subscription', accountId, (err as Error).message))
  if (facts.trial) return 0
  const invoiceId = stripeId(updated.latest_invoice)
  if (!invoiceId) return pickChargeAmount(pick, cycle) * 100
  // The payment goes in the billing history and its receipt goes out now, without waiting for Stripe's notice.
  await handleInvoicePaid('switch', { id: invoiceId } as Stripe.Invoice).catch(err => console.error('[switch] could not record the payment yet', accountId, (err as Error).message))
  return stripe.invoices.retrieve(invoiceId).then(invoice => invoice.amount_paid).catch(() => pickChargeAmount(pick, cycle) * 100)
}

/** Step 2 for a test account (no real money): the same change on our own row, and the same lines in the billing history. */
async function chargeInTestMode(accountId: string, sub: Sub, pick: ModulePick, cycle: BillingCycle, facts: SwitchFacts, quote: SwitchQuote): Promise<number> {
  if (!facts.trial && sub.sim_card_ok === false) throw createError({ statusCode: 402, message: 'Your card was declined. Please check the details or use another card.' })
  const db = useAdminSupabase()
  const plan = largestSize([pick.scan, pick.content])
  const { data, error } = await db.from('subscriptions').update({
    ...pickColumns(pick), billing_cycle: cycle, monthly_price_cents: pickMonthlyPrice(pick, cycle) * 100,
    pending_plan: null, pending_modules: null, pending_from: null, cancel_at_period_end: false,
    ...(facts.trial ? {} : { status: 'active', current_period_end: quote.nextPaymentAt }),
    ...(facts.firstPaymentDiscount ? {} : { discount_code_id: null, discount_ends_at: null }),
    updated_at: new Date().toISOString()
    // Only while the account is still on its old plan: a second press finds nothing to change.
  }).eq('user_id', accountId).eq('billing_model', 'plan').select('user_id')
  if (error) dbError(error, 'switch to the modules')
  if (!data.length) throw wrongKindOfPlan()
  const history = (type: BillingEvent['type'], amount: number) => ({
    user_id: accountId, type, plan, amount_cents: amount, card_last4: sub.card_last4, billing_cycle: cycle
  })
  const { error: logError } = await db.from('billing_events').insert([
    { ...history('plan_changed', 0), detail: `Switched to ${pickName(pick)}`, from_plan: facts.plan, from_cycle: facts.cycle },
    ...(facts.trial ? [] : [{ ...history('renewed', quote.chargeCents), detail: pickName(pick) }])
  ])
  if (logError) console.error('[switch] billing history', accountId, logError.message)
  return quote.chargeCents
}

/** Step 3 for a test account: no money moved, so only the billing history is written (the way adminRefund does it). */
async function refundInTestMode(accountId: string, payment: PaymentRow, cents: number, plan: PlanId): Promise<number> {
  const { error } = await useAdminSupabase().from('billing_events').insert({
    user_id: accountId, type: 'refunded', plan: null, amount_cents: cents,
    detail: `Unused part of ${PLANS[plan].name}, refunded at the switch to the new plans`,
    stripe_invoice_id: `${refundPrefix(payment)}${payment.refundedCents + cents}`
  })
  if (error) throw new Error(error.message)
  return cents
}

/** A refund that is owed and did not go through: the owner is told at once, with what to refund and where. */
async function alertRefundOwed(accountId: string, switchId: number, owedCents: number, failures: string[]): Promise<void> {
  const text = [
    `A customer switched to the new plans and paid, but the refund of the unused part of their old plan did not go through. ${usd(owedCents)} is owed to them.`,
    `Account: ${accountId}. Switch number ${switchId}.`,
    ...failures,
    'Please refund it by hand: open the customer in the admin area, find the payment in their billing history and press Refund with that amount.'
  ].join('\n')
  console.error('[switch] refund owed', accountId, switchId, failures.join('; '))
  const { billingNotifyEmail } = useRuntimeConfig()
  if (!billingNotifyEmail) return
  await sendEmail(undefined, { to: billingNotifyEmail, subject: `Refund owed after a switch to the new plans: ${usd(owedCents)}`, text, html: text.split('\n').map(l => `<p>${escapeHtml(l)}</p>`).join('') })
    .catch(err => console.error('[switch] refund owed email', (err as Error).message))
}

/** "You have switched": both amounts and the next payment, in the language of the account's owner. */
async function emailSwitched(accountId: string, sub: Sub, from: PlanId, modules: string, cycle: BillingCycle, r: SwitchResult): Promise<void> {
  const [{ to, name }, language] = await Promise.all([
    receiptRecipient(accountId, await stripeEmailOf(sub)),
    getUiLanguage(undefined, accountId).catch(() => null)
  ])
  const tag = uiLanguageTag(language)
  const money = (cents: number) => formatUsd(cents / 100, tag, { cents: true })
  const base = jobSiteUrl()
  await sendPlanSwitchedEmail(undefined, {
    to, name, fromPlan: PLANS[from].name, modules, cycle, trial: r.trial,
    paid: money(r.chargedCents), refund: r.refundCents > 0 ? money(r.refundCents) : null,
    nextAmount: money(r.nextPaymentCents), nextDate: new Date(r.nextPaymentAt).toLocaleDateString(tag, { day: 'numeric', month: 'short', year: 'numeric' }),
    billingUrl: base ? `${base}/app/billing` : null
  }, language)
}
