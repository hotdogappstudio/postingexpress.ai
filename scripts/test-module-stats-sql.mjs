// Tries the `module_stats` migration (the admin reports for accounts sold in modules) against the real database,
// inside one transaction that is ALWAYS rolled back, so nothing is kept. If the migration is already applied it is
// skipped and the functions are tested as they are. The `modules` migration has to be on the database first
// (npm run db:migrate).
// Test accounts are made for the test. Numbers that are not tied to a period are read before they are made, and
// every check looks only at the difference; the billing history of the test sits in the year 2001, far away from
// any real payment.
//   npm run test:module-stats-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20270211000100_module_stats.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const near = (a, b, msg) => assert.ok(Math.abs(Number(a) - b) < 1e-6, `${msg ?? 'value'}: expected ${b}, got ${a}`)
// What the app sends (budgetPriceMap in shared/utils/costs.ts): the old plans, and each module at each size.
const PRICES = {
  'starter/monthly': 4900, 'starter/yearly': 3900, 'growth/monthly': 9900, 'growth/yearly': 7900, 'agency/monthly': 24900, 'agency/yearly': 19900,
  'scan/starter/monthly': 1500, 'scan/growth/monthly': 3000, 'scan/agency/monthly': 12900, 'scan/starter/yearly': 1200, 'scan/growth/yearly': 2400, 'scan/agency/yearly': 10300,
  'content/starter/monthly': 900, 'content/growth/monthly': 1800, 'content/agency/monthly': 3600, 'content/starter/yearly': 700, 'content/growth/yearly': 1400, 'content/agency/yearly': 2900,
  'social/starter/monthly': 900, 'social/growth/monthly': 1800, 'social/agency/monthly': 3600, 'social/starter/yearly': 700, 'social/growth/yearly': 1400, 'social/agency/yearly': 2900
}

