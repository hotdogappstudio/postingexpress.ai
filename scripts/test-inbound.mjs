// Checks how email that arrives at our addresses is read (which mailbox, who wrote, is it an answer, is it a machine)
// and how the webhook's signature is checked. No database and no network are used.
// Run: npm run test:inbound
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHmac } from 'node:crypto'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'inbound-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

const { verifySvix } = await load('./server/utils/svix.ts', 'svix')
const m = await load('./shared/utils/inboundMail.ts', 'inboundMail')

// ---------- The webhook's signature ----------
const secret = `whsec_${Buffer.from('a-test-signing-key-of-32-bytes!!').toString('base64')}`
const now = 1_800_000_000_000
const stamp = String(now / 1000)
const body = '{"type":"email.received","data":{"email_id":"4ef9a417-02e9-4d39-ad75-9611e0fcc33c"}}'
const sign = (id, ts, text, key = secret) => `v1,${createHmac('sha256', Buffer.from(key.replace('whsec_', ''), 'base64')).update(`${id}.${ts}.${text}`).digest('base64')}`
const good = { id: 'msg_1', timestamp: stamp, signature: sign('msg_1', stamp, body) }

assert.equal(verifySvix(secret, good, body, now), true)
assert.equal(verifySvix(secret, { ...good, signature: `v1,AAAA ${good.signature}` }, body, now), true, 'one of several signatures is enough')
assert.equal(verifySvix(secret, good, body.replace('4ef9', '0000'), now), false, 'a changed body is refused')
assert.equal(verifySvix(secret, good, `${body} `, now), false, 'even one extra space')
assert.equal(verifySvix(secret, { ...good, id: 'msg_2' }, body, now), false, 'a signature belongs to one message')
assert.equal(verifySvix(`whsec_${Buffer.from('another-signing-key-of-32-bytes!').toString('base64')}`, good, body, now), false, 'a signature made with another secret is refused')
assert.equal(verifySvix(secret, { ...good, signature: good.signature.replace('v1,', 'v2,') }, body, now), false)
assert.equal(verifySvix(secret, { ...good, signature: good.signature.slice(3) }, body, now), false)
for (const missing of ['id', 'timestamp', 'signature']) assert.equal(verifySvix(secret, { ...good, [missing]: undefined }, body, now), false, `no ${missing}, no entry`)
assert.equal(verifySvix('', good, body, now), false, 'no secret set up: nothing passes')
assert.equal(verifySvix('whsec_', good, body, now), false)
console.log('✓ only a webhook signed with our secret passes')

const old = String(now / 1000 - 301)
assert.equal(verifySvix(secret, { id: 'msg_1', timestamp: old, signature: sign('msg_1', old, body) }, body, now), false, 'a recorded request sent again later is refused')
const ahead = String(now / 1000 + 301)
assert.equal(verifySvix(secret, { id: 'msg_1', timestamp: ahead, signature: sign('msg_1', ahead, body) }, body, now), false)
const recent = String(now / 1000 - 240)
assert.equal(verifySvix(secret, { id: 'msg_1', timestamp: recent, signature: sign('msg_1', recent, body) }, body, now), true)
assert.equal(verifySvix(secret, { ...good, timestamp: 'yesterday' }, body, now), false)
console.log('✓ a signed request is only good for five minutes')

// ---------- Addresses and names ----------
assert.equal(m.bareAddress('Sam Lee <Sam.Lee@Example.com>'), 'sam.lee@example.com')
assert.equal(m.bareAddress('  BUYER@example.com '), 'buyer@example.com')
assert.equal(m.bareAddress('"Lee, Sam" <sam@example.com>'), 'sam@example.com')
assert.equal(m.bareAddress('nobody'), '')
assert.equal(m.bareAddress(null), '')
assert.equal(m.senderName('Sam Lee <sam@example.com>'), 'Sam Lee')
assert.equal(m.senderName('"Lee, Sam" <sam@example.com>'), 'Lee, Sam')
assert.equal(m.senderName('sam@example.com'), null)
assert.equal(m.senderName('<sam@example.com>'), null)
assert.equal(m.senderName('"sam@example.com" <sam@example.com>'), null, 'an address is not a name')
assert.equal(m.senderName(undefined), null)
console.log('✓ the sender\'s address and name')

