// Tries the discount codes migrations against the real database, inside one transaction that is ALWAYS rolled back,
// so nothing is kept. A migration that is already applied is skipped and the tables and functions are tested as
// they are. It checks that a customer can only ever use one code, that test mode renewals charge the discounted
// price for as long as the code lasts, and that a "first month" code (the Christmas code XMAS50) takes its
// percentage off one month, also on a yearly plan.
//   npm run test:discounts-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const body = await readFile(new URL('../supabase/migrations/20270114000100_discount_codes.sql', import.meta.url), 'utf8')
const firstMonthBody = await readFile(new URL('../supabase/migrations/20270128000100_xmas_promo.sql', import.meta.url), 'utf8')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
class Rollback extends Error {}

try {
  await sql.begin(async (tx) => {
    const [{ applied }] = await tx`select to_regclass('public.discount_codes') is not null as applied`
    if (applied) console.log('· migration already applied, testing it as it is')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }
    const [{ first_month: hasFirstMonth }] = await tx`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'discount_codes' and column_name = 'first_month') as first_month`
    if (hasFirstMonth) console.log('· "first month" migration already applied, testing it as it is')
    else {
      await tx.unsafe(firstMonthBody)
      console.log('✓ "first month" migration runs')
    }
    const fails = async (fn) => { try { await tx.savepoint(fn); return false } catch { return true } }

    // ---------- Nobody but the server may use any of it ----------
    const tables = await tx`
      select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('discount_codes', 'discount_redemptions')`
    assert.equal(tables.length, 2)
    for (const t of tables) {
      assert.equal(t.rls, true, `${t.relname}: Row Level Security is on`)
      assert.equal(t.policies, 0, `${t.relname}: no policy lets a customer in`)
    }
    const fns = await tx`
      select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('discounted_cents', 'process_billing_renewals')`
    assert.equal(fns.length, 2, 'one sum and one renewal function: the sum without a billing cycle is gone')
    for (const f of fns) {
      assert.equal(f.anon || f.authed, false, `${f.proname}: not for visitors or customers`)
      assert.equal(f.service, true, `${f.proname}: the server can run it`)
    }
    console.log('✓ only the server can read codes and run the functions')

    // ---------- What a code may look like ----------
    const add = async (c) => (await tx`
      insert into public.discount_codes ${tx({ name: 'Test', kind: 'percent', percent_off: null, amount_off_cents: null, duration: 'once', duration_months: null, ...c })} returning id`)[0].id
    const once20 = await add({ code: 'ZZTEST-ONCE20', percent_off: 20 })
    const three10 = await add({ code: 'ZZTEST-3M10', kind: 'amount', amount_off_cents: 1000, duration: 'repeating', duration_months: 3 })
    const forever50 = await add({ code: 'ZZTEST-ALWAYS50', percent_off: 50, duration: 'forever' })
    const huge = await add({ code: 'ZZTEST-HUGE', kind: 'amount', amount_off_cents: 999900, duration: 'forever' })
    assert.ok(await fails(() => add({ code: 'ZZTEST-ONCE20', percent_off: 5 })), 'a code exists once')
    assert.ok(await fails(() => add({ code: 'zztest-small', percent_off: 5 })), 'codes are stored in capitals')
    assert.ok(await fails(() => add({ code: 'ZZ', percent_off: 5 })), 'a code has at least 3 characters')
    assert.ok(await fails(() => add({ code: 'ZZTEST A', percent_off: 5 })), 'no spaces in a code')
    assert.ok(await fails(() => add({ code: 'ZZTEST-P0', percent_off: 0 })), 'a percentage starts at 1')
    assert.ok(await fails(() => add({ code: 'ZZTEST-P101', percent_off: 101 })), 'a percentage ends at 100')
    assert.ok(await fails(() => add({ code: 'ZZTEST-BOTH', percent_off: 5, amount_off_cents: 500 })), 'a percentage or an amount, not both')
    assert.ok(await fails(() => add({ code: 'ZZTEST-NONE' })), 'a code must take something off')
    assert.ok(await fails(() => add({ code: 'ZZTEST-A0', kind: 'amount', amount_off_cents: 0 })), 'an amount is more than nothing')
    assert.ok(await fails(() => add({ code: 'ZZTEST-NOM', percent_off: 5, duration: 'repeating' })), '"a number of months" needs the number')
    assert.ok(await fails(() => add({ code: 'ZZTEST-ONCEM', percent_off: 5, duration_months: 2 })), 'only "a number of months" has a number')
    // "First month": only a percentage, and only for the first payment.
    const firstMonth50 = await add({ code: 'ZZTEST-FM50', percent_off: 50, first_month: true })
    assert.ok(await fails(() => add({ code: 'ZZTEST-FM-AMOUNT', kind: 'amount', amount_off_cents: 500, first_month: true })), '"first month" is a percentage')
    assert.ok(await fails(() => add({ code: 'ZZTEST-FM-ALWAYS', percent_off: 50, duration: 'forever', first_month: true })), '"first month" is for the first payment only')
    assert.ok(await fails(() => add({ code: 'ZZTEST-FM-3M', percent_off: 50, duration: 'repeating', duration_months: 3, first_month: true })))
    assert.equal((await tx`select first_month from public.discount_codes where id = ${once20}`)[0].first_month, false, 'left out: not a "first month" code')
    console.log('✓ codes are well formed')

    // ---------- The sum ----------
    const price = async (cents, code, ends = null, at = '2001-03-10T00:00:00Z') =>
      (await tx`select public.discounted_cents(${cents}, ${code}, ${ends}, ${at}) as v`)[0].v
    assert.equal(await price(9900, null), 9900, 'no code: the full price')
    assert.equal(await price(9900, once20), 7920)
    assert.equal(await price(4900, once20), 3920)
    assert.equal(await price(94800, forever50), 47400, 'a yearly payment')
    assert.equal(await price(4999, forever50), 2499, 'half a cent is rounded like the app does it (2500 off)')
    assert.equal(await price(4900, three10), 3900)
    assert.equal(await price(4900, huge), 0, 'never below zero')
    assert.equal(await price(4900, three10, '2001-03-10T00:00:01Z'), 3900, 'a second before the end still counts')
    assert.equal(await price(4900, three10, '2001-03-10T00:00:00Z'), 4900, 'at the very moment it ends: full price')
    assert.equal(await price(4900, three10, '2001-03-01T00:00:00Z'), 4900, 'after the end: full price')
    // A "first month" code: the percentage of one month. On a yearly plan that is a twelfth of the payment.
    const cyclePrice = async (cents, code, cycle) => (await tx`select public.discounted_cents(${cents}, ${code}, null, '2001-03-10T00:00:00Z', ${cycle}) as v`)[0].v
    assert.equal(await price(4900, firstMonth50), 2450, 'no cycle given: a monthly payment')
    assert.equal(await cyclePrice(4900, firstMonth50, 'monthly'), 2450)
    assert.equal(await cyclePrice(9900, firstMonth50, 'monthly'), 4950)
    assert.equal(await cyclePrice(46800, firstMonth50, 'yearly'), 44850, '$468 a year is $39 a month: $19.50 off')
    assert.equal(await cyclePrice(94800, firstMonth50, 'yearly'), 90850, '$948 a year is $79 a month: $39.50 off')
    assert.equal(await cyclePrice(238800, firstMonth50, 'yearly'), 228850, '$2,388 a year is $199 a month: $99.50 off')
    assert.equal(await cyclePrice(94800, once20, 'yearly'), 75840, 'a code without "first month" still takes its percentage off the whole payment')
    assert.equal(await cyclePrice(94800, three10, 'yearly'), 93800, 'an amount is the same on every cycle')
    assert.equal(await cyclePrice(94800, null, 'yearly'), 94800)
    console.log('✓ the discounted price')

    // The Christmas code itself. (Whether it is switched on is for staff to decide, so that is not checked.)
    const [xmas] = await tx`select kind, percent_off, amount_off_cents, duration, duration_months, first_month, expires_at from public.discount_codes where code = 'XMAS50'`
    assert.ok(xmas, 'XMAS50 exists')
    assert.deepEqual({ ...xmas, expires_at: xmas.expires_at.toISOString() }, { kind: 'percent', percent_off: 50, amount_off_cents: null, duration: 'once', duration_months: null, first_month: true, expires_at: '2027-01-03T16:00:00.000Z' })
    console.log('✓ XMAS50: 50% off the first month, until the end of 3 January 2027 in Hong Kong')

    // ---------- One discount per customer, for life ----------
    const account = async (email) => (await tx`insert into auth.users (id, email) values (gen_random_uuid(), ${email}) returning id`)[0].id
    const redeem = (code, user, email, ref) => () => tx`insert into public.discount_redemptions (code_id, user_id, email, ref) values (${code}, ${user}, ${email}, ${ref})`
    const anna = await account('zz-discount-anna@example.invalid')
    const ben = await account('zz-discount-ben@example.invalid')
    await redeem(once20, anna, 'zz-discount-anna@example.invalid', 'cs_test_zz_1')()
    assert.ok(await fails(redeem(once20, anna, 'zz-discount-anna@example.invalid', 'cs_test_zz_1')), 'the same payment is recorded once')
    assert.ok(await fails(redeem(once20, anna, 'zz-discount-anna@example.invalid', 'cs_test_zz_2')), 'the same code a second time')
    assert.ok(await fails(redeem(forever50, anna, '', 'cs_test_zz_3')), 'another code for the same account')
    assert.ok(await fails(redeem(forever50, ben, 'zz-discount-anna@example.invalid', 'cs_test_zz_4')), 'a new account with the same email')
    assert.ok(await fails(redeem(forever50, ben, 'ZZ-Discount-Ben@example.invalid', 'cs_test_zz_5')), 'emails are stored in small letters')
    await redeem(once20, ben, '', 'cs_test_zz_6')()
    const noEmail = await account(null)
    await redeem(once20, noEmail, '', 'cs_test_zz_7')() // accounts without an email do not block each other
    // The row stays when the account is deleted, so the same email cannot come back for another discount.
    await tx`delete from auth.users where id = ${anna}`
    const annaAgain = await account('zz-discount-anna@example.invalid')
    assert.ok(await fails(redeem(forever50, annaAgain, 'zz-discount-anna@example.invalid', 'cs_test_zz_8')), 'a deleted account that signs up again')
    assert.ok(await fails(() => tx`delete from public.discount_codes where id = ${once20}`), 'a code that was used cannot be deleted')
    console.log('✓ one discount per customer, for life')

    // ---------- Test mode renewals ----------
    // Each customer's plan is due an hour ago. "A month later" is made by moving the plan's dates a month back.
    const start = async (email, plan, cycle, code, ends = null, more = {}) => {
      const id = await account(email)
      await tx`update public.subscriptions set ${tx({ provider: 'simulated', status: 'trialing', plan, billing_cycle: cycle, sim_card_ok: true, card_last4: '4242', cancel_at_period_end: false, discount_code_id: code, ...more })},
        current_period_end = now() - interval '1 hour', discount_ends_at = ${ends}::interval + (now() - interval '1 hour') where user_id = ${id}`
      return id
    }
    const renew = async () => (await tx`select public.process_billing_renewals() as n`)[0].n
    const sub = async id => (await tx`select status, discount_code_id, discount_ends_at, current_period_end > now() as ahead from public.subscriptions where user_id = ${id}`)[0]
    const last = async id => (await tx`select type, amount_cents, detail from public.billing_events where user_id = ${id} order by id desc limit 1`)[0]
    const monthLater = ids => tx`update public.subscriptions set current_period_end = current_period_end - interval '1 month', discount_ends_at = discount_ends_at - interval '1 month' where user_id = any (${ids})`

    const first = await start('zz-discount-first@example.invalid', 'growth', 'monthly', once20)
    // Its code ends a day after the second payment: two discounted payments, then full price.
    const months = await start('zz-discount-months@example.invalid', 'starter', 'monthly', three10, '1 month 1 day')
    const always = await start('zz-discount-always@example.invalid', 'growth', 'yearly', forever50)
    const none = await start('zz-discount-none@example.invalid', 'agency', 'monthly', null)
    const declined = await start('zz-discount-declined@example.invalid', 'growth', 'monthly', once20, null, { sim_card_ok: false })
    const everyone = [first, months, always, none, declined]
    // The "first month" code on a monthly and on a yearly plan.
    const firstMonthly = await start('zz-discount-fm-monthly@example.invalid', 'starter', 'monthly', firstMonth50)
    const firstYearly = await start('zz-discount-fm-yearly@example.invalid', 'growth', 'yearly', firstMonth50)

    assert.ok(await renew() >= everyone.length + 2)
    assert.deepEqual({ ...await last(firstMonthly) }, { type: 'renewed', amount_cents: 2450, detail: 'Code ZZTEST-FM50 (-$24.50)' }, 'monthly: half the first payment')
    assert.deepEqual({ ...await last(firstYearly) }, { type: 'renewed', amount_cents: 90850, detail: 'Code ZZTEST-FM50 (-$39.50)' }, 'yearly: half of one month, not half the year')
    for (const id of [firstMonthly, firstYearly]) assert.equal((await sub(id)).discount_code_id, null, '"first month" is used up by the first payment')
    assert.deepEqual({ ...await last(first) }, { type: 'renewed', amount_cents: 7920, detail: 'Code ZZTEST-ONCE20 (-$19.80)' })
    assert.equal((await sub(first)).discount_code_id, null, '"first payment only" is used up by the first payment')
    assert.deepEqual({ ...await last(months) }, { type: 'renewed', amount_cents: 3900, detail: 'Code ZZTEST-3M10 (-$10.00)' })
    assert.equal((await sub(months)).discount_code_id, three10, 'the next payment is still before the end: the code stays')
    assert.deepEqual({ ...await last(always) }, { type: 'renewed', amount_cents: 47400, detail: 'Code ZZTEST-ALWAYS50 (-$474.00)' })
    assert.equal((await sub(always)).discount_code_id, forever50)
    assert.deepEqual({ ...await last(none) }, { type: 'renewed', amount_cents: 24900, detail: null }, 'a plan without a code is charged as before')
    assert.deepEqual({ ...await last(declined) }, { type: 'payment_failed', amount_cents: 7920, detail: null }, 'the amount that was due is the discounted one')
    assert.equal((await sub(declined)).discount_code_id, once20, 'a failed payment does not use the code up')
    assert.equal((await sub(declined)).status, 'past_due')
    for (const id of [first, months, always, none]) assert.deepEqual([(await sub(id)).status, (await sub(id)).ahead], ['active', true])

    await monthLater(everyone)
    await renew()
    assert.deepEqual({ ...await last(first) }, { type: 'renewed', amount_cents: 9900, detail: null }, 'the second payment is full price')
    // The second month, and the second year, of a plan that started with the "first month" code: full price.
    await tx`update public.subscriptions set current_period_end = now() - interval '1 hour' where user_id = any (${[firstMonthly, firstYearly]})`
    await renew()
    assert.deepEqual({ ...await last(firstMonthly) }, { type: 'renewed', amount_cents: 4900, detail: null }, 'the second month is full price')
    assert.deepEqual({ ...await last(firstYearly) }, { type: 'renewed', amount_cents: 94800, detail: null }, 'the second year is full price')
    assert.deepEqual({ ...await last(months) }, { type: 'renewed', amount_cents: 3900, detail: 'Code ZZTEST-3M10 (-$10.00)' })
    assert.equal((await sub(months)).discount_code_id, null, 'the next payment falls after the end: the code is taken off')
    assert.equal((await sub(months)).discount_ends_at, null)

    await monthLater(everyone)
    await renew()
    assert.deepEqual({ ...await last(months) }, { type: 'renewed', amount_cents: 4900, detail: null }, 'after the end: full price')
    assert.equal((await last(first)).amount_cents, 9900)
    console.log('✓ test mode renewals charge the discounted price while the code lasts')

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
