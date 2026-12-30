// Checks the files staff send along with a reply from the admin Inbox: which kinds are taken, the limits, the name
// the customer sees, that a file must really be what its name says, and that the server, the database and the page
// keep to the same rules. No database and no network are used.
// Run: npm run test:inbox-attachments
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'inbox-attachments-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const read = path => readFileSync(path, 'utf8')

const a = await load('./shared/utils/inboxAttachments.ts', 'inboxAttachments')
const MB = 1024 * 1024
const type = ext => a.INBOX_ATTACH_TYPES.find(t => t.ext === ext)
const bytes = (...parts) => Uint8Array.from(parts.flatMap(p => (typeof p === 'string' ? [...Buffer.from(p, 'latin1')] : p)))

// ---------- Which kinds of file ----------
assert.deepEqual(a.INBOX_ATTACH_TYPES.map(t => t.ext), ['pdf', 'jpg', 'png', 'gif', 'webp', 'txt', 'csv', 'docx', 'xlsx', 'pptx'])
assert.equal(new Set(a.INBOX_ATTACH_TYPES.map(t => t.type)).size, a.INBOX_ATTACH_TYPES.length, 'every kind has its own content type')
for (const t of a.INBOX_ATTACH_TYPES) assert.ok(a.INBOX_ATTACH_ACCEPT.split(',').includes(`.${t.ext}`), `the file picker offers .${t.ext}`)
assert.ok(a.INBOX_ATTACH_ACCEPT.split(',').includes('.jpeg'))

assert.equal(a.attachTypeOf('Invoice March.PDF')?.ext, 'pdf', 'capital letters in the ending do not matter')
assert.equal(a.attachTypeOf('photo.jpeg')?.ext, 'jpg')
assert.equal(a.attachTypeOf('  report.docx ')?.ext, 'docx')
assert.equal(a.attachTypeOf('prices.csv', 'application/vnd.ms-excel')?.ext, 'csv', 'the end of the name decides, not what the browser calls the file')
assert.equal(a.attachTypeOf('clipboard', 'image/png')?.ext, 'png', 'a pasted picture without an ending is known by what the browser says')
assert.equal(a.attachTypeOf('notes', 'text/plain; charset=utf-8')?.ext, 'txt')
for (const name of ['setup.exe', 'macro.docm', 'old.doc', 'sheet.xls', 'archive.zip', 'drawing.svg', 'page.html', 'script.js', 'run.bat', 'movie.mp4', 'noending', '.pdf.exe']) {
  assert.equal(a.attachTypeOf(name, 'application/octet-stream'), undefined, `${name} cannot be attached`)
  assert.match(a.attachFileProblem(name, 1000, ''), /cannot be attached\. A reply can carry PDF, JPG/, `${name}: the person is told which files can go`)
}
for (const t of a.INBOX_ATTACH_TYPES) assert.ok(new RegExp(`\\b${t.ext}\\b`, 'i').test(a.INBOX_ATTACH_TYPE_WORDS), `the list of kinds the person is shown names ${t.ext}`)
console.log('✓ documents and pictures only: no programs, archives, macros or SVG')

// ---------- The limits ----------
assert.deepEqual([a.INBOX_ATTACH_MAX_FILES, a.INBOX_ATTACH_MAX_BYTES, a.INBOX_ATTACH_TOTAL_BYTES], [5, 10 * MB, 15 * MB])
// Resend takes 40 MB per email, counted after the files grew by a third on their way. Most mailboxes stop at 20 to 25 MB.
assert.ok(a.INBOX_ATTACH_TOTAL_BYTES * 4 / 3 <= 20 * MB, 'all the files of a reply fit in an email every mail service takes')
assert.ok(a.INBOX_ATTACH_MAX_BYTES <= a.INBOX_ATTACH_TOTAL_BYTES)
assert.equal(a.attachFileProblem('a.pdf', 10 * MB), '')
assert.ok(a.attachFileProblem('a.pdf', 10 * MB + 1), 'one byte more is too large')
assert.match(a.attachFileProblem('big.pdf', 12 * MB), /^"big\.pdf" is 12 MB\. A file can be 10 MB at most\.$/)
assert.equal(a.attachFileProblem('a.pdf', 0), '"a.pdf" is empty.')
assert.equal(a.attachFileProblem('a.pdf', Number.NaN), '"a.pdf" is empty.', 'a size that is not a number is not a file')
assert.equal(a.attachListProblem([]), '')
assert.equal(a.attachListProblem([5 * MB, 5 * MB, 5 * MB]), '', '15 MB together is still fine')
assert.equal(a.attachListProblem([1, 1, 1, 1, 1]), '')
assert.equal(a.attachListProblem([1, 1, 1, 1, 1, 1]), 'One reply can carry 5 files at most.')
assert.match(a.attachListProblem([8 * MB, 8 * MB]), /^The files are 16 MB together\. One reply can carry 15 MB at most/)
console.log('✓ 5 files, 10 MB each, 15 MB together')

