// Checks broadcast emails (admin Inbox → Broadcasts): the limits, the language versions and when one is out of
// date, what keeps a broadcast from being sent, how the text becomes an email, who gets which version, and that the
// server checks the permission, names every call to the mail service and records the AI's cost.
// No database, no email and no AI are used. Run: npm run test:broadcast
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const dir = mkdtempSync(join(tmpdir(), 'broadcast-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const read = path => readFileSync(path, 'utf8')
const filesIn = folder => readdirSync(folder).flatMap((name) => {
  const path = `${folder}/${name}`
  return statSync(path).isDirectory() ? filesIn(path) : [path]
})

const b = await load('./shared/utils/broadcast.ts', 'broadcast')
const { STAFF_ROLE_IDS, STAFF_PERMISSIONS, staffCan } = await load('./shared/utils/staff.ts', 'staff')
const { USAGE_FEATURES, usageFeatureLabel, usageStepLabel } = await load('./shared/utils/costs.ts', 'costs')
const { fillPhrase } = await load('./shared/utils/phrases.ts', 'phrases')
const siteMedia = await load('./shared/utils/siteMedia.ts', 'siteMedia')
// Kept inside the project so Node can find sharp, the picture engine.
const coverOut = join(process.cwd(), 'node_modules', '.cache', 'broadcast-cover.mjs')
await build({ entryPoints: ['server/services/admin/broadcastCover.ts'], bundle: true, format: 'esm', platform: 'node', outfile: coverOut, external: ['sharp'], logLevel: 'error' })
const { broadcastCoverJpeg, broadcastPictureCopy } = await import(pathToFileURL(coverOut).href)
// What the text box of a broadcast can hold. Inside the project too, so Node can find the editor it is built on.
const boxOut = join(process.cwd(), 'node_modules', '.cache', 'broadcast-editor.mjs')
await build({ entryPoints: ['app/utils/broadcastEditor.ts'], bundle: true, format: 'esm', platform: 'node', outfile: boxOut, alias: { '#shared': './shared' }, external: ['@tiptap/*', 'vue'], logLevel: 'error' })
const { broadcastEditorExtensions } = await import(pathToFileURL(boxOut).href)
const { Editor, getSchema } = await import('@tiptap/vue-3')

const SITE = 'https://www.postingexpress.ai'
const text = (subject = '', body = '', footer = '') => ({ subject, body, footer })

// ---------- Limits ----------
assert.deepEqual(b.BROADCAST_LIMITS, { subject: 150, body: 10000, footer: 2000 }, 'room for the signs and for the addresses of pictures')
assert.deepEqual(b.BROADCAST_TRANSLATE, { monthlyCapUsd: 10, requestSeconds: 50 })
assert.deepEqual(b.BROADCAST_SEND, { batchSize: 100, batchesPerRun: 8, pauseMs: 600, runSeconds: 45, maxTries: 5 })
assert.equal(b.BROADCAST_SEND.batchSize, 100, 'the mail service takes a hundred emails in one call')
assert.ok(b.BROADCAST_SEND.batchSize * b.BROADCAST_SEND.batchesPerRun <= 1000, 'one database answer holds 1,000 rows at most')
assert.ok(b.BROADCAST_SEND.pauseMs >= 500, 'the mail service allows two calls a second')
assert.ok(b.BROADCAST_SEND.runSeconds < 60, 'a run ends before the next one starts')
assert.deepEqual([...b.BROADCAST_STATUSES], ['draft', 'sending', 'sent', 'canceled'])
console.log('✓ the limits')

// ---------- Languages ----------
const codes = b.broadcastLanguages().map(l => l.code)
assert.deepEqual(codes, ['en', 'zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl'], 'English first, then every language visitors can pick')
for (const code of codes) assert.ok(b.isBroadcastLanguage(code))
for (const no of ['zh-hk', 'de', 'EN', '', null, undefined, 5]) assert.equal(b.isBroadcastLanguage(no), false, `${no} is not a language of a broadcast`)
console.log('✓ the languages')

// ---------- The words as they are kept ----------
assert.deepEqual(b.tidyBroadcastText({ subject: '  Happy \n New  Year ', body: 'One.\r\n\r\n\r\n\r\nTwo.  \n', footer: ' The team ' }), text('Happy New Year', 'One.\n\nTwo.', 'The team'))
assert.deepEqual(b.tidyBroadcastText(null), text())
assert.deepEqual(b.tidyBroadcastText({ subject: 5, body: ['x'] }), text(), 'only text is text')
assert.equal(b.isEmptyBroadcastText(text()), true)
assert.equal(b.isEmptyBroadcastText(null), true)
assert.equal(b.isEmptyBroadcastText(text('', '', 'x')), false)

const english = text('Happy New Year', 'Thank you for a **great** year.\n\nSee [what is new](/pricing).', 'The PostingExpress.ai team')
const key = b.broadcastSourceKey(english)
assert.equal(key, b.broadcastSourceKey({ ...english }), 'the same English has the same fingerprint')
assert.notEqual(key, b.broadcastSourceKey({ ...english, body: `${english.body} ` }), 'any change gives another one')
assert.notEqual(b.broadcastSourceKey(text('ab', 'c')), b.broadcastSourceKey(text('a', 'bc')), 'the parts are kept apart')

const read1 = b.readBroadcastTexts({
  en: english, jp: { subject: '新年', body: '本文', footer: '', manual: true, from: key },
  'zh-hk': text('舊', '舊'), de: text('Nein', 'Nein'), kr: text(), th: 'not an object', __proto__: text('x', 'y')
})
assert.deepEqual(Object.keys(read1).sort(), ['en', 'jp', 'zh-tw'], 'only languages we have, and only ones with words; the retired zh-hk counts as zh-tw')
assert.deepEqual(read1.jp, { subject: '新年', body: '本文', footer: '', manual: true, from: key })
assert.deepEqual(read1['zh-tw'], { subject: '舊', body: '舊', footer: '', manual: false, from: '' })
for (const odd of [null, undefined, 'text', 5, [], [english]]) assert.deepEqual(b.readBroadcastTexts(odd), { en: text() }, 'anything unexpected is an empty broadcast')
assert.deepEqual(b.broadcastEnglish(read1), english)
assert.deepEqual(b.broadcastEnglish({}), text())
console.log('✓ the words as they are kept')

// ---------- Where a language stands ----------
const state = b.broadcastVersionState
assert.equal(state({ en: text() }, 'en'), 'empty')
assert.equal(state({ en: english }, 'en'), 'manual')
assert.equal(state({ en: english }, 'jp'), 'empty')
assert.equal(state({ en: english, jp: { ...text('新年', '本文'), manual: false, from: key } }, 'jp'), 'auto')
assert.equal(state({ en: english, jp: { ...text('新年', '本文'), manual: true, from: key } }, 'jp'), 'manual')
assert.equal(state({ en: english, jp: { ...text('新年', '本文'), manual: true, from: 'older' } }, 'jp'), 'stale')
assert.equal(state({ en: english, jp: text('新年', '本文') }, 'jp'), 'stale', 'a version that does not say what it was made from is not trusted')
assert.deepEqual(Object.keys(b.BROADCAST_VERSION_LABELS).sort(), ['auto', 'empty', 'manual', 'stale'])

// Typed by a person: written by hand, for the English as it is now.
let saved = b.mergeBroadcastTexts({ en: text() }, { en: english, jp: text(' 新年 ', '本文') })
assert.deepEqual(saved, { en: english, jp: { subject: '新年', body: '本文', footer: '', manual: true, from: key } })
// The AI's translation of another language.
saved = b.withBroadcastTranslation(saved, 'kr', text('새해', '본문', '팀'))
assert.deepEqual(saved.kr, { subject: '새해', body: '본문', footer: '팀', manual: false, from: key })
assert.equal(state(saved, 'kr'), 'auto')
// Saving the form again with nothing changed keeps who wrote what.
assert.deepEqual(b.mergeBroadcastTexts(saved, { en: english, jp: text('新年', '本文'), kr: text('새해', '본문', '팀') }), saved)
assert.deepEqual(b.mergeBroadcastTexts(saved, {}), saved, 'a language that is not sent stays as it was')
// A person corrects the AI's version: from then on it is theirs.
const corrected = b.mergeBroadcastTexts(saved, { kr: text('새해 복 많이', '본문', '팀') })
assert.equal(state(corrected, 'kr'), 'manual')
assert.equal(corrected.jp.from, key, 'the other language is untouched')
// The English changes: every other language is out of date, whoever wrote it.
const english2 = { ...english, subject: 'Happy Lunar New Year' }
const changed = b.mergeBroadcastTexts(saved, { en: english2 })
assert.equal(state(changed, 'jp'), 'stale')
assert.equal(state(changed, 'kr'), 'stale')
assert.equal(changed.jp.manual, true, 'it still knows a person wrote it')
assert.equal(changed.kr.manual, false)
// Read and found still right: up to date again, and still the AI's or the person's.
const confirmed = b.mergeBroadcastTexts(changed, {}, ['jp', 'kr'])
assert.equal(state(confirmed, 'jp'), 'manual')
assert.equal(state(confirmed, 'kr'), 'auto')
// Typed again after the English changed: up to date without saying so.
assert.equal(state(b.mergeBroadcastTexts(changed, { jp: text('旧正月', '本文') }), 'jp'), 'manual')
// All three parts emptied: the language is taken out, and its readers get the English.
assert.equal('jp' in b.mergeBroadcastTexts(saved, { jp: text(' ', '', '') }), false)
assert.equal('de' in b.mergeBroadcastTexts(saved, { de: text('Nein', 'Nein') }), false, 'a language we do not have is never saved')
assert.deepEqual(b.mergeBroadcastTexts(saved, { en: text() }).en, text(), 'the English is always there, even empty')
console.log('✓ who wrote each language, and when it is out of date')

// ---------- What one press of "Translate with AI" fills in ----------
assert.deepEqual(b.broadcastLanguagesToTranslate({ en: english }), codes.filter(c => c !== 'en'), 'a new broadcast: every other language')
assert.deepEqual(b.broadcastLanguagesToTranslate(saved), codes.filter(c => !['en', 'jp', 'kr'].includes(c)), 'languages that are written are left alone')
assert.ok(b.broadcastLanguagesToTranslate(changed).includes('kr'), "the AI's own version is redone when the English changed")
assert.ok(!b.broadcastLanguagesToTranslate(changed).includes('jp'), 'a version a person wrote is never replaced by itself')
assert.ok(!b.broadcastLanguagesToTranslate(saved).includes('en'))

const items = b.broadcastTranslateItems(english)
assert.deepEqual(items.map(i => i.part), ['subject', 'body', 'footer'])
assert.deepEqual(items.map(i => i.english), [english.subject, english.body, english.footer])
assert.deepEqual(items.map(i => i.style), ['marketing', 'marketing', 'product'])
for (const i of items) assert.ok(i.where.length > 20, 'the AI is told where the words are shown')
assert.deepEqual(b.broadcastTranslateItems(text('Hi', 'Text')).map(i => i.part), ['subject', 'body'], 'an empty footer is not sent to the AI')

assert.equal(b.broadcastTranslateBlock(false), '')
const block = b.broadcastTranslateBlock(true, new Date('2026-12-22T10:00:00Z'))
assert.match(block, /\$10 limit/)
assert.match(block, /1 January/, 'it says when the limit starts again')
assert.match(block, /type each language yourself/)
console.log('✓ what the AI translates, and when it may not')

// ---------- What cannot be saved, and what cannot be sent ----------
assert.equal(b.broadcastTextProblem(english, 'en'), null)
assert.match(b.broadcastTextProblem(text('x'.repeat(151), 'Text'), 'en'), /^English: the subject is too long \(151 characters\)\. Keep it to 150\.$/)
assert.match(b.broadcastTextProblem(text('Hi', 'x'.repeat(b.BROADCAST_LIMITS.body + 1)), 'jp'), /^Japanese: the text is too long/)
assert.match(b.broadcastTextProblem(text('Hi', 'Text', 'x'.repeat(b.BROADCAST_LIMITS.footer + 1)), 'en'), /the footer is too long/)
assert.match(b.broadcastTextProblem(text('Hi', 'A\u0007B'), 'en'), /hidden character/)
for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'www.example.com', '#top', 'ftp://example.com']) {
  assert.match(b.broadcastTextProblem(text('Hi', `See [this](${bad}).`), 'en') ?? '', /cannot be used in an email/, `${bad} is not a link for an email`)
  assert.equal(b.isBroadcastLink(bad), false)
}
for (const good of ['https://example.com/a?b=1', 'http://example.com', '/pricing', 'mailto:hello@postingexpress.ai', 'tel:+85212345678']) {
  assert.equal(b.broadcastTextProblem(text('Hi', `See [this](${good}).`, `[us](${good})`), 'en'), null, `${good} can be linked to`)
  assert.equal(b.isBroadcastLink(good), true)
}
assert.equal(b.broadcastTextProblem(text('[not a link](javascript:x)', 'Text'), 'en'), null, 'a subject has no links: it is shown as typed')

