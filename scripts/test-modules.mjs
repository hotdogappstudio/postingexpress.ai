// The modules the product is sold in (shared/utils/modules.ts): their prices, what a customer can pick, how the lines
// of a Stripe subscription are read, and what a change of modules does today and at the renewal.
// Plain rules, no database, no network, no payment.
//   npm run test:modules
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'modules-'))
const load = async (contents, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const m = await load("export * from './shared/utils/modules.ts'; export { entitlementsOf } from './shared/utils/entitlements.ts'; export { PLANS } from './shared/utils/plans.ts'; export { payNowCents, accountFullCents, discountCouponFor, discountCoupon } from './shared/utils/discounts.ts'; export { checkoutSchema, startTrialSchema, changeModulesSchema } from './shared/utils/schemas.ts'", 'modules')

const test = (name, run) => { run(); console.log(`✓ ${name}`) }
const pick = (scan, content, social = false) => ({ scan, content, social })
const SIZES = Object.keys(m.PLANS)

test('the prices are the ones the owner set on 29 December 2026', () => {
  assert.deepEqual(m.MODULES.scan.monthly, { starter: 15, growth: 30, agency: 129 })
  assert.deepEqual(m.MODULES.scan.yearly, { starter: 12, growth: 24, agency: 103 })
  for (const id of ['content', 'social']) {
    assert.deepEqual(m.MODULES[id].monthly, { starter: 9, growth: 18, agency: 36 })
    assert.deepEqual(m.MODULES[id].yearly, { starter: 7, growth: 14, agency: 29 })
  }
  // Paid yearly is 20% off the monthly price, rounded to the whole dollar.
  for (const id of Object.keys(m.MODULES)) for (const size of SIZES) assert.equal(m.MODULES[id].yearly[size], Math.round(m.MODULES[id].monthly[size] * 0.8), `${id} ${size}`)
  // All three together cost less than the plan sold before: $33 / $66 / $201 against $49 / $99 / $249.
  assert.deepEqual(SIZES.map(s => m.pickMonthlyPrice(pick(s, s, true), 'monthly')), [33, 66, 201])
  for (const size of SIZES) assert.ok(m.pickMonthlyPrice(pick(size, size, true), 'monthly') < m.PLANS[size].monthly)
})

test('a pick costs the sum of its modules, and a year is twelve months at the yearly price', () => {
  assert.equal(m.pickMonthlyPrice(pick('growth', 'starter'), 'monthly'), 39)
  assert.equal(m.pickChargeAmount(pick('growth', 'starter'), 'monthly'), 39)
  assert.equal(m.pickMonthlyPrice(pick('growth', 'starter'), 'yearly'), 31)
  assert.equal(m.pickChargeAmount(pick('growth', 'starter'), 'yearly'), 372)
  assert.equal(m.pickChargeAmount(pick(null, 'agency', true), 'monthly'), 72)
  assert.equal(m.pickChargeAmount(pick(null, null), 'monthly'), 0)
  assert.equal(m.lowestModulePrice('yearly'), 7)
  assert.equal(m.lowestModulePrice('monthly'), 9)
})

test('Social Publish has no size of its own: it is always the size of AI Content', () => {
  assert.deepEqual(m.pickParts(pick('starter', 'agency', true)), [
    { module: 'scan', size: 'starter' }, { module: 'content', size: 'agency' }, { module: 'social', size: 'agency' }
  ])
  assert.deepEqual(m.entitlementsOfPick(pick('starter', 'agency', true)), { scan: 'starter', content: 'agency', social: 'agency', account: 'agency' })
  assert.deepEqual(m.entitlementsOfPick(pick('growth', null, true)), { scan: 'growth', content: null, social: null, account: 'growth' })
  assert.deepEqual(m.pickColumns(pick('growth', 'starter')), { billing_model: 'modules', plan: 'growth', scan_size: 'growth', content_size: 'starter', social_held: false })
  // What the columns say is read back as the same pick.
  for (const p of [pick('growth', 'starter'), pick(null, 'agency', true), pick('agency', null)]) {
    assert.ok(m.samePick(m.pickOf(m.entitlementsOf(m.pickColumns(p))), p))
  }
  assert.equal(m.pickName(pick('growth', 'starter', true)), 'SEO & GEO Scan Growth + AI Content Explore + Social Publish Explore')
})

test('what can be bought: Scan, AI Content or both; Social Publish only once it is on sale', () => {
  assert.equal(m.pickProblem(pick(null, null)), 'empty')
  assert.equal(m.pickProblem(pick('starter', null)), null)
  assert.equal(m.pickProblem(pick(null, 'growth')), null)
  assert.equal(m.pickProblem(pick('agency', 'starter')), null)
  assert.equal(m.pickProblem(pick('starter', null, true)), 'social-needs-content')
  assert.equal(m.moduleOnSale('social'), false, 'Social Publish goes on sale in the change that opens its tab')
  assert.equal(m.pickProblem(pick(null, 'growth', true)), 'not-on-sale')
  // Anything from outside that is not a size counts as not taken, and Social Publish never stands without AI Content.
  assert.deepEqual(m.cleanPick({ scan: 'gold', content: 'growth', social: '1' }), pick(null, 'growth', true))
  assert.deepEqual(m.cleanPick({ scan: 'starter', social: true }), pick('starter', null, false))
  assert.deepEqual(m.cleanPick(null), pick(null, null))
})

test('a request to start a plan names modules, or (while they are on sale) an old plan', () => {
  assert.deepEqual(m.checkoutSchema.parse({ modules: { scan: 'growth' } }).modules, pick('growth', null))
  assert.deepEqual(m.checkoutSchema.parse({ plan: 'growth' }), { plan: 'growth', cycle: 'monthly', subscribeNow: false })
  assert.equal(m.checkoutSchema.safeParse({}).success, false)
  assert.equal(m.checkoutSchema.safeParse({ modules: { scan: 'gold' } }).success, false)
  assert.equal(m.startTrialSchema.safeParse({ wallet: 'apple' }).success, false)
  assert.equal(m.startTrialSchema.safeParse({ wallet: 'apple', modules: { content: 'starter' } }).success, true)
  assert.deepEqual(m.changeModulesSchema.parse({ modules: { content: 'agency', social: true }, cycle: 'yearly' }), { modules: pick(null, 'agency', true), cycle: 'yearly' })
  assert.equal(m.changeModulesSchema.safeParse({ modules: { scan: 'starter' } }).success, false, 'the cycle is always named')
})

test('a Stripe price is read from its lookup key, then from its own notes, and never guessed', () => {
  assert.equal(m.moduleLookupKey('scan', 'growth', 'yearly'), 'scan_growth_yearly')
  assert.deepEqual(m.billedLine({ lookup_key: 'scan_growth_yearly' }), { kind: 'module', module: 'scan', size: 'growth', cycle: 'yearly' })
  assert.deepEqual(m.billedLine({ lookup_key: 'growth_yearly' }), { kind: 'plan', plan: 'growth', cycle: 'yearly' })
  // A price that lost its key to a newer one still says what it is.
  assert.deepEqual(m.billedLine({ lookup_key: null, metadata: { module: 'content', size: 'starter', cycle: 'monthly' } }), { kind: 'module', module: 'content', size: 'starter', cycle: 'monthly' })
  assert.deepEqual(m.billedLine({ lookup_key: null, metadata: { plan: 'agency', cycle: 'monthly' } }), { kind: 'plan', plan: 'agency', cycle: 'monthly' })
  for (const price of [null, {}, { lookup_key: 'gold_monthly' }, { lookup_key: 'scan_gold_monthly' }, { lookup_key: 'scan_growth' }, { lookup_key: 'scan_growth_weekly' }, { lookup_key: 'starter' }, { metadata: { plan: 'starter' } }]) {
    assert.equal(m.billedLine(price), null, JSON.stringify(price))
  }
  // Every module price has a key of three parts and every plan price one of two: the two are never mistaken.
  for (const id of Object.keys(m.MODULES)) for (const size of SIZES) for (const cycle of ['monthly', 'yearly']) {
    assert.deepEqual(m.billedLine({ lookup_key: m.moduleLookupKey(id, size, cycle) }), { kind: 'module', module: id, size, cycle })
  }
})

test('the lines of a subscription make one plan or one pick, or nothing at all', () => {
  const line = key => m.billedLine({ lookup_key: key })
  assert.deepEqual(m.billedOf([line('growth_monthly')]), { kind: 'plan', plan: 'growth', cycle: 'monthly' })
  assert.deepEqual(m.billedOf([line('scan_growth_monthly')]), { kind: 'modules', pick: pick('growth', null), cycle: 'monthly' })
  assert.deepEqual(m.billedOf([line('content_starter_yearly'), line('scan_agency_yearly')]), { kind: 'modules', pick: pick('agency', 'starter'), cycle: 'yearly' })
  assert.deepEqual(m.billedOf([line('scan_starter_monthly'), line('content_growth_monthly'), line('social_growth_monthly')]), { kind: 'modules', pick: pick('starter', 'growth', true), cycle: 'monthly' })
  const refused = {
    'no line': [],
    'a price that is not ours': [line('scan_growth_monthly'), null],
    'only a price that is not ours': [null],
    'an old plan beside a module': [line('growth_monthly'), line('scan_growth_monthly')],
    'a module beside an old plan': [line('scan_growth_monthly'), line('growth_monthly')],
    'two old plans': [line('growth_monthly'), line('starter_monthly')],
    'one module twice': [line('scan_growth_monthly'), line('scan_starter_monthly')],
    'monthly and yearly together': [line('scan_growth_monthly'), line('content_growth_yearly')],
    'Social Publish without AI Content': [line('scan_growth_monthly'), line('social_growth_monthly')],
    'Social Publish alone': [line('social_growth_monthly')],
    'Social Publish at another size than AI Content': [line('content_starter_monthly'), line('social_growth_monthly')]
  }
  for (const [why, lines] of Object.entries(refused)) assert.equal(m.billedOf(lines), null, why)
})

test('what a subscription writes about its pick is read back, and never as an old plan', () => {
  const meta = m.pickMetadata(pick('growth', 'starter'), 'yearly')
  assert.deepEqual(meta, { kind: 'modules', scan: 'growth', content: 'starter', social: '', cycle: 'yearly', plan: '' })
  assert.deepEqual(m.pickOfMetadata(meta), pick('growth', 'starter'))
  assert.deepEqual(m.pickOfMetadata(m.pickMetadata(pick(null, 'agency', true), 'monthly')), pick(null, 'agency', true))
  assert.equal(m.pickOfMetadata({ kind: 'plan', plan: 'growth', cycle: 'monthly' }), null)
  assert.equal(m.pickOfMetadata({ plan: 'growth' }), null)
  assert.equal(m.pickOfMetadata(null), null)
})

test('adding and moving up start today; removing and moving down wait for the renewal', () => {
  const change = (from, to) => m.pickChange(from, to)
  assert.deepEqual(change(pick('starter', null), pick('starter', 'starter')), { now: true, later: false }, 'a module added')
  assert.deepEqual(change(pick('starter', null), pick('growth', null)), { now: true, later: false }, 'a size up')
  assert.deepEqual(change(pick('starter', 'growth'), pick('starter', null)), { now: false, later: true }, 'a module removed')
  assert.deepEqual(change(pick('growth', null), pick('starter', null)), { now: false, later: true }, 'a size down')
  assert.deepEqual(change(pick('starter', null), pick(null, 'starter')), { now: true, later: true }, 'one added, one removed')
  assert.deepEqual(change(pick(null, 'starter'), pick(null, 'starter', true)), { now: true, later: false }, 'Social Publish added')
  assert.deepEqual(change(pick(null, 'starter', true), pick(null, 'growth', true)), { now: true, later: false }, 'AI Content up takes Social Publish up with it')
  assert.deepEqual(change(pick('growth', 'growth'), pick('growth', 'growth')), { now: false, later: false })

  // What the account holds from today: everything added or moved up; what is to go stays until the renewal.
  assert.deepEqual(m.pickNow(pick('starter', null), pick(null, 'starter')), pick('starter', 'starter'))
  assert.deepEqual(m.pickNow(pick('growth', 'starter'), pick('starter', 'agency')), pick('growth', 'agency'))
  assert.deepEqual(m.pickNow(pick('starter', 'starter', true), pick('starter', null)), pick('starter', 'starter', true), 'removing AI Content keeps it, and Social Publish, until the renewal')
  assert.deepEqual(m.pickNow(pick(null, 'starter', true), pick(null, 'growth')), pick(null, 'growth', true), 'Social Publish removed while AI Content moves up: it stays, at the new size, until the renewal')
  // Nothing an account holds is ever lost before the renewal.
  for (const a of SIZES) for (const b of [null, ...SIZES]) for (const c of [null, ...SIZES]) for (const d of [null, ...SIZES]) {
    const from = pick(a, b, true); const to = pick(c, d)
    const today = m.pickNow(from, to)
    assert.equal(m.pickChange(from, today).later, false, JSON.stringify([from, to]))
    assert.equal(m.pickChange(today, to).now, false, JSON.stringify([from, to]))
  }

  // A smaller size is set by staff, not by the customer. Removing a module is not a smaller size.
  assert.equal(m.pickShrinks(pick('growth', null), pick('starter', null)), true)
  assert.equal(m.pickShrinks(pick('growth', 'agency'), pick('growth', 'growth')), true)
  assert.equal(m.pickShrinks(pick('growth', 'agency'), pick('growth', null)), false)
  assert.equal(m.pickShrinks(pick('growth', null), pick('agency', 'starter')), false)
})

test('a change that waits: the account keeps what it paid for until the day its renewal comes', () => {
  const from = '2027-02-01T00:00:00Z'
  const before = Date.parse('2027-01-20T00:00:00Z')
  const row = { status: 'active', billing_cycle: 'monthly', cancel_at_period_end: false, pending_modules: { scan: 'growth', content: null, social: false }, pending_from: from }
  assert.deepEqual(m.waitingPick(row), pick('growth', null))
  assert.deepEqual(m.comingPick(row), pick('growth', null))
  assert.equal(m.comingPick({ ...row, cancel_at_period_end: true }), null, 'a plan that ends never reaches the renewal')
  assert.equal(m.waitingPick({ ...row, pending_from: null }), null)
  assert.equal(m.waitingPick({ ...row, pending_modules: null }), null)
  assert.equal(m.waitingPick({ ...row, pending_modules: { scan: null, content: null } }), null, 'an empty pick is not a change')
  assert.equal(m.waitingPick(null), null)

  const billed = { pick: pick('growth', null), cycle: 'monthly', status: 'active', periodEnd: from }
  assert.equal(m.waitingPickHolds(row, billed, before), true, 'Stripe bills what is coming, the account keeps what it has')
  assert.equal(m.waitingPickHolds(row, billed, Date.parse(from)), false, 'the day has come')
  assert.equal(m.waitingPickHolds(row, { ...billed, periodEnd: '2027-03-01T00:00:00Z' }, before), false, 'Stripe has renewed')
  assert.equal(m.waitingPickHolds(row, { ...billed, pick: pick('growth', 'starter') }, before), false, 'Stripe bills something else')
  assert.equal(m.waitingPickHolds(row, { ...billed, cycle: 'yearly' }, before), false)
  assert.equal(m.waitingPickHolds(row, { ...billed, status: 'past_due' }, before), false)
  assert.equal(m.waitingPickHolds({ ...row, pending_modules: null }, billed, before), false)
})

test('"pay now" and a first-month code work from what the account really holds', () => {
  const account = { plan: 'growth', billingCycle: 'monthly', billingModel: 'modules', modules: { scan: 'growth', content: 'starter', social: null } }
  assert.equal(m.accountFullCents(account), 3900)
  assert.equal(m.accountFullCents({ ...account, billingCycle: 'yearly' }), 37200)
  assert.equal(m.accountFullCents({ plan: 'growth', billingCycle: 'monthly' }), 9900, 'an old plan pays the plan')
  assert.equal(m.accountFullCents({ ...account, billingModel: 'plan' }), 9900)
  const half = { kind: 'percent', percentOff: 50, amountOffCents: null, duration: 'once', durationMonths: null, firstMonth: true, endsAt: null }
  assert.equal(m.payNowCents({ ...account, discount: half }), 1950)
  // On a yearly payment the percentage comes off one month, as a fixed amount with its own coupon.
  assert.equal(m.payNowCents({ ...account, billingCycle: 'yearly', discount: half }), 37200 - 1550)
  assert.deepEqual(m.discountCouponFor({ id: 'abc', ...half }, 37200, 'yearly'), { id: 'promo_abc_y1550', percentOff: null, amountOffCents: 1550 })
  assert.deepEqual(m.discountCouponFor({ id: 'abc', ...half }, 3900, 'monthly'), { id: 'promo_abc', percentOff: 50, amountOffCents: null })
  // The plans sold before are worked out as they always were.
  assert.deepEqual(m.discountCoupon({ id: 'abc', ...half }, 'starter', 'yearly'), m.discountCouponFor({ id: 'abc', ...half }, 46800, 'yearly'))
})

test('the module columns are not asked for before the database has them', () => {
  const standing = readFileSync('server/utils/standing.ts', 'utf8')
  const migration = readFileSync('supabase/migrations/20270209000100_modules.sql', 'utf8')
  for (const column of ['billing_model', 'scan_size', 'content_size', 'social_held', 'pending_modules', 'monthly_price_cents']) {
    assert.ok(standing.includes(column), `standing.ts names ${column}`)
    assert.ok(migration.includes(column), `the migration adds ${column}`)
  }
  assert.match(standing, /export const MODULES_IN_DATABASE: boolean = (true|false)\r?\n/)
})

test('what a checkout started is named and counted the same for a pick of modules and for an old plan', () => {
  const both = pick('growth', 'starter')
  assert.equal(m.boughtName('growth', both), 'SEO & GEO Scan Growth + AI Content Explore')
  assert.equal(m.boughtName('growth', null), 'Growth')
  assert.equal(m.boughtChargeAmount('growth', 'yearly', both), (24 + 7) * 12)
  assert.equal(m.boughtChargeAmount('growth', 'yearly', null), m.PLANS.growth.yearly * 12)
  assert.equal(m.boughtId('growth', 'yearly', both), 'scan_growth_yearly+content_starter_yearly')
  assert.equal(m.boughtId('growth', 'monthly', undefined), 'growth_monthly')
  // The thank-you page and the report to Meta read the pick the server sends with the checkout.
  assert.match(readFileSync('shared/types/api.ts', 'utf8'), /pick\?: ModulePick \| null/)
  assert.match(readFileSync('server/services/billing/fulfil.ts', 'utf8'), /pick: synced\?\.pick \?\? null/)
  for (const file of ['app/pages/payment/success.vue', 'server/utils/meta-capi.ts']) {
    const text = readFileSync(file, 'utf8')
    for (const name of ['boughtName', 'boughtChargeAmount', 'boughtId']) assert.ok(text.includes(name), `${file} uses ${name}`)
    assert.doesNotMatch(text, /PLANS\[(s|summary)\.plan!?\]\.name/, `${file} names a pick of modules in full`)
  }
})

test('what the Stripe rehearsal of 30 December 2026 found stays fixed', () => {
  const stripe = readFileSync('server/services/billing/stripe.ts', 'utf8')
  // A move between monthly and yearly starts a new billing period today, as the Terms say. Stripe keeps the old
  // charge day unless it is told, in both kinds of plan, and never in a free trial.
  assert.match(stripe, /const newPeriod = \(starts: boolean\)[^\n]*\n\s*\(starts \? \{ billing_cycle_anchor: \{ type: 'now' \} \} : \{\}\)/)
  assert.match(stripe, /\.\.\.newPeriod\(!trialEnd && fromCycle !== cycle\)/, 'the separate plans')
  assert.match(stripe, /\.\.\.newPeriod\(!trialEnd && sub\.billing_cycle !== cycle\)/, 'the old plans')
  assert.match(readFileSync('app/pages/terms.vue', 'utf8'), /Moving between monthly and yearly starts a new billing period for all your plans on that day/)
  // A refused card is answered with Stripe's sentence, without the request number its error message starts with.
  const errors = readFileSync('server/utils/stripe.ts', 'utf8')
  assert.match(errors, /e\.raw\?\.message \?\? e\.message/)
  assert.match(errors, /replace\(\/\^\\\[req_\\w\+\\\]\\s\*\/, ''\)/)
  // A payment made with Stripe's test key is never reported as a sale, by the server or by the page.
  assert.match(readFileSync('server/utils/meta-capi.ts', 'utf8'), /if \(stripeEnabled\(\) && !stripeLivemode\(\)\) return/)
  assert.match(readFileSync('server/api/billing/report-meta.post.ts', 'utf8'), /session_id\.startsWith\('cs_test_'\)/)
  assert.match(readFileSync('app/pages/payment/success.vue', 'utf8'), /sessionId\.value\.startsWith\('cs_test_'\)\) return/)
  // "Subscribe now" is reported with what the account really pays: its separate plans, not the old plan of its size.
  const pixel = readFileSync('app/utils/metaPixel.ts', 'utf8')
  assert.match(pixel, /chargeCentsWith\(accountFullCents\(account\), account\.billingCycle, account\.discount, account\.trialEnd\)/)
  assert.match(pixel, /import\.meta\.dev/)
  // An old plan switched to the separate plans during its free trial is written in the billing history too.
  assert.match(readFileSync('server/services/billing/fulfil.ts', 'utf8'), /if \(sameSub && otherPick\) \{\s*await logEvent\(\{[^}]*detail: prevPick \? held : `Switched to \$\{held\}`/)
})

test('yearly to monthly: what is left over of the year goes back to the card, and the page says so first', () => {
  const stripe = readFileSync('server/services/billing/stripe.ts', 'utf8')
  // Only for that direction, never in a trial, for the separate plans and for the old plans.
  assert.match(stripe, /if \(!trialEnd && fromCycle === 'yearly' && cycle === 'monthly'\) await refundLeftover\(accountId, current\)/)
  assert.match(stripe, /if \(!trialEnd && sub\.billing_cycle === 'yearly' && cycle === 'monthly'\) leftoverOf = updated/)
  assert.match(stripe, /if \(leftoverOf\) await refundLeftover\(accountId, leftoverOf\)/)
  // Our own row is written first, both times: Stripe's notices arrive while the refund is made, and a change they
  // find undone is written in the billing history a second time (seen in the rehearsal).
  assert.ok(stripe.indexOf('await syncSubscription(subscriptionId)\n    // Yearly to monthly') > 0 || stripe.indexOf('await syncSubscription(subscriptionId)\r\n    // Yearly to monthly') > 0, 'the old plans')
  assert.match(stripe, /await syncSubscription\(subscriptionId\)\s*\/\/ Yearly to monthly[^\n]*\n[^\n]*\n[^\n]*\n\s*if \(!trialEnd && fromCycle === 'yearly'/, 'the separate plans')
  const leftover = readFileSync('server/services/billing/leftover.ts', 'utf8')
  // Never more than the bill for the move came to, and never more than the credit the customer holds.
  assert.match(leftover, /left = Math\.min\(-invoice\.total, -customer\.balance\)/)
  // Only against card payments of this plan (never a pack of credits), each for what is left of it.
  assert.match(leftover, /stripe\.invoices\.list\(\{ subscription: sub\.id, status: 'paid'/)
  assert.match(leftover, /Math\.min\(left, await refundableCents\(payment\.id\)\)/)
  // First the refund, then the credit comes off: a refused refund leaves the credit with the customer.
  assert.ok(leftover.indexOf('await refundInvoice(') < leftover.indexOf('createBalanceTransaction('), 'the refund comes first')
  assert.match(leftover, /idempotencyKey: `leftover:\$\{invoiceId\}:\$\{payment\.id\}`/)
  // Whatever does not go through is emailed to the owner, and the change of plan is never stopped.
  assert.match(leftover, /if \(failures\.length\) await alertLeftover\(/)
  const page = readFileSync('app/pages/app/billing.vue', 'utf8')
  assert.match(page, /tx\('If the unused days are worth more than the new price, the difference is refunded to your card\.'\)/)
  assert.match(page, /cycle\.value === 'monthly' \? starts \+ ' ' \+ leftoverLine\(\) : starts/)
  // The Terms say the same, in the sentence about moving between monthly and yearly (the owner, 30 December 2026).
  assert.match(readFileSync('app/pages/terms.vue', 'utf8'), /less the unused days you already paid for\. If the unused days are worth more than the new price, the difference is refunded to your card\. A plan you remove in the same step ends that day'\)/)
})

test('monthly or yearly changed and a plan dropped in one step: the dropped plan ends that day, it is not billed for the new period', () => {
  // The new period starts with exactly what was asked for. Were the dropped plan to wait for the renewal, which has
  // just moved a whole period away, a move to yearly would charge a year of it (the owner, 30 December 2026).
  const stripe = readFileSync('server/services/billing/stripe.ts', 'utf8')
  assert.match(stripe, /const today = trial \|\| fromCycle !== cycle \? to : pickNow\(from, to\)/)
  // So nothing is left for the renewal then, and Stripe is given the asked-for prices with the new period.
  assert.match(stripe, /const later = !samePick\(today, to\)/)
  assert.match(stripe, /items: await moduleItems\(current, today, cycle\),[^]*?\.\.\.newPeriod\(!trialEnd && fromCycle !== cycle\)/)
  // The stand-in for payments follows the same rule.
  assert.match(readFileSync('server/services/billing/simulated.ts', 'utf8'), /const today = sub\.status === 'trialing' \|\| fromCycle !== cycle \? to : pickNow\(from, to\)/)
  // A plan that had been removed earlier, to end at the renewal, is off Stripe's subscription: Stripe leaves its
  // unused days out of the bill for the move (seen in the rehearsal: US$12.19). They are worked out from Stripe's own
  // record of which payment lines were given back, and refunded to the card, whichever way the move goes.
  assert.match(stripe, /if \(!trialEnd && fromCycle !== cycle\) await refundUncredited\(accountId, current\)/)
  const leftover = readFileSync('server/services/billing/leftover.ts', 'utf8')
  assert.match(leftover, /for \(const lineId of creditedBy\(line\)\) credited\.add\(lineId\)/)
  assert.match(leftover, /line\.period\.start <= moved && moved < line\.period\.end/, 'only what was paid for the period that ended')
  assert.match(leftover, /if \(credited\.has\(line\.id\) \|\| line\.period\.start < began \|\| settled\.includes\(line\.id\)\) continue/, 'never what Stripe gave back, nor an older period, nor what was refunded before')
  assert.match(leftover, /Math\.round\(paid \* \(line\.period\.end - moved\) \/ \(line\.period\.end - line\.period\.start\)\)/, 'the share of its days that were left')
  assert.match(leftover, /idempotencyKey: `uncredited:\$\{moveId\}:\$\{payment\.id\}`/)
  // Without a move between monthly and yearly a dropped plan still waits for the renewal (see pickNow above).
  // The page says which of the two it is before the customer agrees, and under the button.
  const page = readFileSync('app/pages/app/billing.vue', 'utf8')
  assert.match(page, /return later \? first \+ ' ' \+ period \+ ' ' \+ tx\('What you remove ends today\.'\) : first \+ ' ' \+ period/)
  assert.match(page, /<p v-else-if="cycleChanges"[^>]*>\{\{ tx\('A new billing period starts today: [^']*'\) \}\} \{\{ tx\('What you remove ends today\.'\) \}\}<\/p>/)
  assert.match(page, /tx\('What you remove stays until \{date\} and ends on that day\. Nothing is refunded\.', \{ date \}\)/)
})

test('a plan removed, kept after all and then moved up a size: the unused days of the smaller size go back to the card', () => {
  // Stripe takes a removed plan off the subscription at once, and putting it back does not bring its payment back:
  // the bigger size is then charged for the days left with nothing taken off for the smaller one.
  const stripe = readFileSync('server/services/billing/stripe.ts', 'utf8')
  // Only the plans that ended at their old size, and only without a move between monthly and yearly (that has its own step).
  assert.match(stripe, /const ended = pickParts\(from\)\.filter\(p => pickParts\(today\)\.some\(now => now\.module === p\.module && now\.size !== p\.size\)\)/)
  assert.match(stripe, /if \(!trialEnd && fromCycle === cycle && ended\.length\) await refundUncredited\(accountId, current, ended\)/)
  const leftover = readFileSync('server/services/billing/leftover.ts', 'utf8')
  // An ordinary move up a size is settled by Stripe itself: nothing more is worked out, nothing is refunded.
  assert.match(leftover, /if \(only && moveLines\.filter\(l => l\.amount < 0 && isProration\(l\)\)\.length >= only\.length\) return 0/)
  // A plan that simply goes on has nothing to give back.
  assert.match(leftover, /if \(only && !\(await isFor\(line, only\)\)\) continue/)
  assert.match(leftover, /billed\?\.kind === 'module' && parts\.some\(p => p\.module === billed\.module && p\.size === billed\.size\)/)
  // What was refunded is noted on the subscription, so a later change in the same period (a move to yearly, say)
  // does not give the same days back again: Stripe's own record still shows them as not given back.
  assert.match(leftover, /const settled = \(sub\.metadata\?\.\[SETTLED\] \?\? ''\)\.split\(','\)\.filter\(Boolean\)/)
  assert.match(leftover, /stripe\.subscriptions\.update\(sub\.id, \{ metadata: \{ \[SETTLED\]: /)
})

test('Plan & billing and the switch page open for an account that has no website yet', () => {
  const layout = readFileSync('app/layouts/app.vue', 'utf8')
  assert.match(layout, /const planPage = computed\(\(\) => path\.value === '\/app\/billing' \|\| path\.value === '\/app\/switch'\)/)
  assert.match(layout, /const opensWithoutSite = computed\(\(\) => planPage\.value \|\| /)
  assert.match(layout, /<template v-if="!sites\.length && !locked && !opensWithoutSite">/)
})

test('the pages sell modules only where the server says so, and with the one picker', () => {
  const sales = readFileSync('app/composables/useModuleSales.ts', 'utf8')
  const plugin = readFileSync('app/plugins/moduleSales.server.ts', 'utf8')
  // The same answer as modulesBuyable on the server: released, or not the live website.
  assert.match(plugin, /MODULE_PLANS_RELEASED \|\| process\.env\.VERCEL_ENV !== 'production'/)
  assert.match(readFileSync('server/services/billing/picks.ts', 'utf8'), /MODULE_PLANS_RELEASED \|\| process\.env\.VERCEL_ENV !== 'production'/)
  // A page that was not sent by the server (it never is, but still) falls back to the release switch alone.
  assert.match(sales, /useState<boolean>\('module-sales', \(\) => MODULE_PLANS_RELEASED\)/)
  const signup = readFileSync('app/pages/scan.vue', 'utf8')
  const billing = readFileSync('app/pages/app/billing.vue', 'utf8')
  for (const [name, page] of [['sign-up box', signup], ['Plan & billing', billing]]) {
    assert.match(page, /useModuleSales\(\)/, name)
    assert.match(page, /<ModulePicker /, name)
    assert.doesNotMatch(page, /MODULE_PLANS_RELEASED|VERCEL_ENV/, `${name} never works the switch out by itself`)
  }
  // What is started is the pick where modules are sold, and one of the three plans everywhere else: never both.
  assert.match(signup, /moduleSales\.value \? \{ modules: pick\.value \} : \{ plan: planId\.value \}/)
  assert.match(billing, /sellModules\.value \? \{ modules: wanted\.value \} : \{ plan: plan\.value \}/)
  assert.doesNotMatch(signup, /body: \{ plan: planId\.value|activateTrial\(\{ plan: planId\.value/)
  // An account sold in modules changes its modules; an account on an old plan keeps "Change plan".
  assert.match(billing, /can\('billing\.plan'\) && !inModules/)
  assert.match(billing, /\$fetch<Me>\('\/api\/billing\/modules'/)
  // A size smaller than the one paid for is not offered: our team sets it. During a free trial any size is.
  assert.match(billing, /:held="onTrial \? null : heldPick"/)
  const picker = readFileSync('app/components/ModulePicker.vue', 'utf8')
  assert.match(picker, /rank\(size\) < rank\(props\.held\?\.\[module\]\)/)
  assert.match(picker, /moduleOnSale\(module\)/, 'a module that is not on sale is not offered')
  // Extra credits are not sold with the modules: the card only shows credits that are still held.
  assert.match(billing, /!inModules \|\| CREDIT_KINDS\.some\(k => usage!\.credits\[k\] > 0\)/)
})

console.log('\nAll module checks passed.')