// ---------- The name the customer sees ----------
assert.equal(a.cleanAttachName('Invoice March.PDF', type('pdf')), 'Invoice March.pdf')
assert.equal(a.cleanAttachName('photo.JPEG', type('jpg')), 'photo.jpg')
assert.equal(a.cleanAttachName('請求書 3月.pdf', type('pdf')), '請求書 3月.pdf', 'a name in any language is kept')
assert.equal(a.cleanAttachName('..\\..\\etc/passwd.txt', type('txt')), 'etc passwd.txt', 'no way out of the folder')
assert.equal(a.cleanAttachName('a:b*c?"d"<e>|f.png', type('png')), 'a b c d e f.png', 'signs a file name cannot have become spaces')
assert.equal(a.cleanAttachName('line\nbreak\t.csv', type('csv')), 'line break.csv')
assert.equal(a.cleanAttachName('invoice\u202Efdp.exe.pdf', type('pdf')), 'invoice fdp.exe.pdf', 'a name cannot be written backwards to hide its real ending')
assert.equal(a.cleanAttachName('clipboard', type('png')), 'clipboard.png', 'a name without an ending gets the one of its kind')
assert.equal(a.cleanAttachName('.pdf', type('pdf')), 'file.pdf', 'a name with nothing in front of the ending gets one')
assert.equal(a.cleanAttachName('   ', type('txt')), 'file.txt')
const long = a.cleanAttachName(`${'長'.repeat(300)}.docx`, type('docx'))
assert.equal([...long].length, a.INBOX_ATTACH_NAME_MAX)
assert.ok(long.endsWith('.docx'), 'a long name is cut in front of its ending, never through it')
console.log('✓ the customer sees the person\'s own file name, made safe')

// ---------- A file must be what its name says ----------
const pdf = bytes('%PDF-1.7\n')
const exe = bytes('MZ', [0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff])
const zip = bytes('PK', [3, 4, 20, 0, 6, 0], '[Content_Types].xml')
const good = {
  pdf, jpg: bytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF'), png: bytes([0x89], 'PNG\r\n', [0x1a], '\n'), gif: bytes('GIF89a'),
  webp: bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 '), txt: bytes('Hello, how can we help?'), csv: bytes('name,price\nPro,99\n'),
  docx: zip, xlsx: zip, pptx: zip
}
for (const t of a.INBOX_ATTACH_TYPES) {
  assert.equal(a.attachLooksLike(t, good[t.ext]), true, `a real ${t.ext} passes`)
  assert.equal(a.attachLooksLike(t, exe), false, `a program named .${t.ext} is refused`)
  assert.equal(a.attachLooksLike(t, new Uint8Array(0)), false, `an empty .${t.ext} is refused`)
}
assert.equal(a.attachLooksLike(type('pdf'), zip), false)
assert.equal(a.attachLooksLike(type('docx'), pdf), false)
assert.equal(a.attachLooksLike(type('png'), good.jpg), false, 'one kind of picture is not another')
assert.equal(a.attachLooksLike(type('txt'), bytes([0xef, 0xbb, 0xbf], 'caf', [0xc3, 0xa9])), true, 'text in any language is text')
assert.equal(a.attachLooksLike(type('csv'), bytes([0xff, 0xfe], 'a', [0], ',', [0], 'b', [0])), true, 'Excel\'s "Unicode text" is two-byte text, marked at its start')
assert.equal(a.attachLooksLike(type('csv'), bytes('a', [0], ',', [0], 'b', [0])), false, 'zero bytes without that mark are not text')
const lateZero = new Uint8Array(a.INBOX_ATTACH_HEAD_BYTES + 10).fill(65)
lateZero[100] = 0
assert.equal(a.attachLooksLike(type('txt'), lateZero), false, 'the whole start of the file is read, not only its first bytes')
console.log('✓ a program cannot travel under a document\'s name')

