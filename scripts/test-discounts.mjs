// Checks the discount code maths, wording and the "one code per checkout" request shape. Run: node scripts/test-discounts.mjs
// The database side (one discount per customer for life, discounted renewals) is in test-discounts-sql.mjs.
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'discounts-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/discounts.ts'; export { PLANS, chargeAmount } from './shared/utils/plans.ts'; export { checkoutSchema, startTrialSchema, promoCheckSchema } from './shared/utils/schemas.ts'; export * from './shared/utils/xmas.ts'; export * from './shared/utils/scanLeadOffer.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  DISCOUNT_CODE_PATTERN, DISCOUNT_DURATIONS, DISCOUNT_KINDS, PLANS, SCAN_LEAD_OFFER_CODE, XMAS_CODE, XMAS_ENDS_AT, XMAS_PERCENT, addMonths, chargeAmount,
  checkoutSchema, discountApplies, discountCoupon, discountDetail, discountDurationText, discountLabel, discountState, discountValueText, discountedCents,
  newDiscountCode, normalizeCode, planChargeCents, promoCheckSchema, scanLeadOffer, startTrialSchema, xmasCountdown, xmasOn
} = await import(pathToFileURL(out).href)

const percent = (percentOff, duration = 'once', durationMonths = null) => ({ kind: 'percent', percentOff, amountOffCents: null, duration, durationMonths })
const amount = (amountOffCents, duration = 'once', durationMonths = null) => ({ kind: 'amount', percentOff: null, amountOffCents, duration, durationMonths })

// ---------- The price ----------
assert.equal(discountedCents(9900, percent(20)), 7920)
assert.equal(discountedCents(4900, percent(20)), 3920)
assert.equal(discountedCents(94800, percent(50)), 47400, 'a yearly payment')
assert.equal(discountedCents(4900, percent(100)), 0)
assert.equal(discountedCents(4900, percent(1)), 4851)
assert.equal(discountedCents(4999, percent(50)), 2499, 'half a cent off is rounded up (2500 off), like the database does')
assert.equal(discountedCents(4900, percent(33)), 3283)
assert.equal(discountedCents(4900, amount(1000)), 3900)
assert.equal(discountedCents(4900, amount(999)), 3901)
assert.equal(discountedCents(4900, amount(4900)), 0)
assert.equal(discountedCents(4900, amount(999900)), 0, 'never below zero')
// Whatever staff make, a customer never pays more than the plan's price and never less than nothing.
for (const id of Object.keys(PLANS)) {
  for (const cycle of ['monthly', 'yearly']) {
    const full = chargeAmount(id, cycle) * 100
    for (let p = 1; p <= 100; p++) {
      const due = discountedCents(full, percent(p))
      assert.ok(Number.isInteger(due) && due >= 0 && due < full, `${id} ${cycle} at ${p}%`)
    }
    for (const off of [1, 500, 4900, 100000]) {
      const due = discountedCents(full, amount(off))
      assert.ok(Number.isInteger(due) && due >= 0 && due < full, `${id} ${cycle} at -${off}`)
    }
  }
}
console.log('✓ the discounted price')

// ---------- The words ----------
assert.equal(discountValueText(percent(20)), '20% off')
assert.equal(discountValueText(amount(1000)), 'US$10 off', 'never a bare $: that is also the Hong Kong and the Taiwan dollar')
assert.equal(discountValueText(amount(999)), 'US$9.99 off')
assert.equal(discountValueText(amount(1950)), 'US$19.50 off', 'cents are written with two digits')
assert.equal(discountDurationText(percent(20)), 'first payment only')
assert.equal(discountDurationText(percent(20, 'repeating', 3)), '3 months')
assert.equal(discountDurationText(percent(20, 'repeating', 1)), '1 month')
assert.equal(discountDurationText(percent(20, 'forever')), 'every payment')
assert.equal(discountLabel(percent(20)), '20% off your first payment')
assert.equal(discountLabel(amount(1000, 'repeating', 3)), 'US$10 off for 3 months')
assert.equal(discountLabel(amount(1000, 'repeating', 1)), 'US$10 off for 1 month')
assert.equal(discountLabel(percent(15, 'forever')), '15% off every payment')
assert.equal(discountDetail('SAVE20', 1980), 'Code SAVE20 (-$19.80)')
assert.equal(discountDetail('TEN', 1000), 'Code TEN (-$10.00)')
assert.deepEqual([...DISCOUNT_KINDS], ['percent', 'amount'])
assert.deepEqual([...DISCOUNT_DURATIONS], ['once', 'repeating', 'forever'])
console.log('✓ the wording')

