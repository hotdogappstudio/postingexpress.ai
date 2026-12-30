import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import type { Workspace } from '../../utils/workspace'
import type { BillingProvider } from '../billing'
import { simulatedBilling } from '../billing/simulated'
import { stripeBilling } from '../billing/stripe'
import { refundInvoice, syncSubscription } from '../billing/fulfil'
import { reverseCredits } from '../credits.service'
import { deleteArticle, startWriting } from '../articles.service'

/**
 * Everything staff can change on a customer's account. Each action checks the account's real state first, goes through
 * the same billing code the customer's own buttons use, and is written to the admin activity log with who did it.
 */

const note = z.string().trim().max(500).default('')
const reason = z.string().trim().min(3, { error: 'Please write a short reason, so the team knows why.' }).max(500)

export const adminPlanSchema = z.object({ plan: z.enum(['starter', 'growth', 'agency']), cycle: z.enum(['monthly', 'yearly']), note })
export const adminTrialSchema = z.object({ days: z.number().int().min(1, { error: 'Add at least 1 day.' }).max(30, { error: 'A trial can be extended by 30 days at most at a time.' }), note })
export const adminCancelSchema = z.object({ mode: z.enum(['period_end', 'now', 'resume']), note })
export const adminCreditsSchema = z.object({
  kind: z.enum(CREDIT_KINDS),
  delta: z.number().int().min(-STAFF_CREDIT_CAP).max(STAFF_CREDIT_CAP).refine(n => n !== 0, { error: 'Enter how many credits to add or take back.' }),
  note: reason
})
export const adminSuspendSchema = z.object({ suspended: z.boolean(), reason: note })
  .refine(v => !v.suspended || v.reason.length >= 3, { error: 'Please write a short reason, so the team knows why.' })
export const adminRefundSchema = z.object({
  paymentId: z.number().int().positive(),
  /** In cents. Left out, the whole remaining amount is refunded. */
  amountCents: z.number().int().positive().optional(),
  /** Also end the plan right now, once the money has gone back. Only for a plan payment on a running plan. */
  cancelPlan: z.boolean().default(false),
  note: reason
})

/** Social Publish has no size of its own and is never moved alone: see MOVE_DOWN_MODULES in shared/utils/moduleStats.ts. */
export const adminModuleDownSchema = z.object({ module: z.enum(['scan', 'content']), size: z.enum(['starter', 'growth', 'agency']), note })

const DAY = 86400_000
// With what the account holds when it is sold in modules, and the change that waits for its renewal.
const SUB_COLUMNS = `plan, status, billing_cycle, current_period_end, trial_end, grace_until, cancel_at_period_end, provider, provider_subscription_id, card_last4, pending_from${MODULE_BILLING_COLUMNS}` as const

async function loadSub(event: H3Event, accountId: string) {
  const { data, error } = await useAdminSupabase(event).from('subscriptions').select(SUB_COLUMNS).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load subscription')
  if (!data) throw createError({ statusCode: 404, message: 'Customer not found.' })
  return data as unknown as ModuleAccountRow & {
    plan: string; status: PlanStatus; billing_cycle: BillingCycle; current_period_end: string | null; trial_end: string | null
    grace_until: string | null; cancel_at_period_end: boolean; provider: string; provider_subscription_id: string | null; card_last4: string | null
  }
}
type Sub = Awaited<ReturnType<typeof loadSub>>

/** A plan started through Stripe is changed in Stripe. Anything else (test mode, seeded accounts) only lives in our table. */
const onStripe = (sub: Sub): sub is Sub & { provider_subscription_id: string } => sub.provider === 'stripe' && !!sub.provider_subscription_id
const providerFor = (sub: Sub): BillingProvider => (onStripe(sub) ? stripeBilling : simulatedBilling)
/** A plan that is in use and will charge the card again: on trial, paid, or behind on a payment. */
const isRunning = (sub: Sub) => sub.status === 'trialing' || sub.status === 'active' || sub.status === 'past_due'

/** Stripe's own words are fine for staff to read (unlike for customers), and say exactly what went wrong. */
function staffStripeError(err: unknown, doing: string): never {
  const e = err as { type?: string; message?: string; statusCode?: number }
  if (e.statusCode && !e.type) throw err // Already one of our own errors.
  console.error('[admin] stripe', doing, e.type, e.message)
  throw createError({ statusCode: 502, message: `Stripe could not ${doing}: ${e.message ?? 'unknown error'}` })
}

