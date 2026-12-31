// Tries workspaces and brands against the real database, inside one transaction that is ALWAYS rolled back, so
// nothing is kept. If the migration is already applied it is skipped and the tables are tested as they are.
// What it is for: one account can never see or change another account's brands.
//   npm run test:brands-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20270219000100_brands.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.brands') is not null as applied`
    if (applied) console.log('· migration already applied, testing the tables as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }

    /** Runs `fn` where a failure is expected, and gives back the error. The rest of the transaction goes on. */
    const fails = async (fn) => {
      try { await tx.savepoint(fn) } catch (err) { return err }
      return assert.fail('this should have been refused')
    }
    /** Runs `fn` the way a visitor's or customer's own session reaches the database. */
    const as = async (role, userId, fn) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify(userId ? { sub: userId, role } : { role })}, true)`
      await tx.unsafe(`set local role ${role}`)
      try { return await fn() } finally { await tx.unsafe('reset role') }
    }

    // ---------- Accounts ----------
    const user = async (name, meta = {}) => (await tx`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), ${`brands-test-${name}@example.invalid`}, ${tx.json(meta)}) returning id`)[0].id
    const ana = await user('ana')
    const ben = await user('ben')
    const spaces = await tx`select id, account_id from public.workspaces where account_id in (${ana}, ${ben})`
    assert.equal(spaces.length, 2, 'every new account gets one workspace')
    const spaceOf = id => spaces.find(s => s.account_id === id).id
    const [anas, bens] = [spaceOf(ana), spaceOf(ben)]
    // Mei is invited to Ana's account: she joins Ana's workspace and gets none of her own.
    const mei = await user('mei', { invited_to: ana })
    await tx`insert into public.account_members (account_id, user_id, email, role, status) values (${ana}, ${mei}, 'brands-test-mei@example.invalid', 'viewer', 'active')`
    assert.equal((await tx`select 1 from public.workspaces where account_id = ${mei}`).length, 0)
    console.log('✓ a new account gets one workspace, an invited person none')

    // ---------- Adding, the limit, names ----------
    const add = (space, name, limit, by = ana, db = tx) => db`select * from public.add_brand(${space}, ${name}, null, '', ${by}, ${limit})`
    const [lumi] = await add(anas, 'Lumi', 2)
    assert.equal(lumi.workspace_id, anas)
    assert.equal((await fails(s => add(anas, ' LUMI ', 2, ana, s))).code, '23505', 'the same name in other capitals is the same name')
    const [nori] = await add(anas, 'Nori', 2)
    assert.equal((await fails(s => add(anas, 'Third', 2, ana, s))).message, 'brand_limit')
    const [bensBrand] = await add(bens, 'Lumi', 1, ben)
    console.log('✓ the plan limit holds, a name is used once per account, and two accounts can use the same name')

    // ---------- Archive and restore ----------
    await tx`update public.brands set archived_at = now() where id = ${lumi.id}`
    const [again] = await add(anas, 'Lumi', 2)
    const restore = (space, id, limit, db = tx) => db`select * from public.restore_brand(${space}, ${id}, ${limit})`
    assert.equal((await fails(s => restore(anas, lumi.id, 2, s))).message, 'brand_limit', 'restoring needs room too')
    assert.equal((await fails(s => restore(anas, lumi.id, 3, s))).code, '23505', 'its name was taken while it was away')
    await tx`update public.brands set archived_at = now() where id = ${again.id}`
    assert.equal((await restore(anas, lumi.id, 2))[0].archived_at, null)
    assert.equal((await restore(anas, nori.id, 2)).length, 1, 'a brand that is in use comes back as it is, also on a full plan')
    assert.equal((await restore(bens, lumi.id, 9)).length, 0, "another account's brand is not found")
    console.log('✓ archive frees the place and the name, restore checks both')

    // ---------- What a customer's own session can reach ----------
    const seen = async (role, id) => as(role, id, async () => (await tx`select id from public.brands`).map(b => b.id))
    assert.deepEqual((await seen('authenticated', ana)).sort(), [lumi.id, nori.id, again.id].sort(), "Ana sees her brands, not Ben's")
    assert.deepEqual((await seen('authenticated', mei)).sort(), [lumi.id, nori.id, again.id].sort(), 'Mei sees the brands of the team she is in')
    assert.deepEqual(await seen('authenticated', ben), [bensBrand.id], 'Ben sees his own')
    assert.deepEqual((await as('authenticated', ben, () => tx`select account_id from public.workspaces`)).map(w => w.account_id), [ben])
    await tx`update public.account_members set status = 'disabled' where user_id = ${mei}`
    assert.deepEqual(await seen('authenticated', mei), [], 'a seat that is turned off sees nothing')

    const refused = [
      ['a visitor reads', 'anon', null, s => s`select id from public.brands`],
      ['a customer adds', 'authenticated', ben, s => s`insert into public.brands (workspace_id, name) values (${bens}, 'Direct')`],
      ['a customer changes', 'authenticated', ben, s => s`update public.brands set name = 'Mine' where id = ${lumi.id}`],
      ['a customer deletes', 'authenticated', ben, s => s`delete from public.brands where id = ${bensBrand.id}`],
      ['a customer calls add_brand', 'authenticated', ben, s => s`select * from public.add_brand(${bens}, 'Direct', null, '', ${ben}, 99)`],
      ['a customer calls restore_brand', 'authenticated', ben, s => s`select * from public.restore_brand(${bens}, ${bensBrand.id}, 99)`]
    ]
    for (const [what, role, id, fn] of refused) {
      const err = await fails(async (s) => {
        await s`select set_config('request.jwt.claims', ${JSON.stringify(id ? { sub: id, role } : { role })}, true)`
        await s.unsafe(`set local role ${role}`)
        await fn(s)
      })
      assert.equal(err.code, '42501', `${what}: ${err.message}`)
    }
    await as('service_role', null, () => tx`select id from public.brands limit 1`)
    console.log('✓ each account reaches only its own brands, and only the server can change one')

    // ---------- Deleting an account ----------
    await tx`delete from auth.users where id = ${ben}`
    assert.equal((await tx`select 1 from public.brands where id = ${bensBrand.id}`).length, 0)
    console.log('✓ deleting an account deletes its workspace and brands')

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
