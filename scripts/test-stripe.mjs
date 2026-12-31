// Checks who a payment receipt goes to, and what the "your free trial has started" email says. Run: node scripts/test-stripe.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'stripe-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/loginMethod.ts'; export { checkoutSchema, subscribeNowSchema } from './shared/utils/schemas.ts'; export { payNowCents } from './shared/utils/discounts.ts'; export { translatePhrase } from './shared/utils/phrases.ts'; export * from './shared/utils/checkoutNote.ts'; export { planChangeWaits, waitingPlan, comingPlan, waitingPlanHolds } from './shared/utils/plans.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { usesPasswordLogin, checkoutSchema, subscribeNowSchema, payNowCents, translatePhrase, trialFirstPaymentDay, planChangeWaits, waitingPlan, comingPlan, waitingPlanHolds } = await import(pathToFileURL(out).href)

// Signed up on our site: the receipt goes to the account email.
assert.equal(usesPasswordLogin({ app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { signup_method: 'password' } }), true)
// Older email sign-ups have no mark and no stored name.
assert.equal(usesPasswordLogin({ app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {} }), true)
// Google keeps its own provider.
assert.equal(usesPasswordLogin({ app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { full_name: 'A B' } }), false)
// Facebook, LINE and Naver sign in through an email link, so they look like "email" users, but they always store a name.
assert.equal(usesPasswordLogin({ app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: 'A B' } }), false)
// A person who signed up by email and later also connected Google still paid with the account they registered.
assert.equal(usesPasswordLogin({ app_metadata: { provider: 'email', providers: ['email', 'google'] }, user_metadata: { signup_method: 'password' } }), true)
// No metadata at all: treated as a password account, so the receipt still reaches the account email.
assert.equal(usesPasswordLogin({}), true)
console.log('✓ receipts go to the account email for email sign-ups, and to the Stripe email for social logins')

// The checkout request: a plan is needed, the cycle defaults to monthly, the trial is on unless asked to skip.
assert.deepEqual(checkoutSchema.parse({ plan: 'growth' }), { plan: 'growth', cycle: 'monthly', subscribeNow: false })
assert.equal(checkoutSchema.parse({ plan: 'agency', cycle: 'yearly', subscribeNow: true, domain: 'https://Shop.com/page' }).domain, 'shop.com')
assert.equal(checkoutSchema.safeParse({ plan: 'gold' }).success, false)
assert.equal(checkoutSchema.safeParse({}).success, false)
assert.equal(checkoutSchema.parse({ plan: 'growth', timeZone: 'Asia/Seoul' }).timeZone, 'Asia/Seoul')
console.log('✓ checkout request is validated')

// Ending a free trial early ("pay now"). The request must carry the amount the customer read in the confirmation
// box: a press that sends nothing (a page loaded before the box existed) is refused, so it can never charge.
// A page loaded before the box existed sends nothing at all: it is refused in words a customer can act on.
for (const old of [undefined, {}]) {
  const refused = subscribeNowSchema.safeParse(old)
  assert.equal(refused.success, false)
  assert.equal(refused.error.issues[0].message, 'Please reload this page and confirm the payment again.')
}
assert.equal(subscribeNowSchema.safeParse({ amountCents: '2450' }).success, false)
assert.equal(subscribeNowSchema.safeParse({ amountCents: 24.5 }).success, false)
assert.deepEqual(subscribeNowSchema.parse({ amountCents: 2450 }), { amountCents: 2450 })
// The amount itself: the plan's price, less its promo code. The box shows it and the server compares it.
const half = { kind: 'percent', percentOff: 50, amountOffCents: null, duration: 'once', durationMonths: null, firstMonth: true, endsAt: null }
assert.equal(payNowCents({ plan: 'starter', billingCycle: 'monthly', discount: null }), 4900)
assert.equal(payNowCents({ plan: 'starter', billingCycle: 'monthly', discount: half }), 2450)
// A "first month" code on a yearly plan takes its percentage off one month, not off the year.
assert.equal(payNowCents({ plan: 'starter', billingCycle: 'yearly', discount: null }) - payNowCents({ plan: 'starter', billingCycle: 'yearly', discount: half }),
  Math.round(payNowCents({ plan: 'starter', billingCycle: 'yearly', discount: null }) / 12 / 2))
console.log('✓ paying now needs the amount the customer saw, and the amount follows the plan and its code')

