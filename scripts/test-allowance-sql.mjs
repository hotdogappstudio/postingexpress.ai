// Tries the monthly allowances of the buttons that spend AI money (see ACTION_LIMITS in shared/utils/plans.ts)
// against the real database, inside one transaction that is ALWAYS rolled back, so nothing is kept.
// Run `npm run db:migrate` first. Test accounts are made for the test and every check looks only at them.
//   npm run test:allowance-sql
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

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.action_uses') is not null as applied`
    assert.ok(applied, 'run "npm run db:migrate" first: the action_uses table is not there yet')

    // ---------- Nobody but the server may use any of it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('take_action', 'release_action', 'admin_content_unit_costs')`
    assert.equal(fns.length, 3, `expected 3 functions, found ${fns.map(f => f.proname).join(', ')}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const [table] = await tx`
      select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c where c.oid = 'public.action_uses'::regclass`
    assert.equal(table.rls, true, 'action_uses must have row level security on')
    assert.equal(table.policies, 0, 'action_uses must have no policies, so only the server can read or change it')
    const [{ has_period: hasPeriod }] = await tx`
      select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'articles' and column_name = 'write_period') as has_period`
    assert.ok(hasPeriod, 'articles.write_period is missing')
    console.log('✓ the functions and the table are server-only')

    // ---------- Taking and giving back ----------
    const user = async email => (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${email}, now()) returning id`)[0].id
    const ann = await user('allowance-test-ann@example.invalid')
    const bob = await user('allowance-test-bob@example.invalid')
    const take = async (who, action, period, limit) => (await tx`select public.take_action(${who}, ${action}, ${period}, ${limit}) as ok`)[0].ok
    const release = (who, action, period) => tx`select public.release_action(${who}, ${action}, ${period})`
    const used = async (who, action, period) => (await tx`select used from public.action_uses where account_id = ${who} and action = ${action} and period = ${period}`)[0]?.used ?? null

    // One number for the account: the third press is refused wherever it comes from, and nothing more is counted.
    assert.deepEqual([await take(ann, 'topic_ideas', '2026-12', 2), await take(ann, 'topic_ideas', '2026-12', 2), await take(ann, 'topic_ideas', '2026-12', 2), await take(ann, 'topic_ideas', '2026-12', 2)], [true, true, false, false])
    assert.equal(await used(ann, 'topic_ideas', '2026-12'), 2, 'a refused press is not counted')
    // Another button, another month and another account each have their own count.
    assert.equal(await take(ann, 'plan_month', '2026-12', 1), true, 'another button has its own number')
    assert.equal(await take(ann, 'topic_ideas', '2027-01', 2), true, 'a new month starts from zero')
    assert.equal(await take(bob, 'topic_ideas', '2026-12', 2), true, 'another account has its own number')
    assert.deepEqual([await used(ann, 'plan_month', '2026-12'), await used(ann, 'topic_ideas', '2027-01'), await used(bob, 'topic_ideas', '2026-12')], [1, 1, 1])
    // A button the plan does not have: never allowed, and nothing is written.
    assert.deepEqual([await take(bob, 'plan_month', 'trial', 0), await take(bob, 'plan_month', 'trial', -1), await take(bob, 'plan_month', 'trial', null)], [false, false, false])
    assert.equal(await used(bob, 'plan_month', 'trial'), null)
    // A press that bought nothing is given back, and can be taken again. Never below zero.
    await release(ann, 'topic_ideas', '2026-12')
    assert.equal(await used(ann, 'topic_ideas', '2026-12'), 1)
    assert.deepEqual([await take(ann, 'topic_ideas', '2026-12', 2), await take(ann, 'topic_ideas', '2026-12', 2)], [true, false], 'what was given back can be taken once')
    await release(bob, 'topic_ideas', '2026-12')
    await release(bob, 'topic_ideas', '2026-12')
    await release(bob, 'website_read', '2026-12')
    assert.deepEqual([await used(bob, 'topic_ideas', '2026-12'), await used(bob, 'website_read', '2026-12')], [0, null], 'giving back never goes below zero, and never makes a row')
    // Moving to a smaller plan in the same month: what was used stays, and nothing more is allowed.
    assert.deepEqual([await take(ann, 'review_reply', '2026-12', 100), await take(ann, 'review_reply', '2026-12', 100), await take(ann, 'review_reply', '2026-12', 1)], [true, true, false])
    assert.equal(await used(ann, 'review_reply', '2026-12'), 2)
    // The count can never be written below zero by hand either.
    await assert.rejects(tx.savepoint(sp => sp`update public.action_uses set used = -1 where account_id = ${ann} and action = 'review_reply'`), /check constraint/i)
    // Deleting the account takes its counts with it.
    await tx`delete from auth.users where id = ${bob}`
    assert.equal((await tx`select count(*)::int as n from public.action_uses where account_id = ${bob}`)[0].n, 0)
    console.log('✓ taking, refusing and giving back')

    // ---------- What one content job costs, on the model in use now ----------
    // Rows far in the future, so nothing real is in the answer.
    const at = (await tx`select now() + interval '10 years' as t`)[0].t
    const since = (await tx`select now() + interval '9 years' as t`)[0].t
    const [a1, a2, a3] = (await tx`select gen_random_uuid() as id from generate_series(1, 3)`).map(r => r.id)
    const call = (feature, model, cost, ref = null, paidWith = 'plan') => tx`
      insert into public.ai_usage (created_at, account_id, feature, section, step, provider, model, cost_usd, ref_kind, ref_id, paid_with)
      values (${at}, ${ann}, ${feature}, 'content', ${feature}, 'openrouter', ${model}, ${cost}, ${ref ? 'article' : null}, ${ref}, ${paidWith})`
    // Article 1: two calls on the new model, added up. Article 2: one call. Article 3: written on the old model.
    await call('article', 'new-writer', 0.2, a1)
    await call('article', 'new-writer', 0.1, a1)
    await call('article', 'new-writer', 0.4, a2)
    await call('article', 'old-writer', 0.05, a3)
    // Pictures are one job per call, also when they belong to the same article.
    await call('picture', 'image', 0.07, a1)
    await call('picture', 'image', 0.09, a1)
    // Topic ideas: one on the new model, one on the old, one that cost nothing (a failed call), one of our own.
    await call('topics', 'new-planner', 0.08)
    await call('topics', 'old-planner', 0.01)
    await call('topics', 'new-planner', 0)
    await call('topics', 'new-planner', 5, null, 'internal')
    await call('review_reply', 'helper', 0.001)
    await call('scan_full', 'new-writer', 9)
    const models = { article: 'new-writer', picture: 'image', topics: 'new-planner', profile: 'new-planner' }
    const rows = await tx`select * from public.admin_content_unit_costs(${since}, ${tx.json(models)})`
    const by = Object.fromEntries(rows.map(r => [r.feature, r]))
    assert.deepEqual(Object.keys(by).sort(), ['article', 'picture', 'review_reply', 'topics'], 'only content jobs, and only those with something measured')
    assert.equal(Number(by.article.jobs), 2, 'the article written on the old model is left out')
    near(by.article.avg_cost, 0.35, 'an article is the sum of its calls')
    near(by.article.max_cost, 0.4)
    assert.equal(Number(by.picture.jobs), 2, 'each picture is a job of its own')
    near(by.picture.avg_cost, 0.08)
    near(by.picture.max_cost, 0.09)
    assert.equal(Number(by.topics.jobs), 1, 'not the old model, not the call that cost nothing, not our own use')
    near(by.topics.avg_cost, 0.08)
    assert.equal(Number(by.review_reply.jobs), 1, 'a feature with no model named counts every job')
    // With no models named, every model counts.
    const all = Object.fromEntries((await tx`select * from public.admin_content_unit_costs(${since})`).map(r => [r.feature, r]))
    assert.deepEqual([Number(all.article.jobs), Number(all.topics.jobs)], [3, 2])
    console.log('✓ content unit costs')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error(err)
    process.exitCode = 1
  } else {
    // Read-only: where the real data stands after the migration.
    const [m] = await sql`select applied_at from migrations.applied where name like '%action_allowances.sql'`
    const [{ n: stuck }] = await sql`select count(*)::int as n from public.articles where status = 'failed' and html is not null and writes > 0`
    const [{ n: kept }] = await sql`select count(*)::int as n from public.articles where error = 'Writing this article again did not work, so the text from before was kept.'`
    const [{ n: unseeded }] = await sql`
      select count(*)::int as n from (
        select a.user_id, a.write_period, count(*) as written from public.articles a where a.write_period is not null group by 1, 2
      ) w left join public.action_uses u on u.account_id = w.user_id and u.action = 'article_write' and u.period = w.write_period
      where coalesce(u.used, 0) < w.written`
    console.log(`  migration applied at ${m?.applied_at?.toISOString?.() ?? 'unknown'}; ${kept} article(s) went back to draft with their earlier text; ${stuck} still failed with text; ${unseeded} month(s) counted lower than the articles written in them`)
    console.log('allowance sql ok (nothing was kept)')
  }
} finally {
  await sql.end()
}
