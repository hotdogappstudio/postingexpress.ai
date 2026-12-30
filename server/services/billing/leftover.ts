import type Stripe from 'stripe'
import { formatUsd } from '../../../shared/utils/displayCurrency'
import type { ModuleId } from '../../../shared/utils/entitlements'
import { billedLine } from '../../../shared/utils/modules'
import type { PlanId } from '../../../shared/utils/plans'
import { escapeHtml, sendEmail } from '../email.service'
import { refundInvoice } from './fulfil'

/**
 * What is left over of a yearly payment when the plan moves to monthly.
 *
 * Stripe takes the unused days of the year off the first month. A year is worth far more than a month, so the bill
 * for the move comes to less than nothing, and Stripe keeps the difference as a credit on the customer: it would pay
 * the coming months by itself, and would sit there unseen when the customer cancels (found in the Stripe rehearsal of
 * 30 December 2026). Decided by the owner that day: the difference goes back to the card straight away.
 *
 * - The amount is Stripe's own: what the bill for the move came to, and never more than the credit the customer
 *   holds. A credit that was there before the move is left alone.
 * - It is refunded against the card payments of this plan, the newest first, each for no more than is left of it.
 *   Every refund is written in the billing history by `refundInvoice`, like any other.
 * - The order is: refund to the card, then take the same amount off the credit. A refund that Stripe refuses leaves
 *   the credit where it is, so the customer loses nothing; the owner is emailed and refunds it by hand.
 * - It never stops the change of plan, which is already made: whatever goes wrong here is logged and emailed.
 *
 * Returns what went back to the card, in cents.
 */
export async function refundLeftover(accountId: string, sub: Stripe.Subscription): Promise<number> {
  const stripe = useStripe()
  const failures: string[] = []
  let back = 0
  let left = 0
  try {
    const invoiceId = stripeId(sub.latest_invoice)
    const customerId = stripeId(sub.customer)
    if (!invoiceId || !customerId) return 0
    const [invoice, customer] = await Promise.all([stripe.invoices.retrieve(invoiceId), stripe.customers.retrieve(customerId)])
    if (customer.deleted) return 0
    // A credit is a balance below zero.
    left = Math.min(-invoice.total, -customer.balance)
    if (!(left > 0)) return 0

    const { data: paid } = await stripe.invoices.list({ subscription: sub.id, status: 'paid', limit: 24 })
    for (const payment of paid) {
      if (left <= 0) break
      if (!payment.id || payment.id === invoiceId || payment.amount_paid <= 0) continue
      const part = Math.min(left, await refundableCents(payment.id))
      if (part <= 0) continue
      let refunded: number
      try {
        refunded = await refundInvoice(payment.id, part, {
          metadata: { user_id: accountId, cycle_change: invoiceId }, idempotencyKey: `leftover:${invoiceId}:${payment.id}`
        })
      } catch (err) {
        failures.push(`${usd(part)} of invoice ${payment.number ?? payment.id} could not be refunded: ${(err as { message?: string }).message ?? 'unknown error'}`)
        continue
      }
      back += refunded
      left -= refunded
      // The money is back on the card: it comes off the credit Stripe holds, or the customer would have it twice.
      try {
        await stripe.customers.createBalanceTransaction(customerId, {
          amount: refunded, currency: invoice.currency, description: `Refunded to the card (${payment.number ?? payment.id})`,
          metadata: { user_id: accountId, cycle_change: invoiceId }
        }, { idempotencyKey: `leftover-credit:${invoiceId}:${payment.id}` })
      } catch (err) {
        failures.push(`${usd(refunded)} went back to the card, but could not be taken off the customer's credit in Stripe, so they hold it twice. Take it off by hand (Stripe: the customer, "Adjust balance"): ${(err as { message?: string }).message ?? 'unknown error'}`)
      }
    }
    if (left > 0) failures.push(`${usd(left)} is still a credit on the customer in Stripe: the card payments of this plan have less than that left to refund.`)
  } catch (err) {
    failures.push(`The refund stopped halfway: ${(err as { message?: string }).message ?? 'unknown error'}`)
  }
  if (failures.length) await alertLeftover(accountId, sub.id, failures)
  return back
}

