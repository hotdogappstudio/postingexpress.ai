// Tries the admin migration and its report functions against the real database, inside one transaction that is
// ALWAYS rolled back, so nothing is kept. If the migration is already applied it is skipped and the functions are tested as they are.
// The test data sits in the year 2001, far away from any real payment, so real rows never change the expected numbers.
//   npm run test:admin-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20261220000100_admin.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const TZ = 'Asia/Hong_Kong' // UTC+8, no daylight saving

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.admin_audit_log') is not null as applied`
    if (applied) console.log('· migration already applied, testing the functions as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }

    // ---------- Nobody but the server may use any of it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'admin\\_%'`
    // The 12 of the admin migration, plus the ones later migrations added (costs, countries). All must be server-only.
    assert.ok(fns.length >= 12, `expected at least 12 admin functions, found ${fns.length}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const tables = await tx`
      select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('admin_audit_log', 'account_suspensions')`
    // The staff tables have their own test (npm run test:staff-sql).
    assert.equal(tables.length, 2)
    for (const t of tables) {
      assert.equal(t.rls, true, `${t.relname} must have row level security on`)
      assert.equal(t.policies, 0, `${t.relname} must have no policies, so only the server can read it`)
    }
    console.log('✓ functions and tables are server-only')

    // ---------- Test data ----------
    const user = async (email, createdAt) =>
      (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${email}, ${createdAt}) returning id`)[0].id
    const ann = await user('admin-test-ann@example.invalid', '2001-03-01T02:00:00Z')
    const bob = await user('admin-test-bob@example.invalid', '2001-03-02T02:00:00Z')
    const cat = await user('admin-test-cat@example.invalid', '2001-02-10T02:00:00Z') // signed up before the period
    const pay = (u, type, cents, at, plan = 'growth') =>
      tx`insert into public.billing_events (user_id, type, plan, amount_cents, created_at) values (${u}, ${type}, ${plan}, ${cents}, ${at})`

    // Ann: trial on 1 Mar, first payment on 2 Mar (Hong Kong time: 16:30 UTC on the 1st is 00:30 on the 2nd), part refund on 3 Mar.
    await pay(ann, 'trial_started', 0, '2001-03-01T03:00:00Z')
    await pay(ann, 'subscribed', 9900, '2001-03-01T16:30:00Z')
    await pay(ann, 'refunded', 2000, '2001-03-03T05:00:00Z', null)
    // Bob: trial on 2 Mar, walks away on 3 Mar without paying.
    await pay(bob, 'trial_started', 0, '2001-03-02T03:00:00Z')
    await pay(bob, 'canceled', 0, '2001-03-03T03:00:00Z')
    // Cat: paying since February, renews and buys credits on 1 Mar, a failed charge and a cancellation on 3 Mar.
    await pay(cat, 'subscribed', 4900, '2001-02-10T03:00:00Z', 'starter')
    await pay(cat, 'renewed', 4900, '2001-03-01T04:00:00Z', 'starter')
    await pay(cat, 'credit_purchased', 4000, '2001-03-01T05:00:00Z', 'starter')
    await pay(cat, 'payment_failed', 4900, '2001-03-03T04:00:00Z', 'starter')
    await pay(cat, 'canceled', 0, '2001-03-03T06:00:00Z', 'starter')

    // ---------- Revenue per day ----------
    const series = (from, to, bucket, tz = TZ) => tx`select * from public.admin_revenue_series(${from}, ${to}, ${bucket}, ${tz})`
    const iso = d => d.toISOString().slice(0, 10)
    const days = await series('2001-03-01', '2001-03-04', 'day')
    assert.deepEqual(days.map(d => iso(d.bucket)), ['2001-03-01', '2001-03-02', '2001-03-03', '2001-03-04'], 'every day is returned, empty ones too')
    const [d1, d2, d3, d4] = days
    assert.deepEqual([Number(d1.subscription_cents), Number(d1.renewal_cents), Number(d1.credits_cents), d1.payments], [4900, 4900, 4000, 2])
    assert.deepEqual([Number(d2.subscription_cents), Number(d2.new_cents), d2.payments], [9900, 9900, 1], 'a payment at 00:30 local time belongs to that local day')
    assert.deepEqual([Number(d3.refunds_cents), d3.refunds, d3.failed, Number(d3.subscription_cents)], [2000, 1, 1, 0], 'refunds are positive amounts in their own column')
    assert.deepEqual([Number(d4.subscription_cents), Number(d4.credits_cents), Number(d4.refunds_cents), d4.payments], [0, 0, 0, 0])
    const utcDays = await series('2001-03-01', '2001-03-02', 'day', 'UTC')
    assert.equal(Number(utcDays[0].subscription_cents), 4900 + 9900, 'in UTC the same payment is still on 1 March')
    assert.equal(Number(utcDays[1].subscription_cents), 0)
    console.log('✓ daily revenue, time zones and empty days')

    // ---------- Weeks and months ----------
    const weeks = await series('2001-03-01', '2001-03-14', 'week')
    assert.deepEqual(weeks.map(w => iso(w.bucket)), ['2001-02-26', '2001-03-05', '2001-03-12'], 'weeks start on Monday')
    assert.equal(Number(weeks[0].subscription_cents), 14800, 'the first week only counts payments inside the period')
    const months = await series('2001-02-01', '2001-03-31', 'month')
    assert.deepEqual(months.map(m => [iso(m.bucket), Number(m.subscription_cents)]), [['2001-02-01', 4900], ['2001-03-01', 14800]])
    console.log('✓ weekly and monthly buckets')

    // ---------- Headline numbers ----------
    const [{ k }] = await tx`select public.admin_kpis('2001-03-01', '2001-03-04', ${TZ}) as k`
    assert.equal(k.subscription_cents, 14800)
    assert.equal(k.new_cents, 9900)
    assert.equal(k.renewal_cents, 4900)
    assert.equal(k.credits_cents, 4000)
    assert.equal(k.refunds_cents, 2000)
    assert.equal(k.subscription_cents + k.credits_cents - k.refunds_cents, 16800, 'net revenue')
    assert.equal(k.payments, 3)
    assert.equal(k.paying_customers, 2)
    assert.equal(k.failed_payments, 1)
    assert.equal(k.failed_cents, 4900)
    assert.equal(k.trials_started, 2)
    assert.equal(k.trials_converted, 1, 'Ann paid after her trial, Bob did not')
    assert.equal(k.new_paying, 1, 'Cat first paid in February, so only Ann is new')
    assert.equal(k.cancellations, 2)
    assert.equal(k.churned_paid, 1, 'Bob never paid, so only Cat counts as churn')
    assert.equal(k.signups, 2, 'Cat signed up before the period')
    const [{ k: empty }] = await tx`select public.admin_kpis('2001-06-01', '2001-06-30', ${TZ}) as k`
    assert.deepEqual([empty.subscription_cents, empty.payments, empty.signups, empty.trials_converted], [0, 0, 0, 0], 'an empty period is all zeros, not nulls')
    console.log('✓ headline numbers')

    // ---------- Breakdowns ----------
    const byPlan = await tx`select * from public.admin_revenue_by_plan('2001-03-01', '2001-03-04', ${TZ})`
    const planRow = p => byPlan.find(r => r.plan === p)
    assert.equal(Number(planRow('growth').subscription_cents), 9900)
    assert.deepEqual([Number(planRow('starter').subscription_cents), Number(planRow('starter').credits_cents)], [4900, 4000])
    assert.equal(Number(planRow(null).refunds_cents), 2000, 'refunds have no plan')
    const top = await tx`select * from public.admin_top_customers('2001-03-01', '2001-03-04', ${TZ}, 5)`
    assert.deepEqual(top.map(t => [t.email, Number(t.net_cents)]), [['admin-test-cat@example.invalid', 8900], ['admin-test-ann@example.invalid', 7900]], 'top customers are ranked after refunds')
    const paid = await tx`select * from public.admin_payments('2001-03-01', '2001-03-04', ${TZ}, ${['subscribed', 'renewed', 'credit_purchased']}, null, 2, 0)`
    assert.equal(paid.length, 2, 'page size is respected')
    assert.equal(Number(paid[0].total), 3, 'the total counts every match, not only this page')
    assert.equal(paid[0].email, 'admin-test-ann@example.invalid', 'newest first')
    const annOnly = await tx`select * from public.admin_payments(null, null, 'UTC', null, ${ann}, 50, 0)`
    assert.equal(annOnly.length, 3)
    console.log('✓ revenue by plan, top customers, payment list')

    // ---------- Customers ----------
    await tx`update public.subscriptions set plan = 'growth', status = 'active', billing_cycle = 'yearly' where user_id = ${ann}`
    await tx`update public.subscriptions set plan = 'starter', status = 'canceled' where user_id = ${cat}`
    const customers = (args = {}) => tx`select * from public.admin_customers(${args.search ?? 'admin-test-'}, ${args.plan ?? null}, ${args.status ?? null}, ${args.cycle ?? null}, ${args.scope ?? 'all'}, ${args.sort ?? 'newest'}, 25, 0)`
    const all = await customers()
    assert.equal(all.length, 3)
    assert.equal(Number(all[0].total), 3)
    assert.deepEqual(all.map(c => c.email.slice(11, 14)), ['bob', 'ann', 'cat'], 'newest sign-up first')
    const annRow = all.find(c => c.user_id === ann)
    assert.deepEqual([Number(annRow.paid_cents), Number(annRow.refunded_cents), annRow.status, annRow.billing_cycle, annRow.suspended], [9900, 2000, 'active', 'yearly', false])
    assert.deepEqual((await customers({ sort: 'spend' })).map(c => c.email.slice(11, 14)), ['cat', 'ann', 'bob'], 'sorted by what they paid, after refunds')
    assert.deepEqual((await customers({ status: 'active' })).map(c => c.user_id), [ann])
    assert.deepEqual((await customers({ scope: 'subscriptions' })).map(c => c.email.slice(11, 14)), ['ann', 'cat'], 'free accounts are not subscriptions')
    assert.equal((await customers({ search: 'ADMIN-TEST-ANN' })).length, 1, 'search ignores case')
    await tx`insert into public.account_suspensions (account_id, reason) values (${bob}, 'test')`
    assert.deepEqual((await customers({ status: 'suspended' })).map(c => c.user_id), [bob])
    const counts = await tx`select * from public.admin_subscription_counts() where plan = 'growth' and billing_cycle = 'yearly' and status = 'active'`
    assert.ok(counts.reduce((n, c) => n + c.n, 0) >= 1, 'the active yearly Growth plan is counted')
    const [found] = await tx`select * from public.admin_find_user('  Admin-Test-Bob@Example.Invalid ')`
    assert.equal(found.user_id, bob, 'finding a person ignores case and spaces')
    console.log('✓ customer list, filters, sorting, suspension')

    // ---------- Credits given by staff ----------
    const adjust = async (delta, max = 50) => (await tx`select public.admin_adjust_credits(${ann}, 'article', ${delta}, ${max}, 'test') as v`)[0].v
    assert.equal(await adjust(5), 5)
    assert.equal(await adjust(46), -1, 'over the cap is refused')
    assert.equal(await adjust(-2), 3)
    assert.equal(await adjust(-10), 0, 'taking back stops at zero')
    assert.equal(await adjust(-1), 0, 'nothing left to take')
    const ledger = await tx`select delta from public.credit_ledger where user_id = ${ann} and reason = 'adjustment' order by id`
    assert.deepEqual(ledger.map(l => l.delta), [5, -2, -3], 'the ledger records what really changed')
    console.log('✓ staff credit adjustments')

    // ---------- Articles ----------
    const [{ id: site }] = await tx`insert into public.sites (user_id, domain) values (${ann}, 'admin-test.example.com') returning id`
    const article = (status, startedAt, cost) => tx`
      insert into public.articles (user_id, site_id, planned_for, topic, status, writing_started_at, cost_usd, created_at)
      values (${ann}, ${site}, '2001-03-05', ${`admin test ${status}`}, ${status}, ${startedAt}, ${cost}, '2001-02-20T00:00:00Z')`
    await article('draft', '2001-03-01T03:00:00Z', 0.2)
    await article('published', '2001-03-01T16:30:00Z', 0.3)
    await article('failed', '2001-03-02T03:00:00Z', 0.05)
    await article('planned', null, 0)
    const articleDays = await tx`select * from public.admin_article_series('2001-03-01', '2001-03-03', 'day', ${TZ})`
    assert.deepEqual(articleDays.map(d => [d.written, d.failed, Number(d.cost_usd)]), [[1, 0, 0.2], [1, 1, 0.35], [0, 0, 0]])
    const [{ s }] = await tx`select public.admin_article_stats('2001-03-01', '2001-03-03', ${TZ}) as s`
    assert.deepEqual([s.written, s.failed, Number(s.cost_usd).toFixed(2)], [2, 1, '0.55'])
    assert.ok(s.pipeline.planned >= 1 && s.pipeline.failed >= 1, 'the pipeline counts every article by status')
    const listed = await tx`select * from public.admin_articles('admin test', null, null, '2001-03-01', '2001-03-03', ${TZ}, null, 25, 0)`
    assert.equal(listed.length, 3, 'the planned article was added in February, outside the period')
    assert.equal(listed[0].email, 'admin-test-ann@example.invalid')
    assert.equal((await tx`select * from public.admin_articles(null, 'failed', null, null, null, 'UTC', ${ann}, 25, 0)`).length, 1)
    console.log('✓ article reports')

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
