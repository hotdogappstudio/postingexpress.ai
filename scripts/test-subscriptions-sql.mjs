// Tries the subscription analysis migration (the momentum boxes and the Analysis tab of the admin's Subscriptions page)
// against the real database, inside one transaction that is ALWAYS rolled back, so nothing is kept. If the migration
// is already applied it is skipped and the functions are tested as they are.
// The test data sits in the year 2001, far away from any real payment. Numbers that are not tied to a period are
// read before the test accounts are made, and every check looks only at the difference.
//   npm run test:subscriptions-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20270106000100_subscription_analysis.sql', import.meta.url), 'utf8')
// The part of the migration that fills in the history. It only fills in what is empty, so it can be run again here.
const backfill = body.slice(body.indexOf('-- ---------- Fill in the history'), body.indexOf('-- ---------- Test mode renewals'))
assert.ok(backfill.includes('update public.billing_events'), 'the history part of the migration was found')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const TZ = 'Asia/Hong_Kong' // UTC+8, no daylight saving
const FROM = '2001-03-01'
const TO = '2001-03-31'

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`
      select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'billing_events' and column_name = 'credit_kind') as applied`
    if (applied) console.log('· migration already applied, testing the functions as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }

    // ---------- Nobody but the server may use any of it ----------
    const names = ['admin_trial_states', 'admin_paid_stretches', 'admin_subscription_momentum', 'admin_trial_outcomes', 'admin_subscriber_churn', 'admin_plan_moves', 'admin_addon_stats', 'admin_marketing_cohorts', 'process_billing_renewals']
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

    // ---------- Helpers ----------
    const user = async (name, createdAt = '2001-01-01T02:00:00Z') =>
      (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${`subs-test-${name}@example.invalid`}, ${createdAt}) returning id`)[0].id
    const log = (u, type, at, row = {}) =>
      tx`insert into public.billing_events ${tx({ user_id: u, type, created_at: at, plan: null, amount_cents: 0, ...row })}`
    const sub = (u, row) => tx`update public.subscriptions set ${tx({ provider: 'stripe', updated_at: '2001-01-01T00:00:00Z', ...row })} where user_id = ${u}`
    const events = u => tx`select type, plan::text as plan, billing_cycle, from_plan::text as from_plan, from_cycle, credit_kind, credit_qty, amount_cents from public.billing_events where user_id = ${u} order by created_at, id`

    // ---------- Filling in the history ----------
    // Rows as they were written before this migration: no cycle, no "from", no kind.
    const old = await user('old')
    const old2 = await user('old2')
    await sub(old, { plan: 'agency', status: 'active', billing_cycle: 'yearly' })
    await sub(old2, { plan: 'starter', status: 'trialing', billing_cycle: 'yearly' })
    await log(old, 'trial_started', '2001-05-01T03:00:00Z', { plan: 'growth' })
    await log(old, 'subscribed', '2001-05-08T03:00:00Z', { plan: 'growth', amount_cents: 94800 })
    await log(old, 'plan_changed', '2001-05-10T03:00:00Z', { plan: 'agency' })
    await log(old, 'renewed', '2001-05-12T03:00:00Z', { plan: 'agency', amount_cents: 24900 })
    await log(old, 'credit_purchased', '2001-05-13T03:00:00Z', { amount_cents: 4600, detail: '3 full scans' })
    await log(old, 'refunded', '2001-05-13T04:00:00Z', { amount_cents: 4600, detail: '3 full scans, refunded (2 of 3 credits taken back, the rest were already used)' })
    await log(old, 'credit_purchased', '2001-05-13T05:00:00Z', { amount_cents: 900, detail: '1 AI article' })
    await log(old, 'plan_changed', '2001-05-14T03:00:00Z', { plan: 'agency' })
    await log(old, 'renewed', '2001-05-15T03:00:00Z', { plan: 'agency', amount_cents: 238800 })
    await log(old, 'renewed', '2001-05-16T03:00:00Z', { plan: 'agency', amount_cents: 1234 })
    await log(old, 'refunded', '2001-05-17T03:00:00Z', { amount_cents: 1234, detail: 'Full refund' })
    await log(old2, 'trial_started', '2001-05-01T03:00:00Z', { plan: 'starter' })
    await tx.unsafe(backfill)
    const [trial, first, change1, monthly, pack, packRefund, article, change2, yearly, odd, planRefund] = await events(old)
    assert.deepEqual([first.billing_cycle, monthly.billing_cycle, yearly.billing_cycle, odd.billing_cycle], ['yearly', 'monthly', 'yearly', null], 'a payment of the monthly or yearly price says its cycle; any other amount does not')
    assert.equal(trial.billing_cycle, 'yearly', 'a trial was on the cycle its first payment was for')
    assert.deepEqual([change1.from_plan, change1.from_cycle, change1.plan, change1.billing_cycle], ['growth', 'yearly', 'agency', 'monthly'], 'a plan change knows where it came from')
    assert.deepEqual([change2.from_plan, change2.from_cycle, change2.plan, change2.billing_cycle], ['agency', 'monthly', 'agency', 'yearly'], 'a switch to yearly keeps the plan')
    assert.deepEqual([pack.credit_kind, pack.credit_qty, pack.plan], ['scan_full', 3, 'agency'], 'a pack knows what was bought, and on which plan')
    assert.deepEqual([article.credit_kind, article.credit_qty, article.plan], ['article', 1, 'agency'])
    assert.deepEqual([packRefund.credit_kind, packRefund.credit_qty], ['scan_full', 3], 'the refund of a pack knows the pack')
    assert.deepEqual([planRefund.credit_kind, planRefund.credit_qty], [null, null], 'the refund of a plan payment is not a pack')
    assert.equal((await events(old2))[0].billing_cycle, 'yearly', 'a trial with nothing after it is on the cycle the plan still has')
    const snapshot = JSON.stringify(await events(old))
    await tx.unsafe(backfill)
    assert.equal(JSON.stringify(await events(old)), snapshot, 'running it again changes nothing')
    console.log('✓ the history is filled in')

    // ---------- Before the test accounts ----------
    const churnOf = async (real = true, from = FROM, to = TO) => (await tx`select public.admin_subscriber_churn(${from}, ${to}, ${TZ}, ${real}) as j`)[0].j
    const momentumOf = async (real = true) => (await tx`select public.admin_subscription_momentum(${real}) as j`)[0].j
    const addonsOf = async (real = true) => (await tx`select public.admin_addon_stats(${FROM}, ${TO}, ${TZ}, ${real}) as j`)[0].j
    const before = await churnOf()
    const beforeAddons = await addonsOf()
    const m0 = await momentumOf()
    const m0All = await momentumOf(false)

    // ---------- Test data: March 2001 ----------
    const [ann, bob, cat, dan, eve, fay, gus] = await Promise.all(['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus'].map(n => user(n)))
    // Ann: trial on 1 Mar, pays on 8 Mar, moves up to Accelerate on 15 Mar, buys extra full scans twice.
    await log(ann, 'trial_started', '2001-03-01T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly' })
    await log(ann, 'subscribed', '2001-03-08T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', amount_cents: 9900 })
    await log(ann, 'plan_changed', '2001-03-15T03:00:00Z', { plan: 'agency', billing_cycle: 'monthly', from_plan: 'growth', from_cycle: 'monthly' })
    await log(ann, 'credit_purchased', '2001-03-16T03:00:00Z', { plan: 'agency', amount_cents: 4600, credit_kind: 'scan_full', credit_qty: 3 })
    await log(ann, 'credit_purchased', '2001-03-20T03:00:00Z', { plan: 'agency', amount_cents: 2300, credit_kind: 'scan_full', credit_qty: 1 })
    await sub(ann, { plan: 'agency', status: 'active', billing_cycle: 'monthly' })
    // Bob: trial on 2 Mar, says it costs too much, gone on 9 Mar without paying.
    await log(bob, 'trial_started', '2001-03-02T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly' })
    await log(bob, 'canceled', '2001-03-09T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly' })
    await tx`insert into public.cancel_feedback (account_id, plan, status, reason, created_at) values (${bob}, 'starter', 'trialing', 'too_expensive', '2001-03-05T03:00:00Z')`
    await sub(bob, { plan: 'starter', status: 'canceled' })
    // Cat: paying since 10 Feb, switches to yearly on 11 Mar, buys articles, cancels by choice on 20 Mar.
    await log(cat, 'subscribed', '2001-02-10T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly', amount_cents: 4900 })
    await log(cat, 'renewed', '2001-03-10T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly', amount_cents: 4900 })
    await log(cat, 'plan_changed', '2001-03-11T03:00:00Z', { plan: 'starter', billing_cycle: 'yearly', from_plan: 'starter', from_cycle: 'monthly' })
    await log(cat, 'credit_purchased', '2001-03-12T03:00:00Z', { plan: 'starter', amount_cents: 4000, credit_kind: 'article', credit_qty: 5 })
    await log(cat, 'canceled', '2001-03-20T03:00:00Z', { plan: 'starter', billing_cycle: 'yearly' })
    await tx`insert into public.cancel_feedback (account_id, plan, status, reason, created_at) values (${cat}, 'starter', 'active', 'no_results', '2001-03-18T03:00:00Z')`
    await sub(cat, { plan: 'starter', status: 'canceled', billing_cycle: 'yearly' })
    // Dan: paying yearly since 5 Jan, an old plan change with no "from", the card fails on 5 Mar and the plan ends on 8 Mar.
    await log(dan, 'subscribed', '2001-01-05T03:00:00Z', { plan: 'growth', billing_cycle: 'yearly', amount_cents: 94800 })
    await log(dan, 'plan_changed', '2001-03-02T03:00:00Z', { plan: 'growth' })
    await log(dan, 'payment_failed', '2001-03-05T03:00:00Z', { plan: 'growth', billing_cycle: 'yearly', amount_cents: 94800 })
    await log(dan, 'expired', '2001-03-08T03:00:00Z', { plan: 'growth', billing_cycle: 'yearly' })
    await sub(dan, { plan: 'growth', status: 'canceled', billing_cycle: 'yearly' })
    // Eve: trial on 25 Mar, still running, changes her mind about the plan during the trial.
    await log(eve, 'trial_started', '2001-03-25T03:00:00Z', { plan: 'growth', billing_cycle: 'yearly' })
    await log(eve, 'plan_changed', '2001-03-26T03:00:00Z', { plan: 'starter', billing_cycle: 'yearly', from_plan: 'growth', from_cycle: 'yearly' })
    await sub(eve, { plan: 'starter', status: 'trialing', billing_cycle: 'yearly' })
    // Fay: paid in January, left on 1 Feb, comes back on 10 Mar, moves down to Growth, buys one article and gets it refunded.
    await log(fay, 'subscribed', '2001-01-10T03:00:00Z', { plan: 'agency', billing_cycle: 'monthly', amount_cents: 24900 })
    await log(fay, 'canceled', '2001-02-01T03:00:00Z', { plan: 'agency', billing_cycle: 'monthly' })
    await log(fay, 'subscribed', '2001-03-10T03:00:00Z', { plan: 'agency', billing_cycle: 'monthly', amount_cents: 24900 })
    await log(fay, 'plan_changed', '2001-03-20T03:00:00Z', { plan: 'growth', billing_cycle: 'monthly', from_plan: 'agency', from_cycle: 'monthly' })
    await log(fay, 'credit_purchased', '2001-03-21T03:00:00Z', { plan: 'growth', amount_cents: 900, credit_kind: 'article', credit_qty: 1 })
    await log(fay, 'refunded', '2001-03-22T03:00:00Z', { amount_cents: 900, credit_kind: 'article', credit_qty: 1 })
    await sub(fay, { plan: 'growth', status: 'active', billing_cycle: 'monthly' })
    // Gus: a test-mode account that also tried and paid. Not counted once real payments are on.
    await log(gus, 'trial_started', '2001-03-03T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly' })
    await log(gus, 'subscribed', '2001-03-04T03:00:00Z', { plan: 'starter', billing_cycle: 'monthly', amount_cents: 4900 })
    await log(gus, 'credit_purchased', '2001-03-05T03:00:00Z', { plan: 'starter', amount_cents: 700, credit_kind: 'scan_full', credit_qty: 1 })
    await sub(gus, { plan: 'starter', status: 'active', billing_cycle: 'monthly', provider: 'simulated' })
    // Credits: Ann used two extra scans in March, one of them failed and came back. Three are still in her wallet.
    const ledger = (u, kind, delta, reason, ref, at) =>
      tx`insert into public.credit_ledger (user_id, kind, delta, reason, ref, created_at) values (${u}, ${kind}, ${delta}, ${reason}, ${ref}, ${at})`
    await ledger(ann, 'scan_full', -1, 'spend', 'subs-test-scan-1', '2001-03-17T03:00:00Z')
    await ledger(ann, 'scan_full', -1, 'spend', 'subs-test-scan-2', '2001-03-18T03:00:00Z')
    await ledger(ann, 'scan_full', 1, 'refund', 'subs-test-scan-2', '2001-03-18T04:00:00Z')
    await tx`insert into public.credit_balances (user_id, kind, balance) values (${ann}, 'scan_full', 3)`

    // ---------- Free trials ----------
    const trials = async (real = true, from = FROM, to = TO) => (await tx`select public.admin_trial_outcomes(${from}, ${to}, ${TZ}, ${real}) as j`)[0].j
    const t = await trials()
    assert.deepEqual([t.started, t.converted, t.dropped, t.running], [3, 1, 1, 1], 'Ann paid, Bob left, Eve is still trying')
    assert.equal(Number(t.avg_days_to_pay), 7, 'Ann paid 7 days after her trial began')
    const trialPlan = (plan, cycle) => { const r = t.by_plan.find(p => p.plan === plan && p.cycle === cycle); return r && [r.started, r.converted, r.dropped, r.running] }
    assert.deepEqual(trialPlan('growth', 'monthly'), [1, 1, 0, 0])
    assert.deepEqual(trialPlan('starter', 'monthly'), [1, 0, 1, 0])
    assert.deepEqual(trialPlan('growth', 'yearly'), [1, 0, 0, 1], 'a trial is listed under the plan it started on')
    assert.deepEqual(t.reasons, [{ reason: 'too_expensive', n: 1 }])
    const tAll = await trials(false)
    assert.deepEqual([tAll.started, tAll.converted], [4, 2], 'with test plans counted, Gus is in')
    const tEmpty = await trials(true, '2001-07-01', '2001-07-31')
    assert.deepEqual([tEmpty.started, tEmpty.converted, tEmpty.avg_days_to_pay, tEmpty.by_plan, tEmpty.reasons], [0, 0, null, [], []], 'an empty period is zeros and empty lists')
    // 1 March in Hong Kong starts at 16:00 UTC on 28 February, so in UTC+8 Ann's 03:00 UTC trial is on 1 March, and a period that ends on 28 Feb misses it.
    assert.equal((await trials(true, '2001-02-01', '2001-02-28')).started, 0)
    console.log('✓ free trials: paid, left, still running')

    // ---------- Paying subscribers ----------
    const c = await churnOf()
    assert.deepEqual([c.paying_start, c.joined, c.joined_back, c.left, c.left_failed, c.paying_end, c.subscribers], [2, 2, 1, 2, 1, 2, 4],
      'Cat and Dan were paying, Ann and Fay joined (Fay for the second time), Cat chose to leave and Dan was lost to a failed card')
    assert.equal(c.paying_start + c.joined - c.left, c.paying_end, 'the numbers add up')
    assert.deepEqual([Number(c.left_avg_days), Number(c.left_median_days)], [50, 50], 'Cat stayed 38 days and Dan 62')
    assert.ok(Number(c.current_avg_days) > 22 && Number(c.current_avg_days) < 23, `Ann and Fay have paid for about 22.5 days at the end of the period, got ${c.current_avg_days}`)
    const churnPlan = (plan, cycle) => { const r = c.by_plan.find(p => p.plan === plan && p.cycle === cycle); return r && [r.subscribers, r.left] }
    assert.deepEqual(churnPlan('agency', 'monthly'), [1, 0], 'Ann counts for the plan she is on now')
    assert.deepEqual(churnPlan('starter', 'yearly'), [1, 1], 'Cat counts for the plan she left on')
    assert.deepEqual(churnPlan('growth', 'yearly'), [1, 1])
    assert.deepEqual(churnPlan('growth', 'monthly'), [1, 0])
    assert.deepEqual(c.reasons, [{ reason: 'no_results', n: 1 }], "only what paying customers said; Bob's trial answer is not here")
    const keptAt = (j, months) => j.kept.find(k => k.months === months)
    assert.deepEqual(c.kept.map(k => k.months), [1, 3, 6, 12])
    assert.deepEqual([keptAt(c, 1).reached - keptAt(before, 1).reached, keptAt(c, 1).kept - keptAt(before, 1).kept], [5, 4], "five stretches, and only Fay's first one ended within a month")
    assert.deepEqual([keptAt(c, 3).reached - keptAt(before, 3).reached, keptAt(c, 3).kept - keptAt(before, 3).kept], [5, 2], 'only Ann and Fay are still paying after 3 months')
    assert.equal(c.ever_paid - before.ever_paid, 4)
    assert.equal(c.lifetime_cents - before.lifetime_cents, 16800 + 13800 + 94800 + 49800, 'everything they paid, after refunds')
    const cAll = await churnOf(false)
    assert.deepEqual([cAll.joined, cAll.subscribers], [3, 5], 'with test plans counted, Gus is in')
    const feb = await churnOf(true, '2001-02-01', '2001-02-28')
    assert.deepEqual([feb.paying_start, feb.joined, feb.left, feb.paying_end], [2, 1, 1, 2], 'February: Dan and Fay were paying, Cat joined, Fay left')
    console.log('✓ paying subscribers: joined, left, how long they stayed')

    // ---------- Plan changes ----------
    const moves = async (real = true, order = ['starter', 'growth', 'agency']) => (await tx`select public.admin_plan_moves(${FROM}, ${TO}, ${TZ}, ${real}, ${order}) as j`)[0].j
    const m = await moves()
    assert.deepEqual([m.up, m.up_accounts, m.down, m.down_accounts], [1, 1, 1, 1], 'Ann moved up, Fay moved down')
    assert.deepEqual([m.to_yearly, m.to_yearly_accounts, m.to_monthly, m.to_monthly_accounts], [1, 1, 0, 0], 'Cat switched to yearly')
    assert.deepEqual([m.unknown, m.during_trial], [1, 1], "Dan's old change has no \"from\"; Eve's change during her trial is not a real plan change")
    const move = (from, to) => m.moves.find(r => `${r.from_plan}/${r.from_cycle}` === from && `${r.plan}/${r.cycle}` === to)?.n
    assert.equal(m.moves.length, 3)
    assert.deepEqual([move('growth/monthly', 'agency/monthly'), move('agency/monthly', 'growth/monthly'), move('starter/monthly', 'starter/yearly')], [1, 1, 1])
    const twoPlans = await moves(true, ['starter', 'growth'])
    assert.deepEqual([twoPlans.up, twoPlans.down, twoPlans.to_yearly], [0, 0, 1], 'the app says which plan is higher: a plan it does not list is neither up nor down')
    console.log('✓ plan changes: up, down, monthly and yearly')

    // ---------- Extra credits ----------
    const a = await addonsOf()
    assert.equal(a.buyers - beforeAddons.buyers, 3, 'Ann, Cat and Fay bought something')
    const kind = (j, id) => j.kinds.find(k => k.kind === id)
    const scans = kind(a, 'scan_full')
    const articles = kind(a, 'article')
    assert.deepEqual([scans.buyers, scans.repeat_buyers, scans.packs, scans.units, scans.cents, scans.refunded_cents], [1, 1, 2, 4, 6900, 0], 'Ann bought extra scans twice')
    assert.deepEqual(scans.by_size, [{ qty: 1, packs: 1, cents: 2300 }, { qty: 3, packs: 1, cents: 4600 }], 'smallest pack first')
    assert.deepEqual(scans.by_plan, [{ plan: 'agency', buyers: 1, packs: 2, units: 4, cents: 6900, subscribers: 1 }])
    assert.equal(scans.used, 1, 'two scans were started with a credit, and one credit came back')
    assert.equal(scans.held - kind(beforeAddons, 'scan_full').held, 3)
    assert.deepEqual([articles.buyers, articles.repeat_buyers, articles.packs, articles.units, articles.cents, articles.refunded_cents], [2, 0, 2, 6, 4900, 900])
    const articlePlan = plan => articles.by_plan.find(p => p.plan === plan)
    assert.deepEqual([articlePlan('starter').buyers, articlePlan('starter').subscribers], [1, 1])
    assert.deepEqual([articlePlan('growth').buyers, articlePlan('growth').subscribers], [1, 2], 'Dan and Fay were on Growth, Fay bought')
    assert.equal(kind(await addonsOf(false), 'scan_full').buyers, 2, 'with test plans counted, Gus is in')
    console.log('✓ extra credits: who bought, how much, how often')

    // ---------- The month-by-month grid ----------
    const grid = async real => (await tx`select public.admin_marketing_cohorts('paid', 4, ${TZ}, null, '2001-04-15', ${real}) as j`)[0].j
    const march = j => j.rows.filter(r => r.cohort === '2001-03-01').reduce((n, r) => n + r.size, 0)
    assert.equal(march(await grid(true)), 1, 'Ann first paid in March')
    assert.equal(march(await grid(false)), 2, 'and so did Gus, on a test plan')
    assert.equal(march((await tx`select public.admin_marketing_cohorts('paid', 4, ${TZ}, null, '2001-04-15') as j`)[0].j), 2, 'left out, every account counts, as on the Marketing page')
    console.log('✓ the month-by-month grid can leave test plans out')

    // ---------- Right now ----------
    await tx`update public.subscriptions set status = 'trialing', trial_end = now() + interval '2 days', current_period_end = now() + interval '2 days' where user_id = ${eve}`
    await tx`update public.subscriptions set plan = 'growth', status = 'trialing', billing_cycle = 'monthly', trial_end = now() + interval '6 days', cancel_at_period_end = true where user_id = ${bob}`
    await tx`update public.subscriptions set current_period_end = now() + interval '10 days' where user_id = ${ann}`
    await tx`update public.subscriptions set current_period_end = now() + interval '5 days', cancel_at_period_end = true where user_id = ${fay}`
    await tx`update public.subscriptions set plan = 'growth', status = 'past_due', billing_cycle = 'yearly', current_period_end = now() - interval '1 day' where user_id = ${dan}`
    await tx`update public.subscriptions set plan = 'agency', status = 'active', billing_cycle = 'yearly', current_period_end = now() + interval '200 days' where user_id = ${cat}`
    // Two trials of the last 90 days: Hal left, Ivy paid and bought a pack two days ago.
    const hal = await user('hal')
    const ivy = await user('ivy')
    const ago = days => new Date(Date.now() - days * 86400_000).toISOString()
    await log(hal, 'trial_started', ago(10), { plan: 'starter', billing_cycle: 'monthly' })
    await log(hal, 'canceled', ago(3), { plan: 'starter', billing_cycle: 'monthly' })
    await sub(hal, { plan: 'starter', status: 'canceled' })
    await log(ivy, 'trial_started', ago(20), { plan: 'starter', billing_cycle: 'monthly' })
    await log(ivy, 'subscribed', ago(13), { plan: 'starter', billing_cycle: 'monthly', amount_cents: 4900 })
    await log(ivy, 'credit_purchased', ago(2), { plan: 'starter', amount_cents: 700, credit_kind: 'scan_full', credit_qty: 1 })
    await sub(ivy, { plan: 'starter', status: 'canceled' }) // not running, so she is in none of the lists below
    const m1 = await momentumOf()
    const line = (j, list, plan, cycle, extra = {}) => {
      const r = j[list].find(x => x.plan === plan && x.billing_cycle === cycle && Object.entries(extra).every(([k, v]) => x[k] === v))
      return r ?? { n: 0, ending_soon: 0, renewing: 0 }
    }
    const added = (list, plan, cycle, extra, field) => line(m1, list, plan, cycle, extra)[field] - line(m0, list, plan, cycle, extra)[field]
    assert.deepEqual([added('trials', 'starter', 'yearly', { canceling: false }, 'n'), added('trials', 'starter', 'yearly', { canceling: false }, 'ending_soon')], [1, 1], "Eve's trial ends in 2 days")
    assert.deepEqual([added('trials', 'growth', 'monthly', { canceling: true }, 'n'), added('trials', 'growth', 'monthly', { canceling: true }, 'ending_soon')], [1, 0], "Bob's trial is set to cancel and has 6 days left")
    assert.deepEqual([added('paying', 'agency', 'monthly', { status: 'active', canceling: false }, 'n'), added('paying', 'agency', 'monthly', { status: 'active', canceling: false }, 'renewing')], [1, 1], 'Ann renews in 10 days')
    assert.deepEqual([added('paying', 'growth', 'monthly', { status: 'active', canceling: true }, 'n'), added('paying', 'growth', 'monthly', { status: 'active', canceling: true }, 'renewing')], [1, 0], 'Fay is set to cancel, so she will not be charged again')
    assert.deepEqual([added('paying', 'growth', 'yearly', { status: 'past_due', canceling: false }, 'n'), added('paying', 'growth', 'yearly', { status: 'past_due', canceling: false }, 'renewing')], [1, 0], "Dan's payment failed: counted, but not as a renewal to come")
    assert.deepEqual([added('paying', 'agency', 'yearly', { status: 'active', canceling: false }, 'n'), added('paying', 'agency', 'yearly', { status: 'active', canceling: false }, 'renewing')], [1, 0], "Cat's yearly plan renews in 200 days")
    assert.deepEqual([m1.trials_converted - m0.trials_converted, m1.trials_dropped - m0.trials_dropped], [1, 1], 'of the recent trials, Ivy paid and Hal left')
    assert.deepEqual([m1.addon_cents - m0.addon_cents, m1.addon_buyers - m0.addon_buyers], [700, 1], 'Ivy bought a pack 2 days ago')
    const m1All = await momentumOf(false)
    const total = (j, list) => j[list].reduce((n, r) => n + r.n, 0)
    assert.equal(total(m1All, 'paying') - total(m0All, 'paying') - (total(m1, 'paying') - total(m0, 'paying')), 1, 'with test plans counted, Gus is one more paying plan')
    const narrow = (await tx`select public.admin_subscription_momentum(true, 5, 1, 1) as j`)[0].j
    assert.equal(line(narrow, 'trials', 'starter', 'yearly', { canceling: false }).ending_soon - line(m0, 'trials', 'starter', 'yearly', { canceling: false }).ending_soon, 0, 'the windows can be made smaller: 2 days is not within 1')
    assert.deepEqual([narrow.trials_converted - m1.trials_converted, narrow.addon_cents - m1.addon_cents], [-1, -700], 'and Ivy, who started 20 days ago and bought 2 days ago, falls outside 5 days and 1 day')
    console.log('✓ right now: trials and paying plans, what is ending and what renews')

    // ---------- Test mode renewals say which cycle ----------
    await tx`update public.subscriptions set provider = 'simulated', plan = 'growth', status = 'active', billing_cycle = 'yearly', cancel_at_period_end = false, sim_card_ok = true, current_period_end = now() - interval '1 hour' where user_id = ${gus}`
    await tx`select public.process_billing_renewals()`
    const renewal = (await events(gus)).at(-1)
    assert.deepEqual([renewal.type, renewal.plan, renewal.billing_cycle, renewal.amount_cents], ['renewed', 'growth', 'yearly', 94800])
    console.log('✓ test mode renewals record the cycle')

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
