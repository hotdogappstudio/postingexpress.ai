import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { DISCOUNT_COLUMNS, termsOf, type DiscountCodeRow } from '../discounts.service'

/**
 * The admin's Discount codes page: staff make a code for plans, give it a name, and say what it takes off, for how
 * many payments, and until when customers can use it. How a customer uses one is in ../discounts.service.ts.
 *
 * What a code gives (percent or amount, and for how long) cannot be changed once it is made: customers may already be
 * paying with it, and its Stripe coupon cannot be changed either. Staff can rename it, move its last day, and switch
 * it off and on. A code is never deleted, so the billing history can always say which code a payment was made with.
 */

// ---------- Requests ----------

const name = z.string({ error: 'Please give the code a name.' }).trim()
  .min(1, { error: 'Please give the code a name.' })
  .max(DISCOUNT_LIMITS.nameMax, { error: `The name can be ${DISCOUNT_LIMITS.nameMax} characters at most.` })

/** The last moment a plan can be started with the code. Null: it never expires. */
const expiresAt = z.iso.datetime({ offset: true, error: 'Please pick the last day the code can be used.' }).nullable()
const inFuture = (v: string | null | undefined) => !v || new Date(v).getTime() > Date.now()
const PAST = 'The last day is already over. Pick today or a later day, or leave it empty for a code that never expires.'

export const discountCreateSchema = z.object({
  name,
  code: z.string({ error: 'Please enter the code.' }).transform(normalizeCode).pipe(z.string().regex(DISCOUNT_CODE_PATTERN, {
    error: 'A code is 3 to 24 letters and digits. A dash or underscore may sit inside it, like WELCOME-2027.'
  })),
  kind: z.enum(DISCOUNT_KINDS, { error: 'Please pick percent or a fixed amount.' }),
  /** A percentage (20 for 20%), or US dollars (10 or 9.99) for a fixed amount. */
  value: z.coerce.number({ error: 'Please enter how much the code takes off.' }),
  duration: z.enum(DISCOUNT_DURATIONS, { error: 'Please pick how long the discount lasts.' }),
  months: z.coerce.number().optional(),
  expiresAt: expiresAt.default(null)
}).superRefine((v, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  if (v.kind === 'percent' && !(Number.isInteger(v.value) && v.value >= 1 && v.value <= 100)) {
    issue('value', 'A percentage is a whole number from 1 to 100.')
  }
  if (v.kind === 'amount') {
    const cents = Math.round(v.value * 100)
    if (!(cents >= 1 && cents <= DISCOUNT_LIMITS.amountMaxCents)) issue('value', `A fixed amount is from $0.01 to $${(DISCOUNT_LIMITS.amountMaxCents / 100).toLocaleString('en')}.`)
    else if (Math.abs(v.value * 100 - cents) > 1e-6) issue('value', 'An amount has two decimals at most, like 9.99.')
  }
  if (v.duration === 'repeating' && !(Number.isInteger(v.months) && v.months! >= 1 && v.months! <= DISCOUNT_LIMITS.monthsMax)) {
    issue('months', `Please enter for how many months, from 1 to ${DISCOUNT_LIMITS.monthsMax}.`)
  }
  if (!inFuture(v.expiresAt)) issue('expiresAt', PAST)
})

export const discountUpdateSchema = z.object({
  name: name.optional(),
  expiresAt: expiresAt.optional(),
  active: z.boolean().optional()
}).refine(v => v.name !== undefined || v.expiresAt !== undefined || v.active !== undefined, { error: 'Nothing to change.' })

// ---------- Rows ----------

const COLUMNS = `${DISCOUNT_COLUMNS}, created_by, created_at`
type Row = DiscountCodeRow & { created_by: string; created_at: string; discount_redemptions?: { count: number }[] }

const toCode = (r: Row): AdminDiscountCode => ({
  id: r.id, name: r.name, code: r.code, ...termsOf(r), expiresAt: r.expires_at, active: r.active,
  createdBy: r.created_by, createdAt: r.created_at, timesUsed: Number(r.discount_redemptions?.[0]?.count ?? 0) || 0
})

/** What the audit log says about a code. */
const codeDetail = (c: AdminDiscountCode) => ({
  code: c.code, name: c.name, discount: `${discountValueText(c)}, ${discountDurationText(c)}`,
  expires: c.expiresAt ? c.expiresAt.slice(0, 10) : 'never', status: c.active ? 'on' : 'off'
})

// ---------- What staff do ----------

/** Every code, newest first, with how many customers used it. */
export async function listDiscountCodes(event: H3Event): Promise<AdminDiscountCode[]> {
  const { data, error } = await useAdminSupabase(event).from('discount_codes')
    .select(`${COLUMNS}, discount_redemptions(count)`).order('created_at', { ascending: false }).limit(1000)
  if (error) dbError(error, 'list discount codes')
  return (data as Row[]).map(toCode)
}

export async function createDiscountCode(event: H3Event, staff: Staff, input: z.output<typeof discountCreateSchema>): Promise<AdminDiscountCode> {
  const { data, error } = await useAdminSupabase(event).from('discount_codes').insert({
    name: input.name, code: input.code, kind: input.kind,
    percent_off: input.kind === 'percent' ? input.value : null,
    amount_off_cents: input.kind === 'amount' ? Math.round(input.value * 100) : null,
    duration: input.duration, duration_months: input.duration === 'repeating' ? input.months : null,
    expires_at: input.expiresAt, created_by: staff.email
  }).select(COLUMNS).single()
  if (error?.code === '23505') throw createError({ statusCode: 409, message: `The code ${input.code} already exists. Please pick another one.` })
  if (error) dbError(error, 'create discount code')
  const code = toCode(data as Row)
  await logAdmin(event, staff, 'discount.create', null, codeDetail(code))
  return code
}

/** Rename a code, move its last day, or switch it off or on. Plans already started with it keep their discount. */
export async function updateDiscountCode(event: H3Event, staff: Staff, id: string, input: z.output<typeof discountUpdateSchema>): Promise<AdminDiscountCode> {
  // A last day in the past is only refused when it is being changed: an expired code can still be renamed or switched off.
  if (input.expiresAt !== undefined && !inFuture(input.expiresAt)) throw createError({ statusCode: 422, message: PAST })
  const { data, error } = await useAdminSupabase(event).from('discount_codes').update({
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.expiresAt !== undefined ? { expires_at: input.expiresAt } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    updated_at: new Date().toISOString()
  }).eq('id', id).select(`${COLUMNS}, discount_redemptions(count)`).maybeSingle()
  if (error) dbError(error, 'update discount code')
  if (!data) throw createError({ statusCode: 404, message: 'This code no longer exists.' })
  const code = toCode(data as Row)
  await logAdmin(event, staff, 'discount.update', null, codeDetail(code))
  return code
}