assert.equal(b.broadcastTextsProblem(saved), null)
assert.match(b.broadcastTextsProblem({ ...saved, jp: { ...saved.jp, subject: 'あ'.repeat(151) } }), /^Japanese: the subject is too long/)
assert.equal(b.broadcastTextsProblem({ en: text() }), null, 'a draft may be empty')

const cannot = b.broadcastSendProblem
assert.equal(cannot(saved), null)
assert.equal(cannot({ en: english }), null, 'English alone can be sent')
assert.match(cannot({ en: text() }), /English subject/)
assert.match(cannot({ en: text('Hi') }), /English text/)
assert.equal(cannot({ en: text('Hi', 'Text') }), null, 'the footer can be left empty')
assert.match(cannot(changed), /was made from an earlier English text/, 'a version that is out of date keeps the broadcast from going out')
assert.equal(cannot(confirmed), null)
assert.match(cannot({ en: english, jp: { ...text('', '本文'), manual: true, from: key } }), /^Japanese has no subject/)
assert.match(cannot({ en: english, jp: { ...text('新年', ''), manual: true, from: key } }), /^Japanese has no text/)
assert.match(cannot({ en: { ...english, body: 'See [this](javascript:x)' } }), /cannot be used in an email/)
console.log('✓ what cannot be saved, and what cannot be sent')

// ---------- Who gets which version ----------
assert.deepEqual(b.broadcastVersions(saved), ['en', 'jp', 'kr'])
assert.deepEqual(b.broadcastVersions({ en: text() }), ['en'])
const pick = b.broadcastLanguageFor
assert.equal(pick('jp', ['en', 'jp']), 'jp')
assert.equal(pick('JP', ['en', 'jp']), 'jp')
assert.equal(pick('th', ['en', 'jp']), 'en', 'no version in their language: the English')
assert.equal(pick('zh-hk', ['en', 'zh-tw']), 'zh-tw', 'the retired zh-hk reads the Traditional Chinese')
for (const odd of [null, undefined, '', 'de', 5, {}]) assert.equal(pick(odd, ['en', 'jp']), 'en')

const split = b.broadcastAudienceSplit(
  [{ lang: 'en', people: 100 }, { lang: 'jp', people: 20 }, { lang: 'th', people: 5 }, { lang: 'kr', people: 3 }, { lang: 'de', people: 2 }, { lang: 'vi', people: 0 }],
  ['en', 'jp', 'kr']
)
assert.equal(split.total, 130)
assert.deepEqual(split.versions, [{ lang: 'en', people: 107 }, { lang: 'jp', people: 20 }, { lang: 'kr', people: 3 }], 'one row per version, English first')
assert.deepEqual(split.fallback, [{ lang: 'th', people: 5 }], 'Thai readers get the English, and staff are told; an unknown language reads English anyway')
assert.equal(split.versions.reduce((n, v) => n + v.people, 0), split.total, 'everyone is in exactly one row')
assert.deepEqual(b.broadcastAudienceSplit([], ['en']), { total: 0, versions: [{ lang: 'en', people: 0 }], fallback: [] })
console.log('✓ who gets which version')

// ---------- The cover ----------
assert.equal(b.broadcastCoverProblem({ kind: 'image', contentType: 'image/jpeg' }), null)
assert.equal(b.broadcastCoverProblem({ kind: 'image', contentType: 'image/png' }), null)
assert.equal(b.broadcastCoverProblem({ kind: 'image', contentType: 'image/gif' }), null)
// Website → Files keeps a photo as WebP unless "Keep the files as they are" is ticked. A cover picker that left
// WebP out showed an empty library to someone who had just uploaded their cover.
for (const type of ['image/webp', 'image/avif']) assert.equal(b.broadcastCoverProblem({ kind: 'image', contentType: type }), null, `${type} is how the library keeps photos, so it can be picked`)
assert.ok(siteMedia.SITE_MEDIA_SHRINKABLE.every(type => b.BROADCAST_COVER_TYPES.includes(type)), 'every kind of photo the library makes lighter can be a cover')
assert.ok(b.BROADCAST_COVER_TYPES.includes('image/webp'), 'and what it makes them into as well')
assert.ok(b.BROADCAST_COVER_TYPES.every(type => siteMedia.SITE_MEDIA_TYPES.some(t => t.type === type && t.kind === 'image')), 'nothing the library does not take')
assert.match(b.broadcastCoverProblem({ kind: 'image', contentType: 'image/svg+xml' }), /SVG does not show in mail apps/)
assert.match(b.broadcastCoverProblem({ kind: 'video', contentType: 'video/mp4' }), /has to be a picture/)
assert.equal(b.BROADCAST_COVER_COPY_WIDTH, 1200, 'twice the width it is shown at, so it is sharp on a phone')
assert.equal(b.broadcastCoverKept('image/gif'), true, 'a GIF may move, so it goes out as it is')
for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/avif']) assert.equal(b.broadcastCoverKept(type), false, `${type} becomes a JPG`)
assert.equal(b.broadcastCoverCopy([480, 800, 1200, 1600]), 1200, 'the smallest copy that is still as wide as the email\'s own')
assert.equal(b.broadcastCoverCopy([1600, 2400]), 1600)
assert.equal(b.broadcastCoverCopy(siteMedia.SITE_MEDIA_WIDTHS), 1280, 'of a photo from the library: its 1,280 pixel copy')
assert.equal(b.broadcastCoverCopy([480, 800]), 0, 'no copy is wide enough: the picture itself')
assert.equal(b.broadcastCoverCopy([]), 0)

// The email's own copy: a JPG every mail app shows, whatever the library holds. Made with the same picture engine
// as on the server (the WebAssembly build), so what passes here is what works there.
const wide = { create: { width: 1600, height: 900, channels: 3, background: '#c0392b' } }
const isJpeg = data => data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
for (const kind of ['webp', 'avif', 'png', 'jpeg']) {
  const made = await broadcastCoverJpeg(await sharp(wide).toFormat(kind).toBuffer())
  assert.ok(isJpeg(made.data), `a ${kind} photo becomes a JPG`)
  assert.deepEqual([made.width, made.height], [1200, 675], `a ${kind} photo is made 1,200 pixels wide, in the same shape`)
  // The upload hands the bytes to fetch. Bytes that still lie in the picture engine's shared memory are sent as
  // if they were text, and what is saved is a broken file: the first cover that was picked showed as an empty box.
  assert.ok(!(made.data.buffer instanceof SharedArrayBuffer), `the JPG made from a ${kind} photo is in memory of its own`)
  const uploaded = Buffer.from(await new Request('http://localhost/upload', { method: 'POST', body: made.data }).arrayBuffer())
  assert.ok(uploaded.equals(made.data) && isJpeg(uploaded), `and is uploaded byte for byte (${kind})`)
}
const small = await broadcastCoverJpeg(await sharp({ create: { width: 500, height: 300, channels: 3, background: '#2980b9' } }).webp().toBuffer())
assert.deepEqual([small.width, small.height], [500, 300], 'a small picture is not blown up')
const glass = await broadcastCoverJpeg(await sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer())
const corner = await sharp(glass.data).raw().toBuffer()
assert.ok(corner[0] > 245 && corner[1] > 245 && corner[2] > 245, 'a see-through background becomes white, not black')
await assert.rejects(broadcastCoverJpeg(Buffer.from('not a picture')), 'a file that is no picture is refused, not sent')
const coverCode = read('server/services/admin/broadcastCover.ts')
assert.match(coverCode, /await import\('sharp'\)/, 'the picture engine is loaded only when a cover is made')
assert.ok(!/^import .*from 'sharp'/m.test(coverCode), 'so a server where it cannot start still does everything else')
console.log('✓ the cover picture: any photo from the library, sent as a JPG')

// ---------- From text to email ----------
assert.equal(b.broadcastHref('/pricing', SITE), `${SITE}/pricing`)
assert.equal(b.broadcastHref('/pricing', `${SITE}/`), `${SITE}/pricing`)
assert.equal(b.broadcastHref('https://example.com/x', SITE), 'https://example.com/x')
assert.equal(b.broadcastHref('javascript:alert(1)', SITE), null)
assert.equal(b.broadcastHref('#top', SITE), null)

const html = b.broadcastBodyHtml('Hello **there**.\nSecond line.\n\nSee [our plans](/pricing) & <b>more</b> "now".\n\n[bad](javascript:x) <script>alert(1)</script>', SITE, 'margin:0', 'color:red')
assert.equal(html.split('\n').length, 3, 'a blank line starts a new paragraph')
assert.match(html, /^<p style="margin:0">Hello <strong>there<\/strong>\.<br>Second line\.<\/p>/)
assert.match(html, /<a href="https:\/\/www\.postingexpress\.ai\/pricing" style="color:red">our plans<\/a> &amp; &lt;b&gt;more&lt;\/b&gt; &quot;now&quot;\./)
assert.ok(!html.includes('<script'), 'nothing staff type is ever HTML')
assert.ok(!html.includes('javascript:x"'), 'a link that cannot be used is never an address')
assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
assert.equal(b.broadcastBodyHtml('', SITE, '', ''), '')

const plain = b.broadcastBodyPlain('Hello **there**.\nSecond line.\n\nSee [our plans](/pricing) or [https://example.com](https://example.com).', SITE)
assert.equal(plain, 'Hello there.\nSecond line.\n\nSee our plans (https://www.postingexpress.ai/pricing) or https://example.com.')

