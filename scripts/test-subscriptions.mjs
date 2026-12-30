// Checks the maths behind the admin's Subscriptions page: the two momentum boxes and the rates. Run: node scripts/test-subscriptions.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'subscriptions-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/subscriptionStats.ts'; export { PLANS } from './shared/utils/plans.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  buildMomentum, trialRates, planStep, stayText, PLAN_ORDER, MIN_TRIALS_FOR_RATE, MOMENTUM_TRIAL_DAYS, MOMENTUM_AHEAD_DAYS, TRIAL_ENDING_DAYS, PLANS
} = await import(pathToFileURL(out).href)

// Prices are read from plans.ts, so changing a price does not break these checks.
const monthly = (plan, cycle) => (cycle === 'yearly' ? PLANS[plan].yearly : PLANS[plan].monthly) * 100
const charge = (plan, cycle) => (cycle === 'yearly' ? PLANS[plan].yearly * 12 : PLANS[plan].monthly) * 100

// ---------- Plan order ----------
assert.deepEqual([...PLAN_ORDER].sort(), Object.keys(PLANS).sort(), 'every plan is in the order, once')
for (let i = 1; i < PLAN_ORDER.length; i++) assert.ok(PLANS[PLAN_ORDER[i - 1]].monthly <= PLANS[PLAN_ORDER[i]].monthly, 'cheapest first')
const [low, mid, high] = PLAN_ORDER
assert.equal(planStep(low, high), 1, 'to a dearer plan is up')
assert.equal(planStep(high, mid), -1, 'to a cheaper plan is down')
assert.equal(planStep(mid, mid), 0, 'a change of billing cycle alone is neither')
assert.equal(planStep('gone', high), 0, 'a plan the app does not know is neither')
assert.equal(planStep(low, ''), 0)
console.log('✓ plan order: which way is up')

// ---------- Trial rates ----------
assert.deepEqual(trialRates({ converted: 3, dropped: 1 }), { over: 4, success: 75, dropOut: 25 })
assert.deepEqual(trialRates({ converted: 0, dropped: 0, running: 9 }), { over: 0, success: null, dropOut: null }, 'running trials have not decided yet')
assert.deepEqual(trialRates({ converted: 0, dropped: 2 }), { over: 2, success: 0, dropOut: 100 })
const odd = trialRates({ converted: 1, dropped: 2 })
assert.ok(Math.abs(odd.success + odd.dropOut - 100) < 1e-9, 'the two rates add up to 100')
console.log('✓ trial rates: only trials that are over count')

// ---------- Length of stay ----------
assert.equal(stayText(null), '–')
assert.equal(stayText(undefined), '–')
assert.equal(stayText(0.4), 'under a day')
assert.equal(stayText(1), '1 day')
assert.equal(stayText(12.4), '12 days')
assert.equal(stayText(59), '59 days')
assert.equal(stayText(365.25 / 4), '3.0 months')
assert.equal(stayText(365.25), '12.0 months')
assert.equal(stayText(365.25 * 3), '3.0 years')
console.log('✓ length of stay in words')

// ---------- The two boxes ----------
const facts = {
  trials: [
    { plan: mid, cycle: 'monthly', canceling: false, n: 4, endingSoon: 1 },
    { plan: high, cycle: 'yearly', canceling: false, n: 1, endingSoon: 0 },
    { plan: mid, cycle: 'monthly', canceling: true, n: 2, endingSoon: 2 },
    { plan: low, cycle: 'monthly', canceling: false, n: 3, endingSoon: 1 }
  ],
  paying: [
    { plan: low, cycle: 'monthly', status: 'active', canceling: false, n: 10, renewing: 9 },
    { plan: low, cycle: 'monthly', status: 'active', canceling: true, n: 2, renewing: 0 },
    { plan: mid, cycle: 'yearly', status: 'active', canceling: false, n: 5, renewing: 1 },
    { plan: high, cycle: 'monthly', status: 'past_due', canceling: false, n: 1, renewing: 0 }
  ],
  trialsConverted: 6, trialsDropped: 2, addonCents: 12_300, addonBuyers: 3
}
const m = buildMomentum(facts, true)

// Box 1: what may come.
assert.equal(m.trials.total, 10)
assert.equal(m.trials.canceling, 2)
assert.equal(m.trials.endingSoon, 2, 'a trial that is set to cancel is not "ending soon": it is not going to pay')
assert.equal(m.trials.soonDays, TRIAL_ENDING_DAYS)
const potential = 4 * monthly(mid, 'monthly') + monthly(high, 'yearly') + 3 * monthly(low, 'monthly')
assert.equal(m.trials.potentialMrrCents, potential, 'trials set to cancel are not valued')
assert.equal(m.trials.firstPaymentsCents, 4 * charge(mid, 'monthly') + charge(high, 'yearly') + 3 * charge(low, 'monthly'), 'a yearly plan pays 12 months at once')
assert.ok(m.trials.firstPaymentsCents > m.trials.potentialMrrCents)
assert.deepEqual(m.trials.recent, { days: MOMENTUM_TRIAL_DAYS, converted: 6, dropped: 2, rate: 75 })
assert.equal(m.trials.expectedMrrCents, Math.round(potential * 0.75))
assert.deepEqual(m.trials.byPlan.map(r => `${r.plan}/${r.cycle}`), [`${low}/monthly`, `${mid}/monthly`, `${high}/yearly`], 'cheapest plan first')
const midTrials = m.trials.byPlan.find(r => r.plan === mid)
assert.deepEqual({ n: midTrials.n, atRisk: midTrials.atRisk, mrrCents: midTrials.mrrCents }, { n: 6, atRisk: 2, mrrCents: 4 * monthly(mid, 'monthly') })
assert.equal(m.trials.byPlan.reduce((sum, r) => sum + r.mrrCents, 0), m.trials.potentialMrrCents, 'the plans add up to the total')