try {
  await sql.begin(async (tx) => {
    const [{ ready }] = await tx`
      select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'billing_model') as ready`
    assert.ok(ready, 'run "npm run db:migrate" first: the module columns are not on the subscriptions table yet')
    const [{ applied }] = await tx`select to_regprocedure('public.admin_module_stats(integer, integer)') is not null as applied`
    if (applied) console.log('· migration already applied, testing the functions as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }

    // ---------- Nobody but the server may use any of it ----------
    const names = ['admin_cost_budget_rows', 'admin_cost_budget_summary', 'admin_module_stats', 'admin_subscription_counts', 'admin_subscription_momentum', 'admin_plan_moves', 'admin_revenue_by_plan']
    const fns = await tx`
      select p.oid::regprocedure::text as sig,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any (${names})`
    assert.equal(fns.length, names.length, `expected ${names.length} functions, found ${fns.map(f => f.sig).join(', ')}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    console.log('✓ functions are server-only')

    // ---------- What the reports say before the test accounts exist ----------
    const [{ month }] = await tx`select date_trunc('month', now() at time zone 'UTC')::date::text as month`
    const stats = async () => (await tx`select public.admin_module_stats(30, 3) as s`)[0].s
    const counts = () => tx`select * from public.admin_subscription_counts()`
    const momentum = async () => (await tx`select public.admin_subscription_momentum(false, 90, 30, 3) as m`)[0].m
    const summary = async () => (await tx`select public.admin_cost_budget_summary(${month}::date, ${tx.json(PRICES)}, 0.5, 0.8) as s`)[0].s
    const total = rows => rows.reduce((n, r) => n + Number(r.n), 0)
    /** One group of admin_module_stats, with zeros when nobody is in it. */
    const group = (list, scan, content, cycle, status) => {
      const g = list.find(x => x.scan_size === scan && x.content_size === content && x.social_held === false && x.billing_cycle === cycle
        && x.status === status && x.canceling === false && x.provider === 'stripe') ?? {}
      const n = key => Number(g[key] ?? 0)
      return { n: n('n'), cents: n('cents'), unpriced: n('unpriced'), endingSoon: n('ending_soon'), renewing: n('renewing'), renewingCents: n('renewing_cents'), renewingUnpriced: n('renewing_unpriced') }
    }
    const plus = (before, after) => Object.fromEntries(Object.keys(after).map(k => [k, after[k] - before[k]]))
    const before = { stats: await stats(), counts: await counts(), momentum: await momentum(), summary: await summary() }

    // ---------- Test accounts ----------
    const user = async name => (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${`module-stats-test-${name}@example.invalid`}, '2001-01-01T02:00:00Z') returning id`)[0].id
    const sub = (u, row) => tx`update public.subscriptions set ${tx({ provider: 'stripe', cancel_at_period_end: false, ...row })} where user_id = ${u}`
    const log = (u, type, at, row = {}) =>
      tx`insert into public.billing_events ${tx({ user_id: u, type, created_at: at, plan: null, amount_cents: 0, ...row })}`
    const inDays = n => new Date(Date.now() + n * 86400_000)
    // Olga: a plan sold before the modules, Growth paid monthly.
    const olga = await user('olga')
    await sub(olga, { plan: 'growth', status: 'active', billing_cycle: 'monthly', current_period_end: inDays(10) })
    // Mia: SEO & GEO Scan Growth + AI Content Explore, paid monthly: $39. Her `plan` says Growth ($99). Renews in 10 days.
    const mia = await user('mia')
    await sub(mia, { plan: 'growth', status: 'active', billing_cycle: 'monthly', billing_model: 'modules', scan_size: 'growth', content_size: 'starter', monthly_price_cents: 3900, current_period_end: inDays(10) })
    // Noa: SEO & GEO Scan Accelerate alone, paid yearly, without a price written down. Renews in 200 days.
    const noa = await user('noa')
    await sub(noa, { plan: 'agency', status: 'active', billing_cycle: 'yearly', billing_model: 'modules', scan_size: 'agency', monthly_price_cents: null, current_period_end: inDays(200) })
    // Tom: AI Content Growth on a free trial that ends tomorrow.
    const tom = await user('tom')
    await sub(tom, { plan: 'growth', status: 'trialing', billing_cycle: 'monthly', billing_model: 'modules', content_size: 'growth', monthly_price_cents: 1800, trial_end: inDays(1), current_period_end: inDays(1) })

    // ---------- Module accounts, counted by what they hold ----------
    const after = { stats: await stats(), counts: await counts(), momentum: await momentum(), summary: await summary() }
    const moved = (scan, content, cycle, status) => plus(group(before.stats, scan, content, cycle, status), group(after.stats, scan, content, cycle, status))
    assert.deepEqual(moved('growth', 'starter', 'monthly', 'active'), { n: 1, cents: 3900, unpriced: 0, endingSoon: 0, renewing: 1, renewingCents: 3900, renewingUnpriced: 0 }, 'Mia: what she pays, and her renewal within 30 days')
    assert.deepEqual(moved('agency', null, 'yearly', 'active'), { n: 1, cents: 0, unpriced: 1, endingSoon: 0, renewing: 0, renewingCents: 0, renewingUnpriced: 0 }, 'Noa: no price written down, so the app counts her at the list price')
    assert.deepEqual(moved(null, 'growth', 'monthly', 'trialing'), { n: 1, cents: 1800, unpriced: 0, endingSoon: 1, renewing: 0, renewingCents: 0, renewingUnpriced: 0 }, 'Tom: a trial that ends soon')
    assert.equal(total(after.stats) - total(before.stats), 3, 'each module account is in one group, the old plan in none')
    console.log('✓ module accounts by what they hold, with what they pay')

    // ---------- The old plans are counted without them ----------
    assert.equal(total(after.counts) - total(before.counts), 1, 'only the account on an old plan is added to the plan counts')
    const growthMonthly = rows => total(rows.filter(r => r.plan === 'growth' && r.billing_cycle === 'monthly' && r.status === 'active' && r.provider === 'stripe' && r.canceling === false))
    assert.equal(growthMonthly(after.counts) - growthMonthly(before.counts), 1, 'Olga is on Growth monthly. Mia, whose plan column says Growth too, is not.')
    assert.equal(total(after.momentum.paying) - total(before.momentum.paying), 1, 'the paying box counts the old plan only')
    assert.equal(total(after.momentum.trials) - total(before.momentum.trials), 0, 'a module trial is not in the old trial rows')
    console.log('✓ plan counts and the two boxes leave the module accounts to admin_module_stats')

    // ---------- The cost budget: half of what the account really pays ----------
    const budget = async u => (await tx`select * from public.admin_cost_budget_rows(${month}::date, ${tx.json(PRICES)}, 0.5, ${u})`)[0]
    near((await budget(olga)).budget_usd, 49.5, 'an old plan: half of $99, as before')
    near((await budget(mia)).budget_usd, 19.5, 'a module account: half of the $39 it pays, not half of $99')
    near((await budget(noa)).budget_usd, 51.5, 'without a price written down: half of the list price of what it holds ($103)')
    assert.deepEqual([Number((await budget(tom)).budget_usd), (await budget(tom)).share], [0, null], 'a trial has no budget')
    await tx`update public.subscriptions set social_held = true, content_size = 'starter', monthly_price_cents = null where user_id = ${noa}`
    near((await budget(noa)).budget_usd, 58.5, 'Social Publish is priced at the size of AI Content ($103 + $7 + $7)')
    await tx`update public.subscriptions set social_held = false, content_size = null where user_id = ${noa}`
    // The old plans' prices alone, as the app sent them before this migration: an account on an old plan is unchanged.
    const oldPrices = Object.fromEntries(Object.entries(PRICES).filter(([key]) => key.split('/').length === 2))
    near((await tx`select * from public.admin_cost_budget_rows(${month}::date, ${tx.json(oldPrices)}, 0.25, ${olga})`)[0].budget_usd, 24.75)
    const modulesOf = s => ({ paying: Number(s.modules?.paying ?? 0), budget: Number(s.modules?.budget ?? 0) })
    assert.equal(modulesOf(after.summary).paying - modulesOf(before.summary).paying, 2, 'Mia and Noa are the paying module accounts')
    near(modulesOf(after.summary).budget - modulesOf(before.summary).budget, 71, 'their budgets added up')
    const planPaying = (s, plan, cycle) => Number(s.plans.find(p => p.plan === plan && p.cycle === cycle)?.paying ?? 0)
    assert.equal(planPaying(after.summary, 'growth', 'monthly') - planPaying(before.summary, 'growth', 'monthly'), 1, 'the Growth monthly row counts Olga, not Mia')
    assert.equal(planPaying(after.summary, 'agency', 'yearly') - planPaying(before.summary, 'agency', 'yearly'), 0, 'the Accelerate yearly row does not count Noa')
    assert.equal(Number(after.summary.paying) - Number(before.summary.paying), 3, 'the headline still counts every paying account')
    console.log('✓ cost budget from the price paid')

    // ---------- Plan changes: a switch to modules is not a plan change, a cancellation or a new customer ----------
    const NAME = 'SEO & GEO Scan Growth + AI Content Explore'
    await log(olga, 'subscribed', '2001-01-05T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly', amount_cents: 4900 })
    await log(olga, 'plan_changed', '2001-03-05T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', from_plan: 'starter', from_cycle: 'monthly' })
    await log(olga, 'renewed', '2001-03-06T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', amount_cents: 9900 })
    await log(olga, 'credit_purchased', '2001-03-07T03:00:00Z', { plan: 'growth', amount_cents: 4600, detail: '3 full scans' })
    await log(mia, 'subscribed', '2001-01-05T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', amount_cents: 9900 })
    await log(mia, 'plan_changed', '2001-03-10T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', from_plan: 'growth', from_cycle: 'monthly', detail: `Switched to ${NAME}` })
    await log(mia, 'plan_changed', '2001-03-20T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', from_plan: 'growth', from_cycle: 'monthly', detail: 'SEO & GEO Scan Growth' })
    await log(mia, 'renewed', '2001-03-21T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', amount_cents: 3900, detail: NAME })
    // Tom never paid: his change of modules happened during the trial.
    await log(tom, 'plan_changed', '2001-03-22T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', from_plan: 'starter', from_cycle: 'monthly', detail: 'AI Content Growth' })
    const [{ moves }] = await tx`select public.admin_plan_moves('2001-03-01', '2001-03-31', 'UTC') as moves`
    assert.deepEqual(moves.moves.map(x => [x.from_plan, x.from_cycle, x.plan, x.cycle, Number(x.n)]), [['starter', 'monthly', 'growth', 'monthly', 1]], 'only the change between old plans is a plan move')
    assert.deepEqual([moves.up, moves.down, moves.to_yearly, moves.to_monthly, moves.unknown].map(Number), [1, 0, 0, 0, 0])
    assert.deepEqual([moves.switched, moves.switched_accounts, moves.module_changes, moves.module_change_accounts, moves.during_trial].map(Number), [1, 1, 1, 1, 1])
    assert.deepEqual(moves.switched_from.map(x => [x.from_plan, x.from_cycle, Number(x.n)]), [['growth', 'monthly', 1]], 'a switch says which plan it came from')
    console.log('✓ plan moves, switches to modules and changes of modules are told apart')

    // ---------- Revenue by plan: a payment for modules has a row of its own ----------
    const revenue = await tx`select * from public.admin_revenue_by_plan('2001-03-01', '2001-03-31', 'UTC')`
    const row = plan => revenue.find(r => r.plan === plan)
    assert.deepEqual([Number(row('modules')?.subscription_cents), Number(row('modules')?.payments)], [3900, 1], 'the payment for modules')
    assert.deepEqual([Number(row('growth')?.subscription_cents), Number(row('growth')?.credits_cents), Number(row('growth')?.payments)], [9900, 4600, 2], 'the old plan keeps its row, and a pack is not taken for modules')
    assert.equal(revenue.length, 2)
    console.log('✓ revenue by plan')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error(`FAILED: ${err.message}`)
    process.exitCode = 1
  } else console.log('Rolled back: nothing was changed in the database.')
} finally {
  await sql.end()
}
