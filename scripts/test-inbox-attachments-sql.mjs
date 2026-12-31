// Tries the files of Inbox replies against the real database and the real file storage. Run `npm run db:migrate` first.
//   npm run test:inbox-attachments-sql
// Part 1 (the table) runs inside one transaction that is ALWAYS rolled back, so nothing is kept.
// Part 2 (storage) uploads two tiny test files the way the browser does, reads them back the way the server does,
// and removes them again, also when a check fails. No email is sent and no question is touched.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_DB_URL
const api = (process.env.NUXT_SUPABASE_URL ?? '').replace(/\/$/, '')
const serviceKey = process.env.NUXT_SUPABASE_SERVICE_KEY
const anonKey = process.env.NUXT_SUPABASE_ANON_KEY
if (!url || url.includes('YOUR-') || !api || !serviceKey || !anonKey) {
  console.error('Set SUPABASE_DB_URL, NUXT_SUPABASE_URL, NUXT_SUPABASE_SERVICE_KEY and NUXT_SUPABASE_ANON_KEY in .env.')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
const BUCKET = 'inbox-attachments'
const TYPES = [
  'application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
]

class Rollback extends Error {}
/** Runs a statement that must be refused, without losing the transaction around it. */
async function refused(tx, what, run) {
  let failed = false
  try { await tx.savepoint(run) } catch { failed = true }
  assert.ok(failed, `${what} is refused`)
}

try {
  await sql.begin(async (tx) => {
    // ---------- Only the server can read or write ----------
    const [table] = await tx`select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'support_ticket_attachments'`
    assert.ok(table, 'run "npm run db:migrate" first: the support_ticket_attachments table is not there yet')
    assert.deepEqual([table.rls, table.policies], [true, 0], 'the files of a reply are server-only')
    console.log('✓ only the server can read or write the table')

    // ---------- A file waits, then belongs to a reply ----------
    const [{ id: sam }] = await tx`insert into public.staff_accounts (email, role) values ('attach-test-sam@example.invalid', 'support') returning id`
    const ticket = async () => (await tx`
      insert into public.support_tickets (email, message, topic, routed_to)
      values ('attach-test-asker@example.invalid', 'Can you send me my invoice?', 'billing', 'billing@postingexpress.ai') returning id`)[0].id
    const [asked, other] = [await ticket(), await ticket()]
    const reply = async to => (await tx`
      insert into public.support_ticket_replies (ticket_id, body, sent_from, staff_id, staff_email, staff_role)
      values (${to}, 'Here it is.', 'billing@postingexpress.ai', ${sam}, 'attach-test-sam@example.invalid', 'support') returning id`)[0].id
    const file = (over = {}) => ({
      ticket_id: asked, file_name: 'Invoice March.pdf', content_type: 'application/pdf', size_bytes: 1234,
      path: `${asked}/${randomUUID()}.pdf`, staff_id: sam, staff_email: 'attach-test-sam@example.invalid', ...over
    })
    const add = async over => (await tx`insert into public.support_ticket_attachments ${tx(file(over))} returning id, reply_id, path`)[0]

    const waiting = await add()
    assert.equal(waiting.reply_id, null, 'a file waits without a reply while the reply is being written')
    await add({ file_name: '請求書 3月.pdf', size_bytes: 10485760 })
    await refused(tx, 'a file over 10 MB', s => s`insert into public.support_ticket_attachments ${s(file({ size_bytes: 10485761 }))}`)
    await refused(tx, 'an empty file', s => s`insert into public.support_ticket_attachments ${s(file({ size_bytes: 0 }))}`)
    await refused(tx, 'a file without a name', s => s`insert into public.support_ticket_attachments ${s(file({ file_name: '   ' }))}`)
    await refused(tx, 'a name over 120 characters', s => s`insert into public.support_ticket_attachments ${s(file({ file_name: `${'x'.repeat(117)}.pdf` }))}`)
    await refused(tx, 'two files at the same place in storage', s => s`insert into public.support_ticket_attachments ${s(file({ path: waiting.path }))}`)
    await refused(tx, 'a file of a question that does not exist', s => s`insert into public.support_ticket_attachments ${s(file({ ticket_id: randomUUID() }))}`)
    await refused(tx, 'a file of a reply that does not exist', s => s`insert into public.support_ticket_attachments ${s(file({ reply_id: randomUUID() }))}`)

    const sent = await reply(asked)
    await tx`update public.support_ticket_attachments set reply_id = ${sent} where id = ${waiting.id}`
    const count = async (where) => (await tx`select count(*)::int as n from public.support_ticket_attachments where ticket_id = ${asked} and ${where}`)[0].n
    assert.deepEqual([await count(tx`reply_id is not null`), await count(tx`reply_id is null`)], [1, 1], 'one went out with the reply, one still waits')
    console.log('✓ a file waits in the reply box, then belongs to the reply it was sent with')

    // ---------- What goes with what ----------
    const elsewhere = await add({ ticket_id: other, reply_id: await reply(other) })
    await tx`delete from public.support_tickets where id = ${other}`
    assert.equal((await tx`select 1 from public.support_ticket_attachments where id = ${elsewhere.id}`).length, 0, 'files go with their question')
    assert.equal(await count(tx`true`), 2, 'and only with their own')
    await tx`delete from public.staff_accounts where id = ${sam}`
    const [kept] = await tx`select staff_id, staff_email from public.support_ticket_attachments where id = ${waiting.id}`
    assert.deepEqual([kept.staff_id, kept.staff_email], [null, 'attach-test-sam@example.invalid'], 'the files a removed staff member sent stay, with their name')
    await tx`delete from public.support_ticket_replies where id = ${sent}`
    assert.equal((await tx`select 1 from public.support_ticket_attachments where id = ${waiting.id}`).length, 0, 'a file goes with its reply')
    console.log('✓ files go with their question and their reply, and outlast the staff account')

    // ---------- Where the files are kept ----------
    const [bucket] = await tx`select public, file_size_limit, allowed_mime_types from storage.buckets where id = ${BUCKET}`
    assert.ok(bucket, 'the inbox-attachments bucket exists')
    assert.equal(bucket.public, false, 'nobody can open a file by its address')
    assert.equal(Number(bucket.file_size_limit), 10485760, 'nothing over 10 MB')
    assert.deepEqual([...bucket.allowed_mime_types].sort(), [...TYPES].sort(), 'documents and pictures, and nothing else')
    const policies = await tx`select policyname, qual, with_check from pg_policies where schemaname = 'storage' and tablename = 'objects'`
    for (const p of policies) assert.ok(!`${p.qual} ${p.with_check}`.includes(BUCKET), `no storage policy opens ${BUCKET} (${p.policyname})`)
    console.log('✓ the bucket is private, limited in size and kind')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    await sql.end()
    throw err
  }
}
await sql.end()
console.log('Rolled back: nothing was changed in the database.')

// ---------- A real upload, the way the browser does it ----------
const admin = createClient(api, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const visitor = createClient(api, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = admin.storage.from(BUCKET)
const folder = `zz-automatic-test-${Date.now()}`
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n')
// A 1 x 1 pixel PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const paths = { pdf: `${folder}/${randomUUID()}.pdf`, png: `${folder}/${randomUUID()}.png`, html: `${folder}/${randomUUID()}.pdf`, never: `${folder}/${randomUUID()}.pdf` }
/** Sends a file to a one-time address exactly as app/utils/siteUpload.ts does: no key, only the address. */
async function send(signedUrl, bytes, type) {
  const form = new FormData()
  form.append('cacheControl', '31536000')
  form.append('', new File([bytes], 'file', { type }))
  return fetch(signedUrl, { method: 'PUT', headers: { 'x-upsert': 'true' }, body: form })
}
const place = async (path) => {
  const ticket = await bucket.createSignedUploadUrl(path)
  assert.ifError(ticket.error)
  return ticket.data.signedUrl
}

try {
  for (const [path, bytes, type] of [[paths.pdf, pdf, 'application/pdf'], [paths.png, png, 'image/png']]) {
    const res = await send(await place(path), bytes, type)
    assert.ok(res.ok, `the upload of a ${type} file is accepted (${res.status} ${res.ok ? '' : await res.text()})`)
  }
  const page = await send(await place(paths.html), Buffer.from('<script>alert(1)</script>'), 'text/html')
  assert.ok(!page.ok, 'storage itself refuses a kind of file a reply cannot carry')
  const again = await send(await place(paths.png).catch(() => ''), png, 'image/png').catch(() => ({ ok: false }))
  assert.ok(!again.ok, 'a place that is taken cannot be written over')
  console.log('✓ the browser sends a file straight to storage, and only the kinds a reply can carry')

  // The way the server reads a file back before it emails it (filesToSend).
  const back = await bucket.download(paths.pdf)
  assert.ifError(back.error)
  assert.deepEqual(Buffer.from(await back.data.arrayBuffer()), pdf, 'the server reads back exactly what was sent')
  assert.ok((await bucket.download(paths.never)).error, 'a file that never arrived is not found')
  assert.ok((await bucket.download(paths.html)).error, 'and neither is one storage refused')
  console.log('✓ the server reads the file itself back from storage')

  // Nobody but the server: not by the address, not with the public key every browser has.
  const open = await fetch(`${api}/storage/v1/object/public/${BUCKET}/${paths.pdf}`)
  assert.ok(!open.ok, 'the file cannot be opened by its address')
  assert.ok((await visitor.storage.from(BUCKET).download(paths.pdf)).error, 'a visitor cannot download it')
  const listed = await visitor.storage.from(BUCKET).list(folder)
  assert.ok(listed.error || !listed.data?.length, 'a visitor cannot list the files')
  assert.ok((await visitor.storage.from(BUCKET).upload(`${folder}/visitor.pdf`, pdf, { contentType: 'application/pdf' })).error, 'a visitor cannot upload')
  assert.ok((await visitor.storage.from(BUCKET).createSignedUrl(paths.pdf, 60)).error, 'a visitor cannot make a download address')
  console.log('✓ the files are private')

  // The download address staff get, made the way ticketAttachmentUrl makes it: the file, saved under the name the
  // customer saw. A name in Japanese, or with signs that mean something in an address, must arrive as it is.
  for (const name of ['Invoice March.pdf', '請求書 3月.pdf', 'Q&A + 100% "final" #2.pdf']) {
    const signed = await bucket.createSignedUrl(paths.pdf, 60)
    assert.ifError(signed.error)
    const address = new URL(signed.data.signedUrl)
    address.searchParams.set('download', name)
    const res = await fetch(address)
    assert.ok(res.ok, `the download address works (${res.status})`)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), pdf)
    const how = res.headers.get('content-disposition') ?? ''
    assert.match(how, /^attachment/, 'the browser saves the file, it does not open it inside a page')
    const saved = how.match(/filename\*=UTF-8''([^;]+)/)
    assert.ok(saved, `the name is sent in the form every browser reads (${how})`)
    assert.equal(decodeURIComponent(saved[1]), name, 'the file is saved under its own name')
  }
  const plain = await bucket.createSignedUrl(paths.pdf, 60)
  assert.ok(!(await fetch(plain.data.signedUrl.replace(/token=[^&]+/, 'token=made-up'))).ok, 'an address that was not made by the server opens nothing')
  console.log('✓ staff download a file under its own name, through an address only the server can make')
} finally {
  const { error } = await bucket.remove(Object.values(paths))
  if (error) console.error(`Could not remove the test files in ${BUCKET}/${folder}: ${error.message}`)
  else console.log('The test files were removed again.')
}
console.log('All Inbox attachment database and storage checks passed.')