// Box 2: what is here.
assert.equal(m.paying.total, 18)
assert.equal(m.paying.pastDue, 1)
assert.equal(m.paying.canceling, 2)
const mrr = 12 * monthly(low, 'monthly') + 5 * monthly(mid, 'yearly') + monthly(high, 'monthly')
assert.equal(m.paying.mrrCents, mrr, 'a failed payment still counts until the plan is canceled')
assert.equal(m.paying.atRiskMrrCents, 2 * monthly(low, 'monthly') + monthly(high, 'monthly'))
assert.deepEqual(m.paying.renewals, { days: MOMENTUM_AHEAD_DAYS, n: 10, cents: 9 * charge(low, 'monthly') + charge(mid, 'yearly') })
assert.deepEqual(m.paying.addons, { days: MOMENTUM_AHEAD_DAYS, buyers: 3, cents: 12_300 })
assert.equal(m.paying.byPlan.reduce((sum, r) => sum + r.mrrCents, 0), m.paying.mrrCents, 'the plans add up to MRR')
assert.equal(m.paying.byPlan.reduce((n, r) => n + r.n, 0), m.paying.total)
const lowPaying = m.paying.byPlan.find(r => r.plan === low)
assert.deepEqual({ n: lowPaying.n, atRisk: lowPaying.atRisk }, { n: 12, atRisk: 2 })
console.log('✓ the two boxes: what may come and what is here')

// ---------- Too few finished trials: no guess ----------
const few = buildMomentum({ ...facts, trialsConverted: MIN_TRIALS_FOR_RATE - 1, trialsDropped: 0 }, true)
assert.equal(few.trials.recent.rate, null)
assert.equal(few.trials.expectedMrrCents, null, 'no expected value without a rate')
assert.equal(few.trials.potentialMrrCents, potential, 'the "if they all stay" value needs no rate')
const enough = buildMomentum({ ...facts, trialsConverted: 0, trialsDropped: MIN_TRIALS_FOR_RATE }, true)
assert.equal(enough.trials.recent.rate, 0)
assert.equal(enough.trials.expectedMrrCents, 0)
console.log('✓ no expected value until enough trials are over')

// ---------- Roles that may not see revenue get counts only ----------
const counts = buildMomentum(facts, false)
assert.equal(counts.trials.total, 10)
assert.equal(counts.paying.total, 18)
assert.equal(counts.trials.recent.rate, 75, 'a rate is not money')
assert.equal(counts.paying.renewals.n, 10)
assert.equal(counts.paying.addons.buyers, 3)
const leaked = JSON.stringify(counts, (key, value) => (/cents/i.test(key) && value !== null ? `LEAK:${key}` : value))
assert.ok(!leaked.includes('LEAK'), `no money for a role without revenue.view: ${leaked}`)
console.log('✓ no money without the revenue permission')

// ---------- Nothing yet, and plans the app does not know ----------
const none = buildMomentum({ trials: [], paying: [], trialsConverted: 0, trialsDropped: 0, addonCents: 0, addonBuyers: 0 }, true)
assert.equal(none.trials.total, 0)
assert.equal(none.trials.potentialMrrCents, 0)
assert.equal(none.trials.expectedMrrCents, null)
assert.equal(none.paying.mrrCents, 0)
assert.deepEqual(none.paying.byPlan, [])
const strange = buildMomentum({
  ...facts,
  trials: [{ plan: 'retired', cycle: 'monthly', canceling: false, n: 2, endingSoon: 0 }],
  paying: [{ plan: 'retired', cycle: 'weekly', status: 'active', canceling: false, n: 1, renewing: 1 }, { plan: low, cycle: 'monthly', status: 'active', canceling: false, n: 1, renewing: 0 }]
}, true)
assert.equal(strange.trials.total, 2, 'still counted')
assert.equal(strange.trials.potentialMrrCents, 0, 'but worth nothing: there is no price for it')
assert.equal(strange.paying.mrrCents, monthly(low, 'monthly'))
assert.equal(strange.paying.renewals.cents, 0)
assert.equal(strange.paying.byPlan.at(-1).plan, 'retired', 'unknown plans go last')
console.log('✓ empty and unknown plans')

console.log('All subscription checks passed.')