async function logBilling(event: H3Event, row: {
  user_id: string; type: BillingEvent['type']; plan: string | null; amount_cents?: number; detail?: string | null; stripe_invoice_id?: string | null
  /** For the subscription analysis: the cycle the plan was on, and the pack a refund was for. */
  billing_cycle?: BillingCycle | null; credit_kind?: CreditKind | null; credit_qty?: number | null
}) {
  const { error } = await useAdminSupabase(event).from('billing_events').insert({ amount_cents: 0, ...row })
  if (error) dbError(error, 'log billing event')
}

// ---------- Plan ----------

/**
 * Same rules as the customer's own Plan & billing page: only a running plan can be moved, a smaller plan on the same
 * cycle waits for the renewal, and asking for the plan the account is on drops a change that was waiting (see
 * planChangeWaits in shared/utils/plans.ts). Returns what was done.
 */
export async function adminChangePlan(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminPlanSchema>): Promise<PlanChange> {
  const sub = await loadSub(event, accountId)
  // The billing code refuses this too, in words written for the customer. Staff get told what to do instead.
  if (modulesHeld(sub)) {
    throw createError({ statusCode: 409, message: 'This account is sold in modules, so it has no single plan to change. The customer adds, removes and moves up modules on their Plan & billing page; staff can move a module down with "Move a module down".' })
  }
  const change = await providerFor(sub).changePlan(accountId, input.plan, input.cycle)
  const action = change === 'renewal' ? 'plan.change_later' : change === 'kept' ? 'plan.keep' : 'plan.change'
  await logAdmin(event, staff, action, accountId, { from: `${sub.plan} ${sub.billing_cycle}`, to: `${input.plan} ${input.cycle}`, note: input.note })
  return change
}

/**
 * "Move a module down": sets one module of an account sold in modules a size smaller from the account's next
 * renewal. Never at once and nothing is refunded: the account keeps the size it paid for until then. (Moving up,
 * adding and removing a module is the customer's own to do, on their Plan & billing page.)
 *
 * Refused, with the names, while more websites or people are on the module than the smaller size allows: the
 * customer has to take them off first, so nothing is switched off for them by surprise at the renewal. The rules
 * are in shared/utils/moduleStats.ts (moveDownTarget, moveDownBlockers); the change itself goes through the same
 * billing code as the customer's own change (changeModules). Returns what the account holds from the renewal, and the day.
 */
export async function adminMoveModuleDown(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminModuleDownSchema>): Promise<{ modules: string; from: string | null }> {
  const sub = await loadSub(event, accountId)
  const answer = moveDownTarget(sub, input.module, input.size)
  if (!answer.ok) throw createError({ statusCode: 409, message: answer.message })
  const held = modulesHeld(sub)!

  const db = useAdminSupabase(event)
  const [sites, members] = await Promise.all([
    db.from('sites').select('id, domain, created_at, scan_covered, content_covered').eq('user_id', accountId),
    db.from('account_members').select('id, email, role, status, created_at, use_scan, use_content, use_social').eq('account_id', accountId)
  ])
  if (sites.error) dbError(sites.error, 'load websites')
  if (members.error) dbError(members.error, 'load team')
  const blockers = moveDownBlockers(held, answer.target, input.module, (sites.data ?? []) as ModuleSite[], (members.data ?? []) as ModuleMember[])
  if (blockers.length) throw createError({ statusCode: 409, message: `${MODULES[input.module].name} cannot be moved down to ${PLANS[input.size].name} yet. ${blockers.join(' ')}` })

  const change = await providerFor(sub).changeModules(accountId, answer.target, sub.billing_cycle === 'yearly' ? 'yearly' : 'monthly')
  // moveDownTarget only lets through a change in which nothing starts today, so anything else means the billing
  // code and these rules no longer agree. It is written down either way, so the log never misses what was done.
  await logAdmin(event, staff, 'modules.down_later', accountId, {
    module: MODULES[input.module].name, from: PLANS[held[input.module]!].name, to: PLANS[input.size].name,
    holds: pickName(held), then: pickName(answer.target), starts: sub.current_period_end,
    ...(change === 'renewal' ? {} : { outcome: change }), note: input.note
  })
  if (change !== 'renewal') console.error('[admin] move a module down did not wait for the renewal', accountId, change)
  return { modules: pickName(answer.target), from: sub.current_period_end }
}