// ---------- Codes ----------
assert.equal(normalizeCode('  save 20 '), 'SAVE20')
assert.equal(normalizeCode('welcome-2027'), 'WELCOME-2027')
assert.equal(normalizeCode('   '), '')
for (const ok of ['SAVE20', 'ABC', 'WELCOME-2027', 'A_B', '2027SALE', 'A'.repeat(24)]) assert.ok(DISCOUNT_CODE_PATTERN.test(ok), ok)
for (const bad of ['', 'AB', 'save20', '-SAVE', '_SAVE', 'SAVE 20', 'SAVE%', 'A'.repeat(25), 'ÉTÉ2027']) assert.ok(!DISCOUNT_CODE_PATTERN.test(bad), bad)
const made = new Set(Array.from({ length: 200 }, newDiscountCode))
for (const c of made) {
  assert.ok(DISCOUNT_CODE_PATTERN.test(c) && c.length === 8, `generated code ${c}`)
  assert.ok(!/[O0I1]/.test(c), 'no letters and digits that look alike')
}
assert.ok(made.size > 195, 'generated codes differ')
console.log('✓ codes')

// ---------- Can it be used ----------
const now = Date.parse('2027-03-10T12:00:00Z')
assert.equal(discountState({ active: true, expiresAt: null }, now), 'active')
assert.equal(discountState({ active: true, expiresAt: '2027-03-10T12:00:01Z' }, now), 'active')
assert.equal(discountState({ active: true, expiresAt: '2027-03-10T12:00:00Z' }, now), 'expired')
assert.equal(discountState({ active: true, expiresAt: '2027-01-01T00:00:00Z' }, now), 'expired')
assert.equal(discountState({ active: false, expiresAt: null }, now), 'off')
assert.equal(discountState({ active: false, expiresAt: '2027-01-01T00:00:00Z' }, now), 'off', 'switched off comes first')
console.log('✓ active, expired, switched off')

// ---------- How long it lasts ----------
assert.equal(addMonths('2027-01-15T10:30:00.000Z', 1), '2027-02-15T10:30:00.000Z')
assert.equal(addMonths('2027-01-31T10:30:00.000Z', 1), '2027-02-28T10:30:00.000Z', 'a shorter month ends on its last day')
assert.equal(addMonths('2028-01-31T10:30:00.000Z', 1), '2028-02-29T10:30:00.000Z', 'a leap year')
assert.equal(addMonths('2027-11-30T00:00:00.000Z', 3), '2028-02-29T00:00:00.000Z')
assert.equal(addMonths('2027-03-10T00:00:00.000Z', 12), '2028-03-10T00:00:00.000Z')
assert.equal(addMonths(Date.parse('2027-12-31T23:59:59.000Z'), 36), '2030-12-31T23:59:59.000Z')

assert.equal(discountApplies({ endsAt: null }, '2030-01-01T00:00:00Z'), true, 'no end date')
assert.equal(discountApplies({ endsAt: '2027-04-10T00:00:00Z' }, '2027-04-09T23:59:59Z'), true)
assert.equal(discountApplies({ endsAt: '2027-04-10T00:00:00Z' }, '2027-04-10T00:00:00Z'), false, 'a payment at the very moment it ends is full price')
assert.equal(discountApplies({ endsAt: '2027-04-10T00:00:00Z' }, null), true, 'no date asked: the code is still on the plan')

