// Tries the insights tables and functions (sign-up country, source, last active day, website category, cancel reason,
// customers by country) against the real database, inside one transaction that is ALWAYS rolled back, so nothing is kept.
// Run `npm run db:migrate` first. Real accounts are counted before the test accounts are made, and every check looks
// only at the difference, so real rows never change the expected numbers.
//   npm run test:insights-sql
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const TZ = 'Asia/Hong_Kong' // UTC+8, no daylight saving

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.account_insights') is not null as applied`
    assert.ok(applied, 'run "npm run db:migrate" first: the account_insights table is not there yet')

    // ---------- Nobody but the server may use any of it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('touch_account_insight', 'admin_country_counts', 'admin_sites_without_category', 'count_web_visit', 'admin_trend_series', 'admin_marketing_visits', 'admin_marketing_accounts', 'admin_marketing_cohorts')`
    assert.equal(fns.length, 8, `expected 8 functions, found ${fns.map(f => f.sig).join(', ')}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const tables = await tx`
      select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('account_insights', 'site_insights', 'cancel_feedback', 'web_visits', 'web_visit_sources', 'marketing_spend')`
    assert.equal(tables.length, 6, 'run "npm run db:migrate": a table is missing')
    for (const t of tables) {
      assert.equal(t.rls, true, `${t.relname} must have row level security on`)
      assert.equal(t.policies, 0, `${t.relname} must have no policies, so only the server can read it`)
    }
    console.log('✓ functions and tables are server-only')

    // ---------- Customers by country ----------
    const counts = async (from, to, tz = TZ, realOnly = false) => {
      const rows = await tx`select * from public.admin_country_counts(${from}, ${to}, ${tz}, ${realOnly})`
      return new Map(rows.map(r => [`${r.country}/${r.confirmed}`, r]))
    }
    /** What the test accounts added to one line, on top of the real accounts counted before. */
    const added = (before, after, key) => {
      const a = after.get(key) ?? { accounts: 0, paying: 0, new_accounts: 0 }
      const b = before.get(key) ?? { accounts: 0, paying: 0, new_accounts: 0 }
      return [a.accounts - b.accounts, a.paying - b.paying, a.new_accounts - b.new_accounts]
    }
    const total = map => [...map.values()].reduce((n, r) => n + r.accounts, 0)
    const before = await counts('2001-03-01', '2001-03-03')
    const [{ n: realAccounts }] = await tx`select count(*)::int as n from public.subscriptions`
    assert.equal(total(before), realAccounts, 'every account is counted exactly once')
    assert.ok([...before.values()].every(r => r.new_accounts === 0), 'no real account was created in 2001')

    const user = async (email, createdAt) =>
      (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${email}, ${createdAt}) returning id`)[0].id
    const setCountry = (u, country) => tx`
      insert into public.account_settings (account_id, country) values (${u}, ${country})
      on conflict (account_id) do update set country = excluded.country`
    const plan = (u, status, provider = 'simulated') => tx`update public.subscriptions set plan = 'growth', status = ${status}, provider = ${provider} where user_id = ${u}`
    const touch = (u, o = {}) => tx`select public.touch_account_insight(${u}, ${o.country ?? null}, ${o.source ?? null}, ${o.medium ?? null}, ${o.campaign ?? null}, ${o.referrer ?? null}, ${o.landing ?? null}, ${o.at ?? null})`

    // Ann: chose Hong Kong herself (typed in lower case by an older form), signed up from Japan, pays through Stripe.
    const ann = await user('insights-test-ann@example.invalid', '2001-03-01T02:00:00Z')
    await setCountry(ann, 'hk')
    await touch(ann, { country: 'JP' })
    await plan(ann, 'active', 'stripe')
    // Bob: never asked, signed up from Japan, on a test-mode plan. Created at 00:30 on 2 March, Hong Kong time.
    const bob = await user('insights-test-bob@example.invalid', '2001-03-01T16:30:00Z')
    await touch(bob, { country: 'JP' })
    await plan(bob, 'active')
    // Cat: an old free-text country that is not a code, and we never saw where she signed up. On a free trial.
    const cat = await user('insights-test-cat@example.invalid', '2001-03-03T02:00:00Z')
    await setCountry(cat, 'Hong Kong')
    await plan(cat, 'trialing')
    // Dan: chose Taiwan, signed up before the period.
    const dan = await user('insights-test-dan@example.invalid', '2001-02-10T02:00:00Z')
    await setCountry(dan, ' TW ')
    await plan(dan, 'trialing')

    const after = await counts('2001-03-01', '2001-03-03')
    assert.equal(total(after), realAccounts + 4, 'the four new accounts are each counted once')
    assert.deepEqual(added(before, after, 'HK/true'), [1, 1, 1], 'the country the customer chose wins over where they signed up')
    assert.deepEqual(added(before, after, 'JP/false'), [1, 1, 1], 'without a chosen country, the sign-up country is used and marked as an estimate')
    assert.deepEqual(added(before, after, '/false'), [1, 0, 1], 'free text that is not a country code counts as not known, and a trial is not paying')
    assert.deepEqual(added(before, after, 'TW/true'), [1, 0, 0], 'an account from before the period is counted but is not new')
    assert.deepEqual(added(before, after, 'JP/true'), [0, 0, 0])

    const hkDay = await counts('2001-03-02', '2001-03-02')
    assert.deepEqual(added(before, hkDay, 'JP/false'), [1, 1, 1], 'a sign-up at 00:30 local time belongs to that local day')
    assert.deepEqual(added(before, hkDay, 'HK/true'), [1, 1, 0])
    const utcDay = await counts('2001-03-02', '2001-03-02', 'UTC')
    assert.deepEqual(added(before, utcDay, 'JP/false'), [1, 1, 0], 'in UTC the same sign-up is still on 1 March')

    // With real payments on, a test-mode plan is not a paying customer (the same rule as "Subscribers right now").
    const beforeReal = await counts('2001-03-01', '2001-03-03', TZ, true)
    assert.deepEqual(added(before, beforeReal, 'HK/true').slice(0, 1), [1])
    const paidReal = key => (beforeReal.get(key)?.paying ?? 0)
    const paidAll = key => (after.get(key)?.paying ?? 0)
    assert.equal(paidAll('JP/false') - paidReal('JP/false') >= 1, true, 'the test-mode plan drops out of paying')
    await plan(ann, 'active', 'simulated')
    const annTest = await counts('2001-03-01', '2001-03-03', TZ, true)
    assert.equal((beforeReal.get('HK/true')?.paying ?? 0) - (annTest.get('HK/true')?.paying ?? 0), 1, 'and a Stripe plan counts')
    await plan(ann, 'active', 'stripe')

    // An invited team member has no plan of their own, so is not a customer.
    await tx`delete from public.subscriptions where user_id = ${dan}`
    assert.equal(total(await counts('2001-03-01', '2001-03-03')), realAccounts + 3)
    console.log('✓ customers by country')

    // ---------- Sign-up country, source and last active day ----------
    const insight = async u => (await tx`select * from public.account_insights where account_id = ${u}`)[0]
    const today = (await tx`select (now() at time zone 'UTC')::date::text as d`)[0].d
    const day = d => (d instanceof Date ? d.toISOString().slice(0, 10) : d)

    await touch(cat) // seen, but the platform could not tell the country
    let row = await insight(cat)
    assert.deepEqual([row.signup_country, row.source, row.first_visit_at, day(row.last_active_on)], [null, null, null, today], 'a first touch with nothing known still marks the day')
    await touch(cat, { country: 'SG', source: 'google', medium: 'cpc', campaign: 'spring', referrer: 'google.com', landing: '/pricing', at: '2001-03-02T00:00:00Z' })
    row = await insight(cat)
    assert.deepEqual([row.signup_country, row.source, row.medium, row.campaign, row.referrer_host, row.landing_path], ['SG', 'google', 'cpc', 'spring', 'google.com', '/pricing'], 'what was missing is filled in later')
    await touch(cat, { country: 'US', source: 'facebook', medium: 'social', referrer: 'facebook.com', landing: '/', at: '2001-04-01T00:00:00Z' })
    row = await insight(cat)
    assert.deepEqual([row.signup_country, row.source, row.medium, row.campaign, row.referrer_host, row.landing_path], ['SG', 'google', 'cpc', 'spring', 'google.com', '/pricing'], 'the sign-up country and the first source are never overwritten')
    assert.equal(row.first_visit_at.toISOString(), '2001-03-02T00:00:00.000Z')

    await tx`update public.account_insights set last_active_on = '2001-01-01' where account_id = ${cat}`
    await touch(cat)
    assert.equal(day((await insight(cat)).last_active_on), today, 'the last active day moves forward')
    await tx`update public.account_insights set last_active_on = '2999-01-01' where account_id = ${cat}`
    await touch(cat)
    assert.equal(day((await insight(cat)).last_active_on), '2999-01-01', 'and never backwards')
    const [{ n: rowsForCat }] = await tx`select count(*)::int as n from public.account_insights where account_id = ${cat}`
    assert.equal(rowsForCat, 1, 'one row per account')
    console.log('✓ sign-up country, source and last active day')

    // ---------- Websites without a category ----------
    const missing = async () => (await tx`select * from public.admin_sites_without_category(100)`)
    const site = async (u, domain) => (await tx`insert into public.sites (user_id, domain) values (${u}, ${domain}) returning id`)[0].id
    const scan = async (u, siteId, domain, status, at) =>
      (await tx`insert into public.scans (user_id, site_id, domain, level, status, created_at) values (${u}, ${siteId}, ${domain}, 'lite', ${status}, ${at}) returning id`)[0].id
    const startTotal = Number((await missing())[0]?.total ?? 0)

    const done = await site(ann, 'insights-done.example.com')
    await scan(ann, done, 'insights-done.example.com', 'done', '2001-03-01T03:00:00Z')
    const latest = await scan(ann, done, 'insights-done.example.com', 'done', '2001-03-02T03:00:00Z')
    await scan(ann, done, 'insights-done.example.com', 'failed', '2001-03-03T03:00:00Z')
    const failedOnly = await site(ann, 'insights-failed.example.com')
    await scan(ann, failedOnly, 'insights-failed.example.com', 'failed', '2001-03-01T03:00:00Z')
    await site(bob, 'insights-never-scanned.example.com')

    let list = await missing()
    assert.equal(Number(list[0].total), startTotal + 1, 'only a website with a finished scan is waiting for a category')
    const mine = list.filter(r => r.domain.startsWith('insights-'))
    assert.deepEqual(mine.map(r => [r.domain, r.site_id, r.account_id, r.scan_id]), [['insights-done.example.com', done, ann, latest]], 'it comes with its latest finished scan')
    assert.equal((await tx`select * from public.admin_sites_without_category(1)`).length, 1, 'the limit is kept')
    assert.equal(Number((await tx`select * from public.admin_sites_without_category(1)`)[0].total), startTotal + 1, 'and the total still counts them all')

    await tx`insert into public.site_insights (site_id, account_id, category, selling_model, scan_id) values (${done}, ${ann}, 'baby_kids', 'online_shop', ${latest})`
    list = await missing()
    assert.equal(Number(list[0]?.total ?? 0), startTotal, 'once it has a category it is no longer waiting')
    assert.ok(!list.some(r => r.site_id === done))
    console.log('✓ websites without a category')

    // ---------- Visits and the trend chart ----------
    // May 2001: nothing real happened then, so every number below comes from this test.
    const trend = async (from, to, bucket, tz = TZ, test = false) =>
      (await tx`select to_char(bucket, 'YYYY-MM-DD"T"HH24:MI') as at, * from public.admin_trend_series(${from}, ${to}, ${bucket}, ${tz}, ${test})`)
        .map(p => [p.at, Number(p.visits), Number(p.signups), Number(p.trials), Number(p.sales_cents)])
    const visit = (hour, n, country = 'HK', test = false) => tx`insert into public.web_visits (hour, country, test, visits) values (${hour}, ${country}, ${test}, ${n})`
    const event = (u, type, cents, when) => tx`insert into public.billing_events (user_id, type, plan, amount_cents, created_at) values (${u}, ${type}, 'growth', ${cents}, ${when})`
    assert.deepEqual(await trend('2001-05-01', '2001-05-03', 'day'), [['2001-05-01T00:00', 0, 0, 0, 0], ['2001-05-02T00:00', 0, 0, 0, 0], ['2001-05-03T00:00', 0, 0, 0, 0]], 'every day is returned, empty ones as zeros')

    await visit('2001-05-01T03:00:00Z', 4)              // 11:00 on 1 May in Hong Kong
    await visit('2001-05-01T03:00:00Z', 2, 'JP')        // the same hour from another country
    await visit('2001-05-01T16:00:00Z', 5)              // 00:00 on 2 May in Hong Kong, still 1 May in UTC
    await visit('2001-05-03T15:00:00Z', 1)              // 23:00 on 3 May
    await visit('2001-05-03T16:00:00Z', 9)              // 4 May in Hong Kong: outside the period
    await visit('2001-05-02T03:00:00Z', 50, 'HK', true) // a developer's local copy
    const eve = await user('insights-test-eve@example.invalid', '2001-05-01T16:30:00Z') // 00:30 on 2 May
    await event(eve, 'trial_started', 0, '2001-05-02T02:00:00Z')
    await event(eve, 'subscribed', 9900, '2001-05-03T02:00:00Z')
    await event(eve, 'renewed', 9900, '2001-05-03T05:00:00Z')
    await event(eve, 'credit_purchased', 500, '2001-05-03T05:00:00Z')
    await event(eve, 'refunded', 300, '2001-05-03T06:00:00Z')

    assert.deepEqual(await trend('2001-05-01', '2001-05-03', 'day'), [
      ['2001-05-01T00:00', 6, 0, 0, 0], ['2001-05-02T00:00', 5, 1, 1, 0], ['2001-05-03T00:00', 1, 0, 0, 19800]
    ], 'each number falls on the staff member\'s own calendar day; sales are plan payments only, before refunds')
    assert.deepEqual(await trend('2001-05-01', '2001-05-03', 'day', 'UTC'), [
      ['2001-05-01T00:00', 11, 1, 0, 0], ['2001-05-02T00:00', 0, 0, 1, 0], ['2001-05-03T00:00', 10, 0, 0, 19800]
    ], 'in UTC the same moments belong to other days')
    assert.deepEqual((await trend('2001-05-01', '2001-05-03', 'day', TZ, true)).map(p => p[1]), [6, 55, 1], 'visits to a local copy only count when asked for')
    const hours = await trend('2001-05-01', '2001-05-02', 'hour')
    assert.equal(hours.length, 48, 'two days hour by hour')
    assert.deepEqual([hours[0][0], hours[47][0]], ['2001-05-01T00:00', '2001-05-02T23:00'])
    assert.deepEqual(hours.filter(p => p[1] || p[2] || p[3]), [['2001-05-01T11:00', 6, 0, 0, 0], ['2001-05-02T00:00', 5, 1, 0, 0], ['2001-05-02T10:00', 0, 0, 1, 0]])
    assert.deepEqual(await trend('2001-05-01', '2001-05-03', 'week'), [['2001-04-30T00:00', 12, 1, 1, 19800]], 'a week starts on Monday and only holds what is in the period')
    assert.deepEqual((await trend('2001-04-20', '2001-05-03', 'month')).map(p => [p[0], p[1]]), [['2001-04-01T00:00', 0], ['2001-05-01T00:00', 12]])
    assert.equal((await trend('2001-05-01', '2001-05-03', 'minute')).length, 3, 'an unknown grouping falls back to days')

    // Counting a visit adds one to the hour that is running now, per country.
    const nowHour = async (country, test = false) => Number((await tx`select coalesce(sum(visits), 0) as n from public.web_visits where hour = date_trunc('hour', now(), 'UTC') and country = ${country} and test = ${test}`)[0].n)
    const startHk = await nowHour('HK')
    const startNone = await nowHour('')
    const startTest = await nowHour('HK', true)
    await tx`select public.count_web_visit('HK')`
    await tx`select public.count_web_visit('HK')`
    await tx`select public.count_web_visit()`
    await tx`select public.count_web_visit('HK', true)`
    assert.deepEqual([await nowHour('HK') - startHk, await nowHour('') - startNone, await nowHour('HK', true) - startTest], [2, 1, 1])
    console.log('✓ visits and the trend chart')

    // ---------- Marketing: a visit is also counted with where it came from ----------
    const nowSource = async (channel, o = {}) => Number((await tx`
      select coalesce(sum(visits), 0) as n from public.web_visit_sources
      where hour = date_trunc('hour', now(), 'UTC') and country = ${o.country ?? 'HK'} and test = ${o.test ?? false} and channel = ${channel}
        and source = ${o.source ?? ''} and campaign = ${o.campaign ?? ''} and landing_path = ${o.landing ?? ''} and device = ${o.device ?? ''}`)[0].n)
    const ad = { source: 'Google', campaign: 'spring', landing: '/pricing', device: 'mobile' }
    // The calls above came without a source, as from a server that has not been updated yet: filed as 'unknown'.
    const startUnknown = await nowSource('unknown')
    const startAd = await nowSource('paid_search', ad)
    const startHk2 = await nowHour('HK')
    await tx`select public.count_web_visit('HK', false, 'paid_search', 'Google', 'spring', '/pricing', 'mobile')`
    await tx`select public.count_web_visit('HK', false, 'paid_search', 'Google', 'spring', '/pricing', 'mobile')`
    await tx`select public.count_web_visit('HK', false, 'paid_search', 'Google', 'spring', '/pricing', 'desktop')`
    await tx`select public.count_web_visit('HK', false, '  ', null, null, null, null)`
    await tx`select public.count_web_visit(p_country => 'HK', p_test => false)`
    assert.equal(await nowSource('paid_search', ad) - startAd, 2, 'the same source, page and device in the same hour is one row that counts up')
    assert.equal(await nowSource('paid_search', { ...ad, device: 'desktop' }), 1)
    assert.equal(await nowSource('unknown') - startUnknown, 2, 'without a channel the visit is "not recorded"')
    assert.equal(await nowHour('HK') - startHk2, 5, 'and every one of them is still counted for the Overview')
    await tx`select public.count_web_visit('HK', false, ${'c'.repeat(80)}, ${'s'.repeat(300)}, ${'k'.repeat(300)}, ${`/${'p'.repeat(300)}`}, ${'d'.repeat(80)})`
    const [long] = await tx`select char_length(channel) as channel, char_length(source) as source, char_length(campaign) as campaign, char_length(landing_path) as landing, char_length(device) as device from public.web_visit_sources where source like 'sss%'`
    assert.deepEqual(long, { channel: 30, source: 100, campaign: 100, landing: 150, device: 20 }, 'long values are cut')
    // Since 2002 only count_web_visit has written to the two tables (the tests above put rows in 2001 by hand).
    const [{ n: apart }] = await tx`
      select count(*)::int as n
      from (select hour, country, test, sum(visits) as visits from public.web_visit_sources where hour >= '2002-01-01' group by 1, 2, 3) s
      full join (select hour, country, test, visits from public.web_visits where hour >= '2002-01-01') w using (hour, country, test)
      where s.visits is distinct from w.visits`
    assert.equal(apart, 0, 'the Marketing page and the Overview count the same visits, hour by hour and country by country')
    console.log('✓ a visit is counted with its source')

    // ---------- Marketing: the visits report ----------
    // June 2001: again nothing real happened then.
    const from = (hour, n, o = {}) => tx`
      insert into public.web_visit_sources (hour, country, test, channel, source, campaign, landing_path, device, visits)
      values (${hour}, ${o.country ?? 'HK'}, ${o.test ?? false}, ${o.channel ?? 'organic_search'}, ${o.source ?? 'Google'}, ${o.campaign ?? ''}, ${o.landing ?? '/'}, ${o.device ?? 'desktop'}, ${n})`
    const visitsReport = async (a, z, o = {}) =>
      (await tx`select public.admin_marketing_visits(${a}, ${z}, ${o.tz ?? TZ}, ${o.bucket ?? 'day'}, ${o.countries ?? null}, ${o.test ?? false}) as j`)[0].j
    /** Rows of the report as sorted lines of text, so the order the database happens to return does not matter. */
    const lines = (list, ...keys) => list.map(r => keys.map(k => r[k]).join(' | ')).sort()
    const [D1, D2, D3] = ['2001-06-01T00:00:00', '2001-06-02T00:00:00', '2001-06-03T00:00:00']

    const blank = await visitsReport('2001-06-01', '2001-06-03')
    assert.deepEqual(blank.buckets, [D1, D2, D3], 'every day is listed')
    assert.deepEqual([blank.series, blank.country_series, blank.countries, blank.top_sources, blank.sources, blank.landings, blank.campaigns, blank.devices], [[], [], [], [], [], [], [], []], 'empty lists when there were no visits')

    await from('2001-06-01T03:00:00Z', 4)                                                                                     // 11:00 on 1 June in Hong Kong
    await from('2001-06-01T03:00:00Z', 3, { channel: 'paid_social', source: 'Meta', campaign: 'spring', landing: '/pricing', device: 'mobile' })
    await from('2001-06-01T16:00:00Z', 5, { country: 'JP', source: 'Yahoo Japan', device: 'mobile' })                       // 00:00 on 2 June, still 1 June in UTC
    await from('2001-06-02T03:00:00Z', 2, { country: 'JP', channel: 'direct', source: 'Direct' })
    await from('2001-06-03T03:00:00Z', 6, { country: '', channel: 'unknown', source: '', landing: '', device: '' })         // from before sources were recorded
    await from('2001-06-03T16:00:00Z', 9)                                                                                     // 4 June in Hong Kong: outside the period
    await from('2001-06-02T03:00:00Z', 50, { test: true })                                                                    // a developer's local copy

    const june = await visitsReport('2001-06-01', '2001-06-03')
    assert.deepEqual(lines(june.series, 'bucket', 'channel', 'visits'), [`${D1} | organic_search | 4`, `${D1} | paid_social | 3`, `${D2} | direct | 2`, `${D2} | organic_search | 5`, `${D3} | unknown | 6`], 'visits fall on the staff member\'s own calendar day')
    assert.deepEqual(june.country_series, [], 'no line per country when none is picked')
    assert.deepEqual(lines(june.countries, 'country', 'channel', 'visits'), [' | unknown | 6', 'HK | organic_search | 4', 'HK | paid_social | 3', 'JP | direct | 2', 'JP | organic_search | 5'])
    assert.deepEqual(lines(june.top_sources, 'country', 'source', 'visits'), ['HK | Google | 4', 'JP | Yahoo Japan | 5'], 'the top source of a country is never Direct or "not recorded"')
    assert.deepEqual(lines(june.sources, 'country', 'channel', 'source', 'visits'), [' | unknown |  | 6', 'HK | organic_search | Google | 4', 'HK | paid_social | Meta | 3', 'JP | direct | Direct | 2', 'JP | organic_search | Yahoo Japan | 5'])
    assert.deepEqual(lines(june.landings, 'country', 'path', 'visits', 'external'), ['HK | / | 4 | 4', 'HK | /pricing | 3 | 3', 'JP | / | 7 | 5'], 'a landing page knows how many of its visits came from outside')
    assert.deepEqual(lines(june.campaigns, 'country', 'campaign', 'channel', 'source', 'visits'), ['HK | spring | paid_social | Meta | 3'])
    assert.deepEqual(lines(june.devices, 'country', 'device', 'visits'), ['HK | desktop | 4', 'HK | mobile | 3', 'JP | desktop | 2', 'JP | mobile | 5'])
    assert.deepEqual([new Date(june.first_visit).toISOString(), new Date(june.first_source).toISOString()], ['2001-06-01T03:00:00.000Z', '2001-06-01T03:00:00.000Z'])

    const juneUtc = await visitsReport('2001-06-01', '2001-06-03', { tz: 'UTC' })
    assert.deepEqual(lines(juneUtc.series, 'bucket', 'channel', 'visits'), [`${D1} | organic_search | 9`, `${D1} | paid_social | 3`, `${D2} | direct | 2`, `${D3} | organic_search | 9`, `${D3} | unknown | 6`], 'in UTC the same hours belong to other days')
    const juneLocal = await visitsReport('2001-06-01', '2001-06-03', { test: true })
    assert.ok(lines(juneLocal.series, 'bucket', 'channel', 'visits').includes(`${D2} | organic_search | 55`), 'visits to a local copy only count when asked for')

    const japan = await visitsReport('2001-06-01', '2001-06-03', { countries: ['JP'] })
    assert.deepEqual(lines(japan.series, 'bucket', 'channel', 'visits'), [`${D2} | direct | 2`, `${D2} | organic_search | 5`])
    assert.deepEqual(lines(japan.country_series, 'bucket', 'country', 'visits'), [`${D2} | JP | 7`])
    assert.deepEqual(lines(japan.sources, 'country', 'source', 'visits'), ['JP | Direct | 2', 'JP | Yahoo Japan | 5'])
    assert.deepEqual(lines(japan.landings, 'country', 'path', 'visits', 'external'), ['JP | / | 7 | 5'])
    assert.deepEqual(lines(japan.devices, 'country', 'device', 'visits'), ['JP | desktop | 2', 'JP | mobile | 5'])
    assert.equal(japan.countries.length, 5, 'the country list always holds every country, so more can be picked')
    assert.equal(japan.top_sources.length, 2)
    const both = await visitsReport('2001-06-01', '2001-06-03', { countries: ['HK', ''] })
    assert.deepEqual(lines(both.country_series, 'bucket', 'country', 'visits'), [`${D1} | HK | 7`, `${D3} |  | 6`], '"not known" can be picked as a country')

    const byHour = await visitsReport('2001-06-01', '2001-06-01', { bucket: 'hour' })
    assert.deepEqual([byHour.buckets.length, byHour.buckets[0], byHour.buckets[23]], [24, D1, '2001-06-01T23:00:00'])
    assert.deepEqual(lines(byHour.series, 'bucket', 'channel', 'visits'), ['2001-06-01T11:00:00 | organic_search | 4', '2001-06-01T11:00:00 | paid_social | 3'])
    const byWeek = await visitsReport('2001-06-01', '2001-06-03', { bucket: 'week' })
    assert.deepEqual(byWeek.buckets, ['2001-05-28T00:00:00'], 'a week starts on Monday')
    assert.deepEqual(lines(byWeek.series, 'bucket', 'channel', 'visits').length, 4)
    assert.deepEqual((await visitsReport('2001-05-20', '2001-06-03', { bucket: 'month' })).buckets, ['2001-05-01T00:00:00', D1])
    assert.deepEqual((await visitsReport('2001-06-01', '2001-06-03', { bucket: 'minute' })).buckets, [D1, D2, D3], 'an unknown grouping falls back to days')
    console.log('✓ the visits report: by channel, source, landing page, device and country')

    // ---------- Marketing: what the accounts did ----------
    const accountsReport = async (a, z, tz = TZ) => (await tx`select public.admin_marketing_accounts(${a}, ${z}, ${tz}) as j`)[0].j
    const accountLines = list => lines(list, 'country', 'source', 'medium', 'campaign', 'referrer', 'landing', 'recorded', 'signups', 'trials', 'new_paying', 'net_cents')
    assert.deepEqual(await accountsReport('2001-06-01', '2001-06-03'), [], 'nothing happened in June 2001 yet')
    const googleAd = { country: 'HK', source: 'google', medium: 'cpc', campaign: 'spring', referrer: 'google.com', landing: '/pricing', at: '2001-06-01T01:00:00Z' }

    // Fay: clicked a Google ad from Hong Kong, started a trial, paid, bought credits and got a part refund.
    const fay = await user('insights-test-fay@example.invalid', '2001-06-01T02:00:00Z')
    await touch(fay, googleAd)
    await event(fay, 'trial_started', 0, '2001-06-01T03:00:00Z')
    await event(fay, 'subscribed', 9900, '2001-06-02T03:00:00Z')
    await event(fay, 'credit_purchased', 500, '2001-06-02T04:00:00Z')
    await event(fay, 'refunded', 300, '2001-06-03T03:00:00Z')
    // Gus: the same ad. Signed up at 00:30 on 2 June, Hong Kong time, and is on a free trial.
    const gus = await user('insights-test-gus@example.invalid', '2001-06-01T16:30:00Z')
    await touch(gus, googleAd)
    await event(gus, 'trial_started', 0, '2001-06-01T17:00:00Z')
    // Hal: signed up in May, before sources were saved. Chose Japan himself. His first payment is in the period.
    const hal = await user('insights-test-hal@example.invalid', '2001-05-10T02:00:00Z')
    await setCountry(hal, 'jp')
    await event(hal, 'subscribed', 4900, '2001-06-03T02:00:00Z')
    // Ivy: found us on Yahoo Japan in May and paid then. In the period she only renews.
    const ivy = await user('insights-test-ivy@example.invalid', '2001-05-10T02:00:00Z')
    await touch(ivy, { country: 'JP', referrer: 'search.yahoo.co.jp', landing: '/', at: '2001-05-10T01:00:00Z' })
    await event(ivy, 'subscribed', 9900, '2001-05-11T02:00:00Z')
    await event(ivy, 'renewed', 9900, '2001-06-02T02:00:00Z')
    // Jon: invited into somebody's team on 2 June. No plan of his own, so not a sign-up.
    const jon = await user('insights-test-jon@example.invalid', '2001-06-02T02:00:00Z')
    await tx`delete from public.subscriptions where user_id = ${jon}`

    const juneAccounts = await accountsReport('2001-06-01', '2001-06-03')
    assert.deepEqual(accountLines(juneAccounts), [
      'HK | google | cpc | spring | google.com | /pricing | true | 2 | 2 | 1 | 10100',
      'JP |  |  |  |  |  | false | 0 | 0 | 1 | 4900',
      'JP |  |  |  | search.yahoo.co.jp | / | true | 0 | 0 | 0 | 9900'
    ], 'accounts are grouped by how they first found us; money is plan payments and credits minus refunds')
    // The same definitions as the Overview's numbers.
    const [{ k: kpis }] = await tx`select public.admin_kpis('2001-06-01', '2001-06-03', ${TZ}) as k`
    const sum = key => juneAccounts.reduce((n, r) => n + Number(r[key]), 0)
    assert.deepEqual([sum('signups'), sum('trials'), sum('new_paying'), sum('net_cents')],
      [Number(kpis.signups), Number(kpis.trials_started), Number(kpis.new_paying), Number(kpis.subscription_cents) + Number(kpis.credits_cents) - Number(kpis.refunds_cents)],
      'the totals are the Overview\'s totals')
    assert.deepEqual(accountLines(await accountsReport('2001-06-02', '2001-06-02')), [
      'HK | google | cpc | spring | google.com | /pricing | true | 1 | 1 | 1 | 10400',
      'JP |  |  |  | search.yahoo.co.jp | / | true | 0 | 0 | 0 | 9900'
    ], 'a sign-up at 00:30 local time belongs to that local day')
    assert.deepEqual(accountLines(await accountsReport('2001-06-02', '2001-06-02', 'UTC')), [
      'HK | google | cpc | spring | google.com | /pricing | true | 0 | 0 | 1 | 10400',
      'JP |  |  |  | search.yahoo.co.jp | / | true | 0 | 0 | 0 | 9900'
    ], 'in UTC Gus signed up the day before')
    console.log('✓ sign-ups, trials, new paying customers and revenue by source')

    // ---------- Marketing: cohorts ----------
    // Fay cancels in July and comes back in September. Gus starts paying at 01:00 on 1 August, Hong Kong time.
    await event(fay, 'renewed', 9900, '2001-07-02T03:00:00Z')
    await event(fay, 'canceled', 0, '2001-07-20T03:00:00Z')
    await event(fay, 'subscribed', 9900, '2001-09-05T03:00:00Z')
    await event(gus, 'subscribed', 9900, '2001-07-31T17:00:00Z')
    const cohorts = async (basis, o = {}) =>
      (await tx`select public.admin_marketing_cohorts(${basis}, ${o.months ?? 4}, ${o.tz ?? TZ}, ${o.countries ?? null}, ${o.end ?? '2001-09-15'}) as j`)[0].j
    const cohortLines = j => j.rows.map(r => `${r.cohort} | ${r.source} | ${r.referrer} | ${r.recorded} | ${r.size} | ${Object.keys(r.kept).sort().map(k => `${k}:${r.kept[k]}`).join(' ')}`).sort()

    const bySignup = await cohorts('signup')
    assert.deepEqual(bySignup.months, ['2001-06-01', '2001-07-01', '2001-08-01', '2001-09-01'], 'the months up to the one asked for, oldest first')
    assert.deepEqual(cohortLines(bySignup), ['2001-06-01 | google | google.com | true | 2 | 0:1 1:1 2:1 3:2'],
      'of the two who signed up in June: one paid in June and July, the other from August, and both in September')
    assert.deepEqual(cohortLines(await cohorts('signup', { tz: 'UTC' })), ['2001-06-01 | google | google.com | true | 2 | 0:1 1:2 2:1 3:2'], 'in UTC Gus first paid in July')
    assert.deepEqual(cohortLines(await cohorts('paid')), [
      '2001-06-01 |  |  | false | 1 | 0:1 1:1 2:1 3:1',
      '2001-06-01 | google | google.com | true | 1 | 0:1 1:1 3:1',
      '2001-08-01 | google | google.com | true | 1 | 0:1 1:1'
    ], 'by first payment: month 0 is everybody, and a canceled plan leaves a gap until it is back')
    assert.deepEqual(cohortLines(await cohorts('paid', { countries: ['JP'] })), ['2001-06-01 |  |  | false | 1 | 0:1 1:1 2:1 3:1'])
    assert.deepEqual(cohortLines(await cohorts('paid', { countries: ['TH'] })), [])
    assert.deepEqual(cohortLines(await cohorts('paid', { end: '2001-07-31', months: 2 })), [
      '2001-06-01 |  |  | false | 1 | 0:1 1:1', '2001-06-01 | google | google.com | true | 1 | 0:1 1:1'
    ], 'months after the last one shown are not counted')
    assert.deepEqual([(await cohorts('signup', { months: 0 })).months.length, (await cohorts('signup', { months: 99 })).months.length], [1, 36], 'between 1 and 36 months')
    const [{ j: latest12 }] = await tx`select public.admin_marketing_cohorts() as j`
    const [{ d: thisMonth }] = await tx`select to_char(date_trunc('month', now() at time zone 'UTC'), 'YYYY-MM-DD') as d`
    assert.deepEqual([latest12.months.length, latest12.months[11]], [12, thisMonth], 'left alone it shows the last 12 months, ending with this one')
    for (const r of latest12.rows) for (const [k, n] of Object.entries(r.kept)) assert.ok(n <= r.size && Number(k) >= 0 && Number(k) < 12, 'never more kept than there were')
    console.log('✓ cohorts')

    // ---------- Marketing: ad spend ----------
    const spendRow = (o = {}) => tx.savepoint(s => s`
      insert into public.marketing_spend (month, channel, source, country, amount_cents)
      values (${o.month ?? '2001-06-01'}, ${o.channel ?? 'paid_search'}, ${o.source ?? 'Google'}, ${o.country ?? 'HK'}, ${o.cents ?? 50000}) returning id`)
    await spendRow()
    await spendRow({ country: '' })
    await spendRow({ source: '' })
    await spendRow({ month: '2001-07-01' })
    await assert.rejects(spendRow(), /duplicate key/, 'one amount per month, channel, platform and country')
    await assert.rejects(spendRow({ month: '2001-06-15' }), /check constraint/, 'spend is entered per whole month')
    await assert.rejects(spendRow({ channel: 'direct' }), /check constraint/, 'money cannot be spent on Direct')
    await assert.rejects(spendRow({ channel: 'tv' }), /check constraint/)
    await assert.rejects(spendRow({ country: 'hk' }), /check constraint/, 'a country is a two-letter code in capitals')
    await assert.rejects(spendRow({ channel: 'paid_social', cents: -1 }), /check constraint/)
    const [{ n: spendRows }] = await tx`select count(*)::int as n from public.marketing_spend where month in ('2001-06-01', '2001-07-01')`
    assert.equal(spendRows, 4)
    console.log('✓ ad spend')

    // ---------- Why a plan was canceled, and clean-up ----------
    await tx`insert into public.cancel_feedback (account_id, plan, billing_cycle, status, reason) values (${ann}, 'growth', 'monthly', 'active', 'too_expensive')`
    const [fb] = await tx`select comment, created_at from public.cancel_feedback where account_id = ${ann}`
    assert.equal(fb.comment, '', 'a reason without a comment is fine')
    await tx`delete from public.sites where id = ${done}`
    assert.equal((await tx`select 1 from public.site_insights where site_id = ${done}`).length, 0, 'deleting a website deletes its category')
    await tx`delete from auth.users where id = ${ann}`
    assert.equal((await tx`select 1 from public.account_insights where account_id = ${ann}`).length, 0, 'deleting an account deletes what we noted about it')
    assert.equal((await tx`select 1 from public.cancel_feedback where account_id = ${ann}`).length, 0)
    console.log('✓ cancel feedback and clean-up')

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
