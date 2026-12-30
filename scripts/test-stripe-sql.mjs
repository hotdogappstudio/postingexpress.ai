// Tries the Stripe migration's database parts against the real database inside one transaction that is ALWAYS rolled
// back, so nothing is kept: a payment can only be credited once, a refund takes credits back once, and invoices and webhook
// events cannot be recorded twice.   npm run test:stripe-sql
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.stripe_events') is not null as applied`
    assert.ok(applied, 'Run npm run db:migrate first: the Stripe migration is not applied.')

    const [{ id: user }] = await tx`insert into auth.users (id, email) values (gen_random_uuid(), 'stripe-test@example.invalid') returning id`
    const fails = async (fn) => { try { await tx.savepoint(fn); return false } catch { return true } }
    const grant = async (qty, ref, kind = 'scan_full', max = 3) => (await tx`select public.grant_credits(${user}, ${kind}, ${qty}, ${max}, 10800, ${ref}) as v`)[0].v
    const reverse = async (qty, ref, kind = 'scan_full') => (await tx`select public.reverse_credits(${user}, ${kind}, ${qty}, ${ref}) as v`)[0].v
    const balance = async (kind = 'scan_full') => (await tx`select balance from public.credit_balances where user_id = ${user} and kind = ${kind}`)[0]?.balance ?? 0

    // A paid checkout session credits once, however many times the webhook and the thank-you page both try.
    assert.equal(await grant(2, 'cs_test_1'), 2)
    assert.equal(await grant(2, 'cs_test_1'), -2, 'the same payment is not credited twice')
    assert.equal(await balance(), 2)
    assert.equal(await grant(5, 'cs_test_2'), -1, 'a purchase over the wallet limit is still refused')
    assert.equal(await grant(1, 'cs_test_3'), 3)
    // The old five-argument call (the simulated provider) still works.
    assert.equal((await tx`select public.grant_credits(${user}, 'article', 5, 10, 4000) as v`)[0].v, 5)
    console.log('✓ a payment is credited once')

    // A full refund takes the credits back once, never below zero.
    assert.equal(await reverse(2, 'charge:ch_1'), 2)
    assert.equal(await balance(), 1)
    assert.equal(await reverse(2, 'charge:ch_1'), 0, 'the same refund is not applied twice')
    assert.equal(await balance(), 1)
    await tx`select public.spend_credit(${user}, 'scan_full', 'scan-x')`
    assert.equal(await reverse(3, 'charge:ch_2'), 0, 'credits that were already used cannot be taken back')
    assert.equal(await balance(), 0, 'the wallet never goes below zero')
    console.log('✓ refunds take credits back once')

    // Billing history: an invoice is recorded once, and refunds are a known type.
    await tx`insert into public.billing_events (user_id, type, amount_cents, stripe_invoice_id, invoice_number) values (${user}, 'renewed', 9900, 'in_test_1', 'ABC-0001')`
    assert.ok(await fails(() => tx`insert into public.billing_events (user_id, type, amount_cents, stripe_invoice_id) values (${user}, 'renewed', 9900, 'in_test_1')`), 'one row per invoice')
    await tx`insert into public.billing_events (user_id, type, amount_cents, detail) values (${user}, 'refunded', 5900, 'Full refund')`
    await tx`insert into public.billing_events (user_id, type) values (${user}, 'renewed'), (${user}, 'renewed')` // events without an invoice are fine
    const [{ sent }] = await tx`select receipt_sent_at is null as sent from public.billing_events where stripe_invoice_id = 'in_test_1'`
    assert.equal(sent, true, 'a new receipt starts as not sent')
    console.log('✓ invoices are recorded once')

    // Webhook events are claimed once.
    await tx`insert into public.stripe_events (id, type) values ('evt_1', 'invoice.paid')`
    assert.ok(await fails(() => tx`insert into public.stripe_events (id, type) values ('evt_1', 'invoice.paid')`), 'a repeated event is rejected')
    console.log('✓ webhook events are claimed once')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error('✗', err.message)
    process.exitCode = 1
  } else {
    console.log('Rolled back: nothing was changed in the database.')
  }
} finally {
  await sql.end()
}
