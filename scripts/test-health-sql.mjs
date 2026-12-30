// Tries the System health table and its report functions against the real database, inside one transaction that is
// ALWAYS rolled back, so nothing is kept. Run `npm run db:migrate` first.
// Test accounts and scans are made for the test and every check looks only at them (or says "at least"), so real
// rows never change the expected numbers.
//   npm run test:health-sql
//   npm run test:health-sql -- --dry-run   tries the migration itself first, when it has not been applied yet
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const FUNCTIONS = ['admin_health_issues', 'admin_health_open_count', 'admin_health_events', 'admin_health_scans', 'admin_health_calls', 'admin_health_scan']
// The rule the server hands to the database (HEALTH_REPEAT and HEALTH_WINDOW_HOURS in shared/utils/health.ts).
const REPEAT = 3
const HOURS = 24

try {
  await sql.begin(async (tx) => {
    let [{ applied }] = await tx`select to_regclass('public.health_events') is not null as applied`
    if (!applied && process.argv.includes('--dry-run')) {
      await tx.unsafe(await readFile(new URL('../supabase/migrations/20270101000100_health.sql', import.meta.url), 'utf8'))
      applied = true
      console.log('· the migration ran inside this test (it is rolled back at the end)')
    }
    assert.ok(applied, 'run "npm run db:migrate" first: the health_events table is not there yet')

    // ---------- Nobody but the server may use any of it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any(${FUNCTIONS})`
    assert.equal(fns.length, FUNCTIONS.length, `expected ${FUNCTIONS.length} functions, found ${fns.map(f => f.proname).join(', ')}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const [table] = await tx`
      select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c where c.oid = 'public.health_events'::regclass`
    assert.deepEqual([table.rls, table.policies], [true, 0], 'health_events has row level security on and no policies, so only the server can read it')
    console.log('✓ functions and table are server-only')

    // ---------- Test data ----------
    const user = async (email) => (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${email}, now() - interval '200 days') returning id`)[0].id
    const ann = await user('health-test-ann@example.invalid')
    const bob = await user('health-test-bob@example.invalid')
    const scan = async (owner, over = {}) => (await tx`
      insert into public.scans (user_id, domain, level, status, progress, stage, error, started_at, finished_at, cost_usd, report)
      values (${owner}, ${over.domain ?? 'health-test.example'}, ${over.level ?? 'full'}, ${over.status ?? 'done'}, ${over.progress ?? 100}, ${over.stage ?? 'Done'}, ${over.error ?? null},
        now() - interval '5 minutes', ${over.status === 'running' ? null : tx`now() - interval '1 minute'`}, ${over.cost ?? 0}, ${over.report ? tx.json(over.report) : null})
      returning id`)[0].id
    // `ago` is in hours. A marker in the model keeps these apart from anything real.
    const M = 'health-test/model'
    const event = (scanId, owner, r) => tx`
      insert into public.health_events (created_at, severity, cause, alert, provider, model, engine, stage, progress, error, scan_id, account_id, domain, level, paid_with, trigger)
      values (now() - make_interval(mins => ${Math.round((r.ago ?? 0) * 60)}), ${r.severity ?? 'degraded'}, ${r.cause}, ${r.alert ?? 'repeat'}, ${r.provider ?? 'openrouter'}, ${r.model ?? M}, ${r.engine ?? ''},
        ${r.stage ?? null}, ${r.progress ?? null}, ${r.error ?? null}, ${scanId}, ${owner}, 'health-test.example', 'full', 'plan', 'customer')
      returning id`
    const issues = async () => (await tx`select * from public.admin_health_issues(${REPEAT}, ${HOURS})`).filter(i => i.model === M)
    const openCount = async () => (await tx`select public.admin_health_open_count(${REPEAT}, ${HOURS}) as n`)[0].n
    const before = await openCount()

    // ---------- One row per scan, cause and assistant ----------
    const s1 = await scan(ann)
    await event(s1, ann, { cause: 'analysis', error: 'first', ago: 1 })
    // A refused statement would end the whole transaction, so each one that must fail runs in its own savepoint.
    await assert.rejects(tx.savepoint(sp => sp`insert into public.health_events (severity, cause, scan_id) values ('degraded', 'analysis', ${s1})`), /health_events_scan_cause_idx/, 'the same problem of the same scan is not written twice')
    const [{ kept }] = await tx`
      with ins as (
        insert into public.health_events (severity, cause, scan_id, model) values ('degraded', 'analysis', ${s1}, ${M})
        on conflict (scan_id, cause, engine) do nothing returning id)
      select count(*)::int as kept from ins`
    assert.equal(kept, 0, 'written the way the server writes it (ignore duplicates), a second row is quietly skipped')
    await assert.rejects(tx.savepoint(sp => sp`insert into public.health_events (severity, cause) values ('broken', 'analysis')`), /severity/, 'only failed or degraded')
    await assert.rejects(tx.savepoint(sp => sp`insert into public.health_events (severity, cause, alert) values ('failed', 'crash', 'loud')`), /alert/, 'only now, repeat or none')
    console.log('✓ one row per scan and cause')

    // ---------- A missing part becomes an issue only when it keeps happening ----------
    assert.equal((await issues()).length, 0, 'once is not an issue')
    const s2 = await scan(ann)
    await event(s2, ann, { cause: 'analysis', error: 'second', ago: 2 })
    assert.equal((await issues()).length, 0, 'twice is not an issue yet')
    const s3 = await scan(bob)
    await event(s3, bob, { cause: 'analysis', error: 'too old to count', ago: 30 })
    assert.equal((await issues()).length, 0, 'the third one was more than 24 hours before the others: still no issue')
    const s4 = await scan(bob)
    await event(s4, bob, { cause: 'analysis', error: 'third in a day', ago: 5, stage: 'Calculating your SEO & GEO scores' })
    let list = await issues()
    assert.equal(list.length, 1, 'three scans within 24 hours: one issue, not three')
    assert.deepEqual([list[0].cause, list[0].severity, list[0].events, list[0].scans, list[0].accounts], ['analysis', 'degraded', 4, 4, 2], 'it counts every unsolved row, scan and account')
    assert.equal(list[0].last_error, 'first', 'the newest error is shown')
    assert.equal(list[0].last_scan_id, s1)
    assert.equal(list[0].last_stage, 'Calculating your SEO & GEO scores', 'the newest step on record')
    assert.equal(await openCount(), before + 1, 'the number in the menu goes up by one')
    console.log('✓ a part that keeps going missing becomes one issue')

    // ---------- Another model is another issue; a failed scan is an issue at once; some never are ----------
    const s5 = await scan(ann)
    await event(s5, ann, { cause: 'ai_engine', model: `${M}-two`, engine: 'chatgpt' })
    await event(s5, ann, { cause: 'ai_engine', model: `${M}-two`, engine: 'gemini' })
    assert.equal(await openCount(), before + 1, 'two assistants failing in one scan is not three scans')
    const s6 = await scan(bob, { status: 'failed', progress: 72, stage: 'Asking AI assistants about you', error: 'This scan took too long and was stopped. Please run it again.' })
    await event(s6, bob, { cause: 'timeout', severity: 'failed', alert: 'now', model: M, stage: 'Asking AI assistants about you', progress: 72, error: 'Still running 21 minutes after it started' })
    list = await issues()
    assert.deepEqual(list.map(i => i.cause).sort(), ['analysis', 'timeout'], 'a scan that failed on our side is an issue the first time')
    assert.equal(list[0].cause, 'timeout', 'the newest issue comes first')
    const s7 = await scan(bob, { status: 'failed', progress: 1, stage: 'Crawling your website', error: "We couldn't open nowhere.example." })
    await event(s7, bob, { cause: 'site_unreachable', severity: 'failed', alert: 'none', model: M })
    const s8 = await scan(bob)
    for (const s of [s7, s8, await scan(bob), await scan(bob)]) await event(s, bob, { cause: 'backlinks', alert: 'none', model: M, error: 'This needs the DataForSEO Backlinks plan.' })
    assert.equal((await issues()).length, 2, "the customer's own website and a data source we chose not to buy are never an issue, however often")
    assert.equal(await openCount(), before + 2)
    console.log('✓ failed scans at once, known gaps never')

    // ---------- Mark as solved, and it comes back by itself ----------
    const solve = (cause, model) => tx`
      update public.health_events set resolved_at = now(), resolved_by = 'health-test@example.invalid', resolve_note = 'fixed'
      where cause = ${cause} and model = ${model} and resolved_at is null and alert <> 'none' returning id`
    assert.equal((await solve('timeout', M)).length, 1)
    assert.deepEqual((await issues()).map(i => i.cause), ['analysis'], 'a solved issue leaves the list')
    assert.equal((await solve('analysis', M)).length, 4)
    assert.equal(await openCount(), before, 'with everything solved the number is back where it was')
    const s9 = await scan(ann)
    await event(s9, ann, { cause: 'analysis', error: 'again' })
    assert.equal((await issues()).length, 0, 'after solving, one more is not an issue: the solved ones no longer count towards three')
    const s10 = await scan(ann, { status: 'failed', progress: 91, stage: 'Calculating your SEO & GEO scores' })
    await event(s10, ann, { cause: 'timeout', severity: 'failed', alert: 'now', model: M })
    list = await issues()
    assert.deepEqual([list.length, list[0]?.cause, list[0]?.events], [1, 'timeout', 1], 'the same failure again opens the issue again, counting only the new one')
    console.log('✓ mark as solved, and it reopens by itself')

    // ---------- The log ----------
    const log = await tx`select * from public.admin_health_events(200, 0, null, null, 30)`
    const mine = log.filter(e => e.model.startsWith(M))
    assert.equal(mine.length, 14, 'every row is in the log, solved or not')
    assert.ok(Number(log[0].total) >= 14, 'each row carries the total, for the pager')
    assert.ok(mine.every((e, i) => i === 0 || new Date(e.created_at) <= new Date(mine[i - 1].created_at)), 'newest first')
    assert.equal(mine.find(e => e.scan_id === s6).email, 'health-test-bob@example.invalid', 'with the email of the account')
    assert.deepEqual([mine.find(e => e.scan_id === s6).resolved_by, mine.find(e => e.scan_id === s6).resolve_note], ['health-test@example.invalid', 'fixed'], 'a solved row says who solved it and their note')
    const failedOnly = (await tx`select * from public.admin_health_events(200, 0, 'failed', null, 30)`).filter(e => e.model.startsWith(M))
    assert.deepEqual(failedOnly.map(e => e.cause).sort(), ['site_unreachable', 'timeout', 'timeout'])
    const byCause = (await tx`select * from public.admin_health_events(200, 0, null, 'backlinks', 30)`).filter(e => e.model.startsWith(M))
    assert.equal(byCause.length, 4)
    assert.equal((await tx`select * from public.admin_health_events(2, 1, null, null, 30)`).length, 2, 'pages')
    assert.equal((await tx`select * from public.admin_health_events(200, 0, null, null, 1)`).filter(e => e.model.startsWith(M) && e.error === 'too old to count').length, 0, 'older than the period asked for is left out')
    console.log('✓ the log: filters, pages, who solved it')

    // ---------- Scan numbers ----------
    await scan(ann, { status: 'running', progress: 40, stage: 'Checking 8 Google (SEO) signals', level: 'lite' })
    const [{ n: numbers }] = await tx`select public.admin_health_scans(24) as n`
    assert.ok(numbers.total >= 13 && numbers.done >= 9 && numbers.failed >= 3 && numbers.running >= 1, 'scans started, finished, failed and still running')
    assert.ok(numbers.site_unreachable >= 1, "failures that were the customer's own website are counted apart")
    assert.ok(numbers.incomplete >= 7, 'finished scans with a part missing')
    const full = numbers.levels.find(l => l.level === 'full')
    assert.ok(full && full.total >= 12 && full.failed >= 3 && Number(full.avg_seconds) > 0 && Number(full.max_seconds) >= Number(full.avg_seconds), 'per kind of scan, with how long they took')
    assert.ok(numbers.causes.find(c => c.cause === 'backlinks').events >= 4 && numbers.causes.find(c => c.cause === 'timeout').events >= 2, 'what went wrong, most frequent first')
    assert.ok(numbers.causes.every((c, i) => i === 0 || c.events <= numbers.causes[i - 1].events))
    // A period that has not begun yet holds no scans: every row of this test is dated "now" or earlier.
    const [{ n: none }] = await tx`select public.admin_health_scans(-1) as n`
    assert.deepEqual([none.total, none.failed, none.levels, none.causes], [0, 0, [], []], 'an empty period is zeros and empty lists, not nulls')
    console.log('✓ scan numbers')

    // ---------- How each model answered ----------
    const call = (r) => tx`
      insert into public.ai_usage (created_at, account_id, feature, section, step, provider, model, engine, cost_usd, ok, error, ref_kind, ref_id, ms)
      values (now() - make_interval(mins => ${r.ago ?? 1}), ${ann}, 'scan_full', 'geo', ${r.step ?? 'ask'}, 'openrouter', ${M}, ${r.engine ?? 'chatgpt'}, ${r.cost ?? 0.01}, ${r.ok ?? true}, ${r.error ?? null}, 'scan', ${r.ref ?? s10}, ${r.ms ?? 1000})`
    for (const ms of [1000, 2000, 3000, 4000]) await call({ ms })
    await call({ ok: false, error: 'older failure', ms: 60000, ago: 9 })
    await call({ ok: false, error: 'No answer after 60 seconds', ms: 60000, ago: 2 })
    await call({ step: 'read', ms: 500, cost: 0.001 })
    await call({ ago: 60 * 30 })
    const answered = (await tx`select * from public.admin_health_calls(24)`).filter(c => c.model === M)
    assert.deepEqual(answered.map(c => c.step), ['ask', 'read'], 'one line per model and kind of call, the one with most failures first')
    const ask = answered[0]
    assert.deepEqual([ask.calls, ask.failed, ask.avg_ms, ask.p95_ms], [6, 2, 2500, 3850], 'answer times are taken from the calls that worked')
    assert.deepEqual([ask.last_error, answered[1].last_error, answered[1].failed], ['No answer after 60 seconds', null, 0], 'with the newest error')
    console.log('✓ models and data sources')

    // ---------- One scan in full ----------
    await tx`update public.scans set report = ${tx.json({ notices: ['The written analysis uses our standard advice this time because the AI analysis could not run.'], aiLimits: { plan: 'growth', engines: 3, questions: 10 } })} where id = ${s10}`
    const [{ d }] = await tx`select public.admin_health_scan(${s10}) as d`
    assert.deepEqual([d.domain, d.level, d.status, d.progress, d.email], ['health-test.example', 'full', 'failed', 91, 'health-test-ann@example.invalid'])
    assert.deepEqual(d.ai_limits, { plan: 'growth', engines: 3, questions: 10 })
    assert.equal(d.notices.length, 1)
    assert.deepEqual(d.events.map(e => [e.cause, e.alert, e.resolved_at]), [['timeout', 'now', null]])
    assert.deepEqual(d.steps.map(s => [s.step, s.engine, s.calls, s.failed]), [['ask', 'chatgpt', 7, 2], ['read', 'chatgpt', 1, 0]], 'its paid calls, added up per kind')
    assert.deepEqual(d.failed_calls.map(c => c.error), ['older failure', 'No answer after 60 seconds'], 'its failed calls, oldest first')
    const [{ d: bare }] = await tx`select public.admin_health_scan(${s1}) as d`
    assert.deepEqual([bare.notices, bare.steps, bare.failed_calls, bare.ai_limits], [[], [], [], null], 'a scan without a report or calls gives empty lists')
    assert.equal((await tx`select public.admin_health_scan('00000000-0000-0000-0000-00000000dead') as d`)[0].d, null, 'an unknown scan gives nothing')
    console.log('✓ one scan in full')

    // ---------- Deleting a scan or an account keeps the log ----------
    await tx`delete from public.scans where id = ${s6}`
    const [orphan] = await tx`select scan_id, domain, error from public.health_events where cause = 'timeout' and model = ${M} and resolved_at is not null`
    assert.deepEqual([orphan.scan_id, orphan.domain], [null, 'health-test.example'], 'the row stays, with the website it was about')
    console.log('✓ the log outlives the scan')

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
