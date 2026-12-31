// Tries the Brand Brain tables against the real database, inside one transaction that is ALWAYS rolled back, so
// nothing is kept. If the migration is already applied it is skipped and the tables are tested as they are.
// What it is for: one account can never see, change or hang a row on another account's brand.
//   npm run test:brand-brain-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20270220000100_brand_brain.sql', import.meta.url), 'utf8')
const marketsBody = await readFile(new URL('../supabase/migrations/20270221000100_brand_markets.sql', import.meta.url), 'utf8')
const aiBody = await readFile(new URL('../supabase/migrations/20270222000100_brand_ai.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
class Rollback extends Error {}
const TABLES = ['brand_profiles', 'brand_facts', 'brand_rules', 'brand_markets', 'brand_ai_jobs', 'brand_suggestions']

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.brand_facts') is not null as applied`
    if (applied) console.log('· migration already applied, testing the tables as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }
    if (!(await tx`select to_regclass('public.brand_markets') is not null as applied`)[0].applied) {
      await tx.unsafe(marketsBody)
      console.log('✓ migration of the markets runs')
    }
    if (!(await tx`select to_regclass('public.brand_ai_jobs') is not null as applied`)[0].applied) {
      await tx.unsafe(aiBody)
      console.log('✓ migration of the AI jobs runs')
    }

    /** Runs `fn` where a failure is expected, and gives back the error. The rest of the transaction goes on. */
    const fails = async (fn) => {
      try { await tx.savepoint(fn) } catch (err) { return err }
      return assert.fail('this should have been refused')
    }
    /** Turns a connection into a visitor's or customer's own session. */
    const become = async (db, role, userId) => {
      await db`select set_config('request.jwt.claims', ${JSON.stringify(userId ? { sub: userId, role } : { role })}, true)`
      await db.unsafe(`set local role ${role}`)
    }

    const user = async (name, meta = {}) => (await tx`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), ${`brain-test-${name}@example.invalid`}, ${tx.json(meta)}) returning id`)[0].id
    const [ana, ben] = [await user('ana'), await user('ben')]
    const mei = await user('mei', { invited_to: ana })
    await tx`insert into public.account_members (account_id, user_id, email, role, status) values (${ana}, ${mei}, 'brain-test-mei@example.invalid', 'viewer', 'active')`
    const spaces = await tx`select id, account_id from public.workspaces where account_id in (${ana}, ${ben})`
    const [anas, bens] = [ana, ben].map(id => spaces.find(s => s.account_id === id).id)
    const brandOf = async (space, by) => (await tx`select id from public.add_brand(${space}, 'Lumi', null, '', ${by}, 9)`)[0].id
    const [lumi, bensLumi] = [await brandOf(anas, ana), await brandOf(bens, ben)]

    const addFact = (space, brand, title, { link = null, limit = 9, db = tx } = {}) => db`select * from public.add_brand_fact(${space}, ${brand}, 'product', ${title}, '', ${link}, ${limit})`
    const addRule = (space, brand, text, { kind = 'never_word', limit = 9, db = tx } = {}) => db`select * from public.add_brand_rule(${space}, ${brand}, ${kind}, ${text}, ${limit})`

    // ---------- Adding, sources and limits ----------
    const [told] = await addFact(anas, lumi, 'Candle')
    const [read] = await addFact(anas, lumi, 'Gift set', { link: 'https://lumi.example/gift' })
    assert.deepEqual([told.source_url, told.source_checked_on], [null, null])
    assert.ok(read.source_checked_on, 'a link is saved with its day')
    assert.equal((await fails(s => addFact(anas, lumi, 'Third', { limit: 2, db: s }))).message, 'brain_limit')
    assert.equal((await fails(s => addFact(anas, lumi, 'Bad', { link: 'javascript:1', db: s }))).code, '23514', 'a source is a web page')
    assert.equal((await fails(s => s`update public.brand_facts set source_checked_on = null where id = ${read.id}`)).code, '23514', 'no link without its day')
    await addRule(anas, lumi, 'cheap')
    assert.equal((await fails(s => addRule(anas, lumi, ' CHEAP ', { kind: 'always', db: s }))).code, '23505', 'the same words cannot be in two rules')
    assert.equal((await fails(s => addRule(anas, lumi, 'best', { limit: 1, db: s }))).message, 'brain_limit')
    assert.equal((await fails(s => addRule(anas, lumi, 'x', { kind: 'learned', db: s }))).code, '23514', 'what the AI learned is no rule')
    await addRule(bens, bensLumi, 'cheap')
    await addFact(bens, bensLumi, 'Lamp')
    console.log('✓ facts keep their source and its day, the limits hold, and the same rule is not written twice')

    // ---------- What the AI does: the month's limit, and suggestions that wait for a yes ----------
    const startJob = (space, brand, { kind = 'website', units = 1, limit = 3, db = tx } = {}) => db`select * from public.start_brand_ai_job(${space}, ${brand}, ${kind}, ${units}, ${limit}, '{"website":"lumi.example"}')`
    const endJob = (id, status) => tx`update public.brand_ai_jobs set status = ${status}, finished_at = now() where id = ${id}`
    const [job1] = await startJob(anas, lumi)
    assert.equal((await fails(s => startJob(anas, lumi, { db: s }))).message, 'ai_busy', 'one reading at a time')
    assert.equal((await fails(s => startJob(anas, bensLumi, { db: s }))).message, 'no_brand')
    await endJob(job1.id, 'failed')
    const [job2] = await startJob(anas, lumi)
    await endJob(job2.id, 'done')
    assert.equal((await fails(s => startJob(anas, lumi, { units: 3, db: s }))).message, 'ai_limit', 'units count, not jobs')
    const [job3] = await startJob(anas, lumi, { units: 2 })
    await tx`update public.brand_ai_jobs set created_at = now() - interval '21 minutes' where id = ${job3.id}`
    const [job4] = await startJob(anas, lumi)
    assert.equal((await tx`select status from public.brand_ai_jobs where id = ${job3.id}`)[0].status, 'failed', 'a job that was cut off is closed and gives its units back')
    await tx`update public.brand_ai_jobs set created_at = now() - interval '40 days' where id = ${job2.id}`
    const [bensJob] = await startJob(bens, bensLumi)

    const page = 'https://lumi.example/shop'
    const finish = (job, found) => tx`select public.finish_brand_reading(${job}, ${tx.json(found)}, '{"pages":["a","b"]}') as saved`
    const row = (kind, title, details, position) => ({ kind, title, details, position, source_url: title ? page : null, quote: title ? 'words on the page' : '' })
    assert.equal((await finish(bensJob.id, [row('product', 'Lamp', '', 0)]))[0].saved, true)
    assert.equal((await finish(job4.id, [row('audience', '', 'Young couples', 0), row('product', 'Cedar candle', '180 g', 1), row('fact', 'Poured by hand', '', 2)]))[0].saved, true)
    assert.equal((await finish(job4.id, []))[0].saved, false, 'a job that is closed saves nothing')
    assert.deepEqual((await tx`select result from public.brand_ai_jobs where id = ${job4.id}`)[0].result, { website: 'lumi.example', pages: ['a', 'b'] })
    assert.equal((await fails(s => s`update public.brand_suggestions set source_url = null where kind = 'product'`)).code, '23514', 'no product without its page')

    const waiting = await tx`select id, kind from public.brand_suggestions where brand_id = ${lumi} order by position`
    const bensRow = (await tx`select id from public.brand_suggestions where brand_id = ${bensLumi}`)[0].id
    const accept = (space, brand, ids, { limit = 9, db = tx } = {}) => db`select public.accept_brand_suggestions(${space}, ${brand}, ${ids}, ${limit}) as n`
    assert.equal((await fails(s => accept(anas, lumi, waiting.map(w => w.id), { limit: 3, db: s }))).message, 'brain_limit')
    assert.equal((await tx`select 1 from public.brand_suggestions where brand_id = ${lumi}`).length, 3, 'all of them or none')
    assert.equal((await accept(anas, lumi, [bensRow]))[0].n, 0, 'the suggestion of another account is not there')
    assert.equal((await accept(anas, lumi, waiting.map(w => w.id)))[0].n, 3)
    const [candle] = await tx`select * from public.brand_facts where brand_id = ${lumi} and title = 'Cedar candle'`
    assert.deepEqual([candle.kind, candle.details, candle.source_url], ['product', '180 g', page])
    assert.ok(candle.source_checked_on, 'with the day it was read')
    assert.equal((await tx`select audience from public.brand_profiles where brand_id = ${lumi}`)[0].audience, 'Young couples')
    await tx`delete from public.brand_facts where brand_id = ${lumi} and source_url = ${page}`
    await tx`delete from public.brand_profiles where brand_id = ${lumi}`
    const [job5] = await startJob(anas, lumi, { limit: 9 })
    await finish(job5.id, [row('product', 'Left waiting', '', 0)])
    console.log('✓ AI jobs keep to the month\'s limit, a failed one is free, and a suggestion counts only after a yes')

    // ---------- Markets ----------
    const addMarket = (space, brand, country, language, { limit = 9, db = tx } = {}) => db`select * from public.add_brand_market(${space}, ${brand}, ${country}, ${language}, ${limit})`
    const [hk] = await addMarket(anas, lumi, 'HK', 'zh-TW')
    const [my] = await addMarket(anas, lumi, 'MY', 'ms')
    await addMarket(anas, lumi, 'MY', 'en')
    await addMarket(bens, bensLumi, 'HK', 'zh-TW')
    assert.equal((await fails(s => addMarket(anas, lumi, 'HK', 'zh-TW', { db: s }))).code, '23505', 'one market is there once')
    assert.equal((await fails(s => addMarket(anas, lumi, 'JP', 'ja', { limit: 3, db: s }))).message, 'brain_limit')
    assert.equal((await fails(s => addMarket(anas, lumi, 'US', 'en', { db: s }))).code, '23514')
    assert.equal((await fails(s => addMarket(bens, lumi, 'JP', 'ja', { db: s }))).message, 'no_brand')
    await tx`update public.brand_markets set cantonese = true where id = ${hk.id}`
    assert.equal((await fails(s => s`update public.brand_markets set cantonese = true where id = ${my.id}`)).code, '23514', 'Cantonese is for Hong Kong')
    console.log('✓ a country can have two languages, the same market is not there twice, and the limit holds')

    // ---------- Never on another account's brand ----------
    assert.equal((await fails(s => addFact(bens, lumi, 'Mine', { db: s }))).message, 'no_brand')
    assert.equal((await fails(s => addRule(bens, lumi, 'mine', { db: s }))).message, 'no_brand')
    for (const [table, insert] of [
      ['brand_profiles', s => s`insert into public.brand_profiles (brand_id, workspace_id) values (${lumi}, ${bens})`],
      ['brand_facts', s => s`insert into public.brand_facts (brand_id, workspace_id, kind, title) values (${lumi}, ${bens}, 'fact', 'x')`],
      ['brand_rules', s => s`insert into public.brand_rules (brand_id, workspace_id, kind, text) values (${lumi}, ${bens}, 'keep', 'x')`],
      ['brand_markets', s => s`insert into public.brand_markets (brand_id, workspace_id, country, language) values (${lumi}, ${bens}, 'JP', 'ja')`]
    ]) assert.equal((await fails(insert)).code, '23503', `${table}: the brand and the workspace must belong together`)
    for (const [brand, space] of [[lumi, anas], [bensLumi, bens]]) await tx`insert into public.brand_profiles (brand_id, workspace_id, audience) values (${brand}, ${space}, 'Couples')`
    console.log("✓ a row cannot hang on another account's brand, not even when the server makes a mistake")

    // ---------- What a customer's own session can reach ----------
    const seen = async (role, id, table) => {
      let brands
      await tx.savepoint(async (s) => {
        await become(s, role, id)
        brands = [...new Set((await s.unsafe(`select brand_id from public.${table}`)).map(r => r.brand_id))]
        await s.unsafe('reset role')
      })
      return brands
    }
    for (const table of TABLES) {
      assert.deepEqual(await seen('authenticated', ana, table), [lumi], `${table}: Ana sees her own`)
      assert.deepEqual(await seen('authenticated', mei, table), [lumi], `${table}: Mei sees her team's`)
      assert.deepEqual(await seen('authenticated', ben, table), [bensLumi], `${table}: Ben sees his own`)
      for (const [what, role, id, text] of [
        ['a visitor reads', 'anon', null, `select brand_id from public.${table}`],
        ['a customer changes', 'authenticated', ben, `update public.${table} set workspace_id = workspace_id`],
        ['a customer deletes', 'authenticated', ben, `delete from public.${table}`]
      ]) assert.equal((await fails(async (s) => { await become(s, role, id); await s.unsafe(text) })).code, '42501', `${what} ${table}`)
    }
    assert.equal((await fails(async (s) => { await become(s, 'authenticated', ben); await addFact(bens, bensLumi, 'Direct', { db: s }) })).code, '42501')
    assert.equal((await fails(async (s) => { await become(s, 'authenticated', ben); await addRule(bens, bensLumi, 'direct', { db: s }) })).code, '42501')
    assert.equal((await fails(async (s) => { await become(s, 'authenticated', ben); await addMarket(bens, bensLumi, 'JP', 'ja', { db: s }) })).code, '42501')
    await tx`update public.account_members set status = 'disabled' where user_id = ${mei}`
    for (const table of TABLES) assert.deepEqual(await seen('authenticated', mei, table), [], `${table}: a seat that is turned off sees nothing`)
    console.log('✓ each account reaches only its own Brand Brain, and only the server can change one')

    // ---------- Archive and delete ----------
    await tx`update public.brands set archived_at = now() where id = ${lumi}`
    assert.equal((await fails(s => addFact(anas, lumi, 'Late', { db: s }))).message, 'no_brand', 'nothing is added to an archived brand')
    assert.equal((await tx`select 1 from public.brand_facts where brand_id = ${lumi}`).length, 2, 'archiving keeps everything')
    await tx`delete from auth.users where id = ${ben}`
    for (const table of TABLES) assert.equal((await tx.unsafe(`select 1 from public.${table} where brand_id = '${bensLumi}'`)).length, 0, table)
    console.log('✓ archiving keeps the Brand Brain, deleting the account deletes it')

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