// Our note on Stripe's page names the day of the first payment. It is the visitor's day, not the server's: a trial
// started at 2am on 23 Dec in Seoul (still 22 Dec for the server) is first charged on 30 Dec, as Stripe's page says.
const twoAmInSeoul = new Date('2026-12-22T17:00:00Z')
assert.equal(trialFirstPaymentDay(twoAmInSeoul, 7, 'en', 'Asia/Seoul'), 'Dec 30, 2026')
assert.equal(trialFirstPaymentDay(twoAmInSeoul, 7, 'ko', 'Asia/Seoul'), '2026년 12월 30일')
assert.equal(trialFirstPaymentDay(twoAmInSeoul, 7, 'en', 'America/New_York'), 'Dec 29, 2026')
// No time zone, or one that does not exist: the server's own day, never an error.
assert.equal(trialFirstPaymentDay(twoAmInSeoul, 7, 'en'), 'Dec 29, 2026')
assert.equal(trialFirstPaymentDay(twoAmInSeoul, 7, 'en', 'Mars/Base'), 'Dec 29, 2026')
console.log('✓ the first payment day on Stripe\'s page is the visitor\'s own day')

// A smaller plan on the same billing cycle waits for the renewal: the customer keeps what they paid for until then.
assert.equal(planChangeWaits('active', 'growth', 'monthly', 'starter', 'monthly'), true)
assert.equal(planChangeWaits('active', 'agency', 'yearly', 'growth', 'yearly'), true)
// Everything else starts at once: a bigger plan, a move between monthly and yearly, the same plan, and any change
// during a free trial (nothing was paid yet) or on a plan that is not running.
assert.equal(planChangeWaits('active', 'starter', 'monthly', 'growth', 'monthly'), false, 'a bigger plan')
assert.equal(planChangeWaits('active', 'growth', 'monthly', 'starter', 'yearly'), false, 'another billing cycle')
assert.equal(planChangeWaits('active', 'growth', 'monthly', 'growth', 'monthly'), false, 'the same plan')
assert.equal(planChangeWaits('trialing', 'growth', 'monthly', 'starter', 'monthly'), false, 'a free trial')
assert.equal(planChangeWaits('past_due', 'growth', 'monthly', 'starter', 'monthly'), false, 'a payment that failed')
assert.equal(planChangeWaits('active', null, 'monthly', 'starter', 'monthly'), false, 'no plan to keep')

// What is written on the account while it waits: the smaller plan and the day it starts (the end of the paid period).
const renewal = '2027-02-01T00:00:00.000Z'
const before = Date.parse('2027-01-15T00:00:00Z')
const row = { plan: 'growth', status: 'active', billing_cycle: 'monthly', cancel_at_period_end: false, pending_plan: 'starter', pending_from: renewal }
assert.equal(waitingPlan(row), 'starter')
assert.equal(waitingPlan({ ...row, pending_plan: null }), null)
assert.equal(waitingPlan({ ...row, pending_from: null }), null, 'a plan without a day does not count')
assert.equal(waitingPlan({ ...row, pending_plan: 'gold' }), null)
assert.equal(waitingPlan(null), null)
// The customer is shown it, and held to it, only while the plan runs and is not set to end.
assert.equal(comingPlan(row), 'starter')
assert.equal(comingPlan({ ...row, cancel_at_period_end: true }), null, 'a plan that ends never reaches its renewal')
assert.equal(comingPlan({ ...row, status: 'canceled' }), null)

// Stripe bills the smaller plan from the moment it is asked for. Copying Stripe's subscription must leave the account
// on the plan it paid for until the renewal, and move it to the smaller plan from then on.
const billed = { plan: 'starter', cycle: 'monthly', status: 'active', periodEnd: renewal }
assert.equal(waitingPlanHolds(row, billed, before), true, 'before the renewal the paid plan stays')
assert.equal(waitingPlanHolds(row, { ...billed, periodEnd: '2027-03-01T00:00:00.000Z' }, Date.parse('2027-02-01T00:00:05Z')), false, 'the renewal has come')
assert.equal(waitingPlanHolds(row, { ...billed, periodEnd: '2027-03-01T00:00:00.000Z' }, before), false, 'a new period in Stripe counts even if our clock is behind')
assert.equal(waitingPlanHolds(row, billed, Date.parse('2027-02-01T00:00:01Z')), false, 'the day has passed')
assert.equal(waitingPlanHolds(row, { ...billed, plan: 'growth' }, before), false, 'Stripe bills the paid plan again: the change was dropped')
assert.equal(waitingPlanHolds(row, { ...billed, plan: 'agency' }, before), false, 'Stripe bills another plan')
assert.equal(waitingPlanHolds(row, { ...billed, cycle: 'yearly' }, before), false, 'the billing cycle changed')
assert.equal(waitingPlanHolds(row, { ...billed, status: 'canceled' }, before), false, 'the plan ended')
assert.equal(waitingPlanHolds(row, { ...billed, status: 'past_due' }, before), false)
assert.equal(waitingPlanHolds({ ...row, pending_plan: null, pending_from: null }, billed, before), false, 'nothing was waiting')
assert.equal(waitingPlanHolds(null, billed, before), false)
console.log('✓ a smaller plan waits for the renewal, and the paid plan stays until then')

