import { formatUsd } from './displayCurrency'
import { fillPhrase, phrase, type Say } from './phrases'
import { pickChargeAmount, pickOf } from './modules'
import { chargeAmount, type BillingCycle, type PlanId } from './plans'

/**
 * Discount codes (promo codes) for plans. Staff create them in the admin area (/admin/discounts); a customer types
 * one when starting a plan. Only one code fits in a checkout, and a customer gets one discount, once, for life: the
 * server checks both (see server/services/discounts.service.ts).
 * Codes are for plans only. Extra credit packs are always full price.
 */
export type DiscountKind = 'percent' | 'amount'
/** How many payments get the discount: the first one, the ones in a number of months, or every one. */
export type DiscountDuration = 'once' | 'repeating' | 'forever'
export const DISCOUNT_KINDS = ['percent', 'amount'] as const satisfies readonly DiscountKind[]
export const DISCOUNT_DURATIONS = ['once', 'repeating', 'forever'] as const satisfies readonly DiscountDuration[]

/** What a code gives. Never changed once the code is made. */
export interface DiscountTerms {
  kind: DiscountKind
  /** 1 to 100, for 'percent'. */
  percentOff: number | null
  /** US dollars in cents, for 'amount'. */
  amountOffCents: number | null
  duration: DiscountDuration
  /** For 'repeating': the payments in this many months from the start of the plan get the discount. */
  durationMonths: number | null
  /**
   * For a 'percent' code that is for the first payment only: the percentage is taken off one month's price, not off
   * the whole payment. On a monthly plan that is the same thing. On a yearly plan, paid twelve months at once, it is
   * a twelfth of the payment: 50% off Explore yearly ($468) is $19.50 off, not $234.
   */
  firstMonth?: boolean
}

export const DISCOUNT_LIMITS = { nameMax: 80, monthsMax: 36, amountMaxCents: 1_000_000 } as const

/** A code is 3 to 24 capital letters and digits. A dash or underscore may sit inside it: SAVE20, WELCOME-2027. */
export const DISCOUNT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,23}$/
/** A code as it is stored and compared: capitals, no spaces. "save 20" and "SAVE20" are the same code. */
export const normalizeCode = (v: string) => v.replace(/\s+/g, '').toUpperCase()

// Letters and digits that are not mistaken for each other when read out or typed (no O/0, I/1).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** A random code for staff who do not want to think of one: 8 characters. */
export function newDiscountCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

/**
 * What a payment of `priceCents` comes to with the discount. Never below zero.
 * `cycle` is the billing cycle the payment is for. It only matters for a "first month" code (see `firstMonth`).
 */
export function discountedCents(priceCents: number, terms: DiscountTerms, cycle: BillingCycle = 'monthly'): number {
  // What the percentage is taken from: the payment, or one month of a yearly payment.
  const base = terms.firstMonth && cycle === 'yearly' ? priceCents / 12 : priceCents
  const off = terms.kind === 'percent' ? Math.round(base * (terms.percentOff ?? 0) / 100) : terms.amountOffCents ?? 0
  return Math.max(0, priceCents - Math.max(0, off))
}

/** "US$10", "US$9.99": the amount as it is put into a sentence. Never a bare $, which is also Hong Kong's and Taiwan's. */
const usd = (cents: number) => formatUsd(cents / 100)
/*
 * The three sentences below take `say` as their last value: it puts a sentence into words. Left out, the sentence is
 * in English (the admin area, the server, the tests). A customer's page hands over tx(), so the reader gets it in
 * their own language. That is why every case is a whole sentence, with a {name} where a number goes.
 */
/** "20% off" or "US$10 off". */
export const discountValueText = (terms: DiscountTerms, say: Say = fillPhrase) =>
  terms.kind === 'percent'
    ? say(phrase('{percent}% off'), { percent: terms.percentOff ?? 0 })
    : say(phrase('{amount} off'), { amount: usd(terms.amountOffCents ?? 0) })
/** "first payment only", "first month only", "3 months" or "every payment". */
export const discountDurationText = (terms: DiscountTerms, say: Say = fillPhrase) =>
  terms.firstMonth ? say(phrase('first month only'))
    : terms.duration === 'once' ? say(phrase('first payment only'))
      : terms.duration === 'forever' ? say(phrase('every payment'))
        : terms.durationMonths === 1
          ? say(phrase('{months} month'), { months: terms.durationMonths ?? 0 })
          : say(phrase('{months} months'), { months: terms.durationMonths ?? 0 })
/** What the customer is told: "20% off your first payment", "50% off your first month", "US$10 off for 3 months", "20% off every payment". */
export const discountLabel = (terms: DiscountTerms, say: Say = fillPhrase) => {
  const months = terms.durationMonths ?? 0
  if (terms.kind === 'percent') {
    const percent = terms.percentOff ?? 0
    if (terms.firstMonth) return say(phrase('{percent}% off your first month'), { percent })
    return terms.duration === 'once' ? say(phrase('{percent}% off your first payment'), { percent })
      : terms.duration === 'forever' ? say(phrase('{percent}% off every payment'), { percent })
        : terms.durationMonths === 1
          ? say(phrase('{percent}% off for {months} month'), { percent, months })
          : say(phrase('{percent}% off for {months} months'), { percent, months })
  }
  const amount = usd(terms.amountOffCents ?? 0)
  return terms.duration === 'once' ? say(phrase('{amount} off your first payment'), { amount })
    : terms.duration === 'forever' ? say(phrase('{amount} off every payment'), { amount })
      : terms.durationMonths === 1
        ? say(phrase('{amount} off for {months} month'), { amount, months })
        : say(phrase('{amount} off for {months} months'), { amount, months })
}