export async function adminExtendTrial(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminTrialSchema>): Promise<string> {
  const sub = await loadSub(event, accountId)
  if (sub.status !== 'trialing') throw createError({ statusCode: 409, message: 'Only a running free trial can be extended.' })
  const current = new Date(sub.trial_end ?? sub.current_period_end ?? Date.now()).getTime()
  const until = new Date(Math.max(current, Date.now()) + input.days * DAY)

  if (onStripe(sub)) {
    try {
      await useStripe().subscriptions.update(sub.provider_subscription_id, { trial_end: Math.floor(until.getTime() / 1000), proration_behavior: 'none' })
    } catch (err) {
      staffStripeError(err, 'extend the trial')
    }
    await syncSubscription(sub.provider_subscription_id)
  } else {
    const { error } = await useAdminSupabase(event).from('subscriptions')
      .update({ trial_end: until.toISOString(), current_period_end: until.toISOString(), updated_at: new Date().toISOString() }).eq('user_id', accountId)
    if (error) dbError(error, 'extend trial')
  }
  await logAdmin(event, staff, 'trial.extend', accountId, { days: input.days, until: until.toISOString(), note: input.note })
  return until.toISOString()
}

export async function adminCancel(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminCancelSchema>): Promise<void> {
  const sub = await loadSub(event, accountId)
  if (!isRunning(sub)) throw createError({ statusCode: 409, message: 'This account has no running plan.' })

  if (input.mode === 'now') {
    if (onStripe(sub)) {
      try {
        await useStripe().subscriptions.cancel(sub.provider_subscription_id)
      } catch (err) {
        staffStripeError(err, 'cancel the plan')
      }
      await syncSubscription(sub.provider_subscription_id) // Also writes "Plan canceled" to the billing history.
    } else {
      const { error } = await useAdminSupabase(event).from('subscriptions')
        // A plan that has ended has no renewal: a smaller plan, or a change of modules, that waited for it is dropped.
        .update({ status: 'canceled', cancel_at_period_end: false, grace_until: null, pending_plan: null, ...moduleValues({ pending_modules: null }), pending_from: null, updated_at: new Date().toISOString() }).eq('user_id', accountId)
      if (error) dbError(error, 'cancel plan')
      await logBilling(event, { user_id: accountId, type: 'canceled', plan: sub.plan, billing_cycle: sub.billing_cycle })
    }
  } else {
    const cancel = input.mode === 'period_end'
    if (sub.cancel_at_period_end === cancel) {
      throw createError({ statusCode: 409, message: cancel ? 'This plan is already set to end at the period end.' : 'This plan is not set to cancel.' })
    }
    await providerFor(sub).setCancel(accountId, cancel)
  }
  await logAdmin(event, staff, input.mode === 'now' ? 'plan.cancel_now' : input.mode === 'period_end' ? 'plan.cancel' : 'plan.resume', accountId, { plan: sub.plan, note: input.note })
}

// ---------- Credits ----------

/** Adds or takes back extra credits without a payment. Returns the new balance. */
export async function adminAdjustCredits(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminCreditsSchema>): Promise<number> {
  await loadSub(event, accountId)
  const { data, error } = await useAdminSupabase(event).rpc('admin_adjust_credits', {
    p_user: accountId, p_kind: input.kind, p_delta: input.delta, p_max: STAFF_CREDIT_CAP, p_ref: `staff:${staff.id}:${Date.now()}`
  })
  if (error) dbError(error, 'adjust credits')
  if (typeof data !== 'number' || data < 0) {
    throw createError({ statusCode: 409, message: `An account can hold at most ${STAFF_CREDIT_CAP} ${CREDITS[input.kind].plural}.` })
  }
  await logAdmin(event, staff, input.delta > 0 ? 'credits.add' : 'credits.remove', accountId, { kind: input.kind, delta: input.delta, balance: data, note: input.note })
  return data
}

// ---------- Suspension ----------