// The "your free trial has started" email. Nothing is sent: the request to Resend is caught here and read.
const mailOut = join(mkdtempSync(join(tmpdir(), 'stripe-mail-')), 'bundle.mjs')
await build({ stdin: { contents: "export { sendTrialStartedEmail } from './server/services/email.service.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: mailOut, logLevel: 'error' })
const { sendTrialStartedEmail } = await import(pathToFileURL(mailOut).href)
const sent = []
globalThis.useRuntimeConfig = () => ({ resend: { apiKey: 'test-key', from: 'PostingExpress.ai <hello@postingexpress.ai>' }, billingEmail: 'billing@postingexpress.ai' })
globalThis.debugLog = () => {}
globalThis.$fetch = async (url, options) => { sent.push({ url, ...options.body }) }
// The email's sentences go through stIn(language, '…') (server/utils/phrases.ts). Here it knows two sentences of a
// made-up language, enough to see that the email follows the language it is handed and escapes what it is given.
const madeUp = { 'Your 7-day free trial has started': 'Trial <begun>', 'Hi {name},': 'Hello {name}!' }
globalThis.stIn = (language, english, values) => translatePhrase(language === 'xx' ? madeUp : undefined, english, values)
const trial = {
  to: 'ann@example.com', name: 'Ann <b>', planName: 'Growth', cycle: 'monthly', amount: '$99.00', trialEnds: 'Dec 16, 2026',
  card: 'Visa ending 4242', dashboardUrl: 'https://www.postingexpress.ai/app', billingUrl: 'https://www.postingexpress.ai/app/billing'
}

await sendTrialStartedEmail(undefined, trial)
let mail = sent.pop()
assert.equal(mail.url, 'https://api.resend.com/emails')
assert.deepEqual(mail.to, ['ann@example.com'])
assert.equal(mail.from, 'PostingExpress.ai Billing <billing@postingexpress.ai>')
assert.equal(mail.reply_to, 'billing@postingexpress.ai')
assert.equal(mail.subject, 'Your 7-day free trial has started')
// Both the plain and the HTML version say: signed up, nothing charged, and what is charged by itself when the trial ends.
for (const body of [mail.text, mail.html]) {
  assert.match(body, /successfully signed up for the 7-day free trial of the PostingExpress\.ai Growth plan/)
  assert.match(body, /Nothing was charged today/)
  assert.match(body, /When your trial ends on Dec 16, 2026, your card \(Visa ending 4242\) is charged \$99\.00 automatically for the Growth plan, and then every month until you cancel/)
  assert.match(body, /Cancel before Dec 16, 2026/)
  assert.match(body, /https:\/\/www\.postingexpress\.ai\/app\/billing/)
}
assert.match(mail.text, /Plan: Growth \(monthly\)/)
assert.match(mail.text, /First payment: \$99\.00 on Dec 16, 2026/)
// A name is typed by the customer, so it must not be able to put HTML in the email.
assert.ok(mail.html.includes('Hi Ann &lt;b&gt;,') && !mail.html.includes('Ann <b>'))

// A yearly plan is charged once a year, and an unknown card and address are simply left out.
await sendTrialStartedEmail(undefined, { ...trial, cycle: 'yearly', amount: '$948.00', card: null, dashboardUrl: null, billingUrl: null })
mail = sent.pop()
assert.match(mail.text, /your card is charged \$948\.00 automatically for the Growth plan, and then every year until you cancel/)
assert.match(mail.text, /Plan: Growth \(yearly\)/)
assert.ok(!mail.text.includes('Card:') && !mail.text.includes('undefined') && !mail.text.includes('null'))
assert.ok(!mail.html.includes('<a ') && !mail.html.includes('undefined') && !mail.html.includes('null'))
console.log('✓ the trial email says what was picked, that nothing was charged, and what is charged when the trial ends')

// In another language: the sentences that have a translation are in it, the rest stay English, and a translation
// can no more put HTML in the email than a customer's name can.
await sendTrialStartedEmail(undefined, trial, 'xx')
mail = sent.pop()
assert.equal(mail.subject, 'Trial <begun>')
assert.ok(mail.text.startsWith('Hello Ann <b>!\n'))
assert.ok(mail.html.includes('>Trial &lt;begun&gt;</h1>') && mail.html.includes('Hello Ann &lt;b&gt;!') && !mail.html.includes('<begun>'))
assert.match(mail.text, /Nothing was charged today/)
console.log('✓ the trial email is written in the language it is handed')
console.log('stripe ok')