/**
 * What the billing history says next to a discounted payment: "Code SAVE20 (-$9.80)". The note is saved with the
 * payment, and the database writes the same words for a test-mode renewal (the discount codes migrations), so its
 * "$" can only change together with those and with the notes already saved.
 */
export const discountDetail = (code: string, offCents: number) => `Code ${code} (-$${(offCents / 100).toFixed(2)})`

/** Whether a customer can start a plan with a code right now: staff can switch it off, and it can have a last day. */
export type DiscountState = 'active' | 'expired' | 'off'
export function discountState(code: { active: boolean; expiresAt: string | null }, now = Date.now()): DiscountState {
  if (!code.active) return 'off'
  return code.expiresAt && new Date(code.expiresAt).getTime() <= now ? 'expired' : 'active'
}

/** `months` later, on the same day of the month (the last day when that month is shorter: 31 Jan gives 28 Feb). */
export function addMonths(from: number | string, months: number): string {
  const d = new Date(from)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + months)
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
  return d.toISOString()
}

/** The discount a running plan has: what it gives and when it stops (null: no end date). */
export type RunningDiscount = DiscountTerms & { endsAt: string | null }
/** Whether a payment taken at `at` still gets the discount. A payment at the very moment it ends is full price. */
export const discountApplies = (discount: { endsAt: string | null }, at: string | null | undefined) =>
  !discount.endsAt || !at || new Date(at).getTime() < new Date(discount.endsAt).getTime()
/** What the plan's payment at `at` comes to, in cents: the plan's price, less the discount when it still counts then. */
export function planChargeCents(plan: PlanId, cycle: BillingCycle, discount: RunningDiscount | null | undefined, at: string | null | undefined): number {
  return chargeCentsWith(chargeAmount(plan, cycle) * 100, cycle, discount, at)
}
/** The same for any full price in cents: a payment of `fullCents` at `at`, less the discount when it still counts then. */
export function chargeCentsWith(fullCents: number, cycle: BillingCycle, discount: RunningDiscount | null | undefined, at: string | null | undefined): number {
  return discount && discountApplies(discount, at) ? discountedCents(fullCents, discount, cycle) : fullCents
}

/** What an account is charged each time, in full, in cents: the modules it holds, or its plan (see modules.ts). */
export type ChargedAccount = { plan: PlanId, billingCycle: BillingCycle, billingModel?: 'plan' | 'modules', modules?: { scan: PlanId | null, content: PlanId | null, social: PlanId | null } }
export const accountFullCents = (account: ChargedAccount): number =>
  account.billingModel === 'modules' && account.modules
    ? pickChargeAmount(pickOf(account.modules), account.billingCycle) * 100
    : chargeAmount(account.plan, account.billingCycle) * 100

/**
 * What a free trial pays when it is ended early with "pay now", in cents. The confirmation box shows this amount
 * (DashSubscribeDialog) and the server works it out again before charging (server/api/billing/subscribe.post.ts):
 * when the two differ, nothing is charged. So nobody pays an amount they did not see and agree to.
 */
export const payNowCents = (account: ChargedAccount & { discount?: RunningDiscount | null }): number =>
  chargeCentsWith(accountFullCents(account), account.billingCycle, account.discount, null)

/**
 * The Stripe coupon a code needs for a plan on a billing cycle: its id, and what it takes off (one of the two).
 * The id is ours, so a coupon is found again and never made twice.
 *
 * A code has one coupon (`promo_<code id>`) that takes off its percentage or its amount. A "first month" code on a
 * yearly plan is the exception: Stripe's percentage would come off the whole year, so there the coupon is a fixed
 * amount, the percentage of one month of that plan. The amount is in the id, so each plan has its own coupon, and a
 * plan whose price changes gets a new one.
 */
export function discountCoupon(code: DiscountTerms & { id: string }, plan: PlanId, cycle: BillingCycle): { id: string, percentOff: number | null, amountOffCents: number | null } {
  return discountCouponFor(code, chargeAmount(plan, cycle) * 100, cycle)
}
/** The same for any full price in cents (a pick of modules has no plan: see modules.ts). */
export function discountCouponFor(code: DiscountTerms & { id: string }, full: number, cycle: BillingCycle): { id: string, percentOff: number | null, amountOffCents: number | null } {
  if (code.firstMonth && cycle === 'yearly') {
    const off = full - discountedCents(full, code, cycle)
    return { id: `promo_${code.id}_y${off}`, percentOff: null, amountOffCents: off }
  }
  return {
    id: `promo_${code.id}`,
    percentOff: code.kind === 'percent' ? code.percentOff ?? 0 : null,
    amountOffCents: code.kind === 'amount' ? code.amountOffCents ?? 0 : null
  }
}
