// Tries the Website section against the real database and the real file storage. Run `npm run db:migrate` first.
//   npm run test:website-sql
// Part 1 (tables) runs inside one transaction that is ALWAYS rolled back, so nothing is kept.
// Part 2 (storage) uploads one tiny test picture the way the browser does, checks it, renames it and removes it again.
// Part 3 runs the server's own code from upload to delete. For a few seconds its test files are in the library;
// they are all named "zz-automatic-test-…" and are removed at the end, also when a check fails.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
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
const BUCKET = 'site-media'
const TABLES = ['site_media_folders', 'site_media', 'site_page_content', 'site_page_history', 'site_slots']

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
    for (const table of TABLES) {
      const [row] = await tx`select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = ${table}`
      assert.ok(row, `run "npm run db:migrate" first: the ${table} table is not there yet`)
      assert.equal(row.rls, true, `${table}: Row Level Security is on`)
      assert.equal(row.policies, 0, `${table}: no policy lets a visitor or customer in`)
    }
    console.log('✓ only the server can read or write the Website tables')

    // ---------- Folders ----------
    const [top] = await tx`insert into site_media_folders (name) values ('Zz Test Folder') returning id`
    const [inner] = await tx`insert into site_media_folders (name, parent_id) values ('Inner', ${top.id}) returning id`
    await refused(tx, 'a second folder with the same name in the same place', s => s`insert into site_media_folders (name) values ('zz test folder')`)
    await tx`insert into site_media_folders (name, parent_id) values ('Zz Test Folder', ${top.id})` // the same name somewhere else is fine
    await refused(tx, 'a folder without a name', s => s`insert into site_media_folders (name) values ('   ')`)
    await refused(tx, 'deleting a folder that has a folder in it', s => s`delete from site_media_folders where id = ${top.id}`)

    // ---------- Files ----------
    const file = name => ({ file_name: name, kind: 'image', content_type: 'image/webp' })
    const [media] = await tx`insert into site_media ${tx({ ...file('zz-test-picture.webp'), folder_id: inner.id })} returning id, status, version, alt, widths`
    assert.deepEqual([media.status, media.version, media.alt, media.widths], ['pending', 1, '', []], 'a new file starts as an unfinished upload')
    await refused(tx, 'two files with the same name', s => s`insert into site_media ${s(file('zz-test-picture.webp'))}`)
    for (const bad of ['Zz Test.webp', 'zz test.webp', 'zz-test.exe', 'zz-test', '../zz-test.webp', 'w640/zz-test.webp', 'zz-test.webp.php', `${'z'.repeat(90)}.webp`]) {
      await refused(tx, `the file name "${bad.slice(0, 30)}"`, s => s`insert into site_media ${s(file(bad))}`)
    }
    await refused(tx, 'an unknown kind', s => s`insert into site_media ${s({ ...file('zz-test-kind.webp'), kind: 'program' })}`)
    await refused(tx, 'alt text over 300 characters', s => s`update site_media set alt = ${'x'.repeat(301)} where id = ${media.id}`)
    await refused(tx, 'deleting a folder that has a file in it', s => s`delete from site_media_folders where id = ${inner.id}`)

    // ---------- Picture spots ----------
    await tx`insert into site_slots (slot, media_id, updated_by) values ('zz-test-spot', ${media.id}, 'test@example.com')`
    await refused(tx, 'the same spot twice', s => s`insert into site_slots (slot, media_id) values ('zz-test-spot', ${media.id})`)
    for (const bad of ['Zz Spot', 'zz_spot', '-zz-spot', 'zz--spot', 'z'.repeat(61)]) await refused(tx, `the spot "${bad.slice(0, 20)}"`, s => s`insert into site_slots (slot, media_id) values (${bad}, ${media.id})`)
    await refused(tx, 'a spot showing a file that does not exist', s => s`insert into site_slots (slot, media_id) values ('zz-test-spot-2', '11111111-2222-4333-8444-555555555555')`)
    await refused(tx, 'a spot showing nothing', s => s`insert into site_slots (slot) values ('zz-test-spot-3')`)
    await refused(tx, 'deleting a file a spot shows', s => s`delete from site_media where id = ${media.id}`)
    await tx`delete from site_slots where slot = 'zz-test-spot'`
    console.log('✓ a picture spot shows one existing file, which cannot be deleted meanwhile')

    await tx`delete from site_media where id = ${media.id}`
    await tx`delete from site_media_folders where id = ${inner.id}`
    console.log('✓ folders and file names follow the rules')

    // ---------- Page text ----------
    await tx`insert into site_page_content (path, live, updated_by) values ('/zz-test-page', ${tx.json({ title: 'A test title for a page' })}, 'test@example.com')`
    const [page] = await tx`select live, draft from site_page_content where path = '/zz-test-page'`
    assert.deepEqual(page.live, { title: 'A test title for a page' })
    assert.equal(page.draft, null)
    await refused(tx, 'the same page twice', s => s`insert into site_page_content (path) values ('/zz-test-page')`)
    for (const bad of ['zz-test', '/Zz', '/zz test', "/zz'--", `/${'z'.repeat(160)}`]) await refused(tx, `the address "${bad.slice(0, 20)}"`, s => s`insert into site_page_content (path) values (${bad})`)
    await tx`insert into site_page_history (path, content, saved_by) values ('/zz-test-page', ${tx.json({ title: 'Older' })}, 'test@example.com')`
    console.log('✓ page text is kept per address')

    // ---------- Where the files are kept ----------
    const [bucket] = await tx`select public, file_size_limit, allowed_mime_types from storage.buckets where id = ${BUCKET}`
    assert.ok(bucket, 'the site-media bucket exists')
    assert.equal(bucket.public, true, 'the website can show the files')
    assert.equal(Number(bucket.file_size_limit), 52428800, 'nothing over 50 MB')
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/svg+xml', 'video/mp4', 'video/webm', 'application/pdf']) assert.ok(bucket.allowed_mime_types.includes(type), `${type} is allowed`)
    assert.equal(bucket.allowed_mime_types.length, 9, 'and nothing else')
    // Visitors can open a file they know the address of, but nothing lets them list, add, change or remove files.
    const policies = await tx`select policyname, qual, with_check from pg_policies where schemaname = 'storage' and tablename = 'objects'`
    for (const p of policies) assert.ok(!`${p.qual} ${p.with_check}`.includes(BUCKET), `no storage policy opens ${BUCKET} (${p.policyname})`)
    console.log('✓ the bucket is public to read, limited in size and kind, and closed to writing')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    await sql.end()
    throw err
  }
}
await sql.end()

