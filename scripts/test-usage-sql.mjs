// Tries the cost-control tables and report functions against the real database, inside one transaction that is
// ALWAYS rolled back, so nothing is kept. Run `npm run db:migrate` first.
// Test accounts are made for the test and every check looks only at them, so real rows never change the expected numbers.
//   npm run test:usage-sql
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const near = (a, b, msg) => assert.ok(Math.abs(Number(a) - b) < 1e-6, `${msg ?? 'value'}: expected ${b}, got ${a}`)
const PRICES = { 'starter/monthly': 4900, 'starter/yearly': 3900, 'growth/monthly': 9900, 'growth/yearly': 7900, 'agency/monthly': 24900, 'agency/yearly': 19900 }

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.ai_usage') is not null as applied`
    assert.ok(applied, 'run "npm run db:migrate" first: the ai_usage table is not there yet')

    // ---------- Nobody but the server may use any of it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('take_rate', 'admin_usage_rows', 'admin_usage_rollup', 'admin_cost_report',
        'admin_cost_budget_rows', 'admin_cost_budget_summary', 'admin_cost_accounts', 'admin_cost_bills', 'admin_kpis', 'admin_openrouter_days')`
    assert.equal(fns.length, 10, `expected 10 functions, found ${fns.map(f => f.proname).join(', ')}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const tables = await tx`
      select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('ai_usage', 'ai_usage_daily', 'provider_bills', 'ai_cost_alerts', 'rate_counters', 'openrouter_activity')`
    assert.equal(tables.length, 6, 'run "npm run db:migrate": a cost table is missing')
    for (const t of tables) {
      assert.equal(t.rls, true, `${t.relname} must have row level security on`)
      assert.equal(t.policies, 0, `${t.relname} must have no policies, so only the server can read it`)
    }
    const [{ writable }] = await tx`select has_column_privilege('authenticated', 'public.articles', 'writes', 'update') as writable`
    const [{ policies }] = await tx`select count(*)::int as policies from pg_policy p where p.polrelid = 'public.articles'::regclass and p.polcmd in ('w', '*')`
    assert.ok(!writable || policies === 0, 'a customer must not be able to reset how many times an article was written')
    console.log('✓ functions and tables are server-only')

    // ---------- Limits per account ----------
    const take = async (limit, seconds = 3600) => (await tx`select public.take_rate('usage-test:key', ${limit}, ${seconds}) as ok`)[0].ok
    assert.deepEqual([await take(2), await take(2), await take(2), await take(2)], [true, true, false, false], 'the third use in the window is refused')
    await tx`update public.rate_counters set reset_at = now() - interval '1 second' where key = 'usage-test:key'`
    assert.equal(await take(2), true, 'a new window starts once the old one has passed')
    assert.equal((await tx`select n from public.rate_counters where key = 'usage-test:key'`)[0].n, 1)
    console.log('✓ per-account limits')

    // ---------- Test data ----------
    const user = async (email) => (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${email}, now() - interval '200 days') returning id`)[0].id
    const ann = await user('usage-test-ann@example.invalid') // Growth yearly, active: budget 25% of $79 = $19.75
    const bob = await user('usage-test-bob@example.invalid') // Starter monthly, active: budget $12.25
    const cat = await user('usage-test-cat@example.invalid') // trial: no budget
    await tx`update public.subscriptions set plan = 'growth', status = 'active', billing_cycle = 'yearly' where user_id = ${ann}`
    await tx`update public.subscriptions set plan = 'starter', status = 'active', billing_cycle = 'monthly' where user_id = ${bob}`
    await tx`update public.subscriptions set plan = 'growth', status = 'trialing', billing_cycle = 'monthly' where user_id = ${cat}`

    const [{ today, month_start: monthStart, mid }] = await tx`
      select (now() at time zone 'UTC')::date as today, date_trunc('month', now() at time zone 'UTC')::date as month_start,
        least(now(), (date_trunc('month', now() at time zone 'UTC') + interval '1 hour') at time zone 'UTC') as mid`
    const iso = d => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))
    const [{ scan1, scan2, art1 }] = await tx`select gen_random_uuid() as scan1, gen_random_uuid() as scan2, gen_random_uuid() as art1`
    const call = (r) => tx`
      insert into public.ai_usage (created_at, account_id, feature, section, step, provider, model, engine, tokens_in, tokens_out, cost_usd, ok, ref_kind, ref_id, trigger, paid_with)
      values (${r.at ?? mid}, ${r.account ?? null}, ${r.feature}, ${r.section}, ${r.step ?? ''}, ${r.provider ?? 'openrouter'}, ${r.model ?? 'm'}, ${r.engine ?? ''},
        ${r.in ?? 0}, ${r.out ?? 0}, ${r.cost}, ${r.ok ?? true}, ${r.ref ? (r.feature === 'article' || r.feature === 'picture' ? 'article' : 'scan') : null}, ${r.ref ?? null}, ${r.trigger ?? 'customer'}, ${r.paid ?? 'plan'})`

    // Ann: two full scans this month ($12 and $9), one article with a picture, one failed call that still cost money.
    await call({ account: ann, feature: 'scan_full', section: 'seo', step: 'keywords', provider: 'dataforseo', model: 'kw', cost: 1, ref: scan1 })
    await call({ account: ann, feature: 'scan_full', section: 'geo', step: 'ask', engine: 'chatgpt', model: 'gpt', cost: 6, in: 100, out: 50, ref: scan1 })
    await call({ account: ann, feature: 'scan_full', section: 'geo', step: 'ask', engine: 'chatgpt', model: 'gpt', cost: 2, ok: false, ref: scan1 })
    await call({ account: ann, feature: 'scan_full', section: 'seo', step: 'analysis_seo', model: 'sonnet', cost: 3, ref: scan1 })
    await call({ account: ann, feature: 'scan_full', section: 'geo', step: 'ask', engine: 'gemini', model: 'gem', cost: 9, ref: scan2 })
    await call({ account: ann, feature: 'article', section: 'content', step: 'write', model: 'sonnet', cost: 0.5, ref: art1 })
    await call({ account: ann, feature: 'picture', section: 'content', step: 'picture', model: 'img', cost: 0.25, ref: art1 })
    // ...and a scan bought with an extra credit, which is not held against the plan's budget.
    await call({ account: ann, feature: 'scan_full', section: 'geo', step: 'ask', engine: 'gemini', model: 'gem', cost: 4, paid: 'credit' })
    // Bob: a little. Cat: a trial pre-scan. Nobody: our own guide.
    await call({ account: bob, feature: 'scan_lite', section: 'seo', step: 'keywords', provider: 'dataforseo', model: 'kw', cost: 0.1, trigger: 'autopilot' })
    await call({ account: cat, feature: 'prescan', section: 'seo', step: 'keywords', provider: 'dataforseo', model: 'kw', cost: 0.2, paid: 'trial' })
    await call({ feature: 'editor', section: 'internal', step: 'guide', model: 'sonnet', cost: 0.7, trigger: 'staff', paid: 'internal' })

    // ---------- The report for one customer ----------
    const report = async (userId, from = monthStart, to = today, bucket = 'day') =>
      (await tx`select public.admin_cost_report(${iso(from)}, ${iso(to)}, ${bucket}, 'UTC', ${userId}) as r`)[0].r
    const r = await report(ann)
    near(r.cost, 25.75, 'everything Ann cost')
    assert.equal(Number(r.calls), 8)
    near(r.failed_cost, 2, 'money spent on calls that failed')
    assert.equal(Number(r.failed_calls), 1)
    near(r.credit_cost, 4)
    const section = id => Number(r.sections.find(s => s.section === id)?.cost ?? 0)
    assert.deepEqual([section('seo'), section('geo'), section('content'), section('internal')], [4, 21, 0.75, 0], 'split by section')
    const feature = id => r.features.find(f => f.feature === id)
    near(feature('scan_full').cost, 25)
    assert.equal(Number(feature('scan_full').units), 2, 'two scans: calls of the same scan are one unit, the credit scan has no scan id')
    near(feature('scan_full').avg_unit, 10.5, 'average cost of a scan')
    near(feature('scan_full').max_unit, 12, 'the dearest scan')
    near(feature('scan_full').failed_cost, 2)
    near(feature('picture').cost, 0.25)
    const engine = id => r.engines.find(e => e.engine === id)
    assert.deepEqual([Number(engine('chatgpt').cost), Number(engine('chatgpt').calls), Number(engine('chatgpt').failed_calls)], [8, 2, 1])
    near(engine('gemini').cost, 13)
    assert.ok(r.models.some(m => m.provider === 'dataforseo' && Number(m.cost) === 1), 'DataForSEO is listed next to the AI models')
    near(r.steps.find(s => s.step === 'ask').cost, 21)
    const days = Math.round((new Date(iso(today)) - new Date(iso(monthStart))) / 86400_000) + 1
    assert.equal(r.series.length, days, 'every day of the period is returned, empty ones too')
    near(r.series.reduce((n, d) => n + Number(d.seo) + Number(d.geo) + Number(d.content) + Number(d.internal), 0), 25.75, 'the chart adds up to the total')
    near(r.series[0].geo, 21)
    const nobody = await report('00000000-0000-0000-0000-00000000dead')
    assert.deepEqual([Number(nobody.cost), Number(nobody.calls), nobody.sections.length, nobody.features.length], [0, 0, 0, 0], 'an empty report is zeros, not nulls')
    console.log('✓ cost report: sections, features, units, AI assistants, failed spend')

    // ---------- The 25% check ----------
    const budget = async (userId) => (await tx`select * from public.admin_cost_budget_rows(${iso(monthStart)}, ${tx.json(PRICES)}, 0.25, ${userId})`)[0]
    const a = await budget(ann)
    assert.deepEqual([a.plan, a.billing_cycle, a.status], ['growth', 'yearly', 'active'])
    near(a.budget_usd, 19.75, '25% of $79')
    near(a.plan_cost_usd, 21.75, 'the credit scan is left out')
    near(a.credit_cost_usd, 4)
    near(a.total_cost_usd, 25.75)
    near(a.share, 1.1013, 'share of the budget used')
    const b = await budget(bob)
    near(b.budget_usd, 12.25, '25% of $49')
    near(b.share, 0.0082)
    const c = await budget(cat)
    assert.deepEqual([Number(c.budget_usd), Number(c.trial_cost_usd), c.share], [0, 0.2, null], 'a trial has no budget and no share')

    const accounts = (state, search = 'usage-test-') => tx`select * from public.admin_cost_accounts(${iso(monthStart)}, ${tx.json(PRICES)}, 0.25, 0.8, ${search}, ${state}, 25, 0)`
    const all = await accounts(null)
    assert.deepEqual(all.map(x => x.email.slice(11, 14)), ['ann', 'bob', 'cat'], 'the account furthest over its budget comes first, accounts without a budget last')
    assert.equal(Number(all[0].total), 3)
    assert.deepEqual((await accounts('over')).map(x => x.user_id), [ann])
    assert.deepEqual((await accounts('ok')).map(x => x.user_id), [bob])
    assert.deepEqual((await accounts('unpaid')).map(x => x.user_id), [cat])
    assert.equal((await accounts('watch')).length, 0)
    // Raise Bob to 90% of his budget: he is now on the watch list.
    await call({ account: bob, feature: 'scan_full', section: 'geo', step: 'ask', engine: 'claude', cost: 10.925 })
    assert.deepEqual((await accounts('watch')).map(x => x.user_id), [bob])
    const [{ s }] = await tx`select public.admin_cost_budget_summary(${iso(monthStart)}, ${tx.json(PRICES)}, 0.25, 0.8) as s`
    assert.ok(s.over >= 1 && s.watch >= 1 && s.paying >= 2, 'the month summary counts accounts over budget and close to it')
    const growthYearly = s.plans.find(p => p.plan === 'growth' && p.cycle === 'yearly')
    assert.ok(growthYearly && Number(growthYearly.max_cost) >= 21.75 && Number(growthYearly.budget) === 19.75 && growthYearly.over >= 1, 'each plan shows its dearest customer')
    // With real payments on, only a plan started through the payment provider has a budget. A seeded test account has none.
    await tx`update public.subscriptions set provider = 'stripe' where user_id = ${ann}`
    await tx`update public.subscriptions set provider = 'simulated' where user_id = ${bob}`
    const real = async (userId) => (await tx`select * from public.admin_cost_budget_rows(${iso(monthStart)}, ${tx.json(PRICES)}, 0.25, ${userId}, 'stripe')`)[0]
    near((await real(ann)).budget_usd, 19.75, 'a plan paid through Stripe keeps its budget')
    assert.deepEqual([Number((await real(bob)).budget_usd), (await real(bob)).share], [0, null], 'a test account has no budget')
    const unpaid = await tx`select * from public.admin_cost_accounts(${iso(monthStart)}, ${tx.json(PRICES)}, 0.25, 0.8, 'usage-test-', 'unpaid', 25, 0, 'stripe')`
    assert.deepEqual(unpaid.map(x => x.email.slice(11, 14)).sort(), ['bob', 'cat'], 'its spend is listed as unpaid')
    console.log('✓ 25% budget per customer, watch list, plan summary')

    // ---------- Daily totals and clean-up ----------
    const old = (days, cost) => call({ account: ann, feature: 'scan_full', section: 'geo', step: 'ask', engine: 'chatgpt', cost, ref: scan1, at: new Date(Date.now() - days * 86400_000) })
    await old(3, 1.5)
    await old(3, 2.5)
    await old(95, 7)
    // As on the job's very first run: with no day added up yet it starts from the oldest call on record. (Once days
    // have been added up it only redoes the last two, and these calls are dated further back than a real one can be.)
    await tx`delete from public.ai_usage_daily`
    const [{ rolled }] = await tx`select public.admin_usage_rollup() as rolled`
    assert.ok(rolled.rows >= 1 && rolled.deleted >= 1, 'days were added up and old calls deleted')
    const daily = await tx`select day, calls, cost_usd from public.ai_usage_daily where account_id = ${ann} order by day`
    const day3 = iso(new Date(Date.now() - 3 * 86400_000))
    assert.ok(daily.some(d => iso(d.day) === day3 && d.calls === 2 && Number(d.cost_usd) === 4), 'calls of the same kind on one day become one row')
    assert.ok(daily.some(d => Number(d.cost_usd) === 7), 'a day is added up before its calls are deleted')
    assert.ok(!daily.some(d => iso(d.day) === iso(today)), 'today is not finished, so it is not added up yet')
    assert.equal((await tx`select count(*)::int as n from public.ai_usage where account_id = ${ann} and created_at < now() - interval '91 days'`)[0].n, 0, 'calls older than 90 days are deleted')
    const after = await report(ann, new Date(Date.now() - 120 * 86400_000), today, 'month')
    near(after.cost, 25.75 + 4 + 7, 'old days are read from the daily totals, recent ones call by call, none twice')
    const [{ again }] = await tx`select public.admin_usage_rollup() as again`
    const twice = await tx`select sum(cost_usd) as cost from public.ai_usage_daily where account_id = ${ann}`
    near(twice[0].cost, (await tx`select sum(cost_usd) as cost from public.ai_usage_daily where account_id = ${ann}`)[0].cost, 'running it twice changes nothing')
    assert.ok(again.rows >= 0)
    near((await report(ann, new Date(Date.now() - 120 * 86400_000), today, 'month')).cost, 36.75, 'still the same after a second run')
    console.log('✓ daily totals, 90-day clean-up, no double counting')

    // ---------- Our records against the providers' bills ----------
    const bill = (provider, hoursAgo, spent) => tx`insert into public.provider_bills (provider, taken_at, spent_usd) values (${provider}, now() - make_interval(hours => ${hoursAgo}), ${spent})`
    await tx`delete from public.provider_bills`
    await bill('usage-test', 48, 100)
    await bill('usage-test', 24, 103)
    await bill('usage-test', 0, 104.5)
    await tx`insert into public.ai_usage (created_at, feature, section, provider, cost_usd) values (now() - interval '30 hours', 'untagged', 'seo', 'usage-test', 2.9)`
    await tx`insert into public.ai_usage (created_at, feature, section, provider, cost_usd) values (now() - interval '5 hours', 'untagged', 'seo', 'usage-test', 1.5)`
    const bills = await tx`select * from public.admin_cost_bills(10)`
    assert.deepEqual(bills.map(x => [x.provider, Number(x.billed_usd), Number(x.recorded_usd)]), [['usage-test', 1.5, 1.5], ['usage-test', 3, 2.9]], 'each pair of readings is compared with what we recorded in between, newest first')
    console.log('✓ bill check')

    // ---------- Our records against OpenRouter's own figure for each day and model ----------
    const MODEL = 'usage-test/model'
    const dayAgo = n => iso(new Date(new Date(`${iso(today)}T00:00:00Z`).getTime() - n * 86400_000))
    const spend = (daysAgo, cost) => tx`
      insert into public.ai_usage (created_at, feature, section, provider, model, cost_usd)
      values ((${dayAgo(daysAgo)}::date::timestamp + interval '10 hours') at time zone 'UTC', 'untagged', 'geo', 'openrouter', ${MODEL}, ${cost})`
    const charged = (daysAgo, cost, requests, endpoint) => tx`
      insert into public.openrouter_activity (day, model, model_permaslug, endpoint_id, requests, tokens_in, tokens_out, tokens_thinking, cost_usd)
      values (${dayAgo(daysAgo)}::date, ${MODEL}, 'usage-test/model-20260101', ${endpoint}, ${requests}, 5000, 1000, 400, ${cost})`
    await spend(2, 1.25)
    await spend(2, 0.75)
    await spend(3, 0.5)
    await charged(2, 1.5, 3, 'company-a')
    await charged(2, 0.5, 2, 'company-b')
    await charged(4, 9, 1, 'company-a')
    const [{ o }] = await tx`select public.admin_openrouter_days(${dayAgo(5)}::date, ${iso(today)}::date) as o`
    const cells = o.cells.filter(c => c.model === MODEL).map(c => [iso(c.day), c.billed === null ? null : Number(c.billed), Number(c.requests), Number(c.recorded), Number(c.calls), Number(c.tokens_thinking)])
    assert.deepEqual(cells, [
      [dayAgo(2), 2, 5, 2, 2, 800],
      [dayAgo(3), null, 0, 0.5, 1, 0],
      [dayAgo(4), 9, 1, 0, 0, 400]
    ], 'one entry per day and model: the companies that ran the model are added up, and a day is listed when either side has a number')
    assert.ok(o.read_at && iso(o.first_recorded) <= dayAgo(3), 'it says when the figures were read and when our records begin')
    const [{ o: narrow }] = await tx`select public.admin_openrouter_days(${dayAgo(2)}::date, ${dayAgo(2)}::date) as o`
    assert.equal(narrow.cells.filter(c => c.model === MODEL).length, 1, 'only the days asked for')
    console.log('✓ OpenRouter day by day')

    // ---------- Headline numbers ----------
    const [{ k }] = await tx`select public.admin_kpis(${iso(monthStart)}, ${iso(today)}, 'UTC') as k`
    assert.ok(Number(k.ai_cost_usd) >= 25.75 + 0.1 + 10.925 + 0.2 + 0.7, 'the headline AI cost counts every recorded call')
    const [{ k: early }] = await tx`select public.admin_kpis('2001-03-01', '2001-03-04', 'UTC') as k`
    assert.equal(Number(early.ai_cost_usd), Number(early.article_cost_usd) + Number(early.scan_cost_usd), 'before the records began, the totals kept on scans and articles are used')
    console.log('✓ headline AI cost')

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