/** Locks the account's owner and team out of the app, or lets them back in. It does not touch their plan or payments. */
export async function adminSuspend(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminSuspendSchema>): Promise<void> {
  await loadSub(event, accountId)
  const db = useAdminSupabase(event)
  if (input.suspended) {
    // `suspended_by` is the staff account. Staff accounts are not customer accounts, so a staff member can never
    // be the account that is being suspended.
    const { error } = await db.from('account_suspensions').upsert({ account_id: accountId, reason: input.reason, suspended_by: staff.id })
    if (error) dbError(error, 'suspend account')
  } else {
    const { error } = await db.from('account_suspensions').delete().eq('account_id', accountId)
    if (error) dbError(error, 'lift suspension')
  }
  await logAdmin(event, staff, input.suspended ? 'account.suspend' : 'account.unsuspend', accountId, { reason: input.reason })
}

// ---------- Refunds ----------

const REFUNDABLE = ['subscribed', 'renewed', 'credit_purchased']

/** Which credit pack a simulated payment was for, read back from its description ("3 full scans"). */
function packFromDetail(detail: string | null): { kind: CreditKind; qty: number } | null {
  for (const kind of CREDIT_KINDS) {
    const qty = creditPackSizes(kind).find(n => creditName(kind, n) === detail)
    if (qty) return { kind, qty }
  }
  return null
}

/**
 * Gives money back for one payment, in full or in part. A real payment is refunded through Stripe to the card it came
 * from; the billing history is written by the same code that handles Stripe's own refund notice, so it is recorded
 * once whichever arrives first. A fully refunded credit pack takes its unused credits back.
 *
 * The plan itself keeps running, unless staff ticked "Also cancel the plan now" (`cancelPlan`): then the plan is ended
 * at once after the refund, the same way the Cancel plan button does it. Whether that can be done is checked before
 * any money moves. If the cancelling still fails afterwards, the refund stands and `cancelError` says why, so staff
 * cancel the plan by hand instead of pressing Refund a second time.
 */
export interface AdminRefundResult { refundedCents: number; planCanceled: boolean; cancelError: string | null }

