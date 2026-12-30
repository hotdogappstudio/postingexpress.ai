/**
 * Discount codes for plans, on the customer's side: checking a typed code, remembering who used one, and the Stripe
 * coupon behind a code. Staff make the codes in the admin area (see admin/discounts.ts).
 *
 * The rules:
 * - a checkout takes one code, so two discounts are never added up;
 * - a customer gets one discount, once, for life: the account, and its owner's email address (so deleting the account
 *   and signing up again with the same email does not give another one). The database refuses a second one too;
 * - a code counts as used once the plan is started with it (for a free trial too, even one cancelled before paying).
 */

export interface DiscountCodeRow {
  id: string; name: string; code: string; kind: DiscountKind; percent_off: number | null; amount_off_cents: number | null
  duration: DiscountDuration; duration_months: number | null; expires_at: string | null; active: boolean
  /** The percentage comes off one month's price, not off the whole first payment (see `firstMonth` in shared/utils/discounts.ts). */
  first_month: boolean
}
export const DISCOUNT_COLUMNS = 'id, name, code, kind, percent_off, amount_off_cents, duration, duration_months, expires_at, active, first_month'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const termsOf = (row: DiscountCodeRow): DiscountTerms => ({
  kind: row.kind, percentOff: row.percent_off, amountOffCents: row.amount_off_cents, duration: row.duration, durationMonths: row.duration_months,
  firstMonth: row.first_month === true
})
export const appliedDiscount = (row: DiscountCodeRow): AppliedDiscount => ({ code: row.code, ...termsOf(row) })

/** The email address of the account's owner, in small letters. '' when the account has none. */
async function ownerEmail(accountId: string): Promise<string> {
  const { data } = await useAdminSupabase().auth.admin.getUserById(accountId)
  return (data.user?.email ?? '').trim().toLowerCase()
}

const usedBefore = () => createError({ statusCode: 409, message: 'You have already used a discount code. Each customer can use one, once.' })
const notFound = () => createError({ statusCode: 404, message: 'We could not find that code. Please check it and try again.' })

/**
 * The code a customer typed, when this account may start a plan with it now. Otherwise it says why not, in words the
 * customer can be shown.
 */
export async function findUsableCode(accountId: string, raw: string): Promise<DiscountCodeRow> {
  const db = useAdminSupabase()
  const email = await ownerEmail(accountId)
  const used = (column: 'user_id' | 'email', value: string) =>
    db.from('discount_redemptions').select('id', { count: 'exact', head: true }).eq(column, value)
  const [byAccount, byEmail] = await Promise.all([used('user_id', accountId), email ? used('email', email) : null])
  if (byAccount.error) dbError(byAccount.error, 'check discount use')
  if (byEmail?.error) dbError(byEmail.error, 'check discount use')
  if ((byAccount.count ?? 0) > 0 || (byEmail?.count ?? 0) > 0) throw usedBefore()

  const code = normalizeCode(raw)
  if (!DISCOUNT_CODE_PATTERN.test(code)) throw notFound()
  const { data, error } = await db.from('discount_codes').select(DISCOUNT_COLUMNS).eq('code', code).maybeSingle()
  if (error) dbError(error, 'find discount code')
  if (!data) throw notFound()
  const row = data as DiscountCodeRow
  const state = discountState({ active: row.active, expiresAt: row.expires_at })
  if (state === 'off') throw createError({ statusCode: 409, message: 'This code is no longer available.' })
  if (state === 'expired') throw createError({ statusCode: 409, message: 'This code has expired.' })
  return row
}