// ---------- Which mailbox ----------
const box = (...to) => m.inboundMailbox(to).id
assert.equal(m.MAIL_DOMAIN, 'postingexpress.ai')
assert.equal(box('billing@postingexpress.ai'), 'billing')
assert.equal(box('Billing <BILLING@PostingExpress.ai>'), 'billing')
assert.equal(box('someone@example.com', 'partners@postingexpress.ai'), 'partners', 'our address among others')
assert.equal(box('careers+designer@postingexpress.ai'), 'careers')
assert.equal(box('hello@postingexpress.ai', 'billing@postingexpress.ai'), 'hello', 'the first of ours wins')
assert.equal(box('help@postingexpress.ai'), 'support', 'help@ is the sender of our support emails')
assert.equal(box('noreply@postingexpress.ai'), 'support', 'an address that is not a mailbox still lands somewhere')
assert.equal(box('suport@postingexpress.ai'), 'support')
assert.equal(box('billing@postingexpress.ai.example.com'), 'support', 'another domain that starts like ours is not ours')
assert.equal(box(), 'support')
assert.equal(box(null, ''), 'support')
console.log('✓ an email goes to the mailbox it was written to, and to Support when unsure')

// ---------- Machines ----------
const mail = (over = {}) => ({
  id: 'e1', from: 'sam@example.com', to: ['billing@postingexpress.ai'], subject: 'Invoice question', text: 'Can I get an invoice for March?',
  headers: { from: 'Sam Lee <sam@example.com>' }, message_id: '<abc@mail.example.com>',
  authentication: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, attachments: [], ...over
})
assert.equal(m.isAutomaticMail(mail()), false)
for (const headers of [
  { 'auto-submitted': 'auto-replied' }, { 'Auto-Submitted': 'auto-generated' }, { precedence: 'bulk' }, { precedence: 'auto_reply' }, { precedence: 'list' },
  { 'x-autoreply': 'yes' }, { 'list-unsubscribe': '<mailto:leave@example.com>' }, { 'list-id': '<news.example.com>' }, { 'return-path': '<>' }
]) assert.equal(m.isAutomaticMail(mail({ headers })), true, `${JSON.stringify(headers)} is a machine`)
for (const from of ['MAILER-DAEMON@mx.example.com', 'postmaster@example.com', 'no-reply@shop.example.com', 'noreply@example.com', 'donotreply@example.com', 'bounces+123@mail.example.com']) {
  assert.equal(m.isAutomaticMail(mail({ from })), true, `${from} is a machine`)
}
assert.equal(m.isAutomaticMail(mail({ headers: { 'auto-submitted': 'no', 'precedence': 'first-class' } })), false)
assert.equal(m.isAutomaticMail(mail({ from: 'norepeat@example.com' })), false)
assert.equal(m.isAutomaticMail(mail({ headers: null })), false)
console.log('✓ bounces, auto-replies and newsletters are recognised')

// ---------- Ticket numbers ----------
assert.equal(m.ticketNoIn('Re: Your question to PostingExpress.ai (ticket PX-1042)'), 1042)
assert.equal(m.ticketNoIn('AW: re: px-7 danke'), 7)
assert.equal(m.ticketNoIn('Invoice question'), null)
assert.equal(m.ticketNoIn('MPX-12 engine'), null)
assert.equal(m.ticketNoIn('PX-12a'), null)
assert.equal(m.ticketNoIn(null), null)
assert.equal(m.replySubject(null, 'PX-1042'), 'Re: Your question to PostingExpress.ai (ticket PX-1042)')
assert.equal(m.replySubject('Agency plan', 'PX-1042'), 'Re: Agency plan (ticket PX-1042)')
assert.equal(m.replySubject('RE: Re: AW: Agency plan', 'PX-1042'), 'Re: Agency plan (ticket PX-1042)')
assert.equal(m.replySubject('Re: Agency plan (ticket PX-1042)', 'PX-1042'), 'Re: Agency plan (ticket PX-1042)', 'the number is not added twice')
assert.equal(m.ticketNoIn(m.replySubject('x'.repeat(400), 'PX-1042')), 1042, 'a very long subject keeps its number')
assert.equal(m.ticketNoIn(m.replySubject('', 'PX-9')), 9)
assert.equal(m.forwardSubject(null, 'PX-1042'), 'Fwd: A question to PostingExpress.ai (ticket PX-1042)')
assert.equal(m.forwardSubject('Agency plan', 'PX-1042'), 'Fwd: Agency plan (ticket PX-1042)')
assert.equal(m.forwardSubject('Re: Fwd: Agency plan (ticket PX-1042)', 'PX-1042'), 'Fwd: Agency plan (ticket PX-1042)')
assert.equal(m.ticketNoIn(m.forwardSubject('x'.repeat(400), 'PX-1042')), 1042)
console.log('✓ the ticket number in a subject, and the subject of our reply and of a forward')

