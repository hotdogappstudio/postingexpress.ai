import { addMonths, chargeCentsWith, type RunningDiscount } from './discounts'
import { pickChargeAmount, type ModulePick } from './modules'
import type { BillingCycle, PlanId } from './plans'

/**
 * The switch offer: a customer on one of the plans sold before the modules (Explore, Growth, Accelerate as one plan)
 * may move to the modules. Decided by the owner on 29 December 2026:
 *
 * - The old plan ends and the modules start on the day of the switch. That day is the account's new charge day: the
 *   modules are charged in full, then again a month (or a year) later.
 * - The refund is always the unused part of what was really paid for the period that is running, worked out by the
 *   day. Never the whole payment, and never a payment of an earlier period.
 * - In a free trial nothing is charged and nothing is refunded: the trial runs on to the same day, and the first
 *   payment is then for the modules.
 * - The offer ends 30 days after the notice email. A switch cannot be undone.
 *
 * The page that shows the amounts (app/pages/app/switch.vue) and the server that takes the payment
 * (server/services/billing/switch.ts) both work them out here, from the same facts, so what the customer agreed to
 * is what is charged and refunded: the server refuses when the two no longer agree.
 */

/** How long the offer stays open after the notice email, in days. */
export const SWITCH_OFFER_DAYS = 30
/**
 * Which wording of the terms the customer agreed to. It is stored with every switch; change it whenever a sentence of
 * the terms on the switch page changes its meaning (`terms` in app/pages/app/switch.vue).
 */
export const SWITCH_TERMS_VERSION = '2026-12-29'

const DAY = 86400_000
const HOUR = 3600_000
/** The day of a moment, counted in whole days (UTC), so two moments on one day are the same number. */
const dayOf = (at: number | string) => Math.floor(new Date(at).getTime() / DAY)
/** How many days lie between two moments, by their dates: 20 January to 1 February is 12, at any time of day. */
const daysBetween = (from: number | string, to: number | string) => dayOf(to) - dayOf(from)

// ---------- Until when ----------

/**
 * The last day of the offer, for an account whose notice went out at `noticeAt`: the date 30 days later, as the
 * email writes it. Null when no notice was sent yet (the offer is then open without an end).
 */
export function switchDeadline(noticeAt: string | null | undefined): string | null {
  if (!noticeAt) return null
  return new Date((dayOf(noticeAt) + SWITCH_OFFER_DAYS) * DAY).toISOString()
}
/**
 * The moment the offer really closes: the end of that last day everywhere in the world (a customer in Honolulu is
 * still on the last day half a day after one in Seoul).
 */
const closesAt = (noticeAt: string) => (dayOf(noticeAt) + SWITCH_OFFER_DAYS + 1) * DAY + 12 * HOUR

/** What a `subscriptions` row says about the offer. */
export interface SwitchOfferRow { billing_model?: unknown; status?: unknown; switch_notice_at?: unknown }
/**
 * Where the offer stands for an account.
 * - 'none': there is nothing to offer. The modules are not on sale here, or the account is not on a running old plan.
 * - 'open': the account may switch.
 * - 'ended': its 30 days are over.
 */
export type SwitchOfferState = 'none' | 'open' | 'ended'
export function switchOfferState(row: SwitchOfferRow | null | undefined, modulesBuyable: boolean, now = Date.now()): SwitchOfferState {
  if (!modulesBuyable || !row || row.billing_model === 'modules') return 'none'
  if (row.status !== 'trialing' && row.status !== 'active' && row.status !== 'past_due') return 'none'
  const noticeAt = typeof row.switch_notice_at === 'string' ? row.switch_notice_at : null
  return noticeAt && now >= closesAt(noticeAt) ? 'ended' : 'open'
}

// ---------- The follow-up emails ----------

/**
 * How many days lie between two follow-up emails. Decided by the owner on 29 December 2026: a customer who has had
 * the notice and has not switched is written to again every 7 days, and one very last time on the last day of the
 * offer. With 30 days that is day 7, 14, 21 and 28, and the last one on day 30.
 */
export const SWITCH_REMINDER_EVERY_DAYS = 7

/** What a `subscriptions` row says about the follow-ups. */
export interface SwitchReminderRow { switch_notice_at?: unknown; switch_reminded_at?: unknown }
/** The follow-up that is due: the day of the offer it belongs to (7, 14, ...), and whether it is the very last one. */
export interface SwitchReminder { day: number; last: boolean }

/**
 * The follow-up an account is due right now, or null. It only looks at the dates: whether the account is still on
 * its old plan, and not set to end, is for the caller (server/services/planNotice.service.ts).
 *
 * - Days are counted by their dates (UTC), like the last day of the offer, so the time of day never matters.
 * - A follow-up that could not go out on its day goes out the day after. Later than that it is left out: the next
 *   one is then close enough.
 * - The last one only goes out on the last day itself: the day after, its words would be wrong.
 * - `switch_reminded_at` is when the newest follow-up went out. One that belongs to the same day of the offer, or
 *   to a later one, is never sent twice.
 */