const unsubscribeUrl = `${SITE}/api/email/unsubscribe?token=${'a'.repeat(64)}`
const preferencesUrl = `${SITE}/email-preferences?token=${'a'.repeat(64)}`
const mail = b.renderBroadcastEmail({
  lang: 'jp', subject: 'A <b>subject</b>', body: 'Hello **there**.\n\nSee [our plans](/pricing).', footer: 'The team\n[Website](/)',
  cover: { url: 'https://files.example/site-media/email/x.jpg?a=1&b=2', alt: 'Lanterns "at" night' }, site: `${SITE}/`, unsubscribeUrl, preferencesUrl
})
assert.match(mail.html, /^<!doctype html>\n<html lang="ja">/, 'the email says which language it is in')
assert.match(mail.html, /<title>A &lt;b&gt;subject&lt;\/b&gt;<\/title>/)
assert.match(mail.html, /<img src="https:\/\/files\.example\/site-media\/email\/x\.jpg\?a=1&amp;b=2" width="600" alt="Lanterns &quot;at&quot; night"/)
assert.match(mail.html, /max-width:600px/)
assert.match(mail.html, /Hello <strong>there<\/strong>\./)
assert.match(mail.html, /<a href="https:\/\/www\.postingexpress\.ai\/pricing"/)
assert.match(mail.html, /The team<br><a href="https:\/\/www\.postingexpress\.ai\/"/)
assert.ok(mail.html.includes(`<a href="${unsubscribeUrl}"`), 'every email has its unsubscribe link')
assert.ok(mail.html.includes(fillPhrase(b.BROADCAST_WHY)) && mail.html.includes(fillPhrase(b.BROADCAST_UNSUBSCRIBE)))
assert.ok(mail.html.indexOf('display:none') < mail.html.indexOf('<img'), 'the line a mail app shows next to the subject comes first')
assert.ok(!/<script|<style|<link|onerror|onclick/i.test(mail.html), 'no scripts and no style sheets: mail apps drop them')
assert.equal(mail.text, [
  'Hello there.\n\nSee our plans (https://www.postingexpress.ai/pricing).',
  '--',
  'The team\nWebsite (https://www.postingexpress.ai/)',
  `${fillPhrase(b.BROADCAST_WHY)}\n${fillPhrase(b.BROADCAST_UNSUBSCRIBE)}: ${unsubscribeUrl}`
].join('\n\n'))

const bare = b.renderBroadcastEmail({ lang: 'en', subject: 'Hi', body: 'Hello.', footer: '', cover: null, site: SITE, unsubscribeUrl, preferencesUrl, say: s => `«${s}»` })
// Every broadcast has our logo in its top left corner (the owner, 30 December 2026), with or without a cover.
const LOGO = `<a href="${SITE}" style="text-decoration:none"><img src="${SITE}/email-logo.png" width="140" height="20" alt="PostingExpress.ai" style="display:block;width:140px;height:20px;border:0"></a>`
assert.ok(bare.html.includes(`<tr><td align="left" style="padding:24px 32px 0px">${LOGO}</td></tr>`), 'the logo is the first thing in the email')
assert.ok(mail.html.includes(`<tr><td align="left" style="padding:24px 32px 20px">${LOGO}</td></tr>\n<tr><td style="padding:0;font-size:0;line-height:0"><img src="https://files.example/`), 'the logo sits above the cover')
assert.equal(bare.html.split('<img').length - 1, 1, 'no cover: the logo is the only picture')
assert.ok(existsSync('public/email-logo.png'), 'the picture of the logo is on the website')
assert.ok(bare.html.includes(`«${b.BROADCAST_WHY}»`) && bare.html.includes(`«${b.BROADCAST_UNSUBSCRIBE}»`), 'the two fixed lines are said in the reader\'s language')
assert.equal(bare.text, `Hello.\n\n--\n\n«${b.BROADCAST_WHY}»\n«${b.BROADCAST_UNSUBSCRIBE}»: ${unsubscribeUrl}`)
assert.match(bare.html, /<html lang="en">/)

// Staff can write the unsubscribe line themselves: a link to /unsubscribe or /email-preferences in the footer is the
// reader's own link, and the two fixed lines are then not put under it a second time.
assert.equal(b.broadcastHref('/unsubscribe', SITE, { unsubscribe: unsubscribeUrl, preferences: preferencesUrl }), unsubscribeUrl)
assert.equal(b.broadcastHref('/email-preferences', SITE, { unsubscribe: unsubscribeUrl, preferences: preferencesUrl }), preferencesUrl)
assert.equal(b.broadcastHref('/unsubscribe', SITE), `${SITE}/unsubscribe`, 'without a reader it is the plain page')
assert.equal(b.broadcastHref('/unsubscribe/x', SITE, { unsubscribe: unsubscribeUrl, preferences: preferencesUrl }), `${SITE}/unsubscribe/x`)
assert.equal(b.broadcastHasPersonalLink('The team\n\n[Unsubscribe](/unsubscribe)'), true)
assert.equal(b.broadcastHasPersonalLink('- **[Email preferences](/email-preferences)**'), true, 'inside a list and a look too')
assert.equal(b.broadcastHasPersonalLink('The team\n[Website](/)\n/unsubscribe'), false, 'only a link counts, not the words')
const own = b.renderBroadcastEmail({
  lang: 'en', subject: 'Hi', body: 'Hello. [Stop these](/unsubscribe)', footer: '{center}The team\n\n{center}[Unsubscribe](/unsubscribe) · [Email preferences](/email-preferences)',
  cover: null, site: SITE, unsubscribeUrl, preferencesUrl
})
assert.ok(own.html.includes(`<a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline">Unsubscribe</a> · <a href="${preferencesUrl}" style="color:#6b7280;text-decoration:underline">Email preferences</a>`), 'the footer staff wrote has the reader\'s own links')
assert.ok(own.html.includes(`<a href="${unsubscribeUrl}" style="color:#6c47ff;text-decoration:underline">Stop these</a>`), 'and so has the text')
assert.ok(!own.html.includes(fillPhrase(b.BROADCAST_WHY)) && !own.html.includes(fillPhrase(b.BROADCAST_UNSUBSCRIBE)), 'the two fixed lines are left out')
assert.equal(own.text, `Hello. Stop these (${unsubscribeUrl})\n\n--\n\nThe team\n\nUnsubscribe (${unsubscribeUrl}) · Email preferences (${preferencesUrl})`)
const bodyOnly = b.renderBroadcastEmail({ lang: 'en', subject: 'Hi', body: '[Stop these](/unsubscribe)', footer: 'The team', cover: null, site: SITE, unsubscribeUrl, preferencesUrl })
assert.ok(bodyOnly.html.includes(fillPhrase(b.BROADCAST_UNSUBSCRIBE)), 'a link in the text alone does not take the lines away: the footer is where people look')

assert.equal(b.isBroadcastToken('a'.repeat(64)), true)
assert.equal(b.isBroadcastToken('0123456789abcdef'.repeat(4)), true)
for (const no of ['a'.repeat(63), 'a'.repeat(65), 'A'.repeat(64), `${'a'.repeat(63)}g`, `${'a'.repeat(60)}' or`, '', null, undefined, 5, b.BROADCAST_TOKEN_MARK]) assert.equal(b.isBroadcastToken(no), false)
assert.ok(!/[^a-z_]/.test(b.BROADCAST_TOKEN_MARK), 'the place holder needs no escaping in a link or in HTML')
console.log('✓ the email: HTML, plain text, cover, links and the unsubscribe line')

// ---------- The reader's name ----------
assert.equal(b.BROADCAST_NAME_SIGN, '{name}')
for (const [saved, called] of [
  ['Joseph Chan', 'Joseph'], ['  joseph   chan ', 'joseph'], ['Joseph', 'Joseph'], ['Mary-Jane O\'Neil', 'Mary-Jane'],
  ['陳大文', '陳大文'], ['陳 大文', '陳 大文'], ['山田 太郎', '山田 太郎'], ['김민수', '김민수'], ['สมชาย ใจดี', 'สมชาย'],
  ['Nguyễn Văn An', 'An'], ['J. Smith', 'J. Smith'], ['Mr Tan', 'Mr Tan'], ['Dr. Lee Wei', 'Dr. Lee Wei'], ['A', 'A'],
  ['', ''], ['   ', ''], [null, ''], [undefined, ''], [5, ''], ['joseph@example.com', ''], ['https://shop.example', ''], ['www.shop.example', ''], ['user12345', ''],
  ['x'.repeat(61), ''], ['Jo\u0000seph\nChan', 'Jo']
]) assert.equal(b.broadcastFirstName(saved), called, `"${saved}" is called "${called}"`)
assert.equal(b.broadcastFirstName('Jo\uE000seph'), 'Jo', 'the mark itself is never part of a name')

// A reader with no name saved: the sign goes, with what only stood there for the name.
for (const [typed, read] of [
  ['Hi {name},', 'Hi,'],
  ['Hi {name}, and welcome back', 'Hi, and welcome back'],
  ['Hi {name}!', 'Hi!'],
  ['Dear {name},\nMerry Christmas', 'Dear,\nMerry Christmas'],
  ['Merry Christmas, {name}!', 'Merry Christmas!'],
  ['Merry Christmas, {name}', 'Merry Christmas'],
  ['Thank you {name} for this year', 'Thank you for this year'],
  ['{name}, thank you', 'Thank you'],
  ['{center}{huge}{name}, merry Christmas{/huge}', '{center}{huge}Merry Christmas{/huge}'],
  ['- {name}: your plan\n- two', '- Your plan\n- two'],
  ['Hi **{name}**,', 'Hi,'],
  ['Hi {red}**_{name}_**{/red},', 'Hi,'],
  ['Hi [{name}](/app),', 'Hi,'],
  ['{name}様、こんにちは', 'こんにちは'],
  ['こんにちは、{name}さん。', 'こんにちは。'],
  ['{name}님, 안녕하세요', '안녕하세요'],
  ['您好，{name}！', '您好！'],
  ['{name}，您好', '您好'],
  ['สวัสดีค่ะ คุณ{name}', 'สวัสดีค่ะ'],
  ['Xin chào {name},', 'Xin chào,'],
  ['Hi {name}, yes {name}!', 'Hi, yes!'],
  ['No name here {names} {name', 'No name here {names} {name']
]) assert.equal(b.broadcastWithoutName(typed), read, `"${typed}" without a name`)
assert.equal(b.broadcastWithNameMark('Hi {name}, yes {name}!'), `Hi ${b.BROADCAST_NAME_MARK}, yes ${b.BROADCAST_NAME_MARK}!`)
assert.equal(b.broadcastWithNameMark(`Hi${b.BROADCAST_NAME_MARK} {name}`), `Hi ${b.BROADCAST_NAME_MARK}`, 'a mark that was typed is not a name')
assert.equal(b.BROADCAST_NAME_MARK.length, 1, 'one character: cutting the words short can never cut it in two')
assert.equal(b.broadcastUsesName({ en: text('Hi', 'Hello'), jp: text('こんにちは', '{name}様') }), true)
assert.equal(b.broadcastUsesName({ en: text('Hi {name}', 'Hello') }), true, 'in the subject too')
assert.equal(b.broadcastUsesName({ en: text('Hi', 'Hello {names}', '{ name }') }), false)