// ---------- The text ----------
assert.equal(m.mailText(mail({ text: '  Hello\r\n\r\n\r\n\r\nthere  \r\n' })), 'Hello\n\nthere')
assert.equal(m.mailText(mail({ text: '', html: '<html><head><style>p{color:red}</style></head><body><p>Hi &amp; hello,</p><div>Tom&#39;s caf&eacute;<br>is &lt;open&gt;&nbsp;now</div><script>alert(1)</script></body></html>' })), 'Hi & hello,\nTom\'s caf&eacute;\nis <open> now')
assert.equal(m.mailText(mail({ text: null, html: null })), '')

const gmail = 'Yes, that works. Thank you!\n\nOn Mon, 8 Dec 2026 at 22:58, PostingExpress.ai Support <support@postingexpress.ai>\nwrote:\n\n> Hi Sam,\n> Could you try again?\n'
assert.equal(m.stripQuoted(gmail), 'Yes, that works. Thank you!')
assert.equal(m.stripQuoted('Great.\n\nOn 8 Dec 2026, at 22:58, PostingExpress.ai Support <support@postingexpress.ai> wrote:\n\n> Hi'), 'Great.')
assert.equal(m.stripQuoted('Danke!\n\nAm 08.12.2026 um 22:58 schrieb PostingExpress.ai Support <support@postingexpress.ai>:\n> Hi'), 'Danke!')
assert.equal(m.stripQuoted('ありがとう\n\n2026年12月8日(火) 22:58 PostingExpress.ai Support <support@postingexpress.ai>:\n> Hi'), 'ありがとう')
assert.equal(m.stripQuoted('Still broken.\n\n-----Original Message-----\nFrom: PostingExpress.ai Support\nHi Sam'), 'Still broken.')
assert.equal(m.stripQuoted('Still broken.\n\n________________________________\nFrom: PostingExpress.ai Support <support@postingexpress.ai>\nSent: Monday\nHi Sam'), 'Still broken.')
assert.equal(m.stripQuoted('Still broken.\n\nFrom: PostingExpress.ai Support <support@postingexpress.ai>\nSent: Monday, December 8, 2026 10:58 PM\nTo: Sam\n\nHi Sam'), 'Still broken.')
assert.equal(m.stripQuoted('Thanks\n\n> Hi Sam,\n> Could you try again?\n>\n'), 'Thanks', 'quoted lines at the end go')
assert.equal(m.stripQuoted('> you said this\nand I say that'), '> you said this\nand I say that', 'an answer written under a quote stays whole')
assert.equal(m.stripQuoted('My email is sam@example.com and my site is example.com:\nplease check it.'), 'My email is sam@example.com and my site is example.com:\nplease check it.')
assert.equal(m.stripQuoted('On Monday I wrote: please call me.\nStill waiting.'), 'On Monday I wrote: please call me.\nStill waiting.', 'the word "wrote" in the text is not a quote')
const onlyQuote = 'On Mon, 8 Dec 2026 at 22:58, Support <support@postingexpress.ai> wrote:\n> Hi Sam'
assert.equal(m.stripQuoted(onlyQuote), onlyQuote, 'nothing above the quote: the whole email is kept')
console.log('✓ the text of an email, without the copy of our earlier email')