assert.equal(a.attachedNote([]), '')
assert.equal(a.attachedNote(['a.pdf']), '[1 file was attached to this reply: a.pdf]')
assert.equal(a.attachedNote(['a.pdf', 'b.png']), '[2 files were attached to this reply: a.pdf, b.png]')

// ---------- The database and storage keep to the same rules ----------
const sql = read('supabase/migrations/20270130000100_inbox_attachments.sql')
assert.match(sql, /create table public\.support_ticket_attachments \(/)
assert.match(sql, /ticket_id\s+uuid not null references public\.support_tickets on delete cascade/, 'files go with their question')
assert.match(sql, /reply_id\s+uuid references public\.support_ticket_replies on delete cascade/, 'a file can wait without a reply')
assert.match(sql, /alter table public\.support_ticket_attachments enable row level security;/)
assert.ok(!/create policy/.test(sql), 'server-only: nobody reads the files of a reply through the public API')
assert.match(sql, new RegExp(`check \\(size_bytes between 1 and ${a.INBOX_ATTACH_MAX_BYTES}\\)`), 'the table has the same size limit')
assert.match(sql, new RegExp(`char_length\\(btrim\\(file_name\\)\\) between 1 and ${a.INBOX_ATTACH_NAME_MAX}\\b`), 'and the same longest name')
const bucket = sql.match(/insert into storage\.buckets \(id, name, public, file_size_limit, allowed_mime_types\)\s*values \(\s*'([^']+)', '([^']+)', (\w+), (\d+),\s*array\[([^\]]+)\]/)
assert.ok(bucket, 'the migration makes the bucket')
assert.deepEqual([bucket[1], bucket[2], bucket[3], Number(bucket[4])], [a.INBOX_ATTACH_BUCKET, a.INBOX_ATTACH_BUCKET, 'false', a.INBOX_ATTACH_MAX_BYTES], 'a private bucket with the same size limit')
assert.deepEqual([...bucket[5].matchAll(/'([^']+)'/g)].map(m => m[1]), a.INBOX_ATTACH_TYPES.map(t => t.type), 'storage takes exactly the kinds the page offers')
console.log('✓ the table and the bucket have the same limits, and are private')

// ---------- The server ----------
const api = 'server/api/admin/inbox/[id]/attachments'
assert.match(read(join(api, 'index.post.ts')), /requireStaff\(event, 'inbox\.view'\)[^]*rateLimit\(event, 'admin-inbox-attach', 40, 60_000\)[^]*validateBody\(event, ticketAttachSchema\)[^]*adminRouteId\(event\)/, 'staff login first, then the limit per network, then the work')
for (const file of ['[file].get.ts', '[file].delete.ts']) {
  assert.match(read(join(api, file)), /requireStaff\(event, 'inbox\.view'\)[^]*adminRouteId\(event\), adminRouteId\(event, 'file'\)/, `${file}: staff only, and only ids are taken from the address`)
}
const service = read('server/services/admin/inbox.ts')
const part = (from, to) => service.slice(service.indexOf(from), service.indexOf(to))
const start = part('export async function startTicketAttachment', 'export async function removeTicketAttachment')
const remove = part('export async function removeTicketAttachment', 'export async function ticketAttachmentUrl')
const download = part('export async function ticketAttachmentUrl', 'interface FileToSend')
const toSend = part('async function filesToSend', 'export async function replyToTicket')
const reply = part('export async function replyToTicket', 'export async function forwardTicket')
for (const [name, text] of [['attaching', start], ['removing', remove], ['downloading', download], ['replying', reply]]) {
  assert.ok(text.length > 300, `${name} is there`)
  assert.match(text, /^[^\n]*\n\s*(const \{ ticket, inbox \} = )?await loadTicket\(event, staff, id\)/, `${name}: the mailbox is checked before anything else`)
}
assert.match(start, /attachFileProblem\(input\.name, input\.sizeBytes, input\.contentType\)[^]*path: `\$\{id\}\/\$\{fileId\}\.\$\{type\.ext\}`[^]*createSignedUploadUrl\(row\.path\)/, 'a file that cannot go gets no address, and the address is the server\'s own, never the person\'s file name')
assert.match(start, /file_name: cleanAttachName\(input\.name, type\), content_type: type\.type/)
assert.match(remove, /\.eq\('id', fileId\)\.eq\('ticket_id', id\)\.eq\('staff_id', staff\.id\)\.is\('reply_id', null\)/, 'only your own file, and only before it was sent')
assert.match(download, /\.eq\('id', fileId\)\.eq\('ticket_id', id\)[^]*createSignedUrl\(row\.path, 60\)[^]*address\.searchParams\.set\('download', row\.file_name\)/, 'a file of another question is not found, the address works for a minute, and the browser saves the file instead of opening it')
assert.match(toSend, /\.in\('id', ids\)\.eq\('ticket_id', ticketId\)\.eq\('staff_id', staff\.id\)\.is\('reply_id', null\)/, 'a file goes out once, with a reply to its own question, by the person who attached it')
assert.match(toSend, /bucket\.download\(row\.path\)[^]*bytes\.length > INBOX_ATTACH_MAX_BYTES[^]*!attachLooksLike\(type, bytes\)[^]*attachListProblem\(files\.map\(f => f\.bytes\.length\)\)/, 'the server reads the files back and checks what really arrived')
assert.ok(!/input\.sizeBytes|size_bytes/.test(toSend), 'never what the browser said about them')
assert.match(reply, /const files = await filesToSend\(event, staff, id, input\.attachments\)[^]*await sendTicketReplyEmail\(event, \{[^]*files: files\.map\(f => \(\{ filename: f\.row\.file_name, content: f\.bytes \}\)\)[^]*from\('support_ticket_replies'\)[^]*\.update\(\{ reply_id: replyId, size_bytes: f\.bytes\.length \}\)/, 'checked first, then emailed, then kept with the reply')
assert.match(service, /attachments: z\.array\(z\.uuid\(\)\)\.max\(INBOX_ATTACH_MAX_FILES,/)
assert.match(service, /\.eq\('ticket_id', ticketId\)\.not\('reply_id', 'is', null\)/, 'a file that was never sent is not shown in the conversation')
assert.match(read('server/services/email.service.ts'), /\.\.\.\(t\.files\?\.length \? \{ attachments: t\.files\.map\(f => \(\{ filename: f\.filename, content: f\.content\.toString\('base64'\) \}\)\) \} : \{\}\)/)
console.log('✓ the server checks the mailbox, then the files themselves, and only then emails them')

// ---------- The page ----------
const page = read('app/pages/admin/inbox/index.vue')
assert.match(page, /<AdminInboxReplyFiles ref="filesBox" v-model="replyFiles" :ticket-id="viewing\.id" :disabled="sending" \/>/)
assert.match(page, /if \(filesUploading\.value\) \{ replyError\.value = [^\n]*return \}\s*\n\s*if \(replyFiles\.value\.some\(f => f\.state === 'failed'\)\) \{ replyError\.value = [^\n]*return \}/, 'a reply is not sent while a file is on its way, or with one that failed')
assert.match(page, /:disabled="sending \|\| translatingReply \|\| filesUploading \|\| !replyText\.trim\(\)"/)
assert.match(page, /:href="`\/api\/admin\/inbox\/\$\{viewing\.id\}\/attachments\/\$\{f\.id\}`"/, 'the files of a sent reply can be downloaded from the conversation')
assert.match(page, /files: replyFiles\.value \}\)/, 'files stay with a half-written reply')
const box = read('app/components/admin/InboxReplyFiles.vue')
assert.match(box, /attachFileProblem\(file\.name, file\.size, file\.type\) \|\| attachListProblem\(/, 'a file that cannot go is refused before anything is uploaded')
const upload = read('app/utils/inboxAttach.ts')
assert.match(upload, /await sendToStorage\(place\.url, file, place\.attachment\.contentType,/, 'the file goes straight to storage, not through our server')
assert.ok(!/FormData|readMultipartFormData/.test(read(join(api, 'index.post.ts')) + service), 'the server never receives the bytes (Vercel refuses bodies over 4.5 MB)')
console.log('✓ the Inbox page attaches, shows and downloads the files')

console.log('All Inbox attachment checks passed.')