// The email with a name: put together once with a mark, filled in for each reader. A name is never HTML or a sign.
const greeting = { subject: 'Merry Christmas, {name}!', body: '{center}{large}Hi **{name}**,{/large}\n\nThank you, {name}. ' + 'x'.repeat(200), footer: 'For {name}' }
const withMark = b.renderBroadcastEmail({ lang: 'en', subject: b.broadcastWithNameMark(greeting.subject), body: b.broadcastWithNameMark(greeting.body), footer: b.broadcastWithNameMark(greeting.footer), cover: null, site: SITE, unsubscribeUrl, preferencesUrl })
const forJoseph = b.fillBroadcastName({ subject: b.broadcastWithNameMark(greeting.subject), ...withMark }, 'Joseph')
assert.equal(forJoseph.subject, 'Merry Christmas, Joseph!')
assert.ok(forJoseph.html.includes('<title>Merry Christmas, Joseph!</title>'))
assert.ok(forJoseph.html.includes('Hi <strong>Joseph</strong>,') && forJoseph.html.includes('Thank you, Joseph.') && forJoseph.html.includes('>For Joseph</p>'))
assert.ok(forJoseph.text.startsWith('Hi Joseph,\n\nThank you, Joseph.') && forJoseph.text.includes('For Joseph'))
assert.ok(!forJoseph.html.includes(b.BROADCAST_NAME_MARK) && !forJoseph.text.includes(b.BROADCAST_NAME_MARK) && !forJoseph.html.includes('{name}'), 'no mark and no sign is left')
const tricky = b.fillBroadcastName({ subject: b.broadcastWithNameMark(greeting.subject), ...withMark }, '<b>**Jo**</b> & "_x_" {red}')
assert.ok(tricky.html.includes('Hi <strong>&lt;b&gt;**Jo**&lt;/b&gt; &amp; &quot;_x_&quot; {red}</strong>,'), 'a name with signs in it is shown as it is written')
assert.ok(!tricky.html.includes('<b>'))
const noName = b.renderBroadcastEmail({ lang: 'en', subject: b.broadcastWithoutName(greeting.subject), body: b.broadcastWithoutName(greeting.body), footer: b.broadcastWithoutName(greeting.footer), cover: null, site: SITE, unsubscribeUrl, preferencesUrl })
assert.ok(noName.html.includes('<title>Merry Christmas!</title>') && noName.html.includes('>Hi,</span></p>') && noName.html.includes('Thank you.') && noName.html.includes('>For</p>'))
assert.ok(noName.text.startsWith('Hi,\n\nThank you. '))
// A link cannot carry the name: it would lead nowhere.
assert.match(b.broadcastTextProblem(text('Hi', 'See [your page](/app?n={name})'), 'en'), /\{name\} \(the reader's name\) cannot be part of a link address/)
assert.equal(b.broadcastTextProblem(text('Hi {name}', 'Hi [{name}](/app), {name}', 'For {name}'), 'en'), null)
// In the text box it is words like any other, so it comes back as it was typed.
assert.equal(b.broadcastDocToText(b.broadcastTextToDoc('{center}Hi **{name}**,\n\n- for {name}')), '{center}Hi **{name}**,\n\n- for {name}')
assert.ok(b.BROADCAST_TRANSLATE_RULES.includes('{name} is where the first name of the reader is put in'), 'the AI is told to keep it')
assert.equal(b.broadcastFormatProblem('Hi {name},\n\n{center}Bye', '{name}様、こんにちは\n\n{center}さようなら'), null)
console.log('✓ the reader\'s name: "Hi Joseph," with a name saved, "Hi," without')

// ---------- How words look: bold, italic, links, letter sizes, the middle ----------
const looks = text => b.broadcastBodyHtml(text, SITE, 'margin:0', 'color:red')
assert.equal(looks('_Warm wishes_ from us'), '<p style="margin:0"><em>Warm wishes</em> from us</p>')
assert.equal(looks('{xlarge}Merry Christmas!{/xlarge}'), '<p style="margin:0"><span style="font-size:28px;line-height:1.35">Merry Christmas!</span></p>')
assert.equal(looks('{large}a{/large} {small}b{/small}'), '<p style="margin:0"><span style="font-size:20px;line-height:1.35">a</span> <span style="font-size:13px;line-height:1.35">b</span></p>')
assert.equal(looks('{center}Hello'), '<p align="center" style="margin:0;text-align:center">Hello</p>', 'in the middle, said both ways: Outlook reads the first')
assert.equal(b.broadcastBodyHtml('{center}Hello', SITE, '', ''), '<p align="center" style="text-align:center">Hello</p>')
assert.equal(looks('Hello {center} there'), '<p style="margin:0">Hello {center} there</p>', 'only at the start of a paragraph')
assert.equal(looks('{center}{xlarge}**Merry _Christmas_!**{/xlarge}\nfrom [us](/about)'),
  `<p align="center" style="margin:0;text-align:center"><span style="font-size:28px;line-height:1.35"><strong>Merry <em>Christmas</em>!</strong></span><br>from <a href="${SITE}/about" style="color:red">us</a></p>`, 'signs inside signs')
assert.equal(looks('**See [our page](https://a.example/b_c) now**'), '<p style="margin:0"><strong>See <a href="https://a.example/b_c" style="color:red">our page</a> now</strong></p>')
assert.equal(looks('_see [this](https://a.example/b_c)_'), '<p style="margin:0"><em>see <a href="https://a.example/b_c" style="color:red">this</a></em></p>', 'an underscore in an address does not end the italic')
// What is not a sign stays exactly as it was typed.
for (const typed of ['first_name and my_file.pdf', 'write to jo_lee@example.com', '5 ** 2 and a _ b', '__init__', '_not closed', '{large}not closed', '{giant}no such size{/giant}', '{large}a{/small}', '{red}a{/blue}', '{w300}', 'a_b_c', '** spaced **']) {
  assert.equal(looks(typed), `<p style="margin:0">${typed}</p>`, `"${typed}" has no signs in it`)
}
assert.equal(looks('[**bad**](javascript:x)'), '<p style="margin:0">[<strong>bad</strong>](javascript:x)</p>', 'a link that cannot be used is words, never an address')
assert.equal(b.broadcastBodyPlain('{center}{xlarge}**Merry _Christmas_!**{/xlarge}\n\n{small}See [our plans](/pricing).{/small}', SITE), `Merry Christmas!\n\nSee our plans (${SITE}/pricing).`, 'a mail app without formatting gets the words alone')
assert.equal(b.broadcastSizePx('xlarge'), 28)
assert.equal(b.broadcastSizePx('large', b.BROADCAST_FOOTER_SIZE), 15, 'in the footer the sizes are smaller in proportion')
assert.equal(b.broadcastSizePx('small', b.BROADCAST_FOOTER_SIZE), 11, 'but never too small to read')
const styled = b.renderBroadcastEmail({ lang: 'en', subject: 'Hi', body: '{center}{xlarge}Hi{/xlarge}', footer: '{large}_Team_{/large}', cover: null, site: SITE, unsubscribeUrl, preferencesUrl })
assert.match(styled.html, /<p align="center" style="margin:0 0 16px;text-align:center"><span style="font-size:28px;line-height:1\.35">Hi<\/span><\/p>/)
assert.match(styled.html, /<p style="margin:0 0 10px"><span style="font-size:15px;line-height:1\.35"><em>Team<\/em><\/span><\/p>/)
assert.ok(styled.html.indexOf('display:none') > 0 && /opacity:0;color:transparent">Hi<\/div>/.test(styled.html), 'the line next to the subject has the words, not the signs')
assert.equal(styled.text.split('\n\n--\n\n')[0], 'Hi')
// Nothing written before the buttons existed looks different now.
assert.equal(looks('Hello **there**.\nSecond line.\n\nSee [our plans](/pricing).'), `<p style="margin:0">Hello <strong>there</strong>.<br>Second line.</p>\n<p style="margin:0">See <a href="${SITE}/pricing" style="color:red">our plans</a>.</p>`)

// More looks, as in a mail program: underlined, struck through, highlighted, coloured, on the right.
assert.equal(looks('{u}under{/u} {s}gone{/s} {mark}bright{/mark}'), '<p style="margin:0"><span style="text-decoration:underline">under</span> <span style="text-decoration:line-through">gone</span> <span style="background-color:#fef08a">bright</span></p>')
assert.equal(looks('{red}Sale{/red} and {purple}**ours**{/purple}'), '<p style="margin:0"><span style="color:#dc2626">Sale</span> and <span style="color:#6c47ff"><strong>ours</strong></span></p>')
assert.equal(looks('{huge}Big{/huge}'), '<p style="margin:0"><span style="font-size:36px;line-height:1.35">Big</span></p>')
assert.equal(looks('{right}Yours, the team'), '<p align="right" style="margin:0;text-align:right">Yours, the team</p>')
assert.deepEqual(Object.keys(b.BROADCAST_COLORS).sort(), Object.keys(b.BROADCAST_COLOR_LABELS).sort())
for (const hex of Object.values(b.BROADCAST_COLORS)) assert.match(hex, /^#[0-9a-f]{6}$/)
// Lists, with dots or numbers, and a dividing line.
assert.equal(looks('- one **bold**\n- two{br}more\n- [three](/pricing)'), `<ul style="margin:0;padding:0 0 0 24px"><li style="margin:0 0 4px;padding:0">one <strong>bold</strong></li><li style="margin:0 0 4px;padding:0">two<br>more</li><li style="margin:0 0 4px;padding:0"><a href="${SITE}/pricing" style="color:red">three</a></li></ul>`)
assert.equal(looks('1. first\n2. second'), '<ol style="margin:0;padding:0 0 0 24px"><li style="margin:0 0 4px;padding:0">first</li><li style="margin:0 0 4px;padding:0">second</li></ol>')
assert.equal(looks('- one\nnot an item'), '<p style="margin:0">- one<br>not an item</p>', 'a list only when every line is an item')
assert.equal(looks('2026. A good year\n- and a dash'), '<p style="margin:0">2026. A good year<br>- and a dash</p>')
assert.equal(looks('---'), '<p style="margin:0;border-top:1px solid #e5e7eb;font-size:0;line-height:0">&nbsp;</p>')
assert.equal(looks('a --- b'), '<p style="margin:0">a --- b</p>')
// Pictures: a photo in the text, a logo in the footer. Always with a width, so Outlook on Windows does not show it full size.
const PIC = 'https://files.example/storage/v1/object/public/site-media/email/1234-p-abcd1234.png'
const IMG = (width, alt = 'Our logo') => `<img src="${PIC}" width="${width}" alt="${alt}" style="display:inline-block;width:${width}px;max-width:100%;height:auto;border:0;vertical-align:middle">`
assert.equal(looks(`![Our logo](${PIC}){w120}`), `<p style="margin:0">${IMG(120)}</p>`)
assert.equal(looks(`{center}![Our logo](${PIC}){w120}`), `<p align="center" style="margin:0;text-align:center">${IMG(120)}</p>`)
assert.equal(looks(`{right}[![Our logo](${PIC}){w300}](/pricing)`), `<p align="right" style="margin:0;text-align:right"><a href="${SITE}/pricing" style="text-decoration:none">${IMG(300)}</a></p>`, 'a picture that is a link')
assert.equal(looks(`![A "quoted" <logo>](${PIC}){w999}`), `<p style="margin:0">${IMG(b.BROADCAST_TEXT_WIDTH, 'A &quot;quoted&quot; &lt;logo&gt;')}</p>`, 'never wider than the text, and what it shows is never HTML')
assert.equal(b.BROADCAST_TEXT_WIDTH, 536, 'the 600 of the email less the white on both sides')
assert.equal(b.BROADCAST_PICTURE_COPY_WIDTH, 1072)
// What is not a picture of ours stays words: no width, an address that is not secure, not a picture file, a script.
for (const typed of [`![x](${PIC})`, '![x](http://files.example/a.png){w100}', '![x](https://files.example/a.webp){w100}', '![x](https://files.example/a.png?x=1){w100}', '![x](javascript:alert(1)){w100}']) {
  assert.ok(!looks(typed).includes('<img'), `"${typed}" is not shown as a picture`)
  assert.deepEqual(b.broadcastPictures(typed), [])
}
assert.ok(!looks(`[![x](${PIC}){w100}](javascript:x)`).includes('<img'), 'nor one that links to an address that cannot be used')
assert.deepEqual(b.broadcastPictures(`Hello\n\n{center}![Our logo](${PIC}){w120}\n\n[![Shop](${PIC}){w300}](/pricing)`), [
  { src: PIC, alt: 'Our logo', width: 120, href: '', align: 'center' }, { src: PIC, alt: 'Shop', width: 300, href: '/pricing', align: '' }
])
assert.equal(b.broadcastBodyPlain(`{center}{huge}{red}Sale{/red}{/huge}\n\n- one\n- two{br}more\n\n1. first\n2. second\n\n---\n\n![Our logo](${PIC}){w120}\n\n[![Shop](${PIC}){w300}](/pricing)`, SITE),
  `Sale\n\n- one\n- two more\n\n1. first\n2. second\n\n---\n\n[Our logo]\n\n[Shop] ${SITE}/pricing`, 'without formatting: the words, the items, and what each picture shows')
assert.equal(b.broadcastPictureText({ src: PIC, alt: 'Our [best]\nlogo', width: 120.4, href: null, align: 'center' }), `{center}![Our best logo](${PIC}){w120}`)
assert.equal(b.broadcastPictureText({ src: PIC, width: 5000, href: '/pricing', align: 'left' }), `[![](${PIC}){w536}](/pricing)`)
assert.equal(b.broadcastPictureText({ src: 'https://evil.example/a.svg', width: 100 }), '', 'a picture no email may show is not written down')

// The address of a library picture on a line of its own is never sent as words: the picture takes its place.
const LIB = 'https://abc.supabase.co/storage/v1/object/public/site-media'
assert.deepEqual(b.broadcastLibraryPicture(`${LIB}/rockie-xmas.webp`), { fileName: 'rockie-xmas.webp', url: `${LIB}/rockie-xmas.webp`, alt: '' })
assert.equal(b.broadcastLibraryPicture(` ${LIB}/w1280/rockie-xmas.webp?v=3 `).fileName, 'rockie-xmas.webp', 'a smaller copy, or a replaced file, is the same picture')
assert.deepEqual(b.broadcastLibraryPicture(`![Rockie in a hat](${LIB}/rockie-xmas.webp)`), { fileName: 'rockie-xmas.webp', url: `${LIB}/rockie-xmas.webp`, alt: 'Rockie in a hat' }, 'the picture code the library copies for an article')
assert.equal(b.broadcastLibraryPicture(`[${LIB}/logo.svg](${LIB}/logo.svg)`).fileName, 'logo.svg', 'a pasted address that became a link')
for (const no of ['', 'Hello', `See ${LIB}/rockie-xmas.webp`, `[our mascot](${LIB}/rockie-xmas.webp)`, `${LIB}/email/1234-p-abcd1234.png`, `${LIB}/guide.pdf`, `${LIB}/clip.mp4`, 'https://evil.example/a.png', `${LIB}/../secret.png`]) {
  assert.equal(b.broadcastLibraryPicture(no), null, `"${no}" is not the address of a library picture alone`)
}
const asked = []
const swapped = await b.swapBroadcastLibraryPictures(`Hello\n\n{center}${LIB}/rockie-xmas.webp\n\nSee ${LIB}/rockie-xmas.webp here\n\n${LIB}/gone.webp`, async (found) => {
  asked.push(found.fileName)
  return found.fileName === 'gone.webp' ? null : { src: PIC, alt: 'Rockie', width: 400 }
})
assert.deepEqual(asked, ['rockie-xmas.webp', 'gone.webp'])
assert.equal(swapped, `Hello\n\n{center}![Rockie](${PIC}){w400}\n\nSee ${LIB}/rockie-xmas.webp here\n\n${LIB}/gone.webp`, 'where it stood, in the middle as it was; a sentence with an address in it stays a sentence')

// The text box: what it shows is made from the text, and what is typed in it is written back as text.
const schema = getSchema(broadcastEditorExtensions())
assert.deepEqual(Object.keys(schema.marks).sort(), ['bold', 'color', 'highlight', 'italic', 'link', 'size', 'strike', 'underline'], 'the box holds only the looks an email of ours can show')
assert.deepEqual(Object.keys(schema.nodes).sort(), ['bulletList', 'doc', 'hardBreak', 'horizontalRule', 'listItem', 'orderedList', 'paragraph', 'picture', 'text'], 'and no headings, tables or quotes: what is pasted in loses them')
assert.equal(schema.nodes.listItem.spec.content, 'paragraph+', 'no list inside a list')
const throughBox = text => b.broadcastDocToText(schema.nodeFromJSON(b.broadcastTextToDoc(text)).toJSON())
for (const text of [
  '',
  'Hello **there**.\nSecond line.\n\nSee [our plans](/pricing) now.',
  '{center}{xlarge}**Merry Christmas!**{/xlarge}\n\n{center}_From all of us_ at [PostingExpress.ai](https://www.postingexpress.ai)',
  '**See [our page](https://a.example/b_c) now**',
  '{large}Big _and italic_ words{/large} then {small}small print{/small}',
  'first_name and my_file.pdf stay, 5 ** 2 too, __init__ as well',
  '節日快樂！**感謝**您的_支持_。\n\n{center}{large}新年快樂{/large}',
  '{center}{huge}**Merry** {red}Christmas{/red}{/huge}\n\n{right}_Yours_, {u}the team{/u}',
  'Was {s}$20{/s}, now {mark}**$10**{/mark} {green}this week{/green}',
  'We did three things:\n\n- one **bold**\n- two{br}more\n- [three](https://a.example)\n\n1. first\n2. second\n\n---\n\nThe end',
  `{center}![Our logo](${PIC}){w120}\n\n{right}[![Shop now](${PIC}){w300}](/pricing)\n\n![](${PIC}){w536}`,
  '{center}{small}The PostingExpress.ai team{/small}\n\n{center}[Unsubscribe](/unsubscribe) · [Email preferences](/email-preferences)'
]) {
  schema.nodeFromJSON(b.broadcastTextToDoc(text)).check()
  assert.equal(throughBox(text), text, `"${text.slice(0, 30)}" comes back from the box as it went in`)
}
assert.equal(throughBox('One.\n\n\n\nTwo.  '), 'One.\n\nTwo.', 'empty lines and stray spaces are not kept')
const docOf = (...paragraphs) => ({ type: 'doc', content: paragraphs })
const para = (content, align = null) => ({ type: 'paragraph', attrs: { align }, content })
const word = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map(m => (typeof m === 'string' ? { type: m } : m)) } : {}) })
assert.equal(b.broadcastDocToText(docOf(para([word('Hello ', 'bold'), word('world')]))), '**Hello** world', 'the signs go around the words, not around the space beside them')
assert.equal(b.broadcastDocToText(docOf(para([word('See ', 'bold'), word('our page', 'bold', { type: 'link', attrs: { href: '/pricing' } }), word(' now', 'bold')]))), '**See [our page](/pricing) now**', 'one bold around a sentence with a link in it, not three')
assert.equal(b.broadcastDocToText(docOf(para([word('Merry ', { type: 'size', attrs: { size: 'large' } }), word('Christmas', 'bold', { type: 'size', attrs: { size: 'large' } })], 'center'))), '{center}{large}Merry **Christmas**{/large}')
assert.equal(b.broadcastDocToText(docOf(para([word('One'), { type: 'hardBreak' }, word('Two', 'italic')]), para([]), para([word('   ')]), para([word('Three')]))), 'One\n_Two_\n\nThree', 'an empty paragraph is not kept')
assert.equal(b.broadcastDocToText(docOf(para([word('A'), { type: 'hardBreak' }, { type: 'hardBreak' }, word('B')], 'center'))), '{center}A\n\n{center}B', 'two line breaks are a new paragraph, still in the middle')
assert.equal(b.broadcastDocToText(docOf(para([word('bad', { type: 'link', attrs: { href: 'javascript:x' } }), word(' x', { type: 'size', attrs: { size: 'giant' } }), word(' y', { type: 'color', attrs: { color: 'url(x)' } })]))), 'bad x y', 'an address, a size or a colour we do not have is dropped')
const item = (...paragraphs) => ({ type: 'listItem', content: paragraphs })
assert.equal(b.broadcastDocToText(docOf({ type: 'bulletList', content: [item(para([word('One')], 'center')), item(para([])), item(para([word('Two')]), para([word('more', 'bold')]))] })), '- One\n- Two{br}**more**', 'an empty item is not kept, a list is never in the middle, and two paragraphs in one item are one item')
assert.equal(b.broadcastDocToText(docOf({ type: 'orderedList', attrs: { start: 7 }, content: [item(para([word('A')])), item(para([word('B')]))] })), '1. A\n2. B')
assert.equal(b.broadcastDocToText(docOf({ type: 'picture', attrs: { src: 'https://evil.example/x.svg', alt: 'x', width: 100 } }, para([word('Hi')]), { type: 'horizontalRule' })), 'Hi\n\n---', 'a picture no email may show is not kept')
assert.equal(b.broadcastDocToText(docOf(para([word('a [b] c', { type: 'link', attrs: { href: '/x' } })]))), 'a [b] c', 'words with square brackets cannot be a link')

