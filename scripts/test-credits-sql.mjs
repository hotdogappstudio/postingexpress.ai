// Tries the credits migration and its wallet functions against the real database, inside one transaction that is
// ALWAYS rolled back, so nothing is kept. If the migration is already applied it is skipped and the functions are tested as they are.
//   npm run test:credits-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20261215000100_credits.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.credit_balances') is not null as applied`
    if (applied) console.log('· migration already applied, testing the functions as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }

    const [{ id: user }] = await tx`insert into auth.users (id, email) values (gen_random_uuid(), 'credits-test@example.invalid') returning id`
    const grant = async (qty, max = 3, kind = 'scan_full') => (await tx`select public.grant_credits(${user}, ${kind}, ${qty}, ${max}, 5900) as v`)[0].v
    const spend = async (ref, kind = 'scan_full') => (await tx`select public.spend_credit(${user}, ${kind}, ${ref}) as v`)[0].v
    const refund = async (ref, kind = 'scan_full') => (await tx`select public.refund_credit(${user}, ${kind}, ${ref}) as v`)[0].v
    const balance = async (kind = 'scan_full') => (await tx`select balance from public.credit_balances where user_id = ${user} and kind = ${kind}`)[0]?.balance ?? 0
    // A failed statement poisons the transaction, so tests that must fail run inside a savepoint.
    const fails = async (fn) => { try { await tx.savepoint(fn); return false } catch { return true } }

    // Buying
    assert.equal(await spend('nothing-yet'), false, 'cannot spend from an empty wallet')
    assert.equal(await grant(2), 2)
    assert.equal(await grant(2), -1, 'a purchase over the limit is refused')
    assert.equal(await balance(), 2, 'a refused purchase changes nothing')
    assert.equal(await grant(1), 3)
    assert.equal(await grant(1), -1, 'full wallet')
    assert.equal(await grant(10, 10, 'article'), 10, 'kinds are separate wallets')
    console.log('✓ buying and the limit')

    // Spending
    assert.equal(await spend('scan-a'), true)
    assert.equal(await balance(), 2)
    assert.ok(await fails(() => spend('scan-a')), 'the same scan cannot be paid for twice')
    assert.equal(await balance(), 2, 'a rejected second spend takes nothing')
    assert.equal(await spend('scan-b'), true)
    assert.equal(await spend('scan-c'), true)
    assert.equal(await spend('scan-d'), false, 'out of credits')
    assert.equal(await balance(), 0)
    assert.equal(await balance('article'), 10, 'spending scans leaves articles alone')
    console.log('✓ spending')

    // Refunding
    assert.equal(await refund('scan-a'), true)
    assert.equal(await refund('scan-a'), false, 'a credit is refunded once')
    assert.equal(await refund('never-spent'), false, 'nothing to refund for a scan that never paid')
    assert.equal(await balance(), 1)
    assert.equal(await refund('scan-a', 'article'), false, 'a refund only matches the kind that was spent')
    console.log('✓ refunding')

    // The wallet can never go below zero, even if something tried to.
    assert.ok(await fails(() => tx`update public.credit_balances set balance = -1 where user_id = ${user} and kind = 'scan_full'`))

    // Everything else the migration touches
    await tx`insert into public.billing_events (user_id, type, amount_cents, detail) values (${user}, 'credit_purchased', 5900, '1 full scan')`
    const [scan] = await tx`insert into public.scans (user_id, domain, level) values (${user}, 'example.com', 'full') returning paid_with`
    assert.equal(scan.paid_with, 'plan', 'scans are paid by the plan unless said otherwise')
    assert.ok(await fails(() => tx`insert into public.scans (user_id, domain, level, paid_with) values (${user}, 'example.com', 'full', 'gift')`))
    const ledger = await tx`select reason, sum(delta)::int as net from public.credit_ledger where user_id = ${user} and kind = 'scan_full' group by reason order by reason`
    assert.deepEqual(ledger.map(r => [r.reason, r.net]), [['purchase', 3], ['refund', 1], ['spend', -3]])
    console.log('✓ ledger adds up, billing event and scan column work')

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