export function switchReminderDue(row: SwitchReminderRow | null | undefined, now = Date.now()): SwitchReminder | null {
  const noticeAt = typeof row?.switch_notice_at === 'string' ? row.switch_notice_at : null
  if (!noticeAt || Number.isNaN(new Date(noticeAt).getTime())) return null
  const days = daysBetween(noticeAt, now)
  if (days < SWITCH_REMINDER_EVERY_DAYS || days > SWITCH_OFFER_DAYS) return null
  const last = days === SWITCH_OFFER_DAYS
  const day = last ? SWITCH_OFFER_DAYS : Math.floor(days / SWITCH_REMINDER_EVERY_DAYS) * SWITCH_REMINDER_EVERY_DAYS
  if (!last && days - day > 1) return null
  const remindedAt = typeof row?.switch_reminded_at === 'string' && !Number.isNaN(new Date(row.switch_reminded_at).getTime()) ? row.switch_reminded_at : null
  if (remindedAt && daysBetween(noticeAt, remindedAt) >= day) return null
  return { day, last }
}

// ---------- When the emails about the new plans go out by themselves ----------
//
// Set by the owner on 30 December 2026. A timed job (server/tasks/billing/planMail.ts) looks every minute:
//
// - The early announcement goes out from 18:00 on 30 December 2026 (Hong Kong), to everybody: customers on an old
//   plan are told what happens to them on the day the new plans start, everybody else with a login is told the new
//   plans and prices. It goes on until the new plans are released, so someone who joins meanwhile gets it too,
//   within minutes ("anyone join the 7-day trial today before 1/1 would get the early annoument eamil right after
//   they join").
// - The emails of the day itself go out from 23:59 on 31 December 2026 (Hong Kong), and only once the new plans are
//   released (the owner releases them at about 23:00 and tries a sign-up first): the notice with the link to the
//   switch page to customers on an old plan, and a short email with a button to the price cards to everybody else.
//   IF THE RELEASE IS PUSHED LATER THAN PLANNED, or the emails must be held back, move PLAN_NOTICE_FROM in the same
//   change: once the new plans are released and this moment has passed, the next minute sends them.

/** From when the early announcement goes out: 18:00 on 30 December 2026 in Hong Kong. */
export const PLAN_ANNOUNCEMENT_FROM = '2026-12-30T10:00:00Z'
/** From when the emails of the release day go out: 23:59 on 31 December 2026 in Hong Kong. */
export const PLAN_NOTICE_FROM = '2026-12-31T15:59:00Z'
/** For how long after PLAN_NOTICE_FROM the job keeps looking for an account it could not write to at once. */
const PLAN_NOTICE_DAYS = 3

/**
 * What the timed job sends right now. `released` is MODULE_PLANS_RELEASED, `releaseDay` MODULE_RELEASE_DAY.
 * - `announce`: from PLAN_ANNOUNCEMENT_FROM until the release, and never on the release day itself (it starts at
 *   midnight in Hong Kong): "coming on 1 January" would be wrong by then.
 * - `notice`: from PLAN_NOTICE_FROM, once released, for a few days.
 */
export function planMailDue(now: number, released: boolean, releaseDay: string): { announce: boolean; notice: boolean } {
  const dayStarts = new Date(`${releaseDay}T00:00:00+08:00`).getTime()
  const noticeFrom = new Date(PLAN_NOTICE_FROM).getTime()
  return {
    announce: !released && now >= new Date(PLAN_ANNOUNCEMENT_FROM).getTime() && now < dayStarts,
    notice: released && now >= noticeFrom && now < noticeFrom + PLAN_NOTICE_DAYS * DAY
  }
}

/**
 * The moment written on an account as "the notice went out" (`switch_notice_at`), which its 30 days to switch are
 * counted from: the moment it was sent, but never before the release day begins (by its date, UTC, like every day
 * of the offer). A notice sent at 23:59 on 31 December in Hong Kong is a notice of 1 January: the last day is then
 * 31 January, for every customer, and the follow-ups count from 1 January.
 */
export function noticeMoment(now: number, releaseDay: string): string {
  return new Date(Math.max(now, new Date(`${releaseDay}T00:00:00Z`).getTime())).toISOString()
}

// ---------- How much ----------

/** One payment for the old plan that belongs to the period that is running. */
export interface SwitchPayment {
  /** Its row in the billing history. */
  id: number
  /** What was really paid, in cents (after a discount code). */
  amountCents: number
  /** What was already given back of it, in cents. */
  refundedCents: number
  paidAt: string
}