/**
 * The unused days a change of plans did not count.
 *
 * When a plan's period ends early (a move between monthly and yearly ends every plan's period; a plan moved up a
 * size ends at its old size), Stripe takes the unused days off what it charges. It only does that for a payment it
 * still holds a plan for. A plan the customer removed to end at the renewal is off Stripe's subscription from that
 * day (so that the renewal charges the rest), and putting it back, for a change or because the customer kept it
 * after all, does not bring its payment back: Stripe treats the plan as never paid for, and leaves its unused days
 * out (found in the rehearsal of 30 December 2026: AI Content removed, then the move to yearly, and US$12.19 of
 * unused days were not counted).
 *
 * So, after the change, every payment line of the running period for which no bill has given the unused days back
 * is worked out here the way Stripe does it (what was paid, for the share of its days that were left) and refunded
 * to the card: first against the payment of the change itself, then against the earlier ones.
 *
 * - `only` is left out for a move between monthly and yearly: every plan's period ended. For a change within the
 *   period it names the plans that ended at their old size, and only their payment lines count: a plan that simply
 *   goes on has nothing to give back.
 * - Which lines were given back is Stripe's own record (each line of unused days names the payment line it is for).
 * - A line is settled once: what was refunded here is noted on the subscription (`unused_days_settled`), because
 *   Stripe's record still shows it as not given back.
 * - Like `refundLeftover` it never stops the change of plan: whatever goes wrong is logged and emailed.
 *
 * Returns what went back to the card, in cents.
 */
export async function refundUncredited(accountId: string, sub: Stripe.Subscription, only?: { module: ModuleId; size: PlanId }[]): Promise<number> {
  const stripe = useStripe()
  const failures: string[] = []
  let back = 0
  let left = 0
  try {
    const moveId = stripeId(sub.latest_invoice)
    if (!moveId) return 0
    const linesOf = async (invoiceId: string) => (await stripe.invoices.listLineItems(invoiceId, { limit: 100 })).data
    const moveLines = await linesOf(moveId)
    // Within the period: Stripe gave the unused days back for each plan that ended, as it does when it holds the payment.
    if (only && moveLines.filter(l => l.amount < 0 && isProration(l)).length >= only.length) return 0
    // The moment of the change, by Stripe's clock: where the lines of the new prices begin.
    const starts = moveLines.filter(l => l.amount > 0).map(l => l.period.start)
    if (!starts.length) return 0
    const moved = Math.min(...starts)

    // Every bill of this plan that can hold a line of the running period (a period is a year at most), newest first.
    const { data: bills } = await stripe.invoices.list({ subscription: sub.id, limit: 36 })
    const credited = new Set<string>()
    const paidFor: Stripe.InvoiceLineItem[] = []
    // When the running period began: the newest line of a whole period before the change.
    let began = 0
    for (const bill of bills) {
      if (!bill.id || bill.created < moved - 372 * 86_400) continue
      const lines = bill.id === moveId ? moveLines : await linesOf(bill.id)
      for (const line of lines) {
        for (const lineId of creditedBy(line)) credited.add(lineId)
        if (bill.id === moveId || bill.status !== 'paid' || !(line.amount > 0) || !(line.period.start <= moved && moved < line.period.end)) continue
        paidFor.push(line)
        if (!isProration(line)) began = Math.max(began, line.period.start)
      }
    }
    if (!began) return 0
    const settled = (sub.metadata?.[SETTLED] ?? '').split(',').filter(Boolean)
    const owed: string[] = []
    for (const line of paidFor) {
      // A line from before that period was settled by the move that ended its own period, and a line settled here
      // before is not given back twice.
      if (credited.has(line.id) || line.period.start < began || settled.includes(line.id)) continue
      if (only && !(await isFor(line, only))) continue
      const paid = line.amount - (line.discount_amounts ?? []).reduce((sum, d) => sum + d.amount, 0)
      const share = Math.max(0, Math.round(paid * (line.period.end - moved) / (line.period.end - line.period.start)))
      if (share > 0) { left += share; owed.push(line.id) }
    }
    if (!(left > 0)) return 0

    const payments = [...bills.filter(b => b.id === moveId), ...bills.filter(b => b.id !== moveId)]
    for (const payment of payments) {
      if (left <= 0) break
      if (!payment.id || payment.status !== 'paid' || payment.amount_paid <= 0) continue
      const part = Math.min(left, await refundableCents(payment.id))
      if (part <= 0) continue
      try {
        const refunded = await refundInvoice(payment.id, part, {
          metadata: { user_id: accountId, plan_change: moveId, unused_days: '1' }, idempotencyKey: `uncredited:${moveId}:${payment.id}`
        })
        back += refunded
        left -= refunded
      } catch (err) {
        failures.push(`${usd(part)} of invoice ${payment.number ?? payment.id} could not be refunded: ${(err as { message?: string }).message ?? 'unknown error'}`)
      }
    }
    if (left > 0) failures.push(`${usd(left)} of unused days is still owed to the customer: it could not all be refunded to the card.`)
    // Settled, also when part of it is now owed by hand (the email above says how much): the next change must not
    // work the same line out again. Lines of periods that are over drop off the note.
    const running = new Set(paidFor.map(l => l.id))
    try {
      await stripe.subscriptions.update(sub.id, { metadata: { [SETTLED]: [...settled.filter(lineId => running.has(lineId)), ...owed].slice(-15).join(',') } })
    } catch (err) {
      failures.push(`What was refunded could not be noted on the subscription in Stripe, so a later change of plans in this period may refund the same days again: ${(err as { message?: string }).message ?? 'unknown error'}`)
    }
  } catch (err) {
    failures.push(`The refund stopped halfway: ${(err as { message?: string }).message ?? 'unknown error'}`)
  }
  if (failures.length) {
    await alertLeftover(accountId, sub.id, failures, 'A customer changed their plans. The unused days of a plan that Stripe no longer held a payment for should have gone back to their card, and not all of it did.')
  }
  return back
}