// ---------- A real upload, the way the browser does it ----------
const admin = createClient(api, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const visitor = createClient(api, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = admin.storage.from(BUCKET)
// A 1 x 1 pixel PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const stamp = Date.now()
const name = `zz-automatic-test-${stamp}.png`
const renamed = `zz-automatic-test-${stamp}-renamed.png`
const copy = `w640/${name}`
const publicUrl = path => `${api}/storage/v1/object/public/${BUCKET}/${path}`
/** Sends a file to a one-time address exactly as app/utils/siteUpload.ts does: no key, only the address. */
async function send(signedUrl, bytes, type) {
  const form = new FormData()
  form.append('cacheControl', '31536000')
  form.append('', new File([bytes], 'file', { type }))
  return fetch(signedUrl, { method: 'PUT', headers: { 'x-upsert': 'true' }, body: form })
}

try {
  // A visitor (the public key every browser has) cannot upload, even knowing the bucket's name.
  const sneaky = await visitor.storage.from(BUCKET).upload(`zz-visitor-${stamp}.png`, png, { contentType: 'image/png' })
  assert.ok(sneaky.error, 'a visitor cannot upload')
  const listed = await visitor.storage.from(BUCKET).list()
  assert.ok(listed.error || !listed.data?.length, 'a visitor cannot list the files')

  for (const path of [name, copy]) {
    const ticket = await bucket.createSignedUploadUrl(path, { upsert: true })
    assert.ifError(ticket.error)
    const res = await send(ticket.data.signedUrl, png, 'image/png')
    assert.ok(res.ok, `the upload to ${path} is accepted (${res.status} ${res.ok ? '' : await res.text()})`)
  }
  const info = await bucket.info(name)
  assert.ifError(info.error)
  const size = Number(info.data.size ?? info.data.metadata?.size)
  assert.equal(size, png.length, 'storage reports the size the server checks')
  assert.equal((await bucket.info(`zz-not-there-${stamp}.png`)).data, null, 'a file that never arrived is not found')

  const shown = await fetch(publicUrl(name))
  assert.equal(shown.status, 200, 'the website can show the file')
  assert.equal(shown.headers.get('content-type'), 'image/png')
  assert.match(shown.headers.get('cache-control') ?? '', /max-age=31536000/, 'browsers may keep it for a year')
  assert.deepEqual(Buffer.from(await shown.arrayBuffer()), png, 'exactly what was sent')
  assert.equal((await fetch(publicUrl(copy))).status, 200, 'and its smaller copy')
  const download = await fetch(`${publicUrl(name)}?download=${encodeURIComponent(name)}`)
  assert.match(download.headers.get('content-disposition') ?? '', /attachment/, 'the Download button saves the file instead of opening it')
  await download.arrayBuffer()

  // Storage itself refuses what the library does not take, whatever the browser claims.
  const html = await bucket.createSignedUploadUrl(`zz-automatic-test-${stamp}.html`, { upsert: true })
  assert.ifError(html.error)
  const refusedKind = await send(html.data.signedUrl, Buffer.from('<script>alert(1)</script>'), 'text/html')
  assert.ok(!refusedKind.ok, 'a web page is refused by storage')
  // A one-time address only works for its own file.
  const other = await bucket.createSignedUploadUrl(`zz-automatic-test-${stamp}-other.png`, { upsert: true })
  const wrongPlace = await send(other.data.signedUrl.replace(`-other.png`, `-elsewhere.png`), png, 'image/png')
  assert.ok(!wrongPlace.ok, 'an upload address cannot be pointed at another file')

  // Replacing: the same address takes a new file.
  const again = await bucket.createSignedUploadUrl(name, { upsert: true })
  assert.ifError(again.error)
  const bigger = Buffer.concat([png, Buffer.alloc(0)])
  assert.ok((await send(again.data.signedUrl, bigger, 'image/png')).ok, 'a file can be replaced at the same address')

  // Renaming: the file moves, the old address stops working.
  assert.ifError((await bucket.move(name, renamed)).error)
  assert.equal((await fetch(`${publicUrl(renamed)}?t=${stamp}`)).status, 200, 'the new name works')
  assert.equal((await bucket.info(name)).data, null, 'the old name is gone')
  console.log('✓ upload, show, download, replace and rename work against the real storage')
} finally {
  const { error } = await bucket.remove([name, renamed, copy, `zz-automatic-test-${stamp}.html`, `zz-automatic-test-${stamp}-other.png`, `zz-automatic-test-${stamp}-elsewhere.png`, `zz-visitor-${stamp}.png`])
  if (error) console.error('Could not remove the test files:', error.message)
}
for (const path of [name, renamed, copy]) assert.equal((await bucket.info(path)).data, null, `${path} was removed again`)
console.log('✓ the test files were removed')

// ---------- The server's own code, from upload to delete ----------
// The real code in server/services/admin/website.ts runs here against the real database and storage, with a made-up
// staff member. Everything it makes is named "zz-automatic-test" and is removed at the end (also when a check fails).
// The page it changes is a made-up guide address that no visitor can open, so the public website is never touched.
const work = join(process.cwd(), 'node_modules', '.cache', 'website-test')
mkdirSync(work, { recursive: true })
const here = p => join(process.cwd(), p).replace(/\\/g, '/')
const GUIDE = '/learn/zz-automatic-test-guide'
const SPOT = 'zz-automatic-test-spot'
// The server code uses these without importing them (Nuxt hands them out). Here each one is named, one by one.
// The real list of picture spots is left out: the test has one made-up spot of its own (below), which the public
// website does not know, so no real page ever shows a test picture.
const OWN_SPOTS = ['SITE_SLOTS', 'siteSlot', 'siteSlotsOn']
const shared = []
for (const file of ['shared/utils/siteMedia.ts', 'shared/utils/sitePages.ts', 'shared/utils/siteSlots.ts', 'shared/utils/pageText.ts']) {
  const out = join(work, `${file.split('/').pop()}.mjs`)
  await build({ entryPoints: [file], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  shared.push(`export { ${Object.keys(await import(`${pathToFileURL(out).href}?${stamp}`)).filter(n => !OWN_SPOTS.includes(n)).join(', ')} } from '${here(file)}'`)
}
writeFileSync(join(work, 'globals.ts'), `
import { createClient } from '@supabase/supabase-js'
import { createError } from 'h3'
export { createError }
${shared.join('\n')}
export const useRuntimeConfig = () => ({ supabase: { url: process.env.NUXT_SUPABASE_URL } })
export const isSupabaseConfigured = () => true
export const useAdminSupabase = () => createClient(process.env.NUXT_SUPABASE_URL, process.env.NUXT_SUPABASE_SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
export const dbError = (error, context) => { throw new Error(context + ': ' + error?.message) }
export const audit = []
export const logAdmin = async (_event, _staff, action, _target, detail) => { audit.push({ action, detail }) }
export const SITE_SLOTS = [{ id: '${SPOT}', name: 'A spot that only exists in this test', pages: ['${GUIDE}'], original: { file: '/images/zz-automatic-test.jpg' }, fileName: 'zz-automatic-test-copy', alt: 'A test picture' }]
export const siteSlot = id => SITE_SLOTS.find(s => s.id === id)
export const siteSlotsOn = path => SITE_SLOTS.filter(s => s.pages.includes(path))
// The same for the visible text of the pages: the real lists (shared/utils/pageTexts.ts) are left out, and the
// made-up guide gets a small list of text of its own. The home page's text is never touched by this test.
import { pageLine as line, pageParagraph as paragraph, pageList as list, pageLines as lines, pageColumn as column } from '${here('shared/utils/pageText.ts')}'
import { cleanPagePath as cleanPath } from '${here('shared/utils/sitePages.ts')}'
export const PAGE_TEXTS = [{
  path: '${GUIDE}', values: { number: 'a number the page fills in' },
  sections: [
    { id: 'top', name: 'Top', fields: [line('title', 'Heading', 'Original heading'), paragraph('intro', 'Intro', 'Original intro.')] },
    { id: 'lists', name: 'Lists', fields: [
      list('faqs', 'Questions', 'question', [column('q', 'Question'), column('a', 'Answer', 'text')], [{ q: 'Q1?', a: 'A1.' }]),
      lines('steps', 'Steps', 'step', ['One', 'Two'], { fixed: true })
    ] }
  ]
}]
export const pageTextDef = path => PAGE_TEXTS.find(d => d.path === cleanPath(path))
`)
// The guides in content/learn are read through Nuxt, which is not running here: one made-up guide stands in for them.
writeFileSync(join(work, 'content.ts'), `
const guides = [{ path: '${GUIDE}', title: 'A guide that only exists in this test', description: 'It stands in for the guides in content/learn while the test runs.', takeaways: [] }]
export const queryCollection = () => {
  let found = guides
  const q = { path: p => { found = guides.filter(g => g.path === p); return q }, select: () => q, first: async () => found[0] ?? null, all: async () => found }
  return q
}
`)
writeFileSync(join(work, 'no-translation.ts'), 'export const translatePublished = async () => undefined\n')
await build({
  stdin: { contents: `export * from '${here('server/services/admin/website.ts')}'; export { sitePageSaved, forgetSitePages } from '${here('server/services/site-content.ts')}'; export { audit } from '${here('node_modules/.cache/website-test/globals.ts')}'`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: join(work, 'bundle.mjs'), logLevel: 'error',
  inject: [join(work, 'globals.ts')], alias: { '@nuxt/content/server': join(work, 'content.ts') },
  // Publishing also has AI translate the change into the website's other languages (server/services/admin/siteTranslate.ts).
  // That costs money and is not what this test is about, so here it is switched off: a publish translates nothing.
  plugins: [{ name: 'no-translation', setup(b) { b.onResolve({ filter: /^\.\/siteTranslate$/ }, () => ({ path: join(work, 'no-translation.ts') })) } }]
})
const s = await import(`${pathToFileURL(join(work, 'bundle.mjs')).href}?${stamp}`)
const event = {}
const staff = { id: '00000000-0000-0000-0000-000000000000', email: 'automatic-test@postingexpress.ai', role: 'super_admin' }
const check = (schema, input) => schema.parse(input)
/** The message and status code of a request the server must refuse. */
async function refusedBy(run) {
  try { await run() } catch (err) { return { status: err.statusCode, message: err.message } }
  assert.fail('this should have been refused')
}
const putTo = async (ticket, widths = ticket.uploads.map(u => u.width)) => {
  for (const u of ticket.uploads.filter(u => widths.includes(u.width))) assert.ok((await send(u.url, png, 'image/png')).ok, `upload of ${ticket.fileName} (${u.width || 'itself'})`)
}
const gone = async path => (await bucket.info(path)).data === null
const madeFiles = []
const madeFolders = []
const db = admin

try {
  // Folders.
  const folder = await s.addSiteFolder(event, staff, check(s.siteFolderSchema, { name: `Zz automatic test ${stamp}`, parentId: null }))
  madeFolders.push(folder.id)
  assert.equal((await refusedBy(() => s.addSiteFolder(event, staff, check(s.siteFolderSchema, { name: `ZZ AUTOMATIC TEST ${stamp}`, parentId: null })))).status, 409, 'the same folder name twice')
  let parent = folder.id
  for (let depth = 2; depth <= 4; depth++) {
    const inner = await s.addSiteFolder(event, staff, check(s.siteFolderSchema, { name: `Level ${depth}`, parentId: parent }))
    madeFolders.push(inner.id)
    parent = inner.id
  }
  assert.equal((await refusedBy(() => s.addSiteFolder(event, staff, check(s.siteFolderSchema, { name: 'Level 5', parentId: parent })))).status, 422, 'folders stop at four levels')
  assert.throws(() => check(s.siteFolderSchema, { name: 'a/b', parentId: null }), 'a slash in a folder name')
  const renamedFolder = await s.renameSiteFolder(event, staff, folder.id, check(s.siteFolderRenameSchema, { name: `Zz automatic test ${stamp} renamed` }))
  assert.equal(renamedFolder.name, `Zz automatic test ${stamp} renamed`)
  console.log('✓ server: folders')

  // Upload: name cleaned, copies only where the picture is wide enough, nothing listed before it has arrived.
  const upload = input => check(s.siteUploadSchema, { contentType: 'image/png', sizeBytes: png.length, width: 1400, height: 900, widths: [1280, 640], alt: '', folderId: null, ...input })
  const ticket = await s.startSiteUpload(event, staff, upload({ name: `Zz Automatic Test ${stamp} (Final).PNG`, alt: 'A test picture', folderId: folder.id }))
  madeFiles.push(ticket.id)
  const first = `zz-automatic-test-${stamp}-final.png`
  assert.equal(ticket.fileName, first)
  assert.deepEqual(ticket.uploads.map(u => u.width), [0, 1280, 640])
  assert.ok(!(await s.listSiteMedia(event)).files.some(f => f.id === ticket.id), 'an upload that has not arrived is not in the library')
  await putTo(ticket)
  const file = await s.finishSiteUpload(event, staff, ticket.id, check(s.siteUploadDoneSchema, { width: 1400, height: 900 }))
  assert.deepEqual([file.fileName, file.kind, file.contentType, file.sizeBytes, file.width, file.height, file.alt, file.folderId, file.version], [first, 'image', 'image/png', png.length, 1400, 900, 'A test picture', folder.id, 1])
  assert.equal(file.url, publicUrl(first))
  assert.deepEqual(file.copies, [{ width: 1280, url: publicUrl(`w1280/${first}`) }, { width: 640, url: publicUrl(`w640/${first}`) }])
  assert.equal((await fetch(file.url)).status, 200, 'the address the library gives opens the file')
  const listed = (await s.listSiteMedia(event)).files.find(f => f.id === file.id)
  assert.deepEqual(listed, file, 'the library lists it the same way')

  // The same name again gets a number; an upload that never arrives is not kept; a small picture gets no copies.
  const second = await s.startSiteUpload(event, staff, upload({ name: first, width: 500, height: 300 }))
  madeFiles.push(second.id)
  assert.equal(second.fileName, `zz-automatic-test-${stamp}-final-2.png`)
  assert.deepEqual(second.uploads.map(u => u.width), [0], 'a picture 500 pixels wide gets no smaller copies')
  assert.equal((await refusedBy(() => s.finishSiteUpload(event, staff, second.id, check(s.siteUploadDoneSchema, { width: 500, height: 300 })))).status, 409, 'nothing arrived')
  assert.equal((await db.from('site_media').select('id').eq('id', second.id)).data.length, 0, 'and its row is gone, so the name is free again')
  assert.equal((await refusedBy(() => s.startSiteUpload(event, staff, upload({ name: '花店.png' })))).status, 422, 'a name with no English letters or numbers')
  assert.equal((await refusedBy(() => s.startSiteUpload(event, staff, upload({ name: 'zz-automatic-test-program', contentType: 'application/x-msdownload' })))).status, 400, 'a kind of file the library does not take')
  assert.equal((await refusedBy(() => s.startSiteUpload(event, staff, upload({ name: 'zz-automatic-test-huge', sizeBytes: 11 * 1024 * 1024 })))).status, 400, 'a picture over 10 MB')
  assert.equal((await refusedBy(() => s.startSiteUpload(event, staff, upload({ name: 'zz-automatic-test-nowhere', folderId: '11111111-2222-4333-8444-555555555555' })))).status, 404, 'a folder that does not exist')
  console.log('✓ server: upload')

  // Rename, alt text, folder.
  const other = await s.startSiteUpload(event, staff, upload({ name: `zz-automatic-test-${stamp}-other`, width: 300, height: 200 }))
  madeFiles.push(other.id)
  await putTo(other)
  const otherFile = await s.finishSiteUpload(event, staff, other.id, check(s.siteUploadDoneSchema, { width: 300, height: 200 }))
  // The bubble on the Files tab: pictures with no alt text, this one among them.
  const noAltNow = (await s.countSiteWaiting(event)).files
  assert.ok(noAltNow >= 1)
  assert.equal(noAltNow, (await s.listSiteMedia(event)).files.filter(f => f.kind === 'image' && !f.alt).length, 'the bubble says what "Missing alt text" shows')
  assert.equal((await refusedBy(() => s.saveSiteMedia(event, staff, file.id, check(s.siteMediaSaveSchema, { name: `zz-automatic-test-${stamp}-other` })))).status, 409, 'a name another file has')
  assert.equal((await fetch(file.url)).status, 200, 'and the file is still where it was')
  const second2 = `zz-automatic-test-${stamp}-renamed.png`
  const moved = await s.saveSiteMedia(event, staff, file.id, check(s.siteMediaSaveSchema, { name: `Zz Automatic Test ${stamp} Renamed`, alt: 'A better description', folderId: null }))
  assert.deepEqual([moved.fileName, moved.alt, moved.folderId, moved.version], [second2, 'A better description', null, 1])
  assert.equal((await fetch(moved.url)).status, 200, 'the new address works')
  assert.equal((await fetch(moved.copies[1].url)).status, 200, 'the smaller copies moved with it')
  assert.ok(await gone(first) && await gone(`w1280/${first}`) && await gone(`w640/${first}`), 'nothing is left at the old name')
  const same = await s.saveSiteMedia(event, staff, file.id, check(s.siteMediaSaveSchema, { name: second2.replace('.png', ''), alt: 'A better description' }))
  assert.equal(same.updatedAt, moved.updatedAt, 'saving without a change changes nothing')
  console.log('✓ server: rename, alt text and folder')

  // Replace: same address, new version; a copy the new picture is too small for is removed.
  assert.equal((await refusedBy(() => s.startSiteReplace(event, file.id, check(s.siteReplaceSchema, { contentType: 'image/webp', sizeBytes: 10, widths: [] })))).status, 400, 'another kind of file')
  const swap = await s.startSiteReplace(event, file.id, check(s.siteReplaceSchema, { contentType: 'image/png', sizeBytes: png.length, widths: [640] }))
  assert.deepEqual([swap.id, swap.fileName, swap.uploads.map(u => u.width)], [file.id, second2, [0, 640]])
  await putTo(swap)
  const replaced = await s.finishSiteUpload(event, staff, file.id, check(s.siteUploadDoneSchema, { width: 900, height: 600 }))
  assert.deepEqual([replaced.version, replaced.width, replaced.height, replaced.copies.map(c => c.width)], [2, 900, 600, [640]])
  assert.equal(replaced.url, `${publicUrl(second2)}?v=2`, 'the address carries the version, so browsers fetch the new file')
  assert.ok(await gone(`w1280/${second2}`), 'the old 1280 copy is gone: the new picture is only 900 wide')
  assert.equal((await fetch(replaced.copies[0].url)).status, 200)
  console.log('✓ server: replace')

  // Picture spots: a page shows the chosen library picture, follows it when it is renamed, and gets its original back.
  const spot = input => check(s.siteSlotSchema, input)
  const before = await s.listSiteSlots(event)
  assert.deepEqual(before.map(x => [x.id, x.file, x.pages, x.originalUrl, x.copyUrl]), [[SPOT, null, [GUIDE], '/images/zz-automatic-test.jpg', '/images/zz-automatic-test.jpg']])
  assert.equal((await s.sitePageSaved(event, GUIDE)).pictures, undefined, 'nothing chosen: the page shows its original')
  assert.equal((await refusedBy(() => s.saveSiteSlot(event, staff, 'person-nobody', spot({ mediaId: file.id })))).status, 404, 'a spot that is not on the list')
  assert.equal((await refusedBy(() => s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: '11111111-2222-4333-8444-555555555555' })))).status, 404, 'a file that does not exist')
  assert.throws(() => spot({ mediaId: 'not-an-id' }))
  const unfinished = await s.startSiteUpload(event, staff, upload({ name: `zz-automatic-test-${stamp}-unfinished`, width: 300, height: 200 }))
  madeFiles.push(unfinished.id)
  assert.equal((await refusedBy(() => s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: unfinished.id })))).status, 409, 'a file that has not arrived')
  await s.deleteSiteMedia(event, staff, unfinished.id)

  const shown = await s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: replaced.id }))
  assert.deepEqual([shown.id, shown.file.id, shown.file.url, shown.updatedBy], [SPOT, replaced.id, replaced.url, staff.email])
  assert.deepEqual(shown.file.usedIn, [{ kind: 'spot', id: SPOT, title: 'A spot that only exists in this test', page: GUIDE }])
  assert.deepEqual((await s.sitePageSaved(event, GUIDE)).pictures, {
    [SPOT]: { url: replaced.url, alt: 'A better description', width: 900, height: 600, copies: [{ width: 640, url: replaced.copies[0].url }] }
  }, 'the public page gets the picture, its alt text and its smaller copy')
  assert.equal((await s.sitePageSaved(event, '/learn/zz-automatic-test-nobody-changed')).pictures, undefined, 'a page without the spot gets nothing')
  await s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: replaced.id })) // the same choice again changes nothing (and is not logged)
  assert.equal((await s.listSiteSlots(event))[0].file.id, replaced.id)
  assert.deepEqual((await s.listSiteMedia(event)).files.find(f => f.id === replaced.id).usedIn.map(u => u.kind), ['spot'], 'the library says where the file is shown')
  const kept = await refusedBy(() => s.deleteSiteMedia(event, staff, replaced.id))
  assert.equal(kept.status, 409, 'a picture a page shows cannot be deleted')
  assert.match(kept.message, /shown on the website/)
  assert.equal((await fetch(replaced.url)).status, 200, 'and it is still there')

  // Another picture takes the spot; renamed and described anew, the page follows without anyone touching the spot.
  const swapped = await s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: otherFile.id }))
  assert.equal(swapped.file.id, otherFile.id)
  assert.deepEqual((await s.listSiteMedia(event)).files.find(f => f.id === replaced.id).usedIn, [], 'the first picture is free again')
  const third = `zz-automatic-test-${stamp}-shown.png`
  const followed = await s.saveSiteMedia(event, staff, otherFile.id, check(s.siteMediaSaveSchema, { name: third.replace('.png', ''), alt: 'Shown on a page' }))
  assert.equal(followed.fileName, third)
  assert.deepEqual((await s.sitePageSaved(event, GUIDE)).pictures, { [SPOT]: { url: publicUrl(third), alt: 'Shown on a page', width: 300, height: 200, copies: [] } }, 'the page shows it under its new name, with its new alt text')
  assert.equal((await fetch(publicUrl(third))).status, 200)

  const original = await s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: null }))
  assert.deepEqual([original.file, original.updatedBy], [null, null])
  assert.equal((await s.sitePageSaved(event, GUIDE)).pictures, undefined, 'the page shows its original again')
  await s.saveSiteSlot(event, staff, SPOT, spot({ mediaId: null })) // twice changes nothing (and is not logged)
  assert.equal((await db.from('site_slots').select('slot').eq('slot', SPOT)).data.length, 0)
  console.log('✓ server: picture spots')

  // Delete: a folder with something in it stays; a deleted file is gone from the list and from storage.
  await s.saveSiteMedia(event, staff, file.id, check(s.siteMediaSaveSchema, { folderId: parent }))
  assert.equal((await refusedBy(() => s.deleteSiteFolder(event, staff, parent))).status, 409, 'a folder with a file in it')
  assert.equal((await refusedBy(() => s.deleteSiteFolder(event, staff, folder.id))).status, 409, 'a folder with a folder in it')
  await s.deleteSiteMedia(event, staff, file.id)
  await s.deleteSiteMedia(event, staff, other.id)
  assert.ok(await gone(second2) && await gone(`w640/${second2}`) && await gone(`zz-automatic-test-${stamp}-other.png`) && await gone(third), 'deleted files are gone from storage')
  assert.ok(!(await s.listSiteMedia(event)).files.some(f => f.fileName.startsWith(`zz-automatic-test-${stamp}`)))
  assert.equal((await refusedBy(() => s.deleteSiteMedia(event, staff, file.id))).status, 404)
  for (const id of [...madeFolders].reverse()) await s.deleteSiteFolder(event, staff, id)
  assert.ok(!(await s.listSiteMedia(event)).folders.some(f => madeFolders.includes(f.id)))
  console.log('✓ server: delete')

  // Pages: the list, and one page's text changed, checked, changed back.
  const pages = await s.listSitePages(event)
  assert.deepEqual(pages.slice(0, 3).map(p => p.path), ['/', '/how-it-works', '/pricing'], 'the website pages come first, in menu order')
  const guide = pages.find(p => p.path === GUIDE)
  assert.deepEqual([guide.kind, guide.title, guide.titleChanged, guide.descriptionChanged], ['guide', 'A guide that only exists in this test', false, false])
  const page = input => check(s.sitePageSchema, { path: GUIDE, title: null, description: null, ...input })
  const newTitle = 'A changed title for the test guide'
  const changed = await s.saveSitePage(event, staff, page({ title: newTitle }))
  assert.deepEqual([changed.title, changed.titleChanged, changed.description, changed.descriptionChanged, changed.updatedBy], [newTitle, true, guide.description, false, staff.email])
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), { title: newTitle }, 'the public website reads the new title')
  assert.deepEqual(await s.sitePageSaved(event, '/learn/zz-automatic-test-nobody-changed'), {}, 'a page nobody changed has nothing saved')
  assert.equal((await s.listSitePages(event)).find(p => p.path === GUIDE).title, newTitle)
  // The original text sent back is not a change: only the description is kept as changed.
  const both = await s.saveSitePage(event, staff, page({ title: guide.originalTitle, description: 'A changed description for the test guide, long enough to be saved by the server.' }))
  assert.deepEqual([both.title, both.titleChanged, both.descriptionChanged], [guide.originalTitle, false, true])
  assert.equal((await refusedBy(() => s.saveSitePage(event, staff, page({ title: 'Short' })))).status, 422, 'a title that is too short')
  assert.equal((await refusedBy(() => s.saveSitePage(event, staff, page({ title: 'A title with {guides} in it that this page cannot fill' })))).status, 422, 'a word in curly braces the page cannot fill in')
  assert.equal((await refusedBy(() => s.saveSitePage(event, staff, page({ path: '/admin', title: 'A title for a private page' })))).status, 404, 'a page that is not public')
  assert.equal((await refusedBy(() => s.saveSitePage(event, staff, page({ path: '/learn/zz-not-a-guide', title: 'A title for a missing guide' })))).status, 404, 'a guide that does not exist')
  const back = await s.saveSitePage(event, staff, page({}))
  assert.deepEqual([back.title, back.description, back.titleChanged, back.descriptionChanged], [guide.originalTitle, guide.originalDescription, false, false])
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), {}, 'the public website shows the original again')
  const history = await db.from('site_page_history').select('content').eq('path', GUIDE).order('id')
  assert.deepEqual(history.data.map(h => h.content), [{ title: newTitle }, { description: both.description }, {}], 'every version that was live is kept')
  console.log('✓ server: page titles and descriptions')

  // Page text: a draft only staff can see, publishing, earlier versions, and back to the original.
  const draft = text => check(s.siteTextDraftSchema, { path: GUIDE, text })
  const publish = text => check(s.siteTextPublishSchema, { path: GUIDE, text })
  const start = await s.getSitePageText(event, `${GUIDE}/?x=1`)
  assert.deepEqual([start.path, start.live, start.draft, start.draftBy, start.versions], [GUIDE, {}, null, null, []], 'nothing changed yet (the title changes above are not text versions)')
  assert.deepEqual(start.sections.map(x => [x.id, x.fields.map(f => f.id)]), [['top', ['title', 'intro']], ['lists', ['faqs', 'steps']]], 'the form gets the fields in page order')
  assert.deepEqual(start.values, { number: 'a number the page fills in' })
  assert.equal((await refusedBy(() => s.getSitePageText(event, '/learn/zz-automatic-test-nobody-changed'))).status, 404, 'a page without a list of text')
  assert.equal((await refusedBy(() => s.saveSiteTextDraft(event, staff, check(s.siteTextDraftSchema, { path: '/admin', text: { title: 'x' } })))).status, 404)
  assert.equal((await refusedBy(() => s.publishSiteText(event, staff, check(s.siteTextPublishSchema, { path: '/admin', text: { title: 'x' } })))).status, 404)
  assert.throws(() => check(s.siteTextPublishSchema, { path: GUIDE, text: null }), 'publishing needs a text')

  const firstDraft = { title: 'A new heading', intro: 'Now with **bold** and a [link](/pricing).' }
  const drafted = await s.saveSiteTextDraft(event, staff, draft({ intro: ` ${firstDraft.intro} `, title: ' A new   heading ', unknown: 'dropped' }))
  assert.deepEqual([drafted.draft, drafted.draftBy, drafted.live], [firstDraft, staff.email, {}], 'the draft is kept tidied, known fields only')
  assert.ok(drafted.draftAt)
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), {}, 'visitors do not get a draft')
  assert.deepEqual(await s.sitePagePreview(event, GUIDE), { text: firstDraft, preview: true }, 'the preview does')
  let listedPage = (await s.listSitePages(event)).find(p => p.path === GUIDE)
  assert.deepEqual([listedPage.text, listedPage.draft], ['original', true], 'the list of pages says there is a draft')
  // The bubble on the Pages tab: drafts that are not on the website yet, this one among them.
  const draftsNow = (await s.countSiteWaiting(event)).pages
  assert.ok(draftsNow >= 1)
  assert.equal(draftsNow, (await s.listSitePages(event)).filter(p => p.draft).length, 'the bubble says what the list marks "Draft"')
  assert.equal((await s.listSitePages(event)).find(p => p.path === '/pricing').text, 'none', 'a page without a list of text has no Page text button')

  const empty = await refusedBy(() => s.saveSiteTextDraft(event, staff, draft({ title: '', intro: '' })))
  assert.equal(empty.status, 422, 'an empty heading')
  assert.match(empty.message, /^Top, Heading: .*cannot be empty.*1 more box needs a look/)
  assert.equal((await refusedBy(() => s.saveSiteTextDraft(event, staff, draft({ intro: 'Click [here](javascript:alert(1))' })))).status, 422, 'a link that is not allowed')
  assert.equal((await refusedBy(() => s.publishSiteText(event, staff, publish({ steps: [{ text: 'Only one' }] })))).status, 422, 'a fixed list with a row missing')
  assert.deepEqual((await s.getSitePageText(event, GUIDE)).draft, firstDraft, 'a refused save leaves the draft alone')
  // A draft that says what the website already shows is no draft.
  assert.equal((await s.saveSiteTextDraft(event, staff, draft({ title: 'Original heading', steps: [{ text: 'One' }, { text: 'Two' }] }))).draft, null)
  await s.saveSiteTextDraft(event, staff, draft({ title: 'Thrown away' }))
  assert.equal((await s.saveSiteTextDraft(event, staff, draft(null))).draft, null, 'a draft can be thrown away')
  assert.deepEqual(await s.sitePagePreview(event, GUIDE), { preview: true }, 'without a draft the preview shows what visitors see')

  await s.saveSiteTextDraft(event, staff, draft({ title: 'Left over' }))
  const firstText = { title: 'Published heading', faqs: [{ q: 'Q2?', a: 'A2.' }, { q: 'Q1?', a: 'A1 has {number} parts.' }] }
  const published = await s.publishSiteText(event, staff, publish(firstText))
  assert.deepEqual([published.live, published.draft, published.publishedBy], [firstText, null, staff.email], 'publishing clears the draft')
  assert.deepEqual(published.versions.map(v => [v.text, v.savedBy]), [[firstText, staff.email]])
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), { text: firstText }, 'the public website reads the new text')
  assert.deepEqual(await s.sitePagePreview(event, GUIDE), { text: firstText, preview: true })
  listedPage = (await s.listSitePages(event)).find(p => p.path === GUIDE)
  assert.deepEqual([listedPage.text, listedPage.draft, listedPage.titleChanged], ['changed', false, false])
  const sameAgain = await s.publishSiteText(event, staff, publish(firstText))
  assert.equal(sameAgain.versions.length, 1, 'publishing the same text again changes nothing (and is not logged)')

  // The title and the text are saved side by side: changing one keeps the other.
  await s.saveSitePage(event, staff, page({ title: newTitle }))
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), { title: newTitle, text: firstText })
  const secondText = { title: 'Second heading', steps: [{ text: 'Uno' }, { text: 'Two' }] }
  const republished = await s.publishSiteText(event, staff, publish(secondText))
  assert.deepEqual(republished.live, secondText, 'a field that is not sent is back to its original')
  assert.deepEqual(republished.versions.map(v => v.text), [secondText, firstText], 'newest first, and the title change in between is not a text version')
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), { title: newTitle, text: secondText })

  // Something stored that the page can no longer show (a field that was removed, a broken value) is dropped.
  await db.from('site_page_content').update({ live: { title: newTitle, text: { title: 'Kept', gone: 'a field that no longer exists', intro: '', faqs: 'not a list', steps: [{ text: 'Only one' }] } } }).eq('path', GUIDE)
  s.forgetSitePages()
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), { title: newTitle, text: { title: 'Kept' } })
  assert.deepEqual((await s.getSitePageText(event, GUIDE)).live, { title: 'Kept' })

  // Only the last 20 versions of a page are kept.
  await db.from('site_page_history').insert(Array.from({ length: 24 }, (_, i) => ({ path: GUIDE, content: { text: { title: `Old ${i}` } }, saved_by: 'automatic-test@postingexpress.ai' })))
  const reverted = await s.publishSiteText(event, staff, publish({}))
  assert.deepEqual([reverted.live, reverted.versions.length, reverted.versions[0].text], [{}, 20, {}], 'back to the original, with 20 versions kept')
  assert.equal((await db.from('site_page_history').select('id').eq('path', GUIDE)).data.length, 20)
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), { title: newTitle }, 'the text is the original again, the title stays')
  await s.saveSitePage(event, staff, page({}))
  assert.deepEqual(await s.sitePageSaved(event, GUIDE), {})
  console.log('✓ server: page text (draft, preview, publish, earlier versions)')

  // Everything that changed something was recorded for the activity log, and nothing else.
  assert.deepEqual(s.audit.map(a => a.action), [
    'website.folder_add', 'website.folder_add', 'website.folder_add', 'website.folder_add', 'website.folder_rename',
    'website.file_upload', 'website.file_upload',
    'website.file_rename', 'website.file_alt', 'website.file_move',
    'website.file_replace',
    'website.picture_set', 'website.picture_set', 'website.file_rename', 'website.file_alt', 'website.picture_reset',
    'website.file_move',
    'website.file_delete', 'website.file_delete',
    'website.folder_delete', 'website.folder_delete', 'website.folder_delete', 'website.folder_delete',
    'website.page_text', 'website.page_text', 'website.page_reset',
    // Drafts are not recorded: they change nothing a visitor sees.
    'website.text_publish', 'website.page_text', 'website.text_publish', 'website.text_reset', 'website.page_reset'
  ])
  assert.deepEqual(s.audit.filter(a => a.action.startsWith('website.text_')).map(a => a.detail), [
    { page: GUIDE, changed: 'Heading; Questions' },
    { page: GUIDE, changed: 'Heading; Questions; Steps' },
    { page: GUIDE, changed: 'Heading' }
  ], 'the log says which fields changed')
  console.log('✓ server: the activity log')
} finally {
  // Whatever a failed check left behind.
  await db.from('site_page_history').delete().eq('path', GUIDE)
  await db.from('site_page_content').delete().eq('path', GUIDE)
  await db.from('site_slots').delete().eq('slot', SPOT)
  const left = await db.from('site_media').select('id, file_name').like('file_name', `zz-automatic-test-${stamp}%`)
  for (const row of left.data ?? []) {
    await bucket.remove([row.file_name, `w1280/${row.file_name}`, `w640/${row.file_name}`])
    await db.from('site_media').delete().eq('id', row.id)
  }
  for (const id of [...madeFolders].reverse()) await db.from('site_media_folders').delete().eq('id', id)
  rmSync(work, { recursive: true, force: true })
}
const after = await db.from('site_media').select('id').like('file_name', 'zz-automatic-test-%')
assert.equal(after.data.length, 0, 'no test file is left in the library')
assert.equal((await db.from('site_page_content').select('path').eq('path', GUIDE)).data.length, 0, 'no test page text is left')
assert.equal((await db.from('site_slots').select('slot').like('slot', 'zz-%')).data.length, 0, 'no test picture spot is left')
console.log('✓ everything the test made was removed')
console.log('website sql ok')