// ---------- What happens to an email ----------
const kept = m.readInbound(mail())
assert.deepEqual(
  [kept.keep, kept.mailbox.id, kept.fromEmail, kept.fromName, kept.subject, kept.message, kept.answer, kept.ticketNo, kept.unverified, kept.messageId],
  [true, 'billing', 'sam@example.com', 'Sam Lee', 'Invoice question', 'Can I get an invoice for March?', 'Can I get an invoice for March?', null, false, '<abc@mail.example.com>']
)
const answered = m.readInbound(mail({ subject: 'Re: Your question to PostingExpress.ai (ticket PX-1042)', text: gmail }))
assert.deepEqual([answered.ticketNo, answered.answer], [1042, 'Yes, that works. Thank you!'])
assert.ok(answered.message.includes('Could you try again?'), 'a new question keeps the whole email')
assert.equal(m.readInbound(mail({ to: ['someone@example.com'], cc: ['partners@postingexpress.ai'] })).mailbox.id, 'partners')
assert.equal(m.readInbound(mail({ to: ['me@gmail.example'], received_for: ['careers@postingexpress.ai'] })).mailbox.id, 'careers')
assert.equal(m.readInbound(mail({ from: '', headers: { From: 'Sam <SAM@example.com>' } })).fromEmail, 'sam@example.com')

const why = over => { const r = m.readInbound(mail(over)); return r.keep ? 'kept' : r.why }
assert.equal(why({ from: '', headers: {} }), 'no sender address')
assert.equal(why({ from: 'support@postingexpress.ai' }), 'sent by ourselves')
assert.equal(why({ from: 'Billing@PostingExpress.ai' }), 'sent by ourselves', 'our own notices are not questions')
assert.equal(why({ headers: { 'auto-submitted': 'auto-replied' } }), 'kept', 'machine mail is still kept')
assert.equal(why({ from: 'no-reply@mail.instagram.com', subject: '429980 is your Instagram code', text: 'Your code is 429980' }), 'kept')
assert.equal(why({ subject: '', text: '', html: '' }), 'empty')
assert.equal(why({ subject: 'Call me', text: '', html: '' }), 'kept')
assert.equal(m.readInbound(mail({ subject: 'Call me', text: '' })).message, '(The email had no text.)')
console.log('✓ what is kept and what is not')

const forged = auth => m.readInbound(mail({ authentication: auth })).unverified
assert.equal(forged({ spf: 'pass', dkim: 'pass', dmarc: 'pass' }), false)
assert.equal(forged({ spf: 'fail', dkim: 'pass', dmarc: 'pass' }), false, 'a forwarded email fails SPF but keeps its signature')
assert.equal(forged({ spf: 'pass', dkim: 'pass', dmarc: 'fail' }), true)
assert.equal(forged({ spf: 'fail', dkim: 'fail', dmarc: 'unknown' }), true)
assert.equal(forged({ spf: 'fail', dkim: 'gray', dmarc: 'gray' }), true)
assert.equal(forged({ spf: 'gray', dkim: 'gray', dmarc: 'gray' }), false, 'a domain with no rules is not called forged')
assert.equal(forged(null), false)
console.log('✓ a sender that fails the mail server\'s checks is marked')

const files = m.readInbound(mail({ attachments: [{ filename: 'invoice.pdf', content_disposition: 'attachment' }, { filename: 'logo.png', content_disposition: 'inline' }, { filename: '', content_disposition: 'attachment' }] }))
assert.equal(files.message, 'Can I get an invoice for March?\n\n[2 files were attached, not shown here: invoice.pdf, unnamed file]')
assert.equal(m.readInbound(mail({ text: '', attachments: [{ filename: 'cv.pdf', content_disposition: 'attachment' }] })).message, '[1 file was attached, not shown here: cv.pdf]')
const long = m.readInbound(mail({ text: 'word '.repeat(10_000), attachments: [{ filename: 'a.pdf' }] }))
assert.ok(long.message.length <= m.INBOUND_TEXT_MAX && long.answer.length <= m.INBOUND_TEXT_MAX, 'a very long email fits the database')
assert.match(long.message, /\[This email was longer\. The rest is not shown here\.\]\n\n\[1 file was attached, not shown here: a\.pdf\]$/)
assert.equal(m.readInbound(mail({ subject: `  Hello\n\tthere ${'x'.repeat(400)}` })).subject.length, 300)
assert.equal(m.readInbound(mail({ message_id: '  ' })).messageId, null)
console.log('✓ attached files and very long emails')

console.log('All inbound email checks passed.')