/** Where the payment lines settled by `refundUncredited` are noted on the Stripe subscription. */
const SETTLED = 'unused_days_settled'

/** True when a payment line is for one of these plans at that size. */
async function isFor(line: Stripe.InvoiceLineItem, parts: { module: ModuleId; size: PlanId }[]): Promise<boolean> {
  const priceId = stripeId(line.pricing?.price_details?.price)
  if (!priceId) return false
  const billed = billedLine(await useStripe().prices.retrieve(priceId))
  return billed?.kind === 'module' && parts.some(p => p.module === billed.module && p.size === billed.size)
}

type LineParent = { proration?: boolean; proration_details?: { credited_items?: { invoice_line_items?: string[] } | null } | null } | null | undefined
/** What Stripe says about a bill line that belongs to a subscription: whether it is for part of a period, and which payment lines it gives back. */
const lineParent = (line: Stripe.InvoiceLineItem): LineParent => line.parent?.subscription_item_details ?? line.parent?.invoice_item_details
const isProration = (line: Stripe.InvoiceLineItem) => lineParent(line)?.proration === true
const creditedBy = (line: Stripe.InvoiceLineItem) => lineParent(line)?.proration_details?.credited_items?.invoice_line_items ?? []

const stripeId = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null)
const usd = (cents: number) => formatUsd(cents / 100, 'en', { cents: true })

/** What can still go back to the card of one paid invoice, in cents. Nothing when it was not paid by card. */
async function refundableCents(invoiceId: string): Promise<number> {
  const stripe = useStripe()
  const { data } = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 1 })
  const intent = stripeId(data[0]?.payment.payment_intent)
  if (!intent) return 0
  const charge = (await stripe.paymentIntents.retrieve(intent, { expand: ['latest_charge'] })).latest_charge
  return charge && typeof charge !== 'string' ? Math.max(0, charge.amount - charge.amount_refunded) : 0
}

/** Something of the refund did not go through: the owner is told at once, with what is owed and where. Only staff read it. */
async function alertLeftover(
  accountId: string, subscriptionId: string, failures: string[],
  what = 'A customer moved from yearly to monthly. The unused part of their yearly payment should have gone back to their card, and not all of it did.'
): Promise<void> {
  console.error('[stripe] refund after a move between monthly and yearly', accountId, subscriptionId, failures.join('; '))
  const { billingNotifyEmail } = useRuntimeConfig()
  if (!billingNotifyEmail) return
  const text = [
    what,
    `Account: ${accountId}. Stripe subscription: ${subscriptionId}.`,
    ...failures,
    'Please put it right by hand: open the customer in the admin area, find the payment in their billing history and press Refund, and check the customer\'s credit balance in Stripe.'
  ].join('\n')
  await sendEmail(undefined, { to: billingNotifyEmail, subject: 'Refund after a move between monthly and yearly did not go through', text, html: text.split('\n').map(l => `<p>${escapeHtml(l)}</p>`).join('') })
    .catch(err => console.error('[stripe] leftover email', (err as Error).message))
}
