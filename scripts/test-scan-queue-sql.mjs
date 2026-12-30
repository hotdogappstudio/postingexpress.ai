// Tries the waiting line for full scans (scan_take_place, scan_next_waiting) against the real database, inside one
// transaction that is ALWAYS rolled back, so nothing is kept. Run `npm run db:migrate` first.
// Real scans count too, so every limit is set from what is already running: the test only adds its own on top.
//   npm run test:scan-queue-sql
//   npm run test:scan-queue-sql -- --dry-run   tries the migration itself first, when it has not been applied yet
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
const FUNCTIONS = ['scan_take_place', 'scan_next_waiting']

try {
  await sql.begin(async (tx) => {
    let [{ applied }] = await tx`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'scans' and column_name = 'queued_at') as applied`
    if (!applied && process.argv.includes('--dry-run')) {
      await tx.unsafe(await readFile(new URL('../supabase/migrations/20270121000100_scan_queue.sql', import.meta.url), 'utf8'))
      applied = true
      console.log('· the migration ran inside this test (it is rolled back at the end)')
    }
    assert.ok(applied, 'run "npm run db:migrate" first: scans.queued_at is not there yet')

    // ---------- Nobody but the server may use it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any(${FUNCTIONS})`
    assert.equal(fns.length, FUNCTIONS.length)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    console.log('✓ the functions are server-only')

    // ---------- What is already there ----------
    const [{ busy }] = await tx`select count(*)::int as busy from public.scans s
      where s.level <> 'lite' and s.status in ('queued', 'running') and (s.queued_at is null or s.started_at is not null)
        and coalesce(s.started_at, s.created_at) > now() - interval '20 minutes'`
    const [{ waiting }] = await tx`select count(*)::int as waiting from public.scans
      where status = 'queued' and queued_at is not null and started_at is null`
    console.log(`· live scans right now: ${busy} holding a place, ${waiting} waiting`)
    // Places for what is running now plus one of ours.
    const limit = busy + 1

    const scan = async (over = {}) => (await tx`
      insert into public.scans (domain, level, status, started_at, created_at)
      values (${over.domain ?? 'queue-test.example'}, ${over.level ?? 'full'}, ${over.status ?? 'queued'}, ${over.started_at ?? null}, ${over.created_at ?? tx`now()`})
      returning id`)[0].id
    const take = async id => (await tx`select public.scan_take_place(${id}, ${limit}) as n`)[0].n
    const row = async id => (await tx`select status, queued_at, started_at from public.scans where id = ${id}`)[0]
    const next = async () => (await tx`select * from public.scan_next_waiting(${limit})`).map(r => r.scan_id)

    // ---------- Taking a place ----------
    const a = await scan()
    if (waiting === 0) {
      assert.equal(await take(a), 0, 'a free place: the scan starts at once')
      assert.equal((await row(a)).queued_at, null, 'a scan that starts at once never joined the line')
    } else {
      assert.ok(await take(a) > waiting, 'scans already waiting go first')
    }
    const b = await scan({ domain: 'queue-test-b.example' })
    const placeB = await take(b)
    assert.ok(placeB >= 1, 'every place is taken: the scan waits')
    assert.ok((await row(b)).queued_at, 'a waiting scan has joined the line')
    const c = await scan({ domain: 'queue-test-c.example' })
    assert.equal(await take(c), placeB + 1, 'the next one is behind it')
    console.log('✓ a scan waits when every place is taken, in the order they came')

    // ---------- What holds a place ----------
    await scan({ domain: 'queue-test-lite.example', level: 'lite', status: 'running', started_at: new Date() })
    await scan({ domain: 'queue-test-stuck.example', status: 'running', started_at: new Date(Date.now() - 30 * 60_000), created_at: new Date(Date.now() - 30 * 60_000) })
    if (waiting === 0) {
      assert.deepEqual(await next(), [], 'no free place: nobody starts (a quick refresh and a stuck scan do not hold one)')

      // ---------- Starting the next ones ----------
      await tx`update public.scans set status = 'done' where id = ${a}`
      assert.deepEqual(await next(), [b], 'a place frees up: the scan that waited longest starts')
      assert.ok((await row(b)).started_at, 'it no longer counts as waiting')
      assert.ok((await row(b)).queued_at, 'it still knows it waited (for the email)')
      assert.deepEqual(await next(), [], 'it now holds the place itself')
      await tx`update public.scans set status = 'failed' where id = ${b}`
      assert.deepEqual(await next(), [c], 'a failed scan frees its place too')
      console.log('✓ a freed place goes to the scan that waited longest; quick refreshes and stuck scans hold none')
    } else {
      console.log('· real scans are waiting, so the order checks were skipped')
    }

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error(err)
    process.exitCode = 1
  } else {
    console.log('\nAll scan queue checks passed (nothing was kept).')
  }
} finally {
  await sql.end()
}