export async function adminRefund(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof adminRefundSchema>): Promise<AdminRefundResult> {
  const db = useAdminSupabase(event)
  const { data: payment, error } = await db.from('billing_events')
    .select('id, type, plan, amount_cents, detail, stripe_invoice_id, invoice_number').eq('id', input.paymentId).eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load payment')
  if (!payment || !REFUNDABLE.includes(payment.type) || payment.amount_cents <= 0) {
    throw createError({ statusCode: 404, message: 'That payment was not found on this account.' })
  }
  if (input.amountCents && input.amountCents > payment.amount_cents) {
    throw createError({ statusCode: 400, message: 'You cannot refund more than was paid.' })
  }
  if (input.cancelPlan) {
    if (payment.type === 'credit_purchased') {
      throw createError({ statusCode: 400, message: 'This payment was for extra credits, not for the plan. Untick "Also cancel the plan now".' })
    }
    if (!isRunning(await loadSub(event, accountId))) {
      throw createError({ statusCode: 409, message: 'This account has no running plan to cancel. Untick "Also cancel the plan now" to refund only.' })
    }
  }

  let refunded: number
  const invoiceId: string | null = payment.stripe_invoice_id
  if (invoiceId?.startsWith('in_')) {
    // Same bookkeeping key as handleChargeRefunded, so a second click is stopped here instead of by Stripe.
    const prefix = `refund:${invoiceId}:`
    const { data: earlierStripe, error: earlierStripeError } = await db.from('billing_events')
      .select('amount_cents').eq('type', 'refunded').like('stripe_invoice_id', `${prefix}%`)
    if (earlierStripeError) dbError(earlierStripeError, 'load earlier refunds')
    const alreadyStripe = earlierStripe.reduce((n: number, r: { amount_cents: number }) => n + r.amount_cents, 0)
    const leftStripe = payment.amount_cents - alreadyStripe
    if (leftStripe <= 0) throw createError({ statusCode: 409, message: 'This payment has already been refunded in full.' })
    const want = input.amountCents ?? leftStripe
    if (want > leftStripe) throw createError({ statusCode: 400, message: `Only $${(leftStripe / 100).toFixed(2)} of this payment is left to refund.` })

    try {
      refunded = await refundInvoice(invoiceId, want, {
        metadata: { staff: staff.email, billing_event: String(payment.id) },
        // A double click (or a retry after a timeout) within the same minute is the same refund, not a second one.
        idempotencyKey: `admin-refund:${payment.id}:${want}:${Math.floor(Date.now() / 60_000)}`
      })
    } catch (err) {
      staffStripeError(err, 'refund this payment')
    }
  } else if (invoiceId) {
    throw createError({ statusCode: 409, message: 'This entry is not a payment that can be refunded.' })
  } else {
    // Simulated test mode: no money moved, so only the books are updated. The key holds the running total, which makes
    // a repeated click harmless and stops the refunds on one payment from adding up to more than was paid.
    const prefix = `refund:sim:${payment.id}:`
    const { data: earlier, error: earlierError } = await db.from('billing_events').select('amount_cents').eq('type', 'refunded').like('stripe_invoice_id', `${prefix}%`)
    if (earlierError) dbError(earlierError, 'load earlier refunds')
    const already = earlier.reduce((n: number, r: { amount_cents: number }) => n + r.amount_cents, 0)
    const left = payment.amount_cents - already
    if (left <= 0) throw createError({ statusCode: 409, message: 'This payment has already been refunded in full.' })
    refunded = input.amountCents ?? left
    if (refunded > left) throw createError({ statusCode: 400, message: `Only $${(left / 100).toFixed(2)} of this payment is left to refund.` })
    const full = already + refunded === payment.amount_cents
    const pack = payment.type === 'credit_purchased' ? packFromDetail(payment.detail) : null
    let detail = payment.detail ? `${payment.detail}, ${full ? 'refunded' : 'partly refunded'}` : (full ? 'Full refund' : 'Partial refund')
    if (full && pack) {
      const taken = await reverseCredits(accountId, pack.kind, pack.qty, `sim:${payment.id}`)
      if (taken < pack.qty) detail += ` (${taken} of ${pack.qty} credits taken back, the rest were already used)`
    }
    await logBilling(event, {
      user_id: accountId, type: 'refunded', plan: null, amount_cents: refunded, detail, stripe_invoice_id: `${prefix}${already + refunded}`,
      credit_kind: pack?.kind ?? null, credit_qty: pack?.qty ?? null
    })
  }

  await logAdmin(event, staff, 'payment.refund', accountId, {
    payment: payment.id, invoice: payment.invoice_number, amountCents: refunded, paidCents: payment.amount_cents, note: input.note
  })

  let planCanceled = false
  let cancelError: string | null = null
  if (input.cancelPlan) {
    try {
      await adminCancel(event, staff, accountId, { mode: 'now', note: input.note }) // Writes its own line in the activity log.
      planCanceled = true
    } catch (err) {
      // The money has already gone back, so this must not be answered as a failed refund.
      cancelError = (err as { message?: string }).message || 'unknown error'
      console.error('[admin] refunded but could not cancel the plan', accountId, cancelError)
    }
  }
  return { refundedCents: refunded, planCanceled, cancelError }
}

// ---------- Articles ----------

async function loadArticleOwner(event: H3Event, id: string) {
  const { data, error } = await useAdminSupabase(event).from('articles').select('id, user_id, status, topic').eq('id', id).maybeSingle()
  if (error) dbError(error, 'load article')
  if (!data) throw createError({ statusCode: 404, message: 'Article not found.' })
  return data as { id: string; user_id: string; status: string; topic: string }
}

/** Writes a failed article again, under the customer's own plan rules (an account without a plan is turned away). */
export async function adminRetryArticle(event: H3Event, staff: Staff, id: string): Promise<void> {
  const article = await loadArticleOwner(event, id)
  if (article.status !== 'failed') throw createError({ statusCode: 409, message: 'Only an article that failed can be written again from here.' })
  await startWriting(event, article.user_id, id, true)
  await logAdmin(event, staff, 'article.retry', article.user_id, { article: id, topic: article.topic })
}

export async function adminDeleteArticle(event: H3Event, staff: Staff, id: string): Promise<void> {
  const article = await loadArticleOwner(event, id)
  // `deleteArticle` only reads the account id from the workspace. It also gives an unused extra credit back and removes the pictures.
  await deleteArticle(event, { accountId: article.user_id } as Workspace, id)
  await logAdmin(event, staff, 'article.delete', article.user_id, { article: id, topic: article.topic, status: article.status })
}
