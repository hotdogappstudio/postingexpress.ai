// Checks the extra-credit packs and prices. Run: node scripts/test-credits.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'credits-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/plans.ts'; export { buyCreditsSchema } from './shared/utils/schemas.ts'; export { PLANNED_FULL_SCAN_COST } from './shared/utils/costs.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  CREDITS, CREDIT_KINDS, PLANS, FULL_SCAN_CEILING, PLANNED_FULL_SCAN_COST, creditPacks, creditPackSizes, creditUnitPrice, creditName, findCreditPack,
  canUseCredits, buyCreditsSchema
} = await import(pathToFileURL(out).href)
const PLAN_IDS = Object.keys(PLANS)

// The prices agreed for extra full scans. An extra scan is the size of the buyer's plan, so its price follows the plan.
assert.deepEqual(creditPacks('scan_full', 'starter'), [{ qty: 1, price: 7 }, { qty: 2, price: 11 }, { qty: 3, price: 14 }])
assert.deepEqual(creditPacks('scan_full', 'growth'), [{ qty: 1, price: 12 }, { qty: 2, price: 19 }, { qty: 3, price: 24 }])
assert.deepEqual(creditPacks('scan_full', 'agency'), [{ qty: 1, price: 23 }, { qty: 2, price: 37 }, { qty: 3, price: 46 }])
// Articles cost the same on every plan.
for (const plan of PLAN_IDS) assert.deepEqual(creditPacks('article', plan), [{ qty: 1, price: 9 }, { qty: 5, price: 40 }, { qty: 10, price: 70 }])

for (const kind of CREDIT_KINDS) {
  for (const plan of PLAN_IDS) {
    const packs = creditPacks(kind, plan)
    const sorted = [...packs].sort((a, b) => a.qty - b.qty)
    assert.deepEqual(packs, sorted, `${kind} on ${plan}: packs are listed smallest first`)
    // The more they buy, the cheaper each one is.
    for (let i = 1; i < sorted.length; i++) assert.ok(creditUnitPrice(sorted[i]) < creditUnitPrice(sorted[i - 1]), `${kind} on ${plan}: bigger packs must be cheaper per unit`)
    assert.equal(Math.max(...packs.map(p => p.qty)), CREDITS[kind].max, `${kind} on ${plan}: the biggest pack fills the wallet exactly`)
    assert.equal(new Set(packs.map(p => p.qty)).size, packs.length, `${kind} on ${plan}: no duplicate pack sizes`)
    // The same sizes are sold on every plan: only the price differs.
    assert.deepEqual(packs.map(p => p.qty), creditPackSizes(kind), `${kind} on ${plan}: the same pack sizes as every other plan`)
    for (const p of packs) assert.deepEqual(findCreditPack(kind, p.qty, plan), p)
  }
}
assert.deepEqual(creditPackSizes('scan_full'), [1, 2, 3])
assert.deepEqual(creditPackSizes('article'), [1, 5, 10])

// A bigger plan runs a bigger (dearer) AI check, so its extra scans cost more.
for (const qty of creditPackSizes('scan_full')) {
  const prices = PLAN_IDS.map(plan => findCreditPack('scan_full', qty, plan).price)
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b), `${qty} extra scans: the price goes up with the plan`)
  assert.equal(new Set(prices).size, prices.length)
}
// Every extra scan must pay for itself, even one that goes as badly as it can: its price is above the most that scan
// may spend (its ceiling), and several times what it usually costs.
for (const plan of PLAN_IDS) {
  for (const pack of creditPacks('scan_full', plan)) {
    assert.ok(creditUnitPrice(pack) > FULL_SCAN_CEILING[plan], `${plan}: ${creditName('scan_full', pack.qty)} at $${pack.price} must cover a scan at its ceiling ($${FULL_SCAN_CEILING[plan]})`)
    assert.ok(creditUnitPrice(pack) >= PLANNED_FULL_SCAN_COST[plan] * 3, `${plan}: ${creditName('scan_full', pack.qty)} at $${pack.price} must be at least 3 times its usual cost ($${PLANNED_FULL_SCAN_COST[plan]})`)
  }
}
// An extra article must cost more than an article in any plan (the plan's price spread over its articles), or nobody would subscribe for them.
const cheapestPlanArticle = Math.min(...PLAN_IDS.map(id => PLANS[id].yearly / PLANS[id].articlesPerMonth))
for (const pack of creditPacks('article', 'starter')) {
  assert.ok(creditUnitPrice(pack) > cheapestPlanArticle, `${creditName('article', pack.qty)} at $${pack.price} must cost more per article than a plan ($${cheapestPlanArticle.toFixed(2)})`)
}

// What can be bought: only listed sizes. The price is never sent; the server takes it from the account's plan.
assert.ok(buyCreditsSchema.safeParse({ kind: 'scan_full', qty: 2 }).success)
assert.ok(buyCreditsSchema.safeParse({ kind: 'article', qty: 10 }).success)
assert.ok(!buyCreditsSchema.safeParse({ kind: 'scan_full', qty: 4 }).success, 'a pack that is not offered is refused')
assert.ok(!buyCreditsSchema.safeParse({ kind: 'scan_full', qty: 5 }).success, 'an article pack size is not a scan pack size')
assert.ok(!buyCreditsSchema.safeParse({ kind: 'scan_full', qty: 0 }).success)
assert.ok(!buyCreditsSchema.safeParse({ kind: 'scan_full', qty: -1 }).success)
assert.ok(!buyCreditsSchema.safeParse({ kind: 'scan_full', qty: 1.5 }).success)
assert.ok(!buyCreditsSchema.safeParse({ kind: 'gold', qty: 1 }).success, 'an unknown kind is refused')
assert.equal(findCreditPack('scan_full', 4, 'agency'), undefined)
assert.equal(findCreditPack('article', 5, 'growth')?.price, 40)

// Who may use credits: only an active, paid plan.
assert.equal(canUseCredits('active', 'full'), true)
assert.equal(canUseCredits('trialing', 'full'), false, 'a trial cannot buy or spend credits')
assert.equal(canUseCredits('past_due', 'grace'), false, 'a failed payment blocks credits until the card is fixed')
assert.equal(canUseCredits('canceled', 'expired'), false)
assert.equal(canUseCredits('free', 'free'), false)

console.log('credits ok')
for (const plan of PLAN_IDS) console.log(`scan_full on ${PLANS[plan].name}:`, creditPacks('scan_full', plan).map(p => `${p.qty} for $${p.price} ($${creditUnitPrice(p)} each)`).join(', '), `| holds up to ${CREDITS.scan_full.max}`)
console.log('article:', creditPacks('article', 'starter').map(p => `${p.qty} for $${p.price} ($${creditUnitPrice(p)} each)`).join(', '), `| holds up to ${CREDITS.article.max}`)
console.log('cheapest plan article', cheapestPlanArticle.toFixed(2))