// "First payment only" with Stripe is a coupon of one month from the start of the plan (see stripeCouponFor):
// it covers the first payment whether that comes at once or when the 7-day trial ends, and not the second one.
const started = '2027-03-10T09:00:00.000Z'
const day = 86400_000
const once = { ...percent(20), endsAt: addMonths(started, 1) }
const firstAfterTrial = new Date(Date.parse(started) + 7 * day).toISOString()
assert.equal(planChargeCents('growth', 'monthly', once, started), 7920, 'paid at once')
assert.equal(planChargeCents('growth', 'monthly', once, firstAfterTrial), 7920, 'paid when the trial ends')
assert.equal(planChargeCents('growth', 'monthly', once, addMonths(started, 1)), 9900, 'the second payment of a plan paid at once')
assert.equal(planChargeCents('growth', 'monthly', once, addMonths(firstAfterTrial, 1)), 9900, 'the second payment after a trial')
// Three months: three monthly payments, with or without a trial in front.
const three = { ...amount(1000, 'repeating', 3), endsAt: addMonths(started, 3) }
for (const first of [started, firstAfterTrial]) {
  const paid = [0, 1, 2, 3, 4].map(n => planChargeCents('starter', 'monthly', three, addMonths(first, n)))
  assert.deepEqual(paid, [3900, 3900, 3900, 4900, 4900])
}
assert.equal(planChargeCents('agency', 'yearly', { ...percent(50, 'forever'), endsAt: null }, '2040-01-01T00:00:00Z'), 119400)
assert.equal(planChargeCents('agency', 'yearly', null, started), 238800, 'no code: the plan\'s price')
assert.equal(planChargeCents('agency', 'monthly', undefined, null), 24900)
console.log('✓ how long a discount lasts')

// ---------- "First month only": the Christmas code ----------
// 50% off the first month. On a monthly plan that is half the first payment. On a yearly plan, paid twelve months
// at once, it is half of ONE month (a twelfth of the payment), never half the year.
const firstMonth = (percentOff = 50) => ({ ...percent(percentOff), firstMonth: true })
assert.equal(discountedCents(4900, firstMonth()), 2450, 'no cycle given: a monthly payment')
assert.equal(discountedCents(4900, firstMonth(), 'monthly'), 2450)
assert.equal(discountedCents(94800, firstMonth(), 'yearly'), 90850, '$948 a year is $79 a month: $39.50 off')
assert.equal(discountedCents(94800, percent(50), 'yearly'), 47400, 'a code without "first month" still takes its percentage off the whole payment')
assert.equal(discountedCents(94800, amount(1000), 'yearly'), 93800, 'an amount is the same on every cycle')
const xmasCode = { ...firstMonth(), endsAt: addMonths(started, 1) }
const paidWith = (plan, cycle, at = firstAfterTrial) => planChargeCents(plan, cycle, xmasCode, at)
assert.deepEqual(['starter', 'growth', 'agency'].map(plan => paidWith(plan, 'monthly')), [2450, 4950, 12450], 'monthly: half the first payment')
assert.deepEqual(['starter', 'growth', 'agency'].map(plan => chargeAmount(plan, 'yearly') * 100 - paidWith(plan, 'yearly')), [1950, 3950, 9950], 'yearly: $19.50, $39.50 and $99.50 off, half of one month')
for (const plan of Object.keys(PLANS)) {
  assert.equal(chargeAmount(plan, 'yearly') * 100 - paidWith(plan, 'yearly'), Math.round(chargeAmount(plan, 'yearly') * 100 / 12 / 2), `${plan} yearly: half of a twelfth`)
  // The second payment, and every one after it, is the full price: a month later on monthly, a year later on yearly.
  assert.equal(paidWith(plan, 'monthly', addMonths(firstAfterTrial, 1)), chargeAmount(plan, 'monthly') * 100, `${plan}: the second month is full price`)
  assert.equal(paidWith(plan, 'monthly', addMonths(firstAfterTrial, 2)), chargeAmount(plan, 'monthly') * 100)
  assert.equal(paidWith(plan, 'yearly', addMonths(firstAfterTrial, 12)), chargeAmount(plan, 'yearly') * 100, `${plan}: the second year is full price`)
}
assert.equal(discountDurationText(firstMonth()), 'first month only')
assert.equal(discountLabel(firstMonth()), '50% off your first month')
assert.equal(discountValueText(firstMonth()), '50% off')