// The buttons themselves, pressed in a real text box (no browser needed: only its timer is stood in for).
globalThis.requestAnimationFrame ??= fn => setTimeout(fn, 0)
globalThis.cancelAnimationFrame ??= clearTimeout
const box = new Editor({ element: null, extensions: broadcastEditorExtensions(), content: b.broadcastTextToDoc('Hello world, see our plans.') })
const boxText = () => b.broadcastDocToText(box.getJSON())
box.chain().setTextSelection({ from: 1, to: 6 }).toggleBold().run()
assert.equal(boxText(), '**Hello** world, see our plans.', 'Bold')
box.chain().setTextSelection({ from: 1, to: 12 }).setMark('size', { size: 'xlarge' }).run()
assert.equal(boxText(), '{xlarge}**Hello** world{/xlarge}, see our plans.', 'a letter size')
box.chain().setTextSelection({ from: 7, to: 12 }).setMark('size', { size: 'small' }).run()
assert.equal(boxText(), '{xlarge}**Hello**{/xlarge} {small}world{/small}, see our plans.', 'words have one size at a time')
box.chain().setTextSelection({ from: 1, to: 12 }).unsetMark('size').run()
box.chain().setTextSelection({ from: 18, to: 27 }).setLink({ href: '/pricing' }).toggleItalic().run()
assert.equal(boxText(), '**Hello** world, see [_our plans_](/pricing).', 'Italic, and a link to one of our own pages')
assert.equal(box.chain().setTextSelection({ from: 7, to: 12 }).setLink({ href: 'javascript:alert(1)' }).run(), false, 'an address that cannot be used is not taken')
assert.equal(boxText(), '**Hello** world, see [_our plans_](/pricing).')
box.chain().setTextSelection(20).extendMarkRange('link').unsetLink().run()
box.chain().setTextSelection(3).updateAttributes('paragraph', { align: 'center' }).run()
assert.equal(boxText(), '{center}**Hello** world, see _our plans_.', 'a link taken out again, and the paragraph put in the middle')
// The newer buttons: underline, colour, highlight, a list, the right, a dividing line, a picture.
box.chain().selectAll().unsetAllMarks().updateAttributes('paragraph', { align: null }).run()
assert.equal(boxText(), 'Hello world, see our plans.', 'Clear takes every look off')
box.chain().setTextSelection({ from: 1, to: 6 }).toggleUnderline().setMark('color', { color: 'red' }).run()
box.chain().setTextSelection({ from: 7, to: 12 }).toggleStrike().toggleMark('highlight').run()
assert.equal(boxText(), '{red}{u}Hello{/u}{/red} {mark}{s}world{/s}{/mark}, see our plans.')
box.chain().setTextSelection({ from: 1, to: 6 }).unsetMark('color').run()
box.chain().setTextSelection(3).updateAttributes('paragraph', { align: 'right' }).run()
assert.equal(boxText(), '{right}{u}Hello{/u} {mark}{s}world{/s}{/mark}, see our plans.', 'on the right')
box.chain().selectAll().unsetAllMarks().updateAttributes('paragraph', { align: null }).run()
box.chain().setTextSelection(28).splitBlock().insertContent({ type: 'text', text: 'Second' }).run()
assert.equal(boxText(), 'Hello world, see our plans.\n\nSecond')
assert.equal(box.chain().selectAll().toggleBulletList().run(), true, 'several paragraphs become a list in one go')
assert.equal(boxText(), '- Hello world, see our plans.\n- Second')
box.chain().selectAll().toggleOrderedList().run()
assert.equal(boxText(), '1. Hello world, see our plans.\n2. Second')
box.chain().selectAll().toggleOrderedList().run()
assert.equal(boxText(), 'Hello world, see our plans.\n\nSecond', 'and paragraphs again')
box.chain().setTextSelection(box.state.doc.content.size - 1).insertContent({ type: 'picture', attrs: { src: PIC, alt: 'Our logo', width: 160, href: null, align: null } }).run()
assert.equal(boxText(), `Hello world, see our plans.\n\nSecond\n\n![Our logo](${PIC}){w160}`, 'a picture goes in under the paragraph')
assert.equal(box.isActive('picture'), true, 'and is selected, so its size and place can be set')
box.chain().updateAttributes('picture', { align: 'center', width: 240, href: '/pricing' }).run()
assert.equal(boxText(), `Hello world, see our plans.\n\nSecond\n\n{center}[![Our logo](${PIC}){w240}](/pricing)`)
box.chain().setTextSelection(3).setHorizontalRule().run()
assert.match(boxText(), /\n\n---\n\n/, 'a dividing line')
box.chain().setTextSelection(1).insertContent({ type: 'text', text: 'Unsubscribe', marks: [{ type: 'link', attrs: { href: b.BROADCAST_UNSUBSCRIBE_PAGE } }] }).run()
assert.ok(boxText().startsWith('[Unsubscribe](/unsubscribe)'), 'the reader\'s own unsubscribe link')
box.destroy()

