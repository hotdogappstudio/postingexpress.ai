// Accounts sold in modules, as the admin area sees them (shared/utils/moduleStats.ts): what such an account brings
// in per month, the report by module and size, the two boxes of the Subscriptions page, what the customer page shows,
// and the rules of the staff action "Move a module down". Also checks the `module_stats` migration as a text: it is
// never run here.
// Plain rules with stand-ins for the websites and people, no database, no network, no payment.
//   npm run test:module-stats
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'module-stats-'))
const load = async (contents, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const m = await load([
  "export * from './shared/utils/moduleStats.ts'",
  "export { MODULES, MODULES_ON_SALE, pickName, pickMonthlyPrice, pickChange, pickNow, samePick, modulePrice } from './shared/utils/modules.ts'",
  "export { PLANS } from './shared/utils/plans.ts'",
  "export { monthlyValueCents, mrrCents } from './shared/utils/adminRange.ts'",
  "export { buildMomentum } from './shared/utils/subscriptionStats.ts'",
  "export { planPriceMap, budgetPriceMap } from './shared/utils/costs.ts'"
].join('; '), 'module-stats')

const test = (name, run) => { run(); console.log(`✓ ${name}`) }
const pick = (scan, content, social = false) => ({ scan, content, social })
const SIZES = Object.keys(m.PLANS)
const RENEWAL = '2027-03-01T00:00:00.000Z'
/** A `subscriptions` row of an account sold in modules, paid and running. */
const account = (held, over = {}) => ({
  billing_model: 'modules', plan: 'agency', status: 'active', billing_cycle: 'monthly', cancel_at_period_end: false,
  scan_size: held.scan, content_size: held.content, social_held: held.social,
  monthly_price_cents: m.pickMonthlyPrice(held, over.billing_cycle ?? 'monthly') * 100, pending_modules: null, pending_from: null, ...over
})
/** A row of one of the plans sold before the modules. */
const oldPlan = (plan, cycle = 'monthly', over = {}) => ({ billing_model: 'plan', plan, status: 'active', billing_cycle: cycle, cancel_at_period_end: false, scan_size: null, content_size: null, social_held: false, monthly_price_cents: null, ...over })

// ---------- What an account brings in per month ----------

test('an account on a plan sold before the modules brings in the plan\'s list price, exactly as before', () => {
  for (const plan of SIZES) {
    for (const cycle of ['monthly', 'yearly']) {
      assert.equal(m.accountMonthlyCents(oldPlan(plan, cycle)), m.monthlyValueCents(plan, cycle), `${plan} ${cycle}`)
      // The price column is filled in for these accounts too. It is never read for them: the list price stands.
      assert.equal(m.accountMonthlyCents(oldPlan(plan, cycle, { monthly_price_cents: 1 })), m.monthlyValueCents(plan, cycle), `${plan} ${cycle}, with a price written down`)
      // A row read before the module columns existed has none of them.
      assert.equal(m.accountMonthlyCents({ plan, billing_cycle: cycle }), m.monthlyValueCents(plan, cycle))
    }
  }
  assert.equal(m.accountMonthlyCents(oldPlan('growth')), 9900)
  assert.equal(m.accountMonthlyCents(oldPlan('growth', 'yearly')), 7900)
  assert.equal(m.accountMonthlyCents(oldPlan('retired')), 0, 'a plan the app does not know is worth nothing')
  assert.equal(m.accountMonthlyCents(null), 0)
  assert.equal(m.modulesHeld(oldPlan('growth')), null)
})

test('an account sold in modules brings in the price it pays, not the list price of its largest size', () => {
  const held = pick('agency', 'starter')
  // SEO & GEO Scan Accelerate + AI Content Explore: $138 a month. Its `plan` column says Accelerate ($249).
  assert.equal(m.accountMonthlyCents(account(held)), 13800)
  assert.notEqual(m.accountMonthlyCents(account(held)), m.monthlyValueCents('agency', 'monthly'))
  // Paid yearly the price is per month as well ($103 + $7): the charge is 12 of them at once.
  assert.equal(m.accountMonthlyCents(account(held, { billing_cycle: 'yearly' })), 11000)
  // The price written on the account wins over today's list price: a price changed later does not change what an
  // account that has not been charged it brings in.
  assert.equal(m.accountMonthlyCents(account(held, { monthly_price_cents: 12345 })), 12345)
  assert.equal(m.accountMonthlyCents(account(held, { monthly_price_cents: '12345' })), 12345, 'a number that arrives as text')
  assert.equal(m.accountMonthlyCents(account(held, { monthly_price_cents: 0 })), 0)
  // Without one (none should exist), and with one that cannot be a price: today's list price of what it holds.
  for (const broken of [null, undefined, -5, 'abc']) assert.equal(m.accountMonthlyCents(account(held, { monthly_price_cents: broken })), 13800, String(broken))
  assert.deepEqual(m.modulesHeld(account(pick(null, 'growth', true))), pick(null, 'growth', true))
})

// ---------- What the database counted ----------

/** One group as admin_module_stats answers it. */
const counted = (held, over = {}) => ({
  scan_size: held.scan, content_size: held.content, social_held: held.social, billing_cycle: 'monthly', status: 'active',
  canceling: false, provider: 'stripe', n: 1, cents: m.pickMonthlyPrice(held, over.billing_cycle ?? 'monthly') * 100,
  unpriced: 0, ending_soon: 0, renewing: 0, renewing_cents: 0, renewing_unpriced: 0, ...over
})
const RAW = [
  // 3 paying monthly: Scan Growth + Content Explore ($39 each).
  counted(pick('growth', 'starter'), { n: 3, cents: 3 * 3900, renewing: 2, renewing_cents: 2 * 3900 }),
  // 1 paying yearly, set to cancel: Scan Accelerate alone ($103 a month).
  counted(pick('agency', null), { billing_cycle: 'yearly', canceling: true }),
  // 2 with a failed payment: Content Growth alone ($18 each). One has no price written down.
  counted(pick(null, 'growth'), { status: 'past_due', n: 2, cents: 1800, unpriced: 1 }),
  // 4 on a free trial, yearly: Scan Explore + Content Explore ($12 + $7). One ends soon.
  counted(pick('starter', 'starter'), { billing_cycle: 'yearly', status: 'trialing', n: 4, cents: 4 * 1900, ending_soon: 1 }),
  // 1 on a free trial that is set to cancel.
  counted(pick('starter', null), { status: 'trialing', canceling: true }),
  // 5 ended, 2 that never started, and a test account that did not pay through Stripe.
  counted(pick('growth', 'growth'), { status: 'canceled', n: 5, cents: 5 * 4800 }),
  counted(pick('starter', null), { status: 'free', n: 2, cents: 3000 }),
  counted(pick('growth', null), { provider: 'simulated' })
]

test('the counts of the database are read, and an account without a price counts at the list price', () => {
  const groups = m.readModuleGroups(RAW)
  assert.equal(groups.length, RAW.length)
  assert.deepEqual(groups[0], { pick: pick('growth', 'starter'), cycle: 'monthly', status: 'active', canceling: false, provider: 'stripe', n: 3, cents: 11700, endingSoon: 0, renewing: 2, renewingCents: 7800 })
  assert.equal(groups[2].cents, 3600, 'one priced at $18 and one unpriced, counted at the list price of $18')
  assert.equal(m.readModuleGroups([counted(pick('agency', 'agency'), { n: 2, cents: 0, unpriced: 2, renewing: 1, renewing_unpriced: 1 })])[0].renewingCents, 16500)
  // Numbers arrive as text from the database now and then.
  assert.equal(m.readModuleGroups([counted(pick('growth', null), { n: '2', cents: '6000' })])[0].cents, 6000)
  // An empty group, and an answer that is not a list (the function is not on the database yet), give nobody.
  assert.deepEqual(m.readModuleGroups([counted(pick('growth', null), { n: 0 })]), [])
  for (const nothing of [null, undefined, {}, 'x']) assert.deepEqual(m.readModuleGroups(nothing), [])
  // Social Publish without AI Content is not a thing: the mark is dropped, as everywhere else.
  assert.deepEqual(m.readModuleGroups([counted(pick('growth', null), { social_held: true })])[0].pick, pick('growth', null))
})

test('module accounts add up the way the old plans do: trials pay nothing yet, a failed payment still counts', () => {
  const t = m.moduleTotals(m.readModuleGroups(RAW))
  assert.deepEqual(t, {
    active: 5, trialing: 5, pastDue: 2, canceling: 2, canceled: 5, free: 2,
    mrr: 11700 + 10300 + 3600 + 3000, atRisk: 10300 + 3600
  })
  // The same rule as mrrCents for a plan: one account on a plan at the same price gives the same answer.
  const one = m.moduleTotals(m.readModuleGroups([counted(pick('growth', 'growth', false), { status: 'past_due', cents: 9900 })]))
  assert.deepEqual({ mrr: one.mrr, atRisk: one.atRisk }, m.mrrCents([{ plan: 'growth', billingCycle: 'monthly', status: 'past_due', canceling: false, n: 1 }]))
  assert.deepEqual(m.moduleTotals([]), { active: 0, trialing: 0, pastDue: 0, canceling: 0, canceled: 0, free: 0, mrr: 0, atRisk: 0 })
})

test('what an account pays is shared between its modules in proportion to their list prices, to the cent', () => {
  // $30 + $9: 30/39 and 9/39 of what is paid.
  assert.deepEqual(m.splitByModule(pick('growth', 'starter'), 'monthly', 3900), [{ module: 'scan', size: 'growth', cents: 3000 }, { module: 'content', size: 'starter', cents: 900 }])
  assert.deepEqual(m.splitByModule(pick('growth', null), 'yearly', 2400), [{ module: 'scan', size: 'growth', cents: 2400 }])
  // The parts always add up to the whole, whatever the rounding.
  for (const held of [pick('growth', 'starter'), pick('agency', 'growth', true), pick('starter', 'starter', true), pick(null, 'agency', true)]) {
    for (const cycle of ['monthly', 'yearly']) {
      for (const cents of [0, 1, 100, 3333, 9999, 12345]) {
        const parts = m.splitByModule(held, cycle, cents)
        assert.equal(parts.reduce((n, p) => n + p.cents, 0), cents, `${m.pickName(held)} ${cycle} ${cents}`)
        assert.ok(parts.every(p => p.cents >= 0))
      }
    }
  }
})

test('the report by module and size: every module on sale at every size, paying and trial accounts, and the money', () => {
  const groups = m.readModuleGroups(RAW).filter(g => g.provider === 'stripe')
  const report = m.moduleReport(groups, true)
  // Each account once: 3 + 1 + 2 paying, 4 + 1 on trial. Ended and never-started accounts are in neither.
  assert.deepEqual({ paying: report.paying, trialing: report.trialing, mrrCents: report.mrrCents }, { paying: 6, trialing: 5, mrrCents: 11700 + 10300 + 3600 })
  assert.deepEqual(report.rows.map(r => `${r.module}/${r.size}`), m.MODULES_ON_SALE.flatMap(id => SIZES.map(size => `${id}/${size}`)))
  const row = (module, size) => report.rows.find(r => r.module === module && r.size === size)
  assert.deepEqual(row('scan', 'starter'), { module: 'scan', size: 'starter', paying: 0, trialing: 5, mrrCents: 0 })
  assert.deepEqual(row('scan', 'growth'), { module: 'scan', size: 'growth', paying: 3, trialing: 0, mrrCents: 9000 })
  assert.deepEqual(row('scan', 'agency'), { module: 'scan', size: 'agency', paying: 1, trialing: 0, mrrCents: 10300 })
  assert.deepEqual(row('content', 'starter'), { module: 'content', size: 'starter', paying: 3, trialing: 4, mrrCents: 2700 })
  assert.deepEqual(row('content', 'growth'), { module: 'content', size: 'growth', paying: 2, trialing: 0, mrrCents: 3600 })
  assert.deepEqual(row('content', 'agency'), { module: 'content', size: 'agency', paying: 0, trialing: 0, mrrCents: 0 })
  // The rows add up to the whole: no cent is lost in the sharing.
  assert.equal(report.rows.reduce((n, r) => n + r.mrrCents, 0), report.mrrCents)
  // A module that is not on sale is listed only when somebody holds it, after the ones on sale.
  const withSocial = m.moduleReport(m.readModuleGroups([counted(pick(null, 'growth', true), { cents: 3600 })]), true)
  assert.deepEqual(withSocial.rows.filter(r => r.module === 'social'), m.MODULES_ON_SALE.includes('social') ? withSocial.rows.filter(r => r.module === 'social') : [{ module: 'social', size: 'growth', paying: 1, trialing: 0, mrrCents: 1800 }])
  // Money a role may not see is never in the answer.
  const counts = m.moduleReport(groups, false)
  assert.equal(counts.mrrCents, null)
  assert.ok(counts.rows.every(r => r.mrrCents === null))
  assert.equal(counts.paying, 6)
  // Nobody sold in modules (today, and until the migration is on the database): every row is there, at zero.
  const empty = m.emptyModuleReport(true)
  assert.deepEqual({ paying: empty.paying, trialing: empty.trialing, mrrCents: empty.mrrCents }, { paying: 0, trialing: 0, mrrCents: 0 })
  assert.equal(empty.rows.length, m.MODULES_ON_SALE.length * SIZES.length)
  assert.ok(empty.rows.every(r => r.paying === 0 && r.trialing === 0 && r.mrrCents === 0))
})

// ---------- The two boxes of the Subscriptions page ----------

const FACTS = {
  trials: [{ plan: 'starter', cycle: 'monthly', canceling: false, n: 2, endingSoon: 1 }, { plan: 'growth', cycle: 'yearly', canceling: true, n: 1, endingSoon: 0 }],
  paying: [
    { plan: 'growth', cycle: 'monthly', status: 'active', canceling: false, n: 3, renewing: 1 },
    { plan: 'agency', cycle: 'yearly', status: 'past_due', canceling: false, n: 1, renewing: 0 }
  ],
  trialsConverted: 6, trialsDropped: 2, addonCents: 4600, addonBuyers: 1
}

test('with nobody sold in modules the two boxes say exactly what they said before', () => {
  const before = m.buildMomentum(FACTS, true)
  assert.deepEqual(m.buildMomentum({ ...FACTS, modules: [] }, true), before)
  // The figures themselves, worked out from the plans' list prices.
  assert.equal(before.paying.mrrCents, 3 * 9900 + m.monthlyValueCents('agency', 'yearly'))
  assert.equal(before.paying.atRiskMrrCents, m.monthlyValueCents('agency', 'yearly'))
  assert.equal(before.trials.potentialMrrCents, 2 * m.monthlyValueCents('starter', 'monthly'))
  assert.deepEqual(before.paying.byPlan.map(r => `${r.plan}/${r.cycle}`), ['growth/monthly', 'agency/yearly'])
  assert.deepEqual(before.modules, m.emptyModuleReport(true))
})

test('module accounts are added to the two boxes at the price they pay, on rows of their own', () => {
  const groups = m.readModuleGroups(RAW).filter(g => g.provider === 'stripe')
  const before = m.buildMomentum(FACTS, true)
  const after = m.buildMomentum({ ...FACTS, modules: groups }, true)
  const added = m.moduleMomentum(groups)
  // Trials: 4 staying (yearly, $19 a month each, one ending soon) and 1 set to cancel, which is counted but not valued.
  assert.deepEqual(added.trials, {
    total: 5, canceling: 1, endingSoon: 1, potentialCents: 7600, firstPaymentsCents: 7600 * 12,
    byCycle: [{ plan: 'modules', cycle: 'monthly', n: 1, atRisk: 1, cents: 0 }, { plan: 'modules', cycle: 'yearly', n: 4, atRisk: 0, cents: 7600 }]
  })
  // Paying: 3 + 2 monthly, 1 yearly. At risk: the 2 failed payments and the yearly one set to cancel.
  assert.deepEqual(added.paying, {
    total: 6, pastDue: 2, canceling: 1, mrrCents: 11700 + 3600 + 10300, atRiskCents: 3600 + 10300, renewing: 2, renewingCents: 7800,
    byCycle: [{ plan: 'modules', cycle: 'monthly', n: 5, atRisk: 2, cents: 15300 }, { plan: 'modules', cycle: 'yearly', n: 1, atRisk: 1, cents: 10300 }]
  })
  assert.equal(after.trials.total, before.trials.total + 5)
  assert.equal(after.trials.canceling, before.trials.canceling + 1)
  assert.equal(after.trials.endingSoon, before.trials.endingSoon + 1)
  assert.equal(after.trials.potentialMrrCents, before.trials.potentialMrrCents + 7600)
  assert.equal(after.trials.firstPaymentsCents, before.trials.firstPaymentsCents + 91200)
  assert.equal(after.trials.expectedMrrCents, Math.round((before.trials.potentialMrrCents + 7600) * 0.75))
  assert.equal(after.paying.total, before.paying.total + 6)
  assert.equal(after.paying.pastDue, before.paying.pastDue + 2)
  assert.equal(after.paying.canceling, before.paying.canceling + 1)
  assert.equal(after.paying.mrrCents, before.paying.mrrCents + 25600)
  assert.equal(after.paying.atRiskMrrCents, before.paying.atRiskMrrCents + 13900)
  assert.deepEqual(after.paying.renewals, { ...before.paying.renewals, n: before.paying.renewals.n + 2, cents: before.paying.renewals.cents + 7800 })
  // The plans keep their rows untouched; the modules follow them, one row per billing cycle.
  assert.deepEqual(after.paying.byPlan.slice(0, before.paying.byPlan.length), before.paying.byPlan)
  assert.deepEqual(after.paying.byPlan.slice(before.paying.byPlan.length), [{ plan: 'modules', cycle: 'monthly', n: 5, atRisk: 2, mrrCents: 15300 }, { plan: 'modules', cycle: 'yearly', n: 1, atRisk: 1, mrrCents: 10300 }])
  assert.deepEqual(after.trials.byPlan.slice(before.trials.byPlan.length).map(r => `${r.plan}/${r.cycle}/${r.n}`), ['modules/monthly/1', 'modules/yearly/4'])
  assert.equal(after.modules.paying, 6)
  // A yearly renewal is charged 12 months at once.
  const yearly = m.moduleMomentum(m.readModuleGroups([counted(pick('growth', null), { billing_cycle: 'yearly', renewing: 1, renewing_cents: 2400 })]))
  assert.equal(yearly.paying.renewingCents, 28800)
  // Without the right to see revenue: the counts, and no money anywhere.
  const counts = m.buildMomentum({ ...FACTS, modules: groups }, false)
  assert.equal(counts.paying.total, after.paying.total)
  assert.equal(counts.paying.mrrCents, null)
  assert.ok([...counts.paying.byPlan, ...counts.trials.byPlan].every(r => r.mrrCents === null))
  assert.equal(counts.modules.mrrCents, null)
})

// ---------- The customer page ----------

const site = (n, over = {}) => ({ id: `s${n}`, domain: `shop${n}.example`, created_at: `2027-01-0${n}T00:00:00Z`, scan_covered: true, content_covered: true, ...over })
const member = (n, over = {}) => ({ id: `m${n}`, email: n === 0 ? 'owner@shop.example' : `person${n}@shop.example`, role: n === 0 ? 'owner' : 'member', status: 'active', created_at: `2027-01-1${n}T00:00:00Z`, use_scan: true, use_content: true, use_social: true, ...over })
const sites = n => Array.from({ length: n }, (_, i) => site(i + 1))
const people = n => Array.from({ length: n }, (_, i) => member(i))

test('the customer page shows the modules, their sizes, who is on them, the price and a waiting change', () => {
  const held = pick('agency', 'growth')
  const row = account(held, { pending_modules: pick('growth', null), pending_from: RENEWAL })
  const shown = m.accountModules(row, [site(1), site(2), site(3, { content_covered: false })], [member(0), member(1), member(2, { use_scan: false }), member(3, { status: 'disabled' })])
  assert.equal(shown.name, 'SEO & GEO Scan Accelerate + AI Content Growth')
  assert.equal(shown.monthlyCents, 14700)
  assert.deepEqual(shown.parts, [
    {
      module: 'scan', name: 'SEO & GEO Scan Accelerate', size: 'agency', monthlyCents: 12900,
      sites: ['shop1.example', 'shop2.example', 'shop3.example'], people: ['owner@shop.example', 'person1@shop.example'],
      siteLimit: 5, seatLimit: 6, coming: 'growth'
    },
    {
      module: 'content', name: 'AI Content Growth', size: 'growth', monthlyCents: 1800,
      sites: ['shop1.example', 'shop2.example'], people: ['owner@shop.example', 'person1@shop.example', 'person2@shop.example'],
      siteLimit: 2, seatLimit: 3, coming: 'removed'
    }
  ])
  assert.deepEqual(shown.waiting, { name: 'SEO & GEO Scan Growth', from: RENEWAL, monthlyCents: 3000 })
  // The price shown is the one the account pays, when it differs from the list.
  assert.equal(m.accountModules(account(held, { monthly_price_cents: 10000 }), [], []).monthlyCents, 10000)
  // Nothing waits: no change is shown on any part.
  const plain = m.accountModules(account(held), sites(1), people(1))
  assert.equal(plain.waiting, null)
  assert.ok(plain.parts.every(p => p.coming === null))
  // A plan that is set to end never reaches its renewal, so nothing is shown as coming.
  assert.equal(m.accountModules({ ...row, cancel_at_period_end: true }, [], []).waiting, null)
  // A module never covers more websites or seats more people than its size allows, whatever is ticked.
  const full = m.accountModules(account(pick('starter', null)), sites(3), people(3))
  assert.deepEqual([full.parts[0].sites, full.parts[0].people], [['shop1.example'], ['owner@shop.example']])
  // A plan sold before the modules has no modules to show.
  assert.equal(m.accountModules(oldPlan('growth'), sites(1), people(1)), null)
  assert.equal(m.accountModules(null, [], []), null)
})

// ---------- "Move a module down" ----------

const refused = (answer, words) => {
  assert.equal(answer.ok, false, `expected a refusal with "${words}"`)
  assert.ok(answer.message.includes(words), `"${answer.message}" should say "${words}"`)
}
const target = (answer) => { assert.equal(answer.ok, true, answer.message); return answer.target }

test('sizesBelow: what a module can be moved down to, largest first', () => {
  assert.deepEqual(m.sizesBelow('agency'), ['growth', 'starter'])
  assert.deepEqual(m.sizesBelow('growth'), ['starter'])
  assert.deepEqual(m.sizesBelow('starter'), [])
  assert.deepEqual([...m.MOVE_DOWN_MODULES], ['scan', 'content'], 'Social Publish is never moved alone')
})

test('a module moves down at the renewal only: the change never starts anything today', () => {
  const held = pick('agency', 'growth')
  const cases = [
    [account(held), 'scan', 'growth', pick('growth', 'growth')],
    [account(held), 'scan', 'starter', pick('starter', 'growth')],
    [account(held), 'content', 'starter', pick('agency', 'starter')],
    [account(pick(null, 'agency')), 'content', 'growth', pick(null, 'growth')],
    [account(held, { billing_cycle: 'yearly' }), 'scan', 'growth', pick('growth', 'growth')]
  ]
  for (const [row, module, size, expected] of cases) {
    const to = target(m.moveDownTarget(row, module, size))
    assert.deepEqual(to, expected)
    const from = m.modulesHeld(row)
    assert.deepEqual(m.pickChange(from, to), { now: false, later: true }, 'nothing is added or moved up, something waits')
    // What the billing code (changeModules) gives the account today for this request: what it already holds.
    assert.ok(m.samePick(m.pickNow(from, to), from), 'the account keeps what it paid for until the renewal')
  }
})

test('a change that already waits for the renewal is kept, and the move is added to it', () => {
  const held = pick('agency', 'growth')
  // AI Content is set to be removed. SEO & GEO Scan moves down as well: both wait.
  const removing = account(held, { pending_modules: pick('agency', null), pending_from: RENEWAL })
  assert.deepEqual(target(m.moveDownTarget(removing, 'scan', 'growth')), pick('growth', null))
  refused(m.moveDownTarget(removing, 'content', 'starter'), 'already set to be removed')
  // SEO & GEO Scan already waits to move down to Growth: asking for Growth again changes nothing, Explore replaces it.
  const moving = account(held, { pending_modules: pick('growth', 'growth'), pending_from: RENEWAL })
  refused(m.moveDownTarget(moving, 'scan', 'growth'), 'already set to move down to Growth')
  assert.deepEqual(target(m.moveDownTarget(moving, 'scan', 'starter')), pick('starter', 'growth'))
  assert.deepEqual(target(m.moveDownTarget(moving, 'content', 'starter')), pick('growth', 'starter'))
  // A waiting change without its day is not a waiting change.
  assert.deepEqual(target(m.moveDownTarget(account(held, { pending_modules: pick('agency', null), pending_from: null }), 'content', 'starter')), pick('agency', 'starter'))
  // A waiting change that would start something today (it no longer fits what the account holds) is not touched.
  refused(m.moveDownTarget(account(pick('starter', 'agency'), { pending_modules: pick('growth', 'agency'), pending_from: RENEWAL }), 'content', 'growth'), 'ask a developer')
})

test('a module cannot be moved down without a paid plan that will be renewed', () => {
  const held = pick('agency', 'growth')
  refused(m.moveDownTarget(oldPlan('agency'), 'scan', 'growth'), 'sold before the modules')
  refused(m.moveDownTarget(null, 'scan', 'growth'), 'sold before the modules')
  refused(m.moveDownTarget(account(held, { status: 'trialing' }), 'scan', 'growth'), 'free trial')
  refused(m.moveDownTarget(account(held, { status: 'past_due' }), 'scan', 'growth'), 'payment')
  for (const status of ['canceled', 'free']) refused(m.moveDownTarget(account(held, { status }), 'scan', 'growth'), 'no running plan')
  refused(m.moveDownTarget(account(held, { cancel_at_period_end: true }), 'scan', 'growth'), 'set to end')
})

test('only a module the account holds, and only to a smaller size', () => {
  refused(m.moveDownTarget(account(pick('agency', null)), 'content', 'starter'), 'AI Content is not part of')
  refused(m.moveDownTarget(account(pick(null, 'agency')), 'scan', 'starter'), 'SEO & GEO Scan is not part of')
  refused(m.moveDownTarget(account(pick('growth', 'growth')), 'scan', 'growth'), 'Pick a smaller size')
  refused(m.moveDownTarget(account(pick('growth', 'growth')), 'scan', 'agency'), 'Pick a smaller size')
  refused(m.moveDownTarget(account(pick('starter', 'growth')), 'scan', 'starter'), 'the smallest size')
  // A module that is not on sale cannot be part of a change: the billing code refuses the whole pick.
  if (!m.MODULES_ON_SALE.includes('social')) refused(m.moveDownTarget(account(pick('agency', 'agency', true)), 'scan', 'growth'), 'not on sale')
})

test('refused while more websites are on the module than the smaller size allows, each by name', () => {
  // SEO & GEO Scan Accelerate works on 5 websites. Growth allows 2. AI Content stays on Accelerate, so the account
  // as a whole keeps its size.
  const held = pick('agency', 'agency')
  const to = pick('growth', 'agency')
  const blocked = m.moveDownBlockers(held, to, 'scan', sites(5), people(1))
  assert.equal(blocked.length, 1)
  assert.equal(blocked[0], 'SEO & GEO Scan Growth works on 2 websites, and SEO & GEO Scan works on 5 now: shop1.example, shop2.example, shop3.example, shop4.example, shop5.example. The customer has to take 3 websites off SEO & GEO Scan first.')
  // Three are taken off the module: it fits.
  const off = [site(1), site(2), site(3, { scan_covered: false }), site(4, { scan_covered: false }), site(5, { scan_covered: false })]
  assert.deepEqual(m.moveDownBlockers(held, to, 'scan', off, people(1)), [])
  // Only the module that moves is looked at: AI Content works on all five and is not touched.
  assert.deepEqual(m.moveDownBlockers(held, pick('agency', 'growth'), 'content', off, people(1)).length, 1)
  // One over: said in the singular.
  const one = m.moveDownBlockers(pick('growth', 'agency'), pick('starter', 'agency'), 'scan', sites(2), people(1))
  assert.equal(one[0], 'SEO & GEO Scan Explore works on 1 website, and SEO & GEO Scan works on 2 now: shop1.example, shop2.example. The customer has to take 1 website off SEO & GEO Scan first.')
})

test('refused while more people use the module than the smaller size has seats, each by name', () => {
  const held = pick('agency', 'agency')
  const to = pick('agency', 'growth')
  // AI Content Accelerate has 6 seats, Growth 3. Five people use it.
  const blocked = m.moveDownBlockers(held, to, 'content', sites(1), people(5))
  assert.deepEqual(blocked, ['AI Content Growth has 3 seats, and 5 people use AI Content now: owner@shop.example, person1@shop.example, person2@shop.example, person3@shop.example, person4@shop.example. The customer has to take 2 people off AI Content first.'])
  // Two are unticked for AI Content, or switched off: it fits. An invited person holds a seat like an active one.
  const fewer = [member(0), member(1), member(2), member(3, { use_content: false }), member(4, { status: 'disabled' })]
  assert.deepEqual(m.moveDownBlockers(held, to, 'content', sites(1), fewer), [])
  assert.equal(m.moveDownBlockers(held, to, 'content', sites(1), [member(0), member(1), member(2), member(3, { status: 'invited' })]).length, 1)
  // Down to Explore, which has one seat: the owner alone.
  const toExplore = m.moveDownBlockers(pick('agency', 'growth'), pick('agency', 'starter'), 'content', sites(1), people(2))
  assert.deepEqual(toExplore, ['AI Content Explore has 1 seat, and 2 people use AI Content now: owner@shop.example, person1@shop.example. The customer has to take 1 person off AI Content first.'])
  // Websites and people can both be in the way: one sentence each.
  assert.equal(m.moveDownBlockers(held, to, 'content', sites(5), people(5)).length, 2)
})

test('Social Publish moves with AI Content, so the people who use it are checked too', () => {
  // SEO & GEO Scan stays on Accelerate, so the account as a whole keeps its size and only the modules are checked.
  const held = pick('agency', 'agency', true)
  const to = pick('agency', 'growth', true)
  // Three people use AI Content (it fits Growth), five use Social Publish (it does not).
  const team = [member(0), member(1), member(2), member(3, { use_content: false }), member(4, { use_content: false })]
  const blocked = m.moveDownBlockers(held, to, 'content', sites(1), team)
  assert.equal(blocked.length, 1)
  assert.ok(blocked[0].startsWith('Social Publish Growth has 3 seats, and 5 people use Social Publish now: owner@shop.example, person1@shop.example'), blocked[0])
  // Without Social Publish nothing of it is checked. And SEO & GEO Scan moving down never looks at it.
  assert.deepEqual(m.moveDownBlockers(pick('agency', 'agency'), pick('agency', 'growth'), 'content', sites(1), team), [])
  assert.deepEqual(m.moveDownBlockers(pick('agency', 'agency', true), pick('growth', 'agency', true), 'scan', sites(1), people(1)), [])
})

test('when the largest size of the account gets smaller, the whole account has to fit it', () => {
  // SEO & GEO Scan Accelerate alone, down to Growth: Growth is then the largest size, with 2 websites and 3 seats in
  // all. The account has 3 websites (one of them not on SEO & GEO Scan) and 4 people (one of them not on it).
  const held = pick('agency', null)
  const to = pick('growth', null)
  const three = [site(1), site(2), site(3, { scan_covered: false })]
  const four = [member(0), member(1), member(2), member(3, { use_scan: false })]
  const blocked = m.moveDownBlockers(held, to, 'scan', three, four)
  assert.deepEqual(blocked, [
    'Growth would be the largest size the account holds, which allows 2 websites in all, and the account has 3: shop1.example, shop2.example, shop3.example. The customer has to remove 1 website first.',
    'Growth would be the largest size the account holds, which has 3 seats in all, and 4 are in use: owner@shop.example, person1@shop.example, person2@shop.example, person3@shop.example. The customer has to remove or turn off 1 team member first.'
  ])
  // A person who is switched off holds no seat.
  assert.deepEqual(m.moveDownBlockers(held, to, 'scan', sites(2), [member(0), member(1), member(2), member(3, { status: 'disabled' })]), [])
  // The other module keeps the account at its size: nothing but the module itself is checked.
  assert.deepEqual(m.moveDownBlockers(pick('agency', 'agency'), pick('growth', 'agency'), 'scan', three, four), [])
  // Everything fits.
  assert.deepEqual(m.moveDownBlockers(held, to, 'scan', sites(2), people(3)), [])
})

// ---------- The budget prices and the migration ----------

test('the cost budget still reads the plans\' prices as before, and knows the list price of each module', () => {
  const prices = m.budgetPriceMap()
  for (const [key, cents] of Object.entries(m.planPriceMap())) assert.equal(prices[key], cents, key)
  for (const id of Object.keys(m.MODULES)) for (const size of SIZES) for (const cycle of ['monthly', 'yearly']) assert.equal(prices[`${id}/${size}/${cycle}`], m.modulePrice(id, size, cycle) * 100)
})

test('the migration only adds and replaces, keeps every function closed, and knows the names it reads', () => {
  const sql = readFileSync('supabase/migrations/20270211000100_module_stats.sql', 'utf8')
  // Comments say what is not done ("nothing is dropped"): only the statements are looked at.
  const code = sql.split(/\r?\n/).map(line => line.replace(/--.*$/, '')).join('\n')
  for (const word of ['drop ', 'delete ', 'truncate ', 'alter ', 'insert ', 'update ', 'create table', 'grant ']) {
    assert.ok(!code.toLowerCase().includes(word), `the migration must not ${word.trim()} anything`)
  }
  const made = [...code.matchAll(/create or replace function public\.(\w+)\(/g)].map(x => x[1])
  assert.deepEqual(made, ['admin_cost_budget_rows', 'admin_cost_budget_summary', 'admin_module_stats', 'admin_subscription_counts', 'admin_subscription_momentum', 'admin_plan_moves', 'admin_revenue_by_plan'])
  assert.equal([...code.matchAll(/\bcreate\b/g)].length, made.length, 'every function is made with "create or replace"')
  for (const fn of made) {
    assert.ok(new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon, authenticated;`).test(code), `${fn} stays closed to everyone but the server`)
  }
  assert.ok((code.match(/security definer set search_path = ''/g) ?? []).length === made.length)
  // A payment for modules is known by its description, which starts with a module's name and a size's name.
  const names = /e\.detail ~ '\^\(([^)]+)\) \(([^)]+)\)'/.exec(code)
  assert.ok(names, 'the pattern that finds a payment for modules')
  assert.deepEqual(names[1].split('|'), Object.values(m.MODULES).map(x => x.name), 'the module names of shared/utils/modules.ts')
  assert.deepEqual(names[2].split('|'), SIZES.map(size => m.PLANS[size].name), 'the size names of shared/utils/plans.ts')
  for (const held of [pick('growth', 'starter'), pick(null, 'agency', true), pick('starter', null)]) {
    assert.ok(new RegExp(`^(${names[1]}) (${names[2]})`).test(m.pickName(held)), m.pickName(held))
  }
  assert.ok(!new RegExp(`^(${names[1]}) (${names[2]})`).test('3 full scans'))
  // A switch from an old plan to modules is written "Switched to <modules>" by the billing code, and read so here.
  assert.ok(code.includes("like 'Switched to %'"))
  assert.ok(readFileSync('server/services/billing/fulfil.ts', 'utf8').includes('`Switched to ${held}`'))
  // The price keys of the cost budget are the ones the app sends.
  for (const id of Object.keys(m.MODULES)) assert.ok(code.includes(`'${id}/'`), `the budget reads "${id}/<size>/<cycle>"`)
})

test('the website works while the migration is not on the database', () => {
  // The one new function is asked for in one place, which answers "nobody" when the database does not have it.
  const reader = readFileSync('server/services/admin/modules.ts', 'utf8')
  assert.ok(reader.includes("rpc('admin_module_stats'"))
  assert.ok(reader.includes("error.code === 'PGRST202'"))
  for (const file of ['server/services/admin/reports.ts', 'server/services/admin/subscriptions.ts', 'server/services/admin/costs.ts', 'server/services/admin/actions.ts']) {
    assert.ok(!readFileSync(file, 'utf8').includes("rpc('admin_module_stats'"), `${file} reads the module accounts through moduleGroups`)
  }
  // No replaced function got new arguments, so the calls the server makes today still find them.
  const sql = readFileSync('supabase/migrations/20270211000100_module_stats.sql', 'utf8')
  for (const [fn, args] of [
    ['admin_cost_budget_rows', 'date, jsonb, numeric, uuid, text'], ['admin_cost_budget_summary', 'date, jsonb, numeric, numeric, text'],
    ['admin_subscription_counts', ''], ['admin_subscription_momentum', 'boolean, integer, integer, integer'],
    ['admin_plan_moves', 'date, date, text, boolean, text[]'], ['admin_revenue_by_plan', 'date, date, text']
  ]) assert.ok(sql.includes(`revoke all on function public.${fn}(${args}) from`), `${fn}(${args})`)
})

test('"Move a module down" asks for the permission of "Change plan", waits for the renewal and is logged', () => {
  const route = readFileSync('server/api/admin/customers/[id]/module-down.post.ts', 'utf8')
  const planRoute = readFileSync('server/api/admin/customers/[id]/plan.post.ts', 'utf8')
  const permission = /requireStaff\(event, '([^']+)'\)/
  assert.equal(permission.exec(route)?.[1], 'subscriptions.manage')
  assert.equal(permission.exec(route)?.[1], permission.exec(planRoute)?.[1])
  const actions = readFileSync('server/services/admin/actions.ts', 'utf8')
  const body = actions.slice(actions.indexOf('export async function adminMoveModuleDown'), actions.indexOf('export async function adminExtendTrial'))
  // The rules first, then the same billing code as the customer's own change, then the admin log.
  const order = ['moveDownTarget(', 'moveDownBlockers(', '.changeModules(accountId, answer.target', "logAdmin(event, staff, 'modules.down_later'"].map(x => body.indexOf(x))
  assert.ok(order.every(i => i >= 0), 'each step is there')
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'in this order')
  assert.ok(!body.includes('refund') || body.includes('nothing is refunded'), 'nothing is refunded')
  // The old "Change plan" is refused for an account sold in modules, in words for staff.
  const change = actions.slice(actions.indexOf('export async function adminChangePlan'), actions.indexOf('export async function adminMoveModuleDown'))
  assert.ok(change.indexOf('modulesHeld(sub)') >= 0 && change.indexOf('modulesHeld(sub)') < change.indexOf('.changePlan('))
})

console.log('module stats ok')