/** What the amounts of a switch are worked out from. The server reads these; the page gets them from the server. */
export interface SwitchFacts {
  plan: PlanId
  cycle: BillingCycle
  /** In the free trial: nothing was paid yet. */
  trial: boolean
  /** The period that is running. In a trial, `periodEnd` is the day the trial ends. */
  periodStart: string
  periodEnd: string
  /**
   * The payments made for the old plan in that period: the payment that started it, and anything paid since for a
   * bigger plan. Empty in a trial.
   */
  payments: SwitchPayment[]
  /**
   * A "first payment only" discount code on a trial. It stays for the first payment of the modules. Any other
   * code ends with the old plan (a code only ever lowers the first payment of the modules).
   */
  firstPaymentDiscount?: RunningDiscount | null
}

export interface SwitchQuote {
  trial: boolean
  /** Charged to the card today, in cents. Nothing in a trial. */
  chargeCents: number
  /** Given back to the card, in cents: the unused part of the payments of the running period. */
  refundCents: number
  /** The same, payment by payment (only those with something to give back). */
  refunds: { paymentId: number; cents: number }[]
  /** How many days of the running period are not used yet (today counts as not used), and how many days it has. */
  unusedDays: number
  totalDays: number
  /** The payment after today's: how much, and when. In a trial it is the first payment, on the day the trial ends. */
  nextPaymentCents: number
  nextPaymentAt: string
}

/**
 * The unused part of one payment. A payment covers the days from the day it was made to the end of the period: the
 * payment that started the period covers all of it, a payment for a bigger plan made halfway covers the second half.
 * What is given back is the share of those days that are not used yet, of what is left of the payment.
 */
function unusedPart(payment: SwitchPayment, facts: SwitchFacts, now: number): number {
  const left = Math.max(0, payment.amountCents - payment.refundedCents)
  const from = Math.max(new Date(payment.paidAt).getTime(), new Date(facts.periodStart).getTime())
  const covered = Math.max(1, daysBetween(from, facts.periodEnd))
  const unused = Math.min(covered, Math.max(0, daysBetween(now, facts.periodEnd)))
  return Math.round(left * unused / covered)
}

/**
 * What a switch to `pick`, billed `cycle`, comes to today.
 *
 * Example (the owner's): Growth at $99 paid on 1 January, switched on 20 January. The period has 31 days, 12 are
 * unused (20 January to 31 January), so $99 x 12 / 31 = $38.32 is refunded. The modules are charged in full that
 * day and again on 20 February.
 */
export function switchQuote(facts: SwitchFacts, pick: ModulePick, cycle: BillingCycle, now = Date.now()): SwitchQuote {
  const fullCents = pickChargeAmount(pick, cycle) * 100
  const totalDays = Math.max(1, daysBetween(facts.periodStart, facts.periodEnd))
  const unusedDays = Math.min(totalDays, Math.max(0, daysBetween(now, facts.periodEnd)))
  if (facts.trial) {
    return {
      trial: true, chargeCents: 0, refundCents: 0, refunds: [], unusedDays, totalDays,
      nextPaymentCents: chargeCentsWith(fullCents, cycle, facts.firstPaymentDiscount, null), nextPaymentAt: facts.periodEnd
    }
  }
  const refunds = facts.payments.map(p => ({ paymentId: p.id, cents: unusedPart(p, facts, now) })).filter(r => r.cents > 0)
  return {
    trial: false, chargeCents: fullCents, refundCents: refunds.reduce((sum, r) => sum + r.cents, 0), refunds, unusedDays, totalDays,
    nextPaymentCents: fullCents, nextPaymentAt: addMonths(now, cycle === 'yearly' ? 12 : 1)
  }
}

// ---------- What the page is given ----------

/** Everything the switch page shows, as the server knows it (GET /api/billing/switch). */
export interface SwitchOffer {
  state: SwitchOfferState
  /** Whether the database can store a switch yet. False until its tables exist: the page then says the offer opens soon. */
  ready: boolean
  /** The last day of the offer (a date), or null when no notice was sent to this account yet. */
  deadline: string | null
  /** Null when there is nothing to offer (`state` is 'none'). */
  facts: SwitchFacts | null
  /** The plan is set to end. A switch keeps the account running: the page says so before the customer agrees. */
  setToEnd: boolean
  /** The last payment failed: the card has to be fixed before a switch. */
  paymentFailed: boolean
  /** A discount code on the old plan that ends with it (see `firstPaymentDiscount` for the one that stays). */
  endingCode: string | null
}

/** What a switch did, as the server answers it (POST /api/billing/switch). */
export interface SwitchResult {
  trial: boolean
  /** What was taken from the card today, in cents. */
  chargedCents: number
  /** What is given back, in cents: the amount the customer agreed to. */
  refundCents: number
  nextPaymentCents: number
  nextPaymentAt: string
}

/** What the customer agreed to, sent with the switch. The server works the amounts out again and compares. */
export interface SwitchAgreement {
  modules: ModulePick
  cycle: BillingCycle
  chargeCents: number
  refundCents: number
  termsVersion: string
}
