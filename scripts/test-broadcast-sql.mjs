// Tries the database side of broadcast emails (who gets one, listing them once, taking them from the line, retries,
// unsubscribe and undo, bounces and spam complaints, the month's AI translation cost) against the real database,
// inside one transaction that is ALWAYS rolled back, so nothing is kept. No email is sent and no AI is called.
// Run `npm run db:migrate` first.
//   npm run test:broadcast-sql
//   npm run test:broadcast-sql -- --dry-run   tries the migration itself first, when it has not been applied yet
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
const TABLES = ['email_broadcasts', 'email_broadcast_recipients', 'email_optouts', 'email_broadcast_footer']
const FUNCTIONS = [
  'broadcast_audience', 'broadcast_audience_counts', 'set_broadcast_version', 'start_broadcast', 'claim_broadcast_recipients',
  'broadcast_mark_sent', 'broadcast_release', 'broadcast_retry', 'finish_broadcasts', 'broadcast_progress',
  'broadcast_unsubscribe', 'broadcast_resubscribe', 'broadcast_feedback', 'broadcast_translate_spent'
]
const MINE = 'broadcast-test-%@example.invalid'

try {
  await sql.begin(async (tx) => {
    // Never wait long behind the live website, and never make it wait long behind this test.
    await tx`set local lock_timeout = '8s'`
    let [{ applied }] = await tx`select to_regclass('public.email_broadcasts') is not null as applied`
    if (!applied && process.argv.includes('--dry-run')) {
      await tx.unsafe(await readFile(new URL('../supabase/migrations/20270127000100_broadcasts.sql', import.meta.url), 'utf8'))
      applied = true
      console.log('· the migration ran inside this test (it is rolled back at the end)')
    }
    assert.ok(applied, 'run "npm run db:migrate" first: email_broadcasts is not there yet')

    // ---------- Nobody but the server may use it ----------
    const fns = await tx`
      select p.oid::regprocedure::text as sig, p.proname, p.prosecdef, p.proconfig,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as authed,
        has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any(${FUNCTIONS})`
    assert.deepEqual(fns.map(f => f.proname).sort(), [...FUNCTIONS].sort())
    for (const f of fns) {
      assert.equal(f.anon, false, `${f.sig} must not be callable without a login`)
      assert.equal(f.authed, false, `${f.sig} must not be callable by a logged-in customer`)
      assert.equal(f.service, true, `${f.sig} must be callable by the server`)
      assert.ok(f.prosecdef && (f.proconfig ?? []).some(c => /^search_path=(""|)$/.test(c)), `${f.sig} runs with an empty search path`)
    }
    const tables = await tx`
      select c.relname, c.relrowsecurity, (select count(*)::int from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = any(${TABLES})`
    assert.equal(tables.length, TABLES.length)
    for (const t of tables) {
      assert.equal(t.relrowsecurity, true, `${t.relname} has Row Level Security on`)
      assert.equal(t.policies, 0, `${t.relname} has no policy: only the server reads it`)
    }
    console.log('✓ the tables and functions are server-only')

    // ---------- The people ----------
    const user = async (name, over = {}) => (await tx`
      insert into auth.users (id, email, email_confirmed_at, banned_until, raw_user_meta_data)
      values (gen_random_uuid(), ${over.email ?? `broadcast-test-${name}@example.invalid`}, ${over.confirmed === false ? null : tx`now()`}, ${over.banned ? tx`now() + interval '1 day'` : null}, ${tx.json(over.meta ?? {})})
      returning id`)[0].id
    const speaks = (id, lang) => tx`update public.profiles set ui_language = ${lang} where id = ${id}`
    const ann = await user('ann', { email: 'Broadcast-Test-Ann@Example.invalid' }) // reads Japanese
    const bob = await user('bob') // no language saved
    const cat = await user('cat') // the retired zh-hk
    const dan = await user('dan', { confirmed: false }) // never confirmed the email address
    const eve = await user('eve') // account suspended
    const fay = await user('fay') // seat switched off
    const gus = await user('gus', { banned: true }) // login blocked
    const hal = await user('hal') // unsubscribed earlier
    const ivy = await user('ivy') // reads Thai, which the broadcast has no version in
    const jon = await user('jon', { meta: { invited_to: ann } }) // a team member on Ann's account
    await speaks(ann, 'jp')
    await speaks(cat, 'zh-hk')
    await speaks(ivy, 'th')
    await tx`insert into public.account_suspensions (account_id, reason) values (${eve}, 'test')`
    await tx`update public.account_members set status = 'disabled' where user_id = ${fay}`
    await tx`insert into public.account_members (account_id, user_id, email, role, status) values (${ann}, ${jon}, 'broadcast-test-jon@example.invalid', 'viewer', 'active')`
    const mine = () => tx`select email, ui_language from public.broadcast_audience() where email like ${MINE} order by email`

    // ---------- Who gets a broadcast ----------
    // Hal is put on the list through the real table, as the unsubscribe link does.
    await tx`insert into public.email_optouts (user_id, email) values (${hal}, 'broadcast-test-hal@example.invalid')`
    assert.deepEqual((await mine()).map(r => [r.email, r.ui_language]), [
      ['broadcast-test-ann@example.invalid', 'jp'],
      ['broadcast-test-bob@example.invalid', 'en'],
      ['broadcast-test-cat@example.invalid', 'zh-tw'],
      ['broadcast-test-ivy@example.invalid', 'th'],
      ['broadcast-test-jon@example.invalid', 'en']
    ], 'confirmed logins with a seat that is on, team members included; the address in small letters')
    const [{ n: everyone }] = await tx`select count(*)::int as n from public.broadcast_audience()`
    const [{ n: unique }] = await tx`select count(distinct email)::int as n from public.broadcast_audience()`
    assert.equal(everyone, unique, 'nobody is in the audience twice')
    const counts = await tx`select lang, people from public.broadcast_audience_counts()`
    assert.equal(counts.reduce((n, c) => n + c.people, 0), everyone, 'the counts by language add up to everyone')
    assert.ok(counts.find(c => c.lang === 'th').people >= 1 && !counts.some(c => c.lang === 'zh-hk'))
    console.log(`✓ who gets a broadcast (${everyone} people right now, the test's five included)`)

    // ---------- A draft ----------
    const english = { subject: 'Happy New Year', body: 'Thank you.', footer: 'The team' }
    const draft = async () => (await tx`
      insert into public.email_broadcasts (created_by_email, texts) values ('broadcast-test-staff@example.invalid', ${tx.json({ en: english })}) returning id`)[0].id
    const b1 = await draft()
    const setVersion = async (id, lang, version) => (await tx`select public.set_broadcast_version(${id}, ${lang}, ${tx.json(version)}) as ok`)[0].ok
    assert.equal(await setVersion(b1, 'jp', { subject: '新年', body: '本文', footer: '', manual: false, from: 'k' }), true)
    assert.equal(await setVersion(b1, 'zh-tw', { subject: '新年快樂', body: '內文', footer: '', manual: false, from: 'k' }), true)
    const [{ texts }] = await tx`select texts from public.email_broadcasts where id = ${b1}`
    assert.deepEqual(texts.en, english, 'saving one language touches no other')
    assert.equal(texts.jp.subject, '新年')
    assert.equal(texts['zh-tw'].body, '內文')
    assert.equal(await setVersion(b1, 'JP; drop', { subject: 'x' }), false, 'only a language code is a place to save to')
    assert.equal(await setVersion(b1, 'kr', ['not', 'an', 'object']), false)
    assert.equal(await setVersion('00000000-0000-0000-0000-000000000000', 'jp', { subject: 'x' }), false, 'a broadcast that is gone')
    console.log('✓ a draft, and saving one language at a time')

    // ---------- Send: everyone is listed once ----------
    const start = async (id, langs = ['en', 'jp', 'zh-tw'], batch = 2) => (await tx`select public.start_broadcast(${id}, ${langs}::text[], 'broadcast-test-staff@example.invalid', ${batch}) as n`)[0].n
    assert.equal(await start(b1), everyone, 'it says how many people were listed')
    const [sending] = await tx`select status, sent_at, sent_by_email from public.email_broadcasts where id = ${b1}`
    assert.equal(sending.status, 'sending')
    assert.ok(sending.sent_at)
    assert.equal(sending.sent_by_email, 'broadcast-test-staff@example.invalid')
    const listed = await tx`select id, user_id, email, lang, batch, status, tries, token from public.email_broadcast_recipients where broadcast_id = ${b1} and email like ${MINE} order by email`
    assert.deepEqual(listed.map(r => [r.email.split('@')[0].replace('broadcast-test-', ''), r.lang, r.status, r.tries]), [
      ['ann', 'jp', 'waiting', 0], ['bob', 'en', 'waiting', 0], ['cat', 'zh-tw', 'waiting', 0], ['ivy', 'en', 'waiting', 0], ['jon', 'en', 'waiting', 0]
    ], 'each person gets their own language when the broadcast has it, English otherwise')
    for (const r of listed) assert.match(r.token, /^[a-f0-9]{64}$/, 'each email has its own secret for the unsubscribe link')
    assert.equal(new Set(listed.map(r => r.token)).size, listed.length)
    const [{ widest, groups }] = await tx`select max(c)::int as widest, count(*)::int as groups from (select count(*) as c from public.email_broadcast_recipients where broadcast_id = ${b1} group by batch) x`
    assert.equal(widest, Math.min(2, everyone), 'a group never holds more people than one call to the mail service takes')
    assert.equal(groups, Math.ceil(everyone / 2))
    assert.equal(await start(b1), -1, 'a second press of Send lists nobody again')
    assert.equal((await tx`select count(*)::int as n from public.email_broadcast_recipients where broadcast_id = ${b1}`)[0].n, everyone)
    assert.equal(await setVersion(b1, 'kr', { subject: '새해', body: '본문' }), false, 'what is going out cannot be rewritten')
    console.log('✓ Send lists everyone once, in groups, each in their language')

    // From here on only the test's own five people are on the list, in groups we know:
    // Ann and Bob, then Cat and Ivy, then Jon.
    await tx`delete from public.email_broadcast_recipients where broadcast_id = ${b1} and email not like ${MINE}`
    const rid = Object.fromEntries(listed.map(r => [r.email.split('@')[0].replace('broadcast-test-', ''), r.id]))
    await tx`update public.email_broadcast_recipients set batch = 0 where id in (${rid.ann}, ${rid.bob})`
    await tx`update public.email_broadcast_recipients set batch = 1 where id in (${rid.cat}, ${rid.ivy})`
    await tx`update public.email_broadcast_recipients set batch = 2 where id = ${rid.jon}`
    const claim = async (n = 1) => (await tx`select * from public.claim_broadcast_recipients(${n}) order by r_email`)
    const who = rows => rows.map(r => r.r_email.split('@')[0].replace('broadcast-test-', ''))
    const row = async id => (await tx`select status, tries, error, resend_id, claimed_at, sent_at from public.email_broadcast_recipients where id = ${id}`)[0]
    const progress = async id => {
      const [p] = await tx`select total, waiting, sent, failed from public.broadcast_progress(${[id]}::uuid[])`
      return p ? [p.total, p.waiting, p.sent, p.failed] : null
    }
    assert.deepEqual(await progress(b1), [5, 5, 0, 0])

    // ---------- Taking people from the line ----------
    const first = await claim(1)
    assert.deepEqual(who(first), ['ann', 'bob'], 'one whole group, the first one')
    assert.deepEqual(first.map(r => [r.r_broadcast, r.r_batch, r.r_solo, r.r_lang]), [[b1, 0, false, 'jp'], [b1, 0, false, 'en']])
    assert.equal(first[0].r_token, listed[0].token)
    assert.equal((await row(rid.ann)).status, 'sending')
    assert.ok((await row(rid.ann)).claimed_at)
    const second = await claim(1)
    assert.deepEqual(who(second), ['cat', 'ivy'], 'the next run gets the next group, never the same people')

    await tx`select public.broadcast_mark_sent(${[rid.ann, rid.bob]}::uuid[], ${['re_broadcast_test_1', '']}::text[])`
    assert.deepEqual([(await row(rid.ann)).status, (await row(rid.ann)).resend_id], ['sent', 're_broadcast_test_1'], "the mail service's id is kept, for a bounce later")
    assert.deepEqual([(await row(rid.bob)).status, (await row(rid.bob)).resend_id], ['sent', null])
    assert.ok((await row(rid.ann)).sent_at)

    // Put back untouched: it does not count as a try.
    await tx`select public.broadcast_release(${[rid.cat]}::uuid[])`
    assert.deepEqual([(await row(rid.cat)).status, (await row(rid.cat)).tries, (await row(rid.cat)).claimed_at], ['waiting', 0, null])
    // Went wrong: back in line, and failed for good after the last try.
    await tx`select public.broadcast_retry(${[rid.ivy]}::uuid[], 'no answer', 2)`
    assert.deepEqual([(await row(rid.ivy)).status, (await row(rid.ivy)).tries, (await row(rid.ivy)).error], ['waiting', 1, 'no answer'])
    assert.deepEqual(who(await claim(1)), ['cat', 'ivy'], 'the group is taken again')
    await tx`select public.broadcast_retry(${[rid.ivy]}::uuid[], 'no answer again', 2)`
    assert.deepEqual([(await row(rid.ivy)).status, (await row(rid.ivy)).tries], ['failed', 2])
    await tx`select public.broadcast_retry(${[rid.cat]}::uuid[], ${'x'.repeat(400)}, 1)`
    assert.deepEqual([(await row(rid.cat)).status, (await row(rid.cat)).error.length], ['failed', 300], 'an email that was refused fails at once, and a long reason is cut')
    // What is finished stays finished.
    await tx`select public.broadcast_mark_sent(${[rid.cat]}::uuid[], ${['re_x']}::text[])`
    await tx`select public.broadcast_release(${[rid.ann]}::uuid[])`
    await tx`select public.broadcast_retry(${[rid.ann]}::uuid[], 'late', 5)`
    assert.equal((await row(rid.cat)).status, 'failed')
    assert.deepEqual([(await row(rid.ann)).status, (await row(rid.ann)).tries], ['sent', 0])
    assert.deepEqual(await progress(b1), [5, 1, 2, 2])
    assert.ok(!(await tx`select public.finish_broadcasts() as id`).some(r => r.id === b1), 'not done while someone still waits')
    console.log('✓ taking groups from the line, retries, and giving up')

    // ---------- A run that stopped in the middle, and a broadcast that was stopped ----------
    assert.deepEqual(who(await claim(5)), ['jon'])
    assert.deepEqual(who(await claim(5)), [], 'what a run has taken is not taken by another')
    assert.deepEqual(await progress(b1), [5, 1, 2, 2], 'someone a run has taken still counts as waiting')
    await tx`update public.email_broadcast_recipients set claimed_at = now() - interval '11 minutes' where id = ${rid.jon}`
    assert.deepEqual(who(await claim(5)), ['jon'], 'a group a run took long ago and never finished is taken again')
    await tx`update public.email_broadcast_recipients set claimed_at = now() - interval '11 minutes' where id = ${rid.jon}`
    await tx`update public.email_broadcasts set status = 'canceled' where id = ${b1}`
    assert.deepEqual(who(await claim(5)), [], 'a broadcast that staff stopped gives nobody to a run')
    assert.ok(!(await tx`select public.finish_broadcasts() as id`).some(r => r.id === b1), 'and it does not become "sent"')
    await tx`update public.email_broadcasts set status = 'sending' where id = ${b1}`
    assert.deepEqual(who(await claim(5)), ['jon'])
    await tx`select public.broadcast_mark_sent(${[rid.jon]}::uuid[], ${['re_broadcast_test_3']}::text[])`
    assert.ok((await tx`select public.finish_broadcasts() as id`).some(r => r.id === b1), 'nobody waits any more: the broadcast is done')
    const [done] = await tx`select status, finished_at, note from public.email_broadcasts where id = ${b1}`
    assert.deepEqual([done.status, !!done.finished_at, done.note], ['sent', true, ''])
    assert.deepEqual(await progress(b1), [5, 0, 3, 2])
    console.log('✓ a run that stopped halfway, Stop, and finishing')

    // ---------- Unsubscribe, and Undo ----------
    const b2 = await draft()
    assert.equal(await start(b2, ['en'], 100), everyone, 'the next broadcast goes to the same people')
    const waitingIn2 = async () => (await tx`select email from public.email_broadcast_recipients where broadcast_id = ${b2} and email like ${MINE} order by email`).map(r => r.email.split('@')[0].replace('broadcast-test-', ''))
    assert.deepEqual(await waitingIn2(), ['ann', 'bob', 'cat', 'ivy', 'jon'])
    assert.ok((await tx`select lang from public.email_broadcast_recipients where broadcast_id = ${b2} and email like ${MINE}`).every(r => r.lang === 'en'), 'a broadcast written in English only goes out in English')
    const token = Object.fromEntries(listed.map(r => [r.email.split('@')[0].replace('broadcast-test-', ''), r.token]))
    const unsubscribe = async t => (await tx`select public.broadcast_unsubscribe(${t}) as ok`)[0].ok
    const resubscribe = async t => (await tx`select public.broadcast_resubscribe(${t}) as ok`)[0].ok
    const optout = async id => (await tx`select reason, broadcast_id, email from public.email_optouts where user_id = ${id}`)[0] ?? null
    const inAudience = async name => (await mine()).some(r => r.email === `broadcast-test-${name}@example.invalid`)

    assert.equal(await unsubscribe('f'.repeat(64)), false, 'a link that is not ours')
    assert.equal(await unsubscribe(''), false)
    assert.equal(await unsubscribe(token.ann), true)
    assert.deepEqual(await optout(ann), { reason: 'unsubscribed', broadcast_id: b1, email: 'broadcast-test-ann@example.invalid' })
    assert.deepEqual(await waitingIn2(), ['bob', 'cat', 'ivy', 'jon'], 'she is taken off the broadcast that has not reached her yet')
    assert.equal((await row(rid.ann)).status, 'sent', 'the record of what she was sent stays')
    assert.equal(await inAudience('ann'), false)
    assert.equal(await unsubscribe(token.ann), true, 'pressing the link twice is fine')
    assert.equal(await resubscribe('f'.repeat(64)), false)
    assert.equal(await resubscribe(token.ann), true)
    assert.equal(await optout(ann), null)
    assert.equal(await inAudience('ann'), true, 'Undo: she gets the next broadcast again')
    console.log('✓ unsubscribe and Undo')

    // ---------- Bounces and spam complaints ----------
    const feedback = async (id, kind, detail = '', forGood = false) => (await tx`select public.broadcast_feedback(${id}, ${kind}, ${detail}, ${forGood}) as ok`)[0].ok
    assert.equal(await feedback('re_not_ours', 'bounce'), false, 'an email that is not of a broadcast is not ours to handle')
    assert.equal(await feedback('re_broadcast_test_1', 'opened'), false)
    // A full mailbox: it failed this time, and she still gets the next one.
    assert.equal(await feedback('re_broadcast_test_1', 'bounce', 'Mailbox full'), true)
    assert.deepEqual([(await row(rid.ann)).status, (await row(rid.ann)).error], ['failed', 'Bounced: Mailbox full'])
    assert.equal(await optout(ann), null)
    assert.deepEqual(await progress(b1), [5, 0, 2, 3])
    // The address does not exist: no later broadcast, and Undo does not bring her back.
    assert.equal(await feedback('re_broadcast_test_1', 'bounce', '', true), true)
    assert.equal((await row(rid.ann)).error, 'Bounced: the address did not accept it')
    assert.equal((await optout(ann)).reason, 'bounce')
    assert.equal(await resubscribe(token.ann), true)
    assert.equal((await optout(ann)).reason, 'bounce', 'only what the person did themselves can be undone')
    // Marked as spam: the email itself arrived, and he gets no later one.
    assert.equal(await feedback('re_broadcast_test_3', 'complaint'), true)
    assert.equal((await row(rid.jon)).status, 'sent')
    assert.equal((await optout(jon)).reason, 'complaint')
    assert.deepEqual(await waitingIn2(), ['bob', 'cat', 'ivy'], 'he is taken off the broadcast that has not reached him yet')
    // Unsubscribed first, then marked an earlier email as spam: the stronger reason is kept.
    assert.equal(await unsubscribe(token.bob), true)
    await tx`update public.email_broadcast_recipients set resend_id = 're_broadcast_test_2' where id = ${rid.bob}`
    assert.equal(await feedback('re_broadcast_test_2', 'complaint'), true)
    assert.equal((await optout(bob)).reason, 'complaint')
    assert.equal(await resubscribe(token.bob), true)
    assert.equal(await inAudience('bob'), false)
    console.log('✓ bounces and spam complaints')

    // ---------- A login that is deleted ----------
    await tx`delete from auth.users where id = ${jon}`
    const [gone] = await tx`select user_id, email, status from public.email_broadcast_recipients where id = ${rid.jon}`
    assert.deepEqual([gone.user_id, gone.email, gone.status], [null, 'broadcast-test-jon@example.invalid', 'sent'], 'the record of what was sent stays, without the login')
    assert.equal(await optout(jon), null)
    assert.equal(await unsubscribe(token.jon), true, 'the link still works: there is simply nobody left to unsubscribe')
    assert.equal(await optout(jon), null)
    await tx`delete from public.email_broadcasts where id = ${b2}`
    assert.equal((await tx`select count(*)::int as n from public.email_broadcast_recipients where broadcast_id = ${b2}`)[0].n, 0, 'a broadcast takes its list with it')
    console.log('✓ a deleted login, and a deleted broadcast')

    // ---------- What "Translate with AI" has cost this month ----------
    const spent = async () => Number((await tx`select public.broadcast_translate_spent() as usd`)[0].usd)
    const before = await spent()
    const call = (feature, cost, at = tx`now()`) => tx`insert into public.ai_usage (created_at, feature, section, provider, cost_usd) values (${at}, ${feature}, 'internal', 'broadcast-test', ${cost})`
    await call('broadcast_translate', 0.25)
    await call('broadcast_translate', 0.5)
    await call('broadcast_translate', 5, tx`now() - interval '40 days'`)
    await call('inbox_translate', 9)
    assert.ok(Math.abs(await spent() - before - 0.75) < 1e-9, 'this month only, this feature only')
    console.log('✓ the month\'s cost of AI translation')

    // ---------- Nobody to send to ----------
    await tx`insert into public.email_optouts (user_id, email) select a.user_id, a.email from public.broadcast_audience() a`
    assert.equal((await tx`select count(*)::int as n from public.broadcast_audience()`)[0].n, 0)
    const b3 = await draft()
    assert.equal(await start(b3), 0)
    const [still] = await tx`select status, sent_at, sent_by_email from public.email_broadcasts where id = ${b3}`
    assert.deepEqual([still.status, still.sent_at, still.sent_by_email], ['draft', null, null], 'with nobody to send to, the draft stays a draft')
    console.log('✓ nobody to send to')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error(err)
    process.exitCode = 1
  } else {
    console.log('\nAll broadcast checks passed (nothing was kept, and no email was sent).')
  }
} finally {
  await sql.end()
}
