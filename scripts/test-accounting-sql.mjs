// Tries the accounting migration and its report functions against the real database, inside one transaction that is
// ALWAYS rolled back, so nothing is kept. If the migration is already applied it is skipped and the functions are tested as they are.
// The test data sits in the year 2001 in test currencies (XTS, XUA) that no real payment uses, so real rows never change the expected numbers.
//   npm run test:accounting-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20261231000100_accounting.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const TZ = 'Asia/Hong_Kong' // UTC+8, no daylight saving
const iso = d => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))
const nums = (row, keys) => keys.map(k => Number(row[k]))

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.stripe_payouts') is not null as applied`
    if (applied) console.log('· migration already applied, testing the functions as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }

    // ---------- Nobody but the server may use any of it ----------
    const names = ['admin_accounting_summary', 'admin_payouts', 'admin_ledger', 'admin_disputes', 'stripe_link_txns']
    const fns = await tx`
      select p.proname, p.oid::regprocedure::text as sig,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ${tx(names)}`
    assert.deepEqual(fns.map(f => f.proname).sort(), [...names].sort(), 'every function exists once')
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const tables = await tx`
      select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('stripe_payouts', 'stripe_balance_txns', 'stripe_disputes', 'stripe_sync_state')`
    assert.equal(tables.length, 4)
    for (const t of tables) {
      assert.equal(t.rls, true, `${t.relname} must have row level security on`)
      assert.equal(t.policies, 0, `${t.relname} must have no policies, so only the server can read it`)
    }
    console.log('✓ functions and tables are server-only')

    // ---------- Test data ----------
    const user = async email =>
      (await tx`insert into auth.users (id, email, created_at) values (gen_random_uuid(), ${email}, '2001-02-01T00:00:00Z') returning id`)[0].id
    const ann = await user('acct-test-ann@example.invalid')
    const bob = await user('acct-test-bob@example.invalid')
    const named = (await tx`update public.profiles set full_name = 'Zzacct Tester' where id = ${ann} returning id`).length === 1
    // Ann's payment is in our billing history with its Stripe invoice. Bob's is only known by his Stripe customer.
    await tx`insert into public.billing_events (user_id, type, plan, amount_cents, card_last4, stripe_invoice_id, invoice_number, created_at)
      values (${ann}, 'subscribed', 'growth', 9900, '4242', 'in_acct_test_1', 'ACCT-0001', '2001-03-01T16:30:00Z')`

    const payout = (id, amount, status, at, arrival, extra = {}) => tx`
      insert into public.stripe_payouts (id, livemode, amount, currency, status, automatic, created_at, arrival_date, bank_name, bank_last4, failure_message)
      values (${id}, ${extra.live ?? false}, ${amount}, 'xts', ${status}, ${extra.automatic ?? true}, ${at}, ${arrival}, 'TEST BANK', '6789', ${extra.failure ?? null})`
    await payout('po_acct_t1', 12161, 'paid', '2001-03-05T01:00:00Z', '2001-03-06')
    await payout('po_acct_t2', 3000, 'failed', '2001-03-06T01:00:00Z', '2001-03-07', { failure: 'The bank account is closed.' })
    await payout('po_acct_t3', 500, 'in_transit', '2001-03-07T01:00:00Z', '2001-03-08', { automatic: false }) // made by hand: no lines
    await payout('po_acct_live', 777777, 'paid', '2001-03-05T01:00:00Z', '2001-03-06', { live: true })

    const txn = (id, kind, amount, fee, at, x = {}) => tx`
      insert into public.stripe_balance_txns (id, livemode, kind, type, amount, fee, net, currency, created_at, charge_id, payment_intent_id, payout_id, invoice_id, user_id, linked_at)
      values (${id}, ${x.live ?? false}, ${kind}, ${kind}, ${amount}, ${fee}, ${amount - fee}, ${x.currency ?? 'xts'}, ${at}, ${x.charge ?? null}, ${x.intent ?? null},
        ${x.payout ?? null}, ${x.invoice ?? null}, ${x.user ?? null}, ${x.unlinked ? null : '2001-03-08T00:00:00Z'})`
    // 16:30 UTC on 1 March is 00:30 on 2 March in Hong Kong.
    await txn('txn_acct_a1', 'payment', 9900, 317, '2001-03-01T16:30:00Z', { charge: 'ch_acct_a1', intent: 'pi_acct_a1', invoice: 'in_acct_test_1', user: ann, payout: 'po_acct_t1' })
    await txn('txn_acct_b1', 'payment', 4900, 172, '2001-03-01T04:00:00Z', { charge: 'ch_acct_b1', intent: 'pi_acct_b1', user: bob, payout: 'po_acct_t1' })
    await txn('txn_acct_x1', 'payment', 5000, 180, '2001-03-01T05:00:00Z', { currency: 'xua' }) // paid out in another currency
    await txn('txn_acct_o1', 'other', 50, 0, '2001-03-02T03:00:00Z', { payout: 'po_acct_t1' })
    await txn('txn_acct_a2', 'refund', -2000, 0, '2001-03-03T05:00:00Z', { charge: 'ch_acct_a1', invoice: 'in_acct_test_1', user: ann, payout: 'po_acct_t1' })
    await txn('txn_acct_f1', 'fee', -200, 0, '2001-03-03T06:00:00Z', { payout: 'po_acct_t1' }) // a charge Stripe makes on its own line
    await txn('txn_acct_d1', 'dispute', -4900, 1500, '2001-03-04T03:00:00Z', { charge: 'ch_acct_b1', user: bob }) // not paid out yet
    await txn('txn_acct_p1', 'payout', -12161, 0, '2001-03-05T01:00:00Z', { payout: 'po_acct_t1' }) // the payout's own line
    await txn('txn_acct_live', 'payment', 1000000, 30000, '2001-03-02T03:00:00Z', { live: true }) // a real-money record: never mixed in

    // ---------- A period's money ----------
    const summary = (from, to, tz = TZ, live = false) => tx`select * from public.admin_accounting_summary(${from}, ${to}, ${tz}, ${live})`
    const march = await summary('2001-03-01', '2001-03-07')
    assert.deepEqual(march.map(r => r.currency), ['xts', 'xua'], 'one row per currency, the biggest first')
    const [xts, xua] = march
    assert.deepEqual(nums(xts, ['gross', 'refunds', 'disputes', 'fees', 'other', 'net']), [14800, 2000, 4900, 2189, 50, 5761])
    assert.equal(Number(xts.net), Number(xts.gross) - Number(xts.refunds) - Number(xts.disputes) - Number(xts.fees) + Number(xts.other), 'net = gross - refunds - disputes - fees + other')
    assert.deepEqual([xts.payments, xts.refund_count], [2, 1])
    assert.deepEqual([Number(xts.paid_out), xts.payouts, xts.failed_payouts], [12661, 2, 1], 'a failed payout is counted apart and its money is not "sent to the bank"')
    assert.deepEqual(nums(xua, ['gross', 'fees', 'net', 'paid_out']), [5000, 180, 4820, 0], 'currencies are never added together')
    const [live] = await summary('2001-03-01', '2001-03-07', TZ, true)
    assert.deepEqual([live.currency, Number(live.gross), Number(live.paid_out)], ['xts', 1000000, 777777], 'real and test records are kept apart')
    // Local days: the 00:30 payment belongs to 2 March in Hong Kong and to 1 March in UTC.
    const [hk2] = await summary('2001-03-02', '2001-03-02')
    assert.deepEqual(nums(hk2, ['gross', 'other', 'net']), [9900, 50, 9633])
    const [utc2] = await summary('2001-03-02', '2001-03-02', 'UTC')
    assert.deepEqual(nums(utc2, ['gross', 'other', 'net']), [0, 50, 50])
    assert.equal((await summary('2001-06-01', '2001-06-30')).length, 0, 'an empty period has no rows')
    // A period with a payout and no ledger line still shows the payout.
    const [onlyPayout] = await summary('2001-03-07', '2001-03-07')
    assert.deepEqual(nums(onlyPayout, ['gross', 'net', 'paid_out']), [0, 0, 500])
    console.log('✓ summary: gross, refunds, disputes, fees, net, payouts, currencies, time zones')

    // ---------- Payouts ----------
    const payouts = await tx`select * from public.admin_payouts('2001-03-01', '2001-03-07', ${TZ}, false, null, 25, 0)`
    assert.deepEqual(payouts.map(p => p.id), ['po_acct_t3', 'po_acct_t2', 'po_acct_t1'], 'newest first, real-money payouts left out')
    assert.equal(Number(payouts[0].total), 3)
    const t1 = payouts[2]
    assert.deepEqual([t1.lines, ...nums(t1, ['gross', 'refunds', 'disputes', 'fees', 'other', 'net'])], [5, 14800, 2000, 0, 689, 50, 12161])
    assert.equal(Number(t1.net), Number(t1.amount), "the lines add up to what reached the bank (the payout's own line is left out)")
    assert.deepEqual([iso(t1.arrival_date), t1.status, t1.bank_name, t1.bank_last4, t1.automatic], ['2001-03-06', 'paid', 'TEST BANK', '6789', true])
    assert.deepEqual([payouts[0].lines, payouts[0].automatic, Number(payouts[0].gross)], [0, false, 0], 'a payout made by hand has no lines')
    assert.equal(payouts[1].failure_message, 'The bank account is closed.')
    const paged = await tx`select * from public.admin_payouts('2001-03-01', '2001-03-07', ${TZ}, false, null, 2, 2)`
    assert.deepEqual([paged.map(p => p.id), Number(paged[0].total)], [['po_acct_t1'], 3], 'the total counts every match, not only this page')
    // The way the server asks for one payout: by name, whatever the dates.
    const one = await tx`select * from public.admin_payouts(p_live => false, p_id => 'po_acct_t1', p_limit => 1)`
    assert.deepEqual([one.length, one[0].id, one[0].lines], [1, 'po_acct_t1', 5])
    assert.equal((await tx`select * from public.admin_payouts(p_live => true, p_id => 'po_acct_t1', p_limit => 1)`).length, 0, 'a test payout cannot be opened in live mode')
    assert.equal((await tx`select * from public.admin_payouts('2001-03-05', '2001-03-05', 'UTC', false, null, 25, 0)`).length, 1, 'a payout counts on the day it was sent')
    console.log('✓ payouts and what they are made of')

    // ---------- The ledger ----------
    const ALL = ['payment', 'refund', 'dispute', 'fee', 'other']
    const ledger = (o = {}) => tx`select * from public.admin_ledger(${o.from ?? '2001-03-01'}, ${o.to ?? '2001-03-07'}, ${TZ}, ${o.live ?? false},
      ${o.kinds === undefined ? ALL : o.kinds}, ${o.search ?? null}, ${o.payout ?? null}, ${o.limit ?? 25}, ${o.offset ?? 0})`
    const ids = rows => rows.map(r => r.id.replace('txn_acct_', ''))
    const everything = await ledger()
    assert.deepEqual(ids(everything), ['d1', 'f1', 'a2', 'o1', 'a1', 'x1', 'b1'], 'newest first, without payout lines and real-money records')
    assert.equal(Number(everything[0].total), 7)
    const a1 = everything.find(r => r.id === 'txn_acct_a1')
    assert.deepEqual([a1.email, a1.user_id, a1.event_type, a1.event_plan, a1.event_cents, a1.event_card_last4, a1.invoice_number, a1.invoice_id],
      ['acct-test-ann@example.invalid', ann, 'subscribed', 'growth', 9900, '4242', 'ACCT-0001', 'in_acct_test_1'], 'a payment carries its entry in our billing history')
    assert.ok(a1.event_id, 'with the id staff actions need')
    assert.deepEqual([...nums(a1, ['amount', 'fee', 'net']), a1.payout_id, iso(a1.payout_arrival), a1.payout_status], [9900, 317, 9583, 'po_acct_t1', '2001-03-06', 'paid'])
    const b1 = everything.find(r => r.id === 'txn_acct_b1')
    assert.deepEqual([b1.email, b1.event_id, b1.invoice_number], ['acct-test-bob@example.invalid', null, null], 'without an invoice the customer is still known')
    const d1 = everything.find(r => r.id === 'txn_acct_d1')
    assert.deepEqual([d1.payout_id, d1.payout_arrival, d1.email], [null, null, 'acct-test-bob@example.invalid'], 'not paid out yet')
    const f1 = everything.find(r => r.id === 'txn_acct_f1')
    assert.deepEqual([f1.user_id, f1.email, f1.event_id], [null, null, null], "Stripe's own fee has no customer")
    assert.deepEqual(ids(await ledger({ kinds: ['payment'] })), ['a1', 'x1', 'b1'])
    assert.deepEqual(ids(await ledger({ kinds: ['refund', 'dispute'] })), ['d1', 'a2'])
    assert.deepEqual(ids(await ledger({ search: 'ACCT-TEST-ANN' })), ['a2', 'a1'], 'search by email ignores case')
    assert.deepEqual(ids(await ledger({ search: 'acct-0001' })), ['a2', 'a1'], 'search by invoice number: the payment and its refund')
    assert.deepEqual(ids(await ledger({ search: 'ch_acct_b1' })), ['d1', 'b1'], 'search by a Stripe id: the payment and its dispute')
    assert.deepEqual(ids(await ledger({ search: 'txn_acct_o1' })), ['o1'])
    assert.equal((await ledger({ search: 'nobody-has-this' })).length, 0)
    if (named) assert.deepEqual(ids(await ledger({ search: 'zzacct test' })), ['a2', 'a1'], 'search by name')
    const page2 = await ledger({ limit: 2, offset: 2 })
    assert.deepEqual([ids(page2), Number(page2[0].total)], [['a2', 'o1'], 7])
    assert.deepEqual(ids(await ledger({ from: '2001-03-02', to: '2001-03-02' })), ['o1', 'a1'], 'local days')
    // What one payout is made of, whatever the dates.
    const inside = await tx`select * from public.admin_ledger(p_live => false, p_payout => 'po_acct_t1', p_kinds => ${ALL}, p_limit => 50)`
    assert.deepEqual(ids(inside), ['f1', 'a2', 'o1', 'a1', 'b1'])
    assert.equal(inside.reduce((n, r) => n + Number(r.net), 0), 12161, 'the lines of a payout add up to the payout')
    assert.deepEqual(ids(await tx`select * from public.admin_ledger(p_live => false, p_payout => 'po_acct_t1')`)[0], 'p1', 'without a filter the payout line itself is listed too')
    assert.deepEqual(ids(await ledger({ live: true })), ['live'])
    console.log('✓ ledger: customers, billing history, payouts, search, paging')

    // ---------- Disputes ----------
    const dispute = (id, charge, status, at, due = null) => tx`
      insert into public.stripe_disputes (id, livemode, charge_id, amount, currency, reason, status, created_at, evidence_due_at)
      values (${id}, false, ${charge}, 4900, 'usd', 'fraudulent', ${status}, ${at}, ${due})`
    await dispute('dp_acct_t1', 'ch_acct_b1', 'needs_response', '2001-03-04T03:00:00Z', '2001-03-20T00:00:00Z')
    await dispute('dp_acct_t2', 'ch_acct_a1', 'won', '2001-03-10T03:00:00Z')
    await dispute('dp_acct_t3', 'ch_acct_unknown', 'warning_needs_response', '2001-03-02T03:00:00Z', '2001-03-15T00:00:00Z')
    const disputes = (await tx`select * from public.admin_disputes(false, 200, 0)`).filter(d => d.id.startsWith('dp_acct_'))
    assert.deepEqual(disputes.map(d => d.id), ['dp_acct_t1', 'dp_acct_t3', 'dp_acct_t2'], 'the ones that wait for our answer first, then newest first')
    assert.deepEqual([disputes[0].email, disputes[0].invoice_number, iso(disputes[0].evidence_due_at)], ['acct-test-bob@example.invalid', null, '2001-03-20'], 'the customer is found through the disputed payment')
    assert.deepEqual([disputes[2].email, disputes[2].invoice_number], ['acct-test-ann@example.invalid', 'ACCT-0001'])
    assert.deepEqual([disputes[1].user_id, disputes[1].email], [null, null], 'a dispute on a payment we do not know is still listed')
    assert.equal((await tx`select * from public.admin_disputes(true, 200, 0)`).filter(d => d.id.startsWith('dp_acct_')).length, 0)
    console.log('✓ disputes')

    // ---------- Linking a line to its invoice and account ----------
    await txn('txn_acct_u1', 'payment', 100, 3, '2001-03-08T03:00:00Z', { unlinked: true })
    await txn('txn_acct_u2', 'payment', 100, 3, '2001-03-08T04:00:00Z', { unlinked: true })
    const link = async rows => (await tx`select public.stripe_link_txns(${tx.json(rows)}) as n`)[0].n
    assert.equal(await link([
      { id: 'txn_acct_u1', invoice_id: 'in_acct_test_1', user_id: ann },
      { id: 'txn_acct_u2', invoice_id: null, user_id: null }, // looked up, nothing found: must not be looked up again
      { id: 'txn_acct_missing', invoice_id: null, user_id: null }
    ]), 2, 'only lines that exist are counted')
    const linked = await tx`select id, invoice_id, user_id, linked_at is not null as done, amount from public.stripe_balance_txns where id in ('txn_acct_u1', 'txn_acct_u2') order by id`
    assert.deepEqual(linked.map(r => [r.invoice_id, r.user_id, r.done, Number(r.amount)]), [['in_acct_test_1', ann, true, 100], [null, null, true, 100]], 'nothing else on the line changes')
    assert.equal(await link([]), 0)
    console.log('✓ linking lines to invoices and accounts')

    // ---------- The rules of the tables ----------
    await assert.rejects(tx.savepoint(sp => sp`insert into public.stripe_balance_txns (id, livemode, kind, type, amount, net, currency, created_at)
      values ('txn_acct_bad', false, 'gift', 'gift', 1, 1, 'xts', now())`), /check constraint/, 'an unknown kind is refused')
    console.log('✓ table rules')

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
