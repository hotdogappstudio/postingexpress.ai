// Tries the OK, the planned time and "posted" against the real database, inside one transaction that is ALWAYS rolled
// back, so nothing is kept. If the migration is already applied it is skipped and the tables are tested as they are.
// What it is for: an OK never outlives the text or the picture it was given for, and nothing counts as posted
// without an OK.
//   npm run test:post-plan-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20270224000100_post_plan.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    const applied = (await tx`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'brand_posts' and column_name = 'approved_at'`).length > 0
    if (applied) console.log('· migration already applied, testing the tables as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }
    const fails = async (fn) => {
      try { await tx.savepoint(fn) } catch (err) { return err }
      return assert.fail('this should have been refused')
    }
    const [{ id: ana }] = await tx`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'post-plan-test@example.invalid', '{}') returning id`
    const [{ id: space }] = await tx`select id from public.workspaces where account_id = ${ana}`
    const [{ id: brand }] = await tx`select id from public.add_brand(${space}, 'Lumi', null, '', ${ana}, 9)`
    const picture = async name => (await tx`insert into public.brand_pictures (brand_id, workspace_id, path, width, height, source) values (${brand}, ${space}, ${name}, 900, 900, 'upload') returning id`)[0].id
    const [one, two] = [await picture('plan/1.jpg'), await picture('plan/2.jpg')]
    const [{ id: gift }] = await tx`insert into public.campaigns (brand_id, workspace_id, title, brief, picture_id) values (${brand}, ${space}, 'Gift', 'Gift', ${one}) returning id`
    const add = async network => (await tx`insert into public.brand_posts (brand_id, workspace_id, campaign_id, country, language, network, text) values (${brand}, ${space}, ${gift}, 'HK', 'zh-TW', ${network}, 'Hello') returning id`)[0].id
    const [x, threads] = [await add('x'), await add('threads')]
    const approve = id => tx`update public.brand_posts set approved_at = now(), approved_by = ${ana}, approved_picture = ${one} where id = ${id}`
    const post = async (id, db = tx) => (await db`select text, approved_at is not null as ok, approved_by, planned_at is not null as planned, posted_at is not null as posted, updated_at::text as version from public.brand_posts where id = ${id}`)[0]

    // ---------- The OK goes when the text or the picture changes ----------
    await approve(x)
    const before = await post(x)
    assert.equal(before.ok, true)
    await tx`update public.brand_posts set planned_at = now() + interval '1 day', doubt = '' where id = ${x}`
    assert.deepEqual({ ...await post(x) }, { ...before, planned: true }, 'a planned day changes neither the OK nor the version')
    await tx`update public.brand_posts set text = 'Hello' where id = ${x}`
    assert.equal((await post(x)).ok, true, 'the same text saved again keeps the OK')
    await tx`update public.brand_posts set text = 'Changed' where id = ${x}`
    const changed = await post(x)
    assert.deepEqual([changed.ok, changed.approved_by, changed.planned], [false, null, true])
    assert.notEqual(changed.version, before.version, 'an OK for the old version finds nothing')

    await approve(x)
    const [job] = await tx`select * from public.start_brand_ai_job(${space}, ${brand}, 'posts', 1, 50, '{}')`
    assert.equal((await tx`select public.finish_post_rewrite(${job.id}, ${x}, 'Changed', 'By the AI', '') as saved`)[0].saved, true)
    assert.equal((await post(x)).ok, false, 'also when the AI writes it again')

    await approve(x)
    await tx`update public.campaigns set title = 'Gift set' where id = ${gift}`
    assert.equal((await post(x)).ok, true, 'another title changes nothing')
    const old = await post(x)
    await tx`update public.campaigns set picture_id = ${two} where id = ${gift}`
    assert.equal((await post(x)).ok, false, 'another picture')
    assert.notEqual((await post(x)).version, old.version)
    await approve(x)
    await tx`delete from public.brand_pictures where id = ${two}`
    assert.equal((await post(x)).ok, false, 'the picture is gone')
    console.log('✓ an OK is for one text with one picture, however either changes')

    // ---------- Posted ----------
    assert.equal((await fails(s => s`update public.brand_posts set posted_at = now() where id = ${x}`)).code, '23514', 'not without an OK')
    assert.equal((await fails(s => s`update public.brand_posts set posted_link = 'https://x.example/1' where id = ${x}`)).code, '23514', 'a link is of a posted one')
    await approve(x)
    await approve(threads)
    assert.equal((await fails(s => s`update public.brand_posts set posted_at = now(), posted_link = 'javascript:alert(1)' where id = ${x}`)).code, '23514')
    await tx`update public.brand_posts set posted_at = now(), posted_link = 'https://x.example/1' where id = ${x}`
    assert.match((await fails(s => s`update public.brand_posts set text = 'After' where id = ${x}`)).message, /post_posted/, 'what is out stays as it was')
    assert.equal((await fails(s => s`update public.brand_posts set approved_at = null where id = ${x}`)).code, '23514')
    await tx`update public.campaigns set picture_id = ${one} where id = ${gift}`
    assert.deepEqual([(await post(x)).ok, (await post(threads)).ok], [true, false], 'a new picture is only for what is not out yet')
    await tx`update public.brand_posts set posted_at = null, posted_link = null where id = ${x}`
    await tx`update public.brand_posts set text = 'After' where id = ${x}`
    assert.equal((await post(x)).ok, false)
    console.log('✓ nothing is posted without an OK, and a posted text does not change')

    assert.equal((await fails(async (s) => {
      await s`select set_config('request.jwt.claims', ${JSON.stringify({ sub: ana, role: 'authenticated' })}, true)`
      await s.unsafe('set local role authenticated')
      await s`update public.brand_posts set approved_at = now() where id = ${x}`
    })).code, '42501', 'nobody gives an OK past the server')
    assert.equal((await tx`select 1 from public.account_members where role in ('admin', 'manager') and not ('posts.approve' = any (permissions))`).length, 0)
    await approve(x)
    await tx`update public.brand_posts set posted_at = now() where id = ${x}`
    await tx`delete from auth.users where id = ${ana}`
    assert.equal((await tx`select 1 from public.brand_posts where brand_id = ${brand}`).length, 0)
    console.log('✓ only the server can give an OK, and the posts go with the account')
    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error(`FAILED: ${err.message}\n${err.stack}`)
    process.exitCode = 1
  } else console.log('Rolled back: nothing was changed in the database.')
} finally {
  await sql.end()
}