/** A code by its id. Null when there is none (or the id is not one of ours). */
export async function loadDiscountCode(id: string | null | undefined): Promise<DiscountCodeRow | null> {
  if (!id || !UUID.test(id)) return null
  const { data, error } = await useAdminSupabase().from('discount_codes').select(DISCOUNT_COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load discount code')
  return (data as DiscountCodeRow | null) ?? null
}

/**
 * The discount a running plan still has, for the customer's pages. Null when the plan has no code, and when its next
 * payment (at `nextChargeAt`) no longer gets it.
 */
export async function accountDiscount(codeId: string | null | undefined, endsAt: string | null, nextChargeAt: string | null): Promise<AccountDiscount | null> {
  const code = await loadDiscountCode(codeId)
  if (!code || !discountApplies({ endsAt }, nextChargeAt)) return null
  return { ...appliedDiscount(code), endsAt }
}

/**
 * Remembers that the account started a plan with a code. `ref` names the payment (the Stripe Checkout session), so
 * running this twice for the same payment keeps one row.
 * `strict` refuses (409) when the account or its email already has a discount on record: test mode asks before the
 * plan starts. With Stripe the customer has already paid on Stripe's page by now, so there it is only logged.
 */
export async function recordRedemption(codeId: string, accountId: string, ref: string, strict = false): Promise<void> {
  if (!UUID.test(codeId)) return
  const { error } = await useAdminSupabase().from('discount_redemptions')
    .insert({ code_id: codeId, user_id: accountId, email: await ownerEmail(accountId), ref })
  if (!error) return
  if (error.code === '23505') { // Already on record: this payment again, or this customer's one discount.
    if (strict) throw usedBefore()
    return
  }
  if (error.code === '23503') { console.error('[discounts] unknown code on a payment', codeId, ref); return }
  dbError(error, 'record discount use')
}

// ---------- Stripe ----------

/**
 * The Stripe coupon for a code on a plan and billing cycle, made the first time a customer checks out with it. Its id
 * is ours (`promo_<code id>`), so it is found again and never made twice. What a code gives never changes, so neither
 * does its coupon.
 *
 * "First payment only" is a coupon that lasts one month, not Stripe's own "once": the first payment of a plan comes
 * at once, or 7 days in when the free trial ends, and a one-month coupon covers either and nothing after it (the
 * second monthly payment is a month after the first). fulfil.ts also takes the coupon off the plan after that first
 * payment, so a switch between monthly and yearly within the month is not discounted.
 *
 * A "first month" code on a yearly plan has a coupon of its own per plan, for a fixed amount: see discountCoupon in
 * shared/utils/discounts.ts. That is why the plan and the cycle are asked for.
 */
export function stripeCouponFor(code: DiscountCodeRow, plan: PlanId, cycle: BillingCycle): Promise<string> {
  return stripeCouponForAmount(code, chargeAmount(plan, cycle) * 100, cycle)
}
/** The same for any full price in cents: a pick of modules has no plan (shared/utils/modules.ts). */
export async function stripeCouponForAmount(code: DiscountCodeRow, fullCents: number, cycle: BillingCycle): Promise<string> {
  const stripe = useStripe()
  const coupon = discountCouponFor({ id: code.id, ...termsOf(code) }, fullCents, cycle)
  const couponId = coupon.id
  try {
    await stripe.coupons.retrieve(couponId)
    return couponId
  } catch (err) {
    if ((err as { code?: string }).code !== 'resource_missing') throw err
  }
  try {
    await stripe.coupons.create({
      id: couponId,
      name: code.code, // The customer sees this on Stripe's page and on the invoice.
      ...(coupon.percentOff !== null ? { percent_off: coupon.percentOff } : { amount_off: coupon.amountOffCents ?? 0, currency: 'usd' }),
      ...(code.duration === 'forever' ? { duration: 'forever' as const }
        : { duration: 'repeating' as const, duration_in_months: code.duration === 'once' ? 1 : code.duration_months ?? 1 }),
      metadata: { discount_code_id: code.id, duration: code.duration }
    })
  } catch (err) {
    // Two customers checking out with a new code at the same moment: the other one made it.
    if ((err as { code?: string }).code !== 'resource_already_exists') throw err
  }
  return couponId
}

/**
 * When the discount of a plan stops, counted from the moment the plan was started (`startedAt`, for a trial too).
 * Null: no end date. The same months the Stripe coupon is made with.
 */
export function discountEndsAt(code: DiscountCodeRow, startedAt: number): string | null {
  if (code.duration === 'forever') return null
  return addMonths(startedAt, code.duration === 'once' ? 1 : code.duration_months ?? 1)
}