const boxCode = read('app/components/admin/BroadcastTextEditor.vue')
assert.match(boxCode, /content: broadcastTextToDoc\(words\)/)
assert.match(boxCode, /held = broadcastDocToText\(e\.getJSON\(\)\)/)
assert.match(boxCode, /if \(editor\.value && !same\(now, held\)\) open\(now\)/, 'words replaced from outside (a translation) open in a new box, so Undo never puts the earlier words over them')
assert.ok(!/setContent\(/.test(boxCode))
assert.match(boxCode, /if \(!isBroadcastLink\(href\)\) \{/, 'a link is checked before it is put in')
assert.ok(!/v-html|innerHTML/.test(boxCode + read('app/components/admin/BroadcastWords.vue')), 'the words are never shown as HTML')
for (const button of ['toggleBold()', 'toggleItalic()', 'toggleUnderline()', 'toggleStrike()', "toggleMark('highlight')", 'toggleBulletList()', 'toggleOrderedList()', 'setHorizontalRule()', 'unsetAllMarks()', '.undo()', '.redo()']) assert.ok(boxCode.includes(button), `the box has a button for ${button}`)
assert.ok(!/v-if="!footer"/.test(boxCode), 'the footer has every button the text has')
assert.match(boxCode, /putLink\(BROADCAST_UNSUBSCRIBE_PAGE, 'Unsubscribe'\)/)
assert.match(boxCode, /putLink\(BROADCAST_PREFERENCES_PAGE, 'Email preferences'\)/)
assert.match(boxCode, /what === 'name'\) e\.chain\(\)\.focus\(\)\.insertContent\(\{ type: 'text', text: BROADCAST_NAME_SIGN \}\)\.run\(\)/, '"Put in" writes the sign for the reader\'s first name')
assert.match(boxCode, /<option value="name">Reader's first name<\/option>/)
assert.match(boxCode, /\/api\/admin\/broadcasts\/\$\{props\.broadcastId\}\/pictures/, 'a picture is always the broadcast\'s own copy, made by the server')
assert.match(boxCode, /if \(props\.disabled \|\| !broadcastLibraryPicture\(pasted\)\) return false\s+addPicture\(\{ url: pasted\.trim\(\) \}\)/, 'a pasted library address becomes the picture')
assert.match(boxCode, /:types="BROADCAST_PICTURE_TYPES"/)
// The footer's letters are smaller, and so are its bigger and smaller letters, here as in the email.
for (const size of Object.keys(b.BROADCAST_SIZES)) assert.ok(boxCode.includes(`.broadcast-words-footer [data-size="${size}"] { font-size: ${b.broadcastSizePx(size, b.BROADCAST_FOOTER_SIZE)}px !important; }`), `the footer shows ${size} letters as the email does`)
console.log('✓ how words look: the signs, lists, pictures, the text box and its buttons')

// ---------- Pictures in the text: the email's own copy ----------
const isPng = data => data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
const photo = await broadcastPictureCopy(await sharp(wide).webp().toBuffer(), 'image/webp')
assert.ok(photo.type === 'jpg' && isJpeg(photo.data), 'a photo becomes a JPG')
assert.deepEqual([photo.width, photo.height], [1072, 603], 'twice as wide as the text at most')
const logoIn = await sharp({ create: { width: 300, height: 100, channels: 4, background: { r: 108, g: 71, b: 255, alpha: 0 } } }).png().toBuffer()
const logo = await broadcastPictureCopy(logoIn, 'image/png')
assert.ok(logo.type === 'png' && isPng(logo.data), 'a see-through logo becomes a PNG')
assert.deepEqual([logo.width, logo.height], [300, 100], 'and keeps its size')
assert.equal((await sharp(logo.data).raw().toBuffer({ resolveWithObject: true })).data[3], 0, 'and its see-through background')
const solid = await broadcastPictureCopy(await sharp({ create: { width: 300, height: 100, channels: 4, background: { r: 108, g: 71, b: 255, alpha: 1 } } }).png().toBuffer(), 'image/png')
assert.equal(solid.type, 'jpg', 'a PNG with nothing see-through in it is a photo')
const drawing = await broadcastPictureCopy(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" rx="8" fill="#6c47ff"/></svg>'), 'image/svg+xml')
assert.ok(isPng(drawing.data) && drawing.width === 240 && drawing.height === 80, 'a drawing (SVG) becomes a picture, twice its size so it is sharp')
for (const made of [photo, logo, drawing]) {
  assert.ok(!(made.data.buffer instanceof SharedArrayBuffer), 'the copy is in memory of its own')
  const uploaded = Buffer.from(await new Request('http://localhost/upload', { method: 'POST', body: made.data }).arrayBuffer())
  assert.ok(uploaded.equals(made.data), 'and is uploaded byte for byte')
}
await assert.rejects(broadcastPictureCopy(Buffer.from('not a picture'), 'image/png'))
assert.ok(b.BROADCAST_PICTURE_TYPES.includes('image/svg+xml') && b.BROADCAST_COVER_TYPES.every(type => b.BROADCAST_PICTURE_TYPES.includes(type)), 'any picture of the library, a drawing too')
assert.equal(b.broadcastCoverCopy(siteMedia.SITE_MEDIA_WIDTHS, b.BROADCAST_PICTURE_COPY_WIDTH), 1280, 'made from the library\'s 1,280 pixel copy')
console.log('✓ pictures in the text and the footer: a JPG, or a PNG for a see-through logo')

// ---------- The usual footer ----------
const footerKey = b.broadcastSourceKey(text('S', 'B', 'The team'))
const footerTexts = {
  'en': text('S', 'B', 'The team'),
  'jp': { ...text('件名', '本文', 'チーム'), manual: false, from: footerKey },
  'kr': { ...text('제목', '본문', '팀'), manual: true, from: footerKey },
  'th': { ...text('หัวข้อ', 'เนื้อหา', 'ทีม'), manual: false, from: 'an-earlier-english' },
  'vi': { ...text('Chủ đề', 'Nội dung', ''), manual: true, from: footerKey }
}
assert.deepEqual(b.broadcastFootersToKeep(footerTexts), { en: 'The team', jp: 'チーム', kr: '팀' }, 'English, and every language made from it as it is now that has a footer')
assert.deepEqual(b.broadcastFootersToKeep({ en: text('S', 'B', '') }), {}, 'no English footer: nothing to keep')
assert.deepEqual(b.readBroadcastFooters({ 'en': ' The team ', 'jp': 'チーム', 'de': 'Das Team', 'kr': 5, 'zh-tw': 'x'.repeat(b.BROADCAST_LIMITS.footer + 1) }), { en: 'The team', jp: 'チーム' }, 'only languages we have, only text that fits')
assert.deepEqual(b.readBroadcastFooters({ jp: 'チーム' }), {}, 'without the English there is no usual footer')
for (const bad of [null, 'x', [], 5]) assert.deepEqual(b.readBroadcastFooters(bad), {})
console.log('✓ the usual footer: which languages are kept')

// ---------- When the mail service says no ----------
const kind = b.broadcastFailureKind
assert.equal(kind(0), 'retry', 'no answer: the same call again later')
assert.equal(kind(500, 'internal_server_error'), 'retry')
assert.equal(kind(503), 'retry')
assert.equal(kind(408), 'retry')
assert.equal(kind(409, 'concurrent_idempotent_requests'), 'retry')
assert.equal(kind(409, 'invalid_idempotent_request'), 'mismatch')
assert.equal(kind(429, 'rate_limit_exceeded'), 'rate')
assert.equal(kind(429, 'daily_quota_exceeded'), 'quota')
assert.equal(kind(429, 'monthly_quota_exceeded'), 'quota')
assert.equal(kind(401, 'missing_api_key'), 'setup')
assert.equal(kind(403, 'invalid_api_key'), 'setup')
assert.equal(kind(422, 'validation_error'), 'refused')
assert.equal(kind(400), 'refused')
console.log('✓ what to do when the mail service does not take an email')

// ---------- Who may use it ----------
assert.ok(STAFF_PERMISSIONS.includes('broadcast.send'))
assert.deepEqual(STAFF_ROLE_IDS.filter(r => staffCan(r, 'broadcast.send')).sort(), ['marketing', 'super_admin'])
const routes = filesIn('server/api/admin/broadcasts')
assert.deepEqual(routes.map(f => f.replace('server/api/admin/broadcasts/', '')).sort(), [
  '[id]/audience.get.ts', '[id]/cancel.post.ts', '[id]/index.delete.ts', '[id]/index.get.ts', '[id]/index.patch.ts', '[id]/pictures.post.ts',
  '[id]/preview.get.ts', '[id]/send.post.ts', '[id]/test.post.ts', '[id]/translate.post.ts', '[id]/usual-footer.delete.ts', '[id]/usual-footer.put.ts',
  'index.get.ts', 'index.post.ts'
])
for (const file of routes) {
  const code = read(file)
  assert.match(code, /await requireStaff\(event, 'broadcast\.send'\)/, `${file} checks the permission`)
  const work = code.search(/[A-Za-z]*broadcasts?[A-Za-z]*\(event/i)
  assert.ok(work > 0 && code.indexOf('requireStaff(') < work, `${file} checks it before anything else`)
}
for (const name of ['index.post.ts', '[id]/send.post.ts', '[id]/test.post.ts', '[id]/translate.post.ts', '[id]/pictures.post.ts']) {
  assert.match(read(`server/api/admin/broadcasts/${name}`), /rateLimit\(event, 'broadcast-/, `${name} cannot be pressed without end`)
}
const adminUtils = read('app/utils/admin.ts')
assert.match(adminUtils, /to: '\/admin\/inbox', label: 'Inbox', icon: 'chat', need: 'inbox\.view', part: \{ to: '\/admin\/inbox\/broadcasts', need: 'broadcast\.send' \}/)
assert.match(read('app/middleware/staff.ts'), /adminRedirect\(to\.path, can\)/, 'the page itself is closed to staff without the permission')
for (const action of ['create', 'delete', 'translate', 'test', 'send', 'cancel', 'footer', 'footer_forget']) assert.match(adminUtils, new RegExp(`'broadcast\\.${action}': '`), `broadcast.${action} has words in the staff activity log`)
assert.match(read('app/components/admin/InboxTabs.vue'), /need: 'broadcast\.send'/)
console.log('✓ only Super admin and Marketing, checked by every route')

// ---------- The server: drafts, sending, stopping ----------
const admin = read('server/services/admin/broadcasts.ts')
assert.match(admin, /eq\('id', id\)\.eq\('status', 'draft'\)/, 'only a draft is changed or deleted, also when two people act at once')
assert.match(admin, /to: staff\.email, subject: `\[Test\] \$\{mail\.subject\}`/, 'a test goes to the staff member alone, and says it is a test')
assert.match(admin, /unsubscribeUrl: `\$\{site\}\$\{BROADCAST_UNSUBSCRIBE_PAGE\}\?state=test`, preferencesUrl: `\$\{site\}\$\{BROADCAST_PREFERENCES_PAGE\}\?state=test`/, 'the personal links of a preview or a test change nothing for anybody')
assert.equal((admin.match(/buildBroadcastMail\(content, code, site, testLinks\(site\), (named|true)\)/g) ?? []).length, 2, 'in the preview and in the test email')
assert.match(admin, /named \? fillBroadcastName\(mail, BROADCAST_SAMPLE_NAME\) : mail/, 'the preview shows a made-up name, or the email of a reader without one')
assert.match(admin, /fillBroadcastName\(buildBroadcastMail\(content, code, site, testLinks\(site\), true\), BROADCAST_SAMPLE_NAME\)/, 'the test email shows a made-up name')
assert.match(read('server/api/admin/broadcasts/[id]/preview.get.ts'), /previewBroadcast\(event, adminRouteId\(event\), q\.lang, q\.name === 'yes'\)/)
assert.match(admin, /db\.rpc\('start_broadcast'/, 'everyone is listed in the database in one step')
assert.ok(admin.indexOf('broadcastSendProblem(texts)') < admin.indexOf("db.rpc('start_broadcast'"), 'what cannot be sent is refused before anyone is listed')
assert.match(admin, /update\(\{ status: 'canceled'[^}]*\}\)\.eq\('id', id\)\.eq\('status', 'sending'\)/, 'Stop only stops what is going out')
for (const action of ['create', 'delete', 'test', 'send', 'cancel', 'footer', 'footer_forget']) assert.match(admin, new RegExp(`logAdmin\\(event, staff, 'broadcast\\.${action}'`), `${action} is in the staff activity log`)

const service = read('server/services/broadcast.service.ts')
assert.match(service, /'Idempotency-Key': name/, 'every call to the mail service has a name it remembers')
assert.match(service, /`broadcast-\$\{broadcast\}-\$\{rows\[0\]!\.r_batch\}`/, 'a group of a hundred is always called by the same name')
assert.match(service, /`broadcast-\$\{one\.r_id\}`/, 'and so is one email sent alone')
assert.match(service, /'List-Unsubscribe': `<\$\{broadcastUnsubscribeUrl\(site, token\)\}>`/)
assert.match(service, /'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'/)
assert.match(service, /buildBroadcastMail\(content, r\.r_lang, site, broadcastLinks\(site\), !!called\)/, 'the real emails carry each reader\'s own unsubscribe and preferences links')
// The reader's name: one email per language for the readers with a name and one for those without, put together once.
assert.match(service, /const name = `\$\{broadcast\}:\$\{r\.r_lang\}:\$\{called \? 'named' : 'plain'\}`/)
assert.match(service, /const names = broadcastUsesName\(content\.texts\) \? await readerNames\(db, rows\) : new Map<string, string>\(\)/, 'the names are only read for a broadcast that greets by name')
assert.match(service, /if \(!names\) \{ await again\(rows, 'The names of the readers could not be read\.'\); continue \}/, 'and when they cannot be read the group waits: nobody with a name gets "Hi,"')
assert.match(service, /byUser = new Map\(\(\(saved \?\? \[\]\) as \{ id: string; full_name: string \| null \}\[\]\)\.map\(p => \[p\.id, broadcastFirstName\(p\.full_name\)\]\)\)/, 'the name is the one saved on the account')
assert.ok(service.indexOf('replaceAll(BROADCAST_TOKEN_MARK, token)') < service.indexOf('}, name)'), 'the secret goes in before the name: a name can never stand in for it')
assert.match(service, /const put = named \? broadcastWithNameMark : broadcastWithoutName/)
assert.match(service, /html: mail\.html\.replaceAll\(BROADCAST_TOKEN_MARK, token\)/)
assert.match(service, /BROADCAST_FROM = `PostingExpress\.ai <\$\{HELLO\}>`/)
assert.match(service, /db\.rpc\('claim_broadcast_recipients', \{ p_batches: BROADCAST_SEND\.batchesPerRun \}\)/, 'people are taken from the line in the database, so two runs never email the same person')
assert.match(service, /row\.status !== 'sending'\) \{ await release\(rows\); continue \}/, 'a broadcast that was stopped sends nothing more')
assert.match(service, /if \(!isBroadcastToken\(token\)\) return false/, 'a made-up unsubscribe link never reaches the database')
assert.ok(!/openrouter|chat\(/i.test(service), 'sending never calls the AI')

// The timed job, and that it is really called every minute.
assert.match(read('server/tasks/broadcast/send.ts'), /runBroadcastSend\(\)/)
assert.match(read('server/api/cron/[task].get.ts'), /'broadcast-send': 'broadcast:send'/)
const crons = JSON.parse(read('vercel.json')).crons
assert.deepEqual(crons.filter(c => c.path === '/api/cron/broadcast-send'), [{ path: '/api/cron/broadcast-send', schedule: '* * * * *' }])
console.log('✓ drafts, the test email, sending under fixed names, and the timed job')

// ---------- Translate with AI: the limit comes first, and the cost is recorded ----------
const translate = read('server/services/admin/broadcastTranslate.ts')
assert.match(translate, /feature: 'broadcast_translate', trigger: 'staff', paidWith: 'internal'/, 'the cost is ours, against no customer')
assert.ok(translate.indexOf('await broadcastTranslateSpent(db)') < translate.indexOf('await withUsage(OURS'), 'the month\'s limit is read before any money is spent')
assert.ok(translate.indexOf('statusCode: 429') < translate.indexOf('await withUsage(OURS'), 'and a limit that is used up stops the press')
assert.match(translate, /throw createError\(\{ statusCode: 503, message: 'Please try again in a minute\.' \}\)/, 'when the limit cannot be read, nothing is spent')
assert.match(translate, /spentBefore \+ job\.spent < BROADCAST_TRANSLATE\.monthlyCapUsd/, 'the limit also holds between two languages')
assert.match(translate, /db\.rpc\('set_broadcast_version'/, 'each language is saved into its own place')
assert.match(translate, /manual: false, from: source/)
assert.match(translate, /logAdmin\(event, staff, 'broadcast\.translate'/)
// The signs for how words look have to come back from the AI around as many words as in the English.
const headline = '{center}{xlarge}**Merry Christmas!**{/xlarge}\n\nThank you for a _wonderful_ year. {small}Offer ends soon.{/small}'
assert.equal(b.broadcastFormatProblem(headline, '{center}{xlarge}**聖誕快樂！**{/xlarge}\n\n感謝您這_美好_的一年。{small}優惠即將結束。{/small}'), null)
assert.match(b.broadcastFormatProblem(headline, '{center}{xlarge}**聖誕快樂！**{/xlarge}\n\n感謝您這美好的一年。{small}優惠即將結束。{/small}'), /italic/)
assert.match(b.broadcastFormatProblem(headline, '{center}{xlarge}**聖誕快樂！**{xlarge}\n\n感謝您這_美好_的一年。{small}優惠即將結束。{/small}'), /\{xlarge\}/, 'a sign that lost its partner')
assert.match(b.broadcastFormatProblem(headline, '{center}**聖誕快樂！**\n\n感謝您這_美好_的一年。{small}優惠即將結束。{/small}'), /\{xlarge\}/)
assert.match(b.broadcastFormatProblem(headline, '{xlarge}**聖誕快樂！**{/xlarge}\n\n{center}感謝您這_美好_的一年。{small}優惠即將結束。{/small}'), /\{center\}/, 'the wrong paragraph in the middle')
assert.match(b.broadcastFormatProblem('Plain words.', '_Plain_ words.'), /italic/, 'nor may the AI add a look')
assert.equal(b.broadcastFormatProblem('Plain **words**.', '普通的**文字**。'), null)
for (const sign of ['_underscores_', '{large}words{/large}', '{red}words{/red}', '{u}words{/u}', '{s}words{/s}', '{mark}words{/mark}', '{center}', '{right}', '"- "', '"1. "', '{br}', '---', '![description](address){w300}']) assert.ok(b.BROADCAST_TRANSLATE_RULES.includes(sign), `the AI is told about ${sign}`)
// The newer signs come back the same way, or the translation is not used.
const fancy = `{center}{huge}{red}Sale{/red}{/huge}\n\n- {u}one{/u}\n- two{br}more\n\n---\n\n{center}![Our logo](${PIC}){w120}\n\n{right}{s}old{/s} {mark}new{/mark}`
const fancyZh = `{center}{huge}{red}特賣{/red}{/huge}\n\n- {u}一{/u}\n- 二{br}更多\n\n---\n\n{center}![我們的標誌](${PIC}){w120}\n\n{right}{s}舊{/s} {mark}新{/mark}`
assert.equal(b.broadcastFormatProblem(fancy, fancyZh), null, 'the words and what a picture shows are translated, the signs are not')
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('{red}特賣{/red}', '特賣')), /\{red\}/)
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('{u}一{/u}', '一')), /\{u\}/)
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('{s}舊{/s}', '{mark}舊{/mark}')), /\{s\}/)
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('- 二{br}更多', '二{br}更多')), /lists/, 'an item that lost its start')
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('\n\n---', '')), /lists/, 'a dividing line that went missing')
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('{w120}', '{w300}')), /picture/, 'a picture that changed size')
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('1234-p-abcd1234', '1234-p-ffff0000')), /picture/, 'or address')
assert.match(b.broadcastFormatProblem(fancy, fancyZh.replace('{right}', '')), /\{center\} and \{right\}/)
assert.match(translate, /const keptFooters = usual && usual\.texts\[UI_LANGUAGE_DEFAULT\] === english\.footer \? usual\.texts : \{\}/, 'the usual footer is not translated again: the kept one is used')
assert.match(translate, /filter\(item => !\(footer && item\.part === 'footer'\)\)/, 'so the AI is not asked, or paid, for it')
assert.match(translate, /`\$\{translateSystemPrompt\(lang, GLOSSARY\[lang\] \?\? \{\}\)\}\\n\\n\$\{BROADCAST_TRANSLATE_RULES\}`/, 'on top of the rules for every text of the website')
assert.match(translate, /const problem = broadcastFormatProblem\(items\[i\]!\.english, text\)/)
assert.equal((translate.match(/readAnswer\(await ask\(/g) ?? []).length, 2, 'both the first answer and the second try are checked')
assert.ok(!/= readTranslations\(await ask\(/.test(translate))
assert.ok(!/queue\.(push|unshift)\(/.test(translate), 'a language that failed is not tried again in the same press')
assert.equal(usageFeatureLabel('broadcast_translate'), USAGE_FEATURES.broadcast_translate.label)
assert.match(USAGE_FEATURES.broadcast_translate.label, /Broadcast email translation/)
assert.equal(usageStepLabel('broadcast_translate'), 'Translating a broadcast email')
console.log('✓ the AI translation: limit first, cost recorded as ours')

// ---------- Unsubscribing, and what the mail service tells us afterwards ----------
for (const name of ['unsubscribe.get.ts', 'unsubscribe.post.ts', 'resubscribe.post.ts', 'preferences.get.ts', 'preferences.post.ts']) {
  const code = read(`server/api/email/${name}`)
  assert.match(code, /rateLimit\(event, /, `${name} cannot be tried without end`)
  assert.ok(!/requireUser|requireStaff/.test(code), `${name} works without logging in`)
}
assert.match(read('server/api/email/unsubscribe.get.ts'), /unsubscribeFromBroadcasts\(/)
assert.match(read('server/api/email/unsubscribe.post.ts'), /unsubscribeFromBroadcasts\(/)
assert.match(read('server/api/email/resubscribe.post.ts'), /resubscribeToBroadcasts\(/)
const page = read('app/pages/unsubscribe.vue')
assert.match(page, /\/api\/email\/resubscribe/, 'the page has Undo')
assert.match(page, /noindex: true/)
for (const file of ['app/app.vue', 'server/routes/robots.txt.get.ts']) assert.match(read(file), /'\/unsubscribe', '\/email-preferences'/, `${file} keeps both pages out of search engines`)
assert.match(page, /path: '\/email-preferences', query: \{ token \}/, 'and leads on to the email preferences')

// The email preferences page: the same secret, no login. It shows, and changes, only whether that person gets broadcasts.
assert.match(read('server/api/email/preferences.get.ts'), /return emailPreferences\(token\)/)
assert.match(read('server/api/email/preferences.post.ts'), /await setEmailPreferences\(token, news\)/)
for (const name of ['preferences.get.ts', 'preferences.post.ts']) assert.match(read(`server/api/email/${name}`), /token: z\.string\(\)\.regex\(\/\^\[a-f0-9\]\{64\}\$\/\)/, `${name} takes nothing but a real secret`)
const prefsCode = service.slice(service.indexOf('// ---------- Email preferences'), service.indexOf('// ---------- What the mail service tells us afterwards'))
assert.match(prefsCode, /if \(!isBroadcastToken\(token\)\) return NO_PREFERENCES/, 'a made-up link never reaches the database')
assert.match(prefsCode, /news: !reason, locked: !!reason && reason !== 'unsubscribed'/, 'someone whose address bounced, or who marked an email as spam, cannot switch them back on here')
assert.match(prefsCode, /news \? await resubscribeToBroadcasts\(token\) : await unsubscribeFromBroadcasts\(token\)/, 'the switch does what the unsubscribe link and Undo do')
assert.match(prefsCode, /email: hiddenEmail\(person\.email\)/, 'the page never shows the whole address')
assert.ok(!/select\('[^']*token/.test(prefsCode), 'and never hands out a secret')
const prefsPage = read('app/pages/email-preferences.vue')
assert.match(prefsPage, /noindex: true/)
assert.match(prefsPage, /role="switch" :aria-checked="prefs\.news"/)
assert.match(prefsPage, /:disabled="busy \|\| test \|\| prefs\.locked"/, 'the page of a test email changes nothing')
assert.match(prefsPage, /to="\/app\/settings#reports"/, 'the reports are set where they always were')
assert.ok(!/requireUser|useUser\(/.test(prefsPage), 'no login is needed')
assert.ok(existsSync('app/pages/admin/inbox/index.vue') && existsSync('app/pages/admin/inbox/broadcasts/index.vue') && existsSync('app/pages/admin/inbox/broadcasts/[id].vue'))

const webhook = read('server/api/resend/webhook.post.ts')
assert.match(webhook, /BROADCAST_WEBHOOK_EVENTS\.includes\(payload\.type\)/)
assert.match(webhook, /await broadcastFeedback\(payload\.type, payload\.data\)/)
assert.ok(webhook.indexOf('if (!signed) throw') > 0 && webhook.indexOf('BROADCAST_WEBHOOK_EVENTS.includes') > webhook.indexOf('if (!signed) throw'), 'only after the call was proved to come from the mail service')
assert.match(service, /BROADCAST_WEBHOOK_EVENTS: readonly string\[\] = \['email\.bounced', 'email\.complained'\]/)
console.log('✓ unsubscribe, undo, email preferences, bounces and spam complaints')

// ---------- The page staff use ----------
const editor = read('app/components/admin/BroadcastEditor.vue')
assert.match(editor, /sandbox="allow-popups"/, 'the preview is shown in a locked frame')
assert.match(editor, /default-src \\'none\\'/, 'and can load nothing but pictures')
assert.match(editor, /:disabled="!audience\.total \|\| !sure"/, 'Send asks once more, with the number of people')
assert.match(editor, /:types="BROADCAST_COVER_TYPES"/, 'every photo in the library can be picked, a drawing cannot')
// The cover: made into the broadcast's own JPG the moment it is picked, so a draft, its preview, a test and the
// real email all show the same file, and Send has nothing left to prepare.
const save = admin.slice(admin.indexOf('export async function saveBroadcast'), admin.indexOf('export async function deleteBroadcast'))
assert.match(save, /made = media \? await makeCover\(db, base, id, media\) : null/, 'picking a cover makes the email\'s own copy')
assert.match(save, /change\.cover_url = made\?\.url \?\? null/, 'and the draft shows that copy')
assert.match(save, /await dropCover\(db, made\?\.path \?\? null\)/, 'a copy that was not saved is taken away again')
assert.ok(save.indexOf('await dropCover(db, old)') > save.indexOf('.update('), 'the earlier copy goes only after the new one is saved')
assert.match(admin, /const coverOf = \(row: Row\) => \(row\.cover_url \?/, 'what is shown is always the broadcast\'s own copy')
assert.match(admin, /broadcastCoverKept\(media\.content_type\)/)
assert.match(admin, /bucket\.upload\(path, jpg, \{ contentType: 'image\/jpeg'/)
const send = admin.slice(admin.indexOf('export async function sendBroadcast'), admin.indexOf('export async function cancelBroadcast'))
assert.ok(!/cover/i.test(send.replace(/\/\*\*[\s\S]*?\*\//g, '')), 'Send does not touch the cover: what was previewed is what goes out')
assert.match(admin.slice(admin.indexOf('export async function deleteBroadcast'), admin.indexOf('// ---------- Looking before sending')), /await dropCover\(db, coverPathOf\(/, 'a deleted draft takes its copy along')
assert.ok(!/\btx\(|\bphrase\(/.test(editor + read('app/components/admin/BroadcastList.vue') + read('app/components/admin/InboxTabs.vue') + read('app/components/admin/BroadcastTextEditor.vue') + read('app/components/admin/BroadcastWords.vue')), 'the admin area stays in plain English')
// The text and the footer are written in the box with buttons, one box per language.
assert.match(editor, /<AdminBroadcastTextEditor :key="`body-\$\{lang\}`" v-model="text\.body"/)
assert.match(editor, /<AdminBroadcastTextEditor :key="`footer-\$\{lang\}`" v-model="text\.footer" label="Footer" footer :broadcast-id="id"/)
assert.match(editor, /<AdminBroadcastTextEditor :key="`body-\$\{lang\}`" v-model="text\.body" label="Text" :broadcast-id="id"/)

// Pictures in the text: only the broadcast's own copies ever go out, and they are cleared away with it.
assert.match(admin, /if \(!picture\.src\.startsWith\(`\$\{base\}\/\$\{COVER_FOLDER\}\/`\)\) return 'A picture in the text comes from somewhere else/, 'a picture from anywhere else is refused when the draft is saved')
assert.match(save, /const typed = await withLibraryPictures\(db, base, id, input\.texts \?\? \{\}\)/, 'a typed library address becomes the picture when the draft is saved')
assert.match(save, /broadcastTextsProblem\(texts\) \?\? picturesProblem\(base, texts\)/)
assert.match(admin, /pasted && pasted\.url\.startsWith\(`\$\{base\}\/`\) \? await findMedia\(db, \{ fileName: pasted\.fileName \}\) : null/, 'only an address of our own library is looked up')
assert.match(admin, /if \(!found\.url\.startsWith\(`\$\{base\}\/`\)\) return Promise\.resolve\(null\)/)
assert.match(admin, /const name = `\$\{COVER_FOLDER\}\/\$\{pictureStart\(id\)\}\$\{randomBytes\(4\)\.toString\('hex'\)\}`/, 'each copy is kept under the broadcast it belongs to')
assert.match(admin, /bucket\.upload\(path, made\.data, \{ contentType: made\.type === 'png' \? 'image\/png' : 'image\/jpeg'/)
assert.match(admin.slice(admin.indexOf('export async function deleteBroadcast'), admin.indexOf('// ---------- Looking before sending')), /await dropPictures\(db, base, id\)/, 'a deleted draft takes its pictures along')
assert.match(send, /await dropPictures\(db, siteMediaBase\(event\), id, picturesIn\(texts\)\)/, 'Send keeps the pictures that are in the text and clears the rest')
assert.ok(!/dropPictures\(/.test(save), 'nothing is cleared while a draft is written: a picture may be in the box and not saved yet')
assert.match(admin, /filter\(f => f\.name\.startsWith\(pictureStart\(id\)\)\)/, 'and only ever this broadcast\'s own pictures, never its cover or the usual footer\'s')

// The usual footer: kept once, every new broadcast starts with it.
const create = admin.slice(admin.indexOf('export async function createBroadcast'), admin.indexOf('async function findMedia'))
assert.match(create, /const footer = \(await loadUsualFooter\(db\)\)\?\.texts\[UI_LANGUAGE_DEFAULT\] \?\? ''/)
assert.match(create, /texts: \{ \[UI_LANGUAGE_DEFAULT\]: \{ subject: '', body: '', footer \} \}/, 'a new draft starts with the usual footer')
const keep = admin.slice(admin.indexOf('export async function saveBroadcastFooter'), admin.indexOf('export async function forgetBroadcastFooter'))
assert.match(keep, /const footers = broadcastFootersToKeep\(readBroadcastTexts\(row\.texts\)\)/)
assert.match(keep, /if \(!src\.startsWith\(folder\) \|\| src\.startsWith\(folder \+ FOOTER_PICTURE_START\)\) continue/, 'a logo that is already the usual footer\'s is not copied again')
assert.match(keep, /await bucket\.copy\(src\.slice\(base\.length \+ 1\), path\)/, 'the logo gets a copy that does not go away with the draft')
assert.match(keep, /upsert\(\{ id: true, texts, saved_by_email: staff\.email/)
assert.match(admin, /console\.error\('\[broadcast\] usual footer:', error\.message\)\s+return null/, 'a broadcast never depends on the usual footer being readable')
assert.match(editor, /\$fetch<AdminBroadcast>\(`\$\{url\}\/usual-footer`, \{ method: 'PUT' \}\)/)
assert.match(editor, /text\.value\.footer = usualFooter\.value/, 'the usual footer can be put into any language\'s box, and changed there')
assert.match(read('supabase/migrations/20270129000100_broadcast_footer.sql'), /id\s+boolean primary key default true check \(id\)/, 'there is one usual footer')
assert.ok(!/<textarea/.test(editor), 'nobody has to type the signs')
assert.ok(!/\{\{ (english|readText)\.(body|footer) \}\}/.test(editor), 'and nobody is shown them: a text for reading has its looks')
console.log('✓ the page: locked preview, and a question before sending')

console.log('broadcast ok')