// The Stripe coupon. Monthly: the code's own percentage coupon. Yearly: a fixed amount for that plan, because a
// percentage coupon would come off the whole year.
const coupon = (plan, cycle, terms = firstMonth()) => discountCoupon({ id: 'abc', ...terms }, plan, cycle)
assert.deepEqual(coupon('growth', 'monthly'), { id: 'promo_abc', percentOff: 50, amountOffCents: null })
assert.deepEqual(coupon('starter', 'yearly'), { id: 'promo_abc_y1950', percentOff: null, amountOffCents: 1950 })
assert.deepEqual(coupon('growth', 'yearly'), { id: 'promo_abc_y3950', percentOff: null, amountOffCents: 3950 })
assert.deepEqual(coupon('agency', 'yearly'), { id: 'promo_abc_y9950', percentOff: null, amountOffCents: 9950 })
assert.deepEqual(coupon('growth', 'yearly', percent(20)), { id: 'promo_abc', percentOff: 20, amountOffCents: null }, 'other codes keep their one coupon')
assert.deepEqual(coupon('growth', 'yearly', amount(1000, 'repeating', 3)), { id: 'promo_abc', percentOff: null, amountOffCents: 1000 })
// A customer who changes plan during the free trial, before anything is paid: the coupon on the plan has to be the
// one for the new plan (billing/stripe.ts changes it whenever the two differ), or monthly's 50% would come off a year.
for (const from of Object.keys(PLANS)) {
  for (const to of Object.keys(PLANS)) {
    const [before, after] = [coupon(from, 'monthly'), coupon(to, 'yearly')]
    assert.notEqual(before.id, after.id, `${from} monthly to ${to} yearly needs another coupon`)
    assert.equal(after.amountOffCents, chargeAmount(to, 'yearly') * 100 - paidWith(to, 'yearly'), 'the coupon takes off what the customer was told')
    assert.equal(coupon(to, 'monthly').id, before.id, 'monthly to monthly: the same coupon')
    if (from !== to) assert.notEqual(coupon(from, 'yearly').id, after.id, 'each yearly plan has its own coupon')
  }
}
console.log('✓ "first month only": half of one month, on monthly and on yearly plans')

// ---------- The Christmas promotion: when it is on ----------
const end = Date.parse(XMAS_ENDS_AT)
assert.equal(XMAS_ENDS_AT, '2027-01-03T16:00:00.000Z', 'the end of 3 January 2027 in Hong Kong (UTC+8)')
assert.equal(new Date(end - 1000).toLocaleString('en-GB', { timeZone: 'Asia/Hong_Kong', hour12: false }), '03/01/2027, 23:59:59')
assert.deepEqual([XMAS_CODE, XMAS_PERCENT], ['XMAS50', 50])
assert.ok(DISCOUNT_CODE_PATTERN.test(XMAS_CODE))
assert.equal(xmasOn(Date.parse('2026-12-23T00:00:00Z')), true)
assert.equal(xmasOn(end - 1), true)
assert.equal(xmasOn(end), false, 'over at the very moment it ends')
assert.equal(xmasOn(Date.parse('2027-01-04T00:00:00+08:00')), false, '4 January in Hong Kong')
// The website and the code stop at the same moment: the bar is never shown for a code that is refused.
assert.equal(discountState({ active: true, expiresAt: XMAS_ENDS_AT }, end - 1), 'active')
assert.equal(discountState({ active: true, expiresAt: XMAS_ENDS_AT }, end), 'expired')
const left = (d, h, m, sec) => xmasCountdown(end - (((d * 24 + h) * 60 + m) * 60 + sec) * 1000)
assert.deepEqual(left(11, 4, 12, 33), { days: 11, clock: '04:12:33' })
assert.deepEqual(left(1, 0, 0, 0), { days: 1, clock: '00:00:00' })
assert.deepEqual(left(0, 23, 59, 59), { days: 0, clock: '23:59:59' })
assert.deepEqual(xmasCountdown(end - 1), { days: 0, clock: '00:00:00' }, 'part of a second is not shown')
assert.deepEqual(xmasCountdown(end), { days: 0, clock: '00:00:00' })
assert.deepEqual(xmasCountdown(end + 5 * day), { days: 0, clock: '00:00:00' }, 'never below zero')
console.log('✓ the Christmas promotion ends with 3 January 2027, Hong Kong time')

