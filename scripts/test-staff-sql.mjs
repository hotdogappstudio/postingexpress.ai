// Tries the staff accounts, their login sessions and their password links against the real database, inside one
// transaction that is ALWAYS rolled back, so nothing is kept. Run `npm run db:migrate` first.
//   npm run test:staff-sql
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

class Rollback extends Error {}
const TABLES = ['staff_accounts', 'staff_sessions', 'staff_password_links']
const FUNCTIONS = ['staff_open_session', 'staff_session', 'staff_use_password_link']

try {
  await sql.begin(async (tx) => {
    const [{ applied, old }] = await tx`select to_regclass('public.staff_accounts') is not null as applied, to_regclass('public.staff_members') is not null as old`
    assert.ok(applied, 'run "npm run db:migrate" first: the staff_accounts table is not there yet')
    assert.equal(old, false, 'the old staff_members table (staff as customer logins) is gone')

    // ---------- Nobody but the server may use any of it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ${tx(FUNCTIONS)}`
    assert.equal(fns.length, 3, `expected 3 functions, found ${fns.map(f => f.proname).join(', ')}`)
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
    }
    const tables = await tx`
      select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ${tx(TABLES)}`
    assert.equal(tables.length, 3)
    for (const t of tables) {
      assert.equal(t.rls, true, `${t.relname} must have row level security on`)
      assert.equal(t.policies, 0, `${t.relname} must have no policies, so only the server can read it`)
    }
    console.log('✓ functions and tables are server-only')

    // ---------- Staff accounts stand apart from customer accounts ----------
    const links = await tx`
      select r.relname as tbl, c.confrelid = 'public.staff_accounts'::regclass as to_staff
      from pg_constraint c join pg_class r on r.oid = c.conrelid join pg_namespace n on n.oid = r.relnamespace
      where c.contype = 'f' and n.nspname = 'public' and r.relname in ${tx(TABLES)}`
    assert.equal(links.length, 3, 'sessions, links and "added by" each point to a staff account')
    for (const l of links) assert.equal(l.to_staff, true, `${l.tbl} must only point to staff accounts, never to a customer login`)
    const [{ id: customer }] = await tx`insert into auth.users (id, email) values (gen_random_uuid(), 'staff-test-sam@example.invalid') returning id`
    const account = async (email, role = 'support') => (await tx`insert into public.staff_accounts (email, role) values (${email}, ${role}) returning id`)[0].id
    const sam = await account('staff-test-sam@example.invalid')
    assert.notEqual(sam, customer, 'the same email gives two different accounts')
    await tx`delete from auth.users where id = ${customer}`
    assert.equal((await tx`select 1 from public.staff_accounts where id = ${sam}`).length, 1, 'deleting the customer account leaves the staff account alone')
    await assert.rejects(tx.savepoint(s => s`insert into public.staff_accounts (email, role) values ('staff-test-sam@example.invalid', 'sales')`), /duplicate key/, 'one staff account per email')
    await assert.rejects(tx.savepoint(s => s`insert into public.staff_accounts (email, role) values ('Staff-Test-Cap@example.invalid', 'sales')`), /check constraint/, 'emails are stored in lower case')
    await assert.rejects(tx.savepoint(s => s`insert into public.staff_accounts (email, role) values ('staff-test-owner@example.invalid', 'owner')`), /check constraint/, "a customer's team role is not a staff role")
    const [fresh] = await tx`select status, password_hash, password_set_at, last_login_at from public.staff_accounts where id = ${sam}`
    assert.deepEqual([fresh.status, fresh.password_hash, fresh.password_set_at, fresh.last_login_at], ['active', null, null, null], 'a new account is on, with no password yet')
    console.log('✓ staff accounts are their own records')

    // ---------- Login sessions ----------
    const session = async hash => (await tx`select * from public.staff_session(${hash})`)[0] ?? null
    const row = async hash => (await tx`select created_at, last_seen_at, expires_at, now() as now from public.staff_sessions where token_hash = ${hash}`)[0] ?? null
    const hours = (a, b) => (a - b) / 3600_000
    assert.equal(await session('staff-test-none'), null, 'an unknown token is nobody')
    await tx`select public.staff_open_session(${sam}, 'staff-test-s1')`
    assert.deepEqual(await session('staff-test-s1'), { id: sam, email: 'staff-test-sam@example.invalid', role: 'support', inboxes: null }, 'no mailboxes picked: they follow the role')
    // A super admin can pick mailboxes by hand; only the known five are allowed.
    await tx`update public.staff_accounts set inboxes = array['billing', 'hello'] where id = ${sam}`
    assert.deepEqual((await session('staff-test-s1')).inboxes, ['billing', 'hello'], 'the picked mailboxes come with the session')
    await assert.rejects(tx`savepoint bad_inbox`.then(() => tx`update public.staff_accounts set inboxes = array['ceo'] where id = ${sam}`), /check/, 'an unknown mailbox is refused')
    await tx`rollback to savepoint bad_inbox`
    await tx`update public.staff_accounts set inboxes = null where id = ${sam}`
    let s1 = await row('staff-test-s1')
    assert.equal(hours(s1.expires_at, s1.now), 12, 'a session lasts 12 hours')
    assert.ok((await tx`select last_login_at from public.staff_accounts where id = ${sam}`)[0].last_login_at, 'the login is noted on the account')

    // Using the admin area keeps it going, but never past 7 days after logging in.
    await tx`update public.staff_sessions set expires_at = now() + interval '5 minutes' where token_hash = 'staff-test-s1'`
    assert.ok(await session('staff-test-s1'))
    s1 = await row('staff-test-s1')
    assert.equal(hours(s1.expires_at, s1.now), 12, 'each request gives another 12 hours')
    await tx`update public.staff_sessions set created_at = now() - interval '6 days 20 hours' where token_hash = 'staff-test-s1'`
    assert.ok(await session('staff-test-s1'))
    s1 = await row('staff-test-s1')
    assert.equal(hours(s1.expires_at, s1.now), 4, '7 days after logging in is the end, whatever happens')
    await tx`update public.staff_sessions set created_at = now() - interval '8 days', expires_at = now() - interval '1 second' where token_hash = 'staff-test-s1'`
    assert.equal(await session('staff-test-s1'), null, 'an ended session is nobody')
    assert.equal(hours((await row('staff-test-s1')).expires_at, s1.now) < 0, true, 'and looking it up does not bring it back')

    // A role change shows at once; turning access off logs the person out at once.
    await tx`select public.staff_open_session(${sam}, 'staff-test-s2')`
    assert.equal(await row('staff-test-s1'), null, 'logging in clears the person\'s ended sessions')
    await tx`update public.staff_accounts set role = 'sales' where id = ${sam}`
    assert.equal((await session('staff-test-s2')).role, 'sales')
    await tx`update public.staff_accounts set status = 'disabled' where id = ${sam}`
    assert.equal(await session('staff-test-s2'), null, 'access turned off: the session stops working')
    await tx`update public.staff_accounts set status = 'active' where id = ${sam}`
    assert.ok(await session('staff-test-s2'))
    console.log('✓ login sessions: 12 hours, kept going by use, 7 days at most, off at once')

    // ---------- Password links ----------
    const link = (hash, staff, expires = '1 hour') => tx`insert into public.staff_password_links (token_hash, staff_id, expires_at) values (${hash}, ${staff}, now() + ${expires}::interval)`
    const use = async (hash, password = 'hash-new') => (await tx`select public.staff_use_password_link(${hash}, ${password}) as id`)[0].id
    const pat = await account('staff-test-pat@example.invalid', 'super_admin')
    await tx`select public.staff_open_session(${pat}, 'staff-test-p1')`
    await link('staff-test-l1', sam)
    await link('staff-test-l2', sam)
    await link('staff-test-l3', pat)
    assert.equal(await use('staff-test-unknown'), null, 'an unknown link does nothing')
    assert.equal(await use('staff-test-l1', 'hash-one'), sam)
    const [after] = await tx`select password_hash, password_set_at from public.staff_accounts where id = ${sam}`
    assert.equal(after.password_hash, 'hash-one')
    assert.ok(after.password_set_at)
    assert.equal(await session('staff-test-s2'), null, 'a new password logs the person out everywhere')
    assert.equal(await use('staff-test-l1', 'hash-two'), null, 'a link works once')
    assert.equal(await use('staff-test-l2', 'hash-two'), null, 'the person\'s other links stop working too')
    assert.equal((await tx`select password_hash from public.staff_accounts where id = ${sam}`)[0].password_hash, 'hash-one', 'a refused link changes nothing')
    assert.ok(await session('staff-test-p1'), 'someone else\'s session is not touched')
    assert.equal((await tx`select password_hash from public.staff_accounts where id = ${pat}`)[0].password_hash, null, 'and neither is their password')

    await link('staff-test-l4', sam, '-1 second')
    assert.equal(await use('staff-test-l4'), null, 'an expired link does nothing')
    await tx`update public.staff_accounts set status = 'disabled' where id = ${pat}`
    assert.equal(await use('staff-test-l3'), null, 'no new password while access is turned off')
    await tx`update public.staff_accounts set status = 'active' where id = ${pat}`
    assert.equal(await use('staff-test-l3'), pat, 'and the link was not used up by that try')
    console.log('✓ password links: one use, expiry, logged out everywhere')

    // ---------- Remarks staff write about a customer ----------
    const [remarkTable] = await tx`
      select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'customer_remarks'`
    assert.ok(remarkTable, 'run "npm run db:migrate": the customer_remarks table is not there yet')
    assert.deepEqual([remarkTable.rls, remarkTable.policies], [true, 0], 'remarks are server-only: no customer can ever read them')
    const [{ id: buyer }] = await tx`insert into auth.users (id, email) values (gen_random_uuid(), 'staff-test-buyer@example.invalid') returning id`
    const remark = (body, staff = sam, account = buyer) => tx`
      insert into public.customer_remarks (account_id, body, staff_id, staff_email, staff_role)
      values (${account}, ${body}, ${staff}, 'staff-test-sam@example.invalid', 'sales') returning id`
    await remark('Asked for an invoice in HKD.')
    await remark('x'.repeat(2000))
    await assert.rejects(tx.savepoint(s => s`insert into public.customer_remarks (account_id, body, staff_email) values (${buyer}, '   ', 'a@example.invalid')`), /check constraint/, 'an empty remark is refused')
    await assert.rejects(tx.savepoint(s => s`insert into public.customer_remarks (account_id, body, staff_email) values (${buyer}, ${'x'.repeat(2001)}, 'a@example.invalid')`), /check constraint/, 'a remark has a longest length')
    await assert.rejects(tx.savepoint(s => s`insert into public.customer_remarks (account_id, body, staff_email) values (gen_random_uuid(), 'nobody', 'a@example.invalid')`), /foreign key/, 'a remark belongs to a real customer')
    assert.equal((await tx`select 1 from public.customer_remarks where account_id = ${buyer}`).length, 2)
    console.log('✓ staff remarks on a customer')

    // ---------- Replies staff send from the Inbox ----------
    const [replyTable] = await tx`
      select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'support_ticket_replies'`
    assert.ok(replyTable, 'run "npm run db:migrate": the support_ticket_replies table is not there yet')
    assert.deepEqual([replyTable.rls, replyTable.policies], [true, 0], 'replies are server-only')
    const ticket = async () => (await tx`
      insert into public.support_tickets (email, message, topic, routed_to)
      values ('staff-test-asker@example.invalid', 'How do I change my card?', 'billing', 'billing@postingexpress.ai') returning id`)[0].id
    const [asked, other] = [await ticket(), await ticket()]
    const reply = (body, to = asked) => tx`
      insert into public.support_ticket_replies (ticket_id, body, sent_from, staff_id, staff_email, staff_role)
      values (${to}, ${body}, 'billing@postingexpress.ai', ${sam}, 'staff-test-sam@example.invalid', 'support') returning id`
    await reply('Go to Plan & billing and choose "Change card".')
    await reply('x'.repeat(5000))
    await reply('For the other question.', other)
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from, staff_email) values (${asked}, '  ', 'a@example.invalid', 'a@example.invalid')`), /check constraint/, 'an empty reply is refused')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from, staff_email) values (${asked}, ${'x'.repeat(5001)}, 'a@example.invalid', 'a@example.invalid')`), /check constraint/, 'a reply has a longest length')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from, staff_email) values (gen_random_uuid(), 'nobody', 'a@example.invalid', 'a@example.invalid')`), /foreign key/, 'a reply belongs to a real question')
    await tx`delete from public.support_tickets where id = ${other}`
    assert.equal((await tx`select 1 from public.support_ticket_replies where ticket_id = ${other}`).length, 0, 'replies go with their question')
    assert.equal((await tx`select 1 from public.support_ticket_replies where ticket_id = ${asked}`).length, 2, 'and only with their own')
    console.log('✓ replies sent from the Inbox')

    // ---------- Email that arrives at our addresses ----------
    const [web] = await tx`select source, subject, sender_unverified, last_staff_at, last_customer_at = created_at as same from public.support_tickets where id = ${asked}`
    assert.ok(web, 'run "npm run db:migrate": the Inbox cannot receive email yet')
    assert.deepEqual([web.source, web.subject, web.sender_unverified, web.last_staff_at, web.same], ['web', null, false, null, true], 'a question from the site is as before')
    const emailed = (id) => tx`
      insert into public.support_tickets (email, message, topic, routed_to, source, subject, email_id, message_id)
      values ('staff-test-writer@example.invalid', 'Do you have an agency plan?', 'sales', 'hello@postingexpress.ai', 'email', 'Agency plan', ${id}, '<staff-test-1@mail.example.invalid>') returning id`
    const [{ id: mailed }] = await emailed('staff-test-email-1')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_tickets (email, message, topic, routed_to, source, email_id) values ('a@example.invalid', 'again', 'sales', 'hello@postingexpress.ai', 'email', 'staff-test-email-1')`), /duplicate key/, 'the same email is not stored twice')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_tickets (email, message, topic, source) values ('a@example.invalid', 'x', 'sales', 'fax')`), /check constraint/, 'a question comes from the site or by email')
    const answer = (id, body = 'Yes please, send me the details.') => tx`
      insert into public.support_ticket_replies (ticket_id, body, sent_from, from_customer, email_id, message_id)
      values (${mailed}, ${body}, 'staff-test-writer@example.invalid', true, ${id}, '<staff-test-2@mail.example.invalid>')`
    await answer('staff-test-email-2')
    await answer('staff-test-email-3', 'x'.repeat(20000))
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from, from_customer, email_id) values (${mailed}, 'again', 'a@example.invalid', true, 'staff-test-email-2')`), /duplicate key/, 'the same answer is not stored twice')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from, from_customer) values (${mailed}, ${'x'.repeat(20001)}, 'a@example.invalid', true)`), /check constraint/, 'an emailed answer has a longest length')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from, from_customer, staff_email) values (${mailed}, 'who wrote this?', 'a@example.invalid', true, 'a@example.invalid')`), /check constraint/, 'a customer\'s answer has no staff member')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_replies (ticket_id, body, sent_from) values (${mailed}, 'who wrote this?', 'hello@postingexpress.ai')`), /check constraint/, 'a staff reply names who wrote it')
    assert.equal((await tx`select 1 from public.support_ticket_replies where ticket_id = ${mailed} and from_customer`).length, 2)
    console.log('✓ email that arrives at our addresses')

    // ---------- Unread questions, and forwarding a conversation ----------
    const [arrived] = await tx`select unread from public.support_tickets where id = ${mailed}`
    assert.ok(arrived && 'unread' in arrived, 'run "npm run db:migrate": the Inbox has no unread mark yet')
    assert.equal(arrived.unread, true, 'a new question is unread')
    await tx`update public.support_tickets set unread = false where id = ${mailed}`
    const unreadIn = async box => (await tx`select count(*)::int as n from public.support_tickets where routed_to = ${box} and unread and email like 'staff-test-%'`)[0].n
    assert.deepEqual([await unreadIn('hello@postingexpress.ai'), await unreadIn('billing@postingexpress.ai')], [0, 1], 'read in one mailbox, still unread in another')
    const [forwardTable] = await tx`
      select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'support_ticket_forwards'`
    assert.deepEqual([forwardTable?.rls, forwardTable?.policies], [true, 0], 'forwards are server-only')
    const forward = (to, note = '') => tx`
      insert into public.support_ticket_forwards (ticket_id, sent_to, note, sent_from, staff_id, staff_email, staff_role)
      values (${mailed}, ${to}, ${note}, 'hello@postingexpress.ai', ${sam}, 'staff-test-sam@example.invalid', 'support')`
    await forward('teammate@example.invalid')
    await forward('lawyer@example.invalid', 'x'.repeat(2000))
    await assert.rejects(tx.savepoint(() => forward('a')), /check constraint/, 'a forward goes to an address')
    await assert.rejects(tx.savepoint(() => forward('b@example.invalid', 'x'.repeat(2001))), /check constraint/, 'a note has a longest length')
    await assert.rejects(tx.savepoint(s => s`insert into public.support_ticket_forwards (ticket_id, sent_to, sent_from, staff_email) values (gen_random_uuid(), 'a@example.invalid', 'hello@postingexpress.ai', 'a@example.invalid')`), /foreign key/, 'a forward belongs to a real question')
    assert.equal((await tx`select 1 from public.support_ticket_forwards where ticket_id = ${mailed}`).length, 2)
    console.log('✓ unread questions, and forwarding a conversation')

    // ---------- Removing someone ----------
    await tx`select public.staff_open_session(${sam}, 'staff-test-s3')`
    await link('staff-test-l5', sam)
    await tx`update public.staff_accounts set added_by = ${sam} where id = ${pat}`
    await tx`delete from public.staff_accounts where id = ${sam}`
    assert.equal(await session('staff-test-s3'), null)
    assert.equal((await tx`select 1 from public.staff_password_links where staff_id = ${sam}`).length, 0, 'their sessions and links go with them')
    assert.equal((await tx`select added_by from public.staff_accounts where id = ${pat}`)[0].added_by, null, 'people they added stay')
    const kept = await tx`select staff_id, staff_email from public.customer_remarks where account_id = ${buyer}`
    assert.deepEqual(kept.map(r => [r.staff_id, r.staff_email]), [[null, 'staff-test-sam@example.invalid'], [null, 'staff-test-sam@example.invalid']], 'what they wrote about customers stays, with their name')
    const sent = await tx`select staff_id, staff_email from public.support_ticket_replies where ticket_id = ${asked}`
    assert.deepEqual(sent.map(r => [r.staff_id, r.staff_email]), [[null, 'staff-test-sam@example.invalid'], [null, 'staff-test-sam@example.invalid']], 'the replies they sent stay in the conversation, with their name')
    await tx`delete from auth.users where id = ${buyer}`
    assert.equal((await tx`select 1 from public.customer_remarks where account_id = ${buyer}`).length, 0, 'remarks go when the customer account is deleted')
    console.log('✓ removing a staff member')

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