// ---------- The pop-up of the free check: 50% during the promotion, 10% after it ----------
const hour = 3600_000
const at = ms => new Date(ms).toISOString()
assert.deepEqual(scanLeadOffer(end - 5 * day), { code: 'XMAS50', percent: 50, xmas: true, expiresAt: at(end - 4 * day) }, 'good for 24 hours')
assert.deepEqual(scanLeadOffer(end - 24 * hour), { code: 'XMAS50', percent: 50, xmas: true, expiresAt: at(end) })
assert.deepEqual(scanLeadOffer(end - 3 * hour), { code: 'XMAS50', percent: 50, xmas: true, expiresAt: at(end) }, 'never past the end of the promotion')
assert.deepEqual(scanLeadOffer(end - 1), { code: 'XMAS50', percent: 50, xmas: true, expiresAt: at(end) })
assert.deepEqual(scanLeadOffer(end), { code: 'SCAN10', percent: 10, xmas: false, expiresAt: at(end + 24 * hour) }, 'from 4 January: 10% again')
assert.deepEqual(scanLeadOffer(end + 30 * day), { code: SCAN_LEAD_OFFER_CODE, percent: 10, xmas: false, expiresAt: at(end + 31 * day) })
console.log('✓ the free check pop-up offers the Christmas code until the promotion ends, then 10% again')

// ---------- One code per checkout ----------
const checkout = v => checkoutSchema.safeParse({ plan: 'growth', cycle: 'monthly', ...v })
assert.equal(checkout({}).data.promoCode, undefined)
assert.equal(checkout({ promoCode: '' }).data.promoCode, undefined, 'an empty box is no code')
assert.equal(checkout({ promoCode: '   ' }).data.promoCode, undefined)
assert.equal(checkout({ promoCode: ' save20 ' }).data.promoCode, 'SAVE20')
assert.equal(checkout({ promoCode: ['SAVE20', 'TEN'] }).success, false, 'a list of codes is refused: one code per checkout')
assert.equal(checkout({ promoCode: { code: 'SAVE20' } }).success, false)
assert.equal(checkout({ promoCode: 'A'.repeat(61) }).success, false)
assert.equal(Object.keys(checkoutSchema.shape).filter(k => /promo|code|discount|coupon/i.test(k)).join(), 'promoCode', 'the request has one place for a code')

const trial = v => startTrialSchema.safeParse({ plan: 'starter', wallet: 'apple', ...v })
assert.equal(trial({}).data.promoCode, undefined)
assert.equal(trial({ promoCode: 'welcome-2027' }).data.promoCode, 'WELCOME-2027')
assert.equal(trial({ promoCode: ['A', 'B'] }).success, false)

assert.equal(promoCheckSchema.safeParse({ code: ' save 20' }).data.code, 'SAVE20')
assert.equal(promoCheckSchema.safeParse({ code: '  ' }).success, false)
assert.equal(promoCheckSchema.safeParse({ code: '  ' }).error.issues[0].message, 'Please enter your code.')
assert.equal(promoCheckSchema.safeParse({}).success, false)
assert.equal(promoCheckSchema.safeParse({ code: ['SAVE20'] }).success, false)
console.log('✓ one code per checkout')

console.log('All discount code checks passed.')
