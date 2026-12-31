// Tries customer reviews against the real database and the real file storage. Run `npm run db:migrate` first.
//   npm run test:reviews-sql
// Part 1 (the table) runs inside one transaction that is ALWAYS rolled back, so nothing is kept.
// Part 2 runs the server's own code for writing a review, with real uploads the way the browser does them. It makes
//   two logins named "zz-automatic-test-…@example.invalid" and removes them, their reviews and their files at the
//   end, also when a check fails. Their reviews are NEVER approved, so no visitor can ever see a test review.
// Part 3 (approving, the order, the home page, what visitors get) therefore runs the same server code against a
//   stand-in for the table that lives in this script's memory only.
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
const BUCKET = 'site-reviews'
const AVATARS = 'account-avatars'
const stamp = Date.now()

class Rollback extends Error {}
/** Runs a statement that must be refused, without losing the transaction around it. */
async function refused(tx, what, run) {
  let failed = false
  try { await tx.savepoint(run) } catch { failed = true }
  assert.ok(failed, `${what} is refused`)
}

// ---------- Part 1: the table ----------
try {
  await sql.begin(async (tx) => {
    const [table] = await tx`select c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'site_reviews'`
    assert.ok(table, 'run "npm run db:migrate" first: the site_reviews table is not there yet')
    assert.equal(table.rls, true, 'Row Level Security is on')
    assert.equal(table.policies, 0, 'no policy lets a visitor or customer read or write reviews directly')
    for (const role of ['anon', 'authenticated']) {
      const [can] = await tx`select has_function_privilege(${role}, 'public.set_site_review_order(uuid[])', 'execute') as yes`
      assert.equal(can.yes, false, `${role} cannot change the order`)
    }
    console.log('✓ only the server can read or write reviews')

    const user = async name => (await tx`insert into auth.users (id, email) values (gen_random_uuid(), ${`reviews-test-${name}@example.invalid`}) returning id`)[0].id
    const [ann, ben, cho] = [await user('ann'), await user('ben'), await user('cho')]
    const review = (who, more = {}) => ({ account_id: who, user_id: who, name: 'Zz Test', rating: 5, text: 'A test review.', ...more })
    const [first] = await tx`insert into site_reviews ${tx(review(ann))} returning id, status, source, on_home, position, photos, translation, role, published_at, updated_by`
    assert.deepEqual([first.status, first.source, first.on_home, first.position, first.photos, first.translation, first.role, first.published_at, first.updated_by], ['pending', 'customer', false, 0, [], '', '', null, ''], 'a new review waits, off the home page')
    await refused(tx, 'a second review by the same person', s => s`insert into site_reviews ${s(review(ann))}`)
    for (const [what, bad] of [
      ['no stars', { rating: 0 }], ['six stars', { rating: 6 }], ['an empty review', { text: '' }], ['a review over 1,200 characters', { text: 'x'.repeat(1201) }],
      ['no name', { name: '' }], ['a name over 60 characters', { name: 'x'.repeat(61) }], ['a job title over 80 characters', { role: 'x'.repeat(81) }],
      ['a translation over 1,200 characters', { translation: 'x'.repeat(1201) }], ['an unknown status', { status: 'live' }], ['an unknown source', { source: 'import' }],
      ['a video longer than allowed', { video_path: 'f/v-x.mp4', video_seconds: 131 }], ['a still picture without a video', { video_poster_path: 'f/c-x.webp' }],
      ['a link and a file at once', { video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', video_path: 'f/v-x.mp4' }], ['a link over 300 characters', { video_url: `https://vimeo.com/${'1'.repeat(300)}` }]
    ]) await refused(tx, what, s => s`insert into site_reviews ${s(review(ben, bad))}`)
    const photo = n => ({ path: `f/p-${n}.webp`, thumb: `f/s-${n}.webp`, width: 1600, height: 1200, bytes: 1000 })
    /** A review with photos: added, then given its photos. */
    const withPhotos = async (s, who, photos, more = {}) => {
      const [r] = await s`insert into site_reviews ${s(review(who, more))} returning id`
      await s`update site_reviews set photos = ${s.json(photos)} where id = ${r.id}`
      return r
    }
    await refused(tx, 'five photos', s => withPhotos(s, ben, [1, 2, 3, 4, 5].map(photo)))
    await refused(tx, 'photos that are not a list', s => withPhotos(s, ben, { path: 'x' }))
    await refused(tx, 'photos and a video file together', s => withPhotos(s, ben, [photo(1)], { video_path: 'f/v-x.mp4' }))
    await refused(tx, 'photos and a video link together', s => withPhotos(s, ben, [photo(1)], { video_url: 'https://vimeo.com/123456789' }))
    const second = await withPhotos(tx, ben, [1, 2, 3, 4].map(photo), { status: 'published' })
    const [third] = await tx`insert into site_reviews ${tx(review(cho, { video_path: 'f/v-x.mp4', video_poster_path: 'f/c-x.webp', video_seconds: 120, status: 'published' }))} returning id`
    console.log('✓ a review follows the rules: one per person, stars and words, photos or a video')

    // The order staff drag the reviews into.
    const reorder = ids => tx`select public.set_site_review_order(${`{${ids.join(',')}}`}::uuid[])`
    const positions = async () => Object.fromEntries((await tx`select id, position from site_reviews where user_id in ${tx([ann, ben, cho])}`).map(r => [r.id, r.position]))
    await reorder([third.id, first.id, second.id])
    assert.deepEqual(await positions(), { [third.id]: 0, [first.id]: 1, [second.id]: 2 }, 'the first one named is shown first')
    await reorder([second.id, third.id])
    assert.deepEqual(await positions(), { [second.id]: 0, [third.id]: 1, [first.id]: 1 }, 'a review that is not named stays where it was')
    await reorder(['11111111-2222-4333-8444-555555555555']) // an id that is not there changes nothing
    console.log('✓ the order is saved as it is given')

    // The thank-you credit for a review: one extra full scan, once per account, whatever is tried.
    const give = async (who, ref = 'review') => (await tx`select public.grant_reward_credit(${who}, 'scan_full', ${ref}) as n`)[0].n
    const wallet = async who => (await tx`select balance from credit_balances where user_id = ${who} and kind = 'scan_full'`)[0]?.balance ?? 0
    assert.deepEqual([await give(ann), await wallet(ann)], [1, 1], 'the first time adds one credit')
    assert.deepEqual([await give(ann), await give(ann), await wallet(ann)], [-2, -2, 1], 'asked again, nothing is added')
    await tx`select public.spend_credit(${ann}, 'scan_full', 'a-test-scan')`
    assert.deepEqual([await give(ann), await wallet(ann)], [-2, 0], 'not after the credit was spent either')
    assert.equal(await give(ben), 1, 'another account gets its own')
    assert.deepEqual((await tx`select delta, reason, ref, amount_cents from credit_ledger where user_id = ${ann} and reason = 'reward'`).map(r => ({ ...r })), [{ delta: 1, reason: 'reward', ref: 'review', amount_cents: 0 }], 'it is recorded as a reward, not as a purchase')
    await refused(tx, 'a second reward line for the same account', s => s`insert into credit_ledger (user_id, kind, delta, reason, ref) values (${ann}, 'scan_full', 1, 'reward', 'review')`)
    await refused(tx, 'a reward that does not say what it is for', s => s`select public.grant_reward_credit(${ann}, 'scan_full', '')`)
    // A wallet that is full of bought credits still gets the gift: the most one account may hold is a limit on buying.
    await tx`select public.grant_credits(${cho}, 'scan_full', 3, 3, 0)`
    assert.deepEqual([await give(cho), await wallet(cho)], [4, 4])
    for (const role of ['anon', 'authenticated']) {
      const [can] = await tx`select has_function_privilege(${role}, 'public.grant_reward_credit(uuid, text, text)', 'execute') as yes`
      assert.equal(can.yes, false, `${role} cannot give out credits`)
    }
    console.log('✓ the thank-you credit is given once per account')

    // A login that is deleted takes its review with it.
    await tx`delete from auth.users where id = ${cho}`
    assert.equal((await tx`select 1 from site_reviews where id = ${third.id}`).length, 0, 'the review of a deleted login is gone')

    // Where the files are kept.
    const [bucket] = await tx`select public, file_size_limit, allowed_mime_types from storage.buckets where id = ${BUCKET}`
    assert.ok(bucket, 'the site-reviews bucket exists')
    assert.deepEqual([bucket.public, Number(bucket.file_size_limit), [...bucket.allowed_mime_types].sort()], [true, 30 * 1024 * 1024, ['image/jpeg', 'image/webp', 'video/mp4']], 'public to read, nothing over 30 MB, only pictures and MP4 video')
    const [avatars] = await tx`select public, file_size_limit, allowed_mime_types from storage.buckets where id = ${AVATARS}`
    assert.ok(avatars, 'the account-avatars bucket exists')
    assert.deepEqual([avatars.public, Number(avatars.file_size_limit)], [false, 2 * 1024 * 1024], 'account pictures are private and small')
    assert.ok(!avatars.allowed_mime_types.includes('image/svg+xml'))
    const policies = await tx`select policyname, qual, with_check from pg_policies where schemaname = 'storage' and tablename = 'objects'`
    for (const p of policies) assert.ok(!`${p.qual} ${p.with_check}`.includes(BUCKET) && !`${p.qual} ${p.with_check}`.includes(AVATARS), `no storage policy opens the review buckets (${p.policyname})`)
    console.log('✓ the buckets are limited in size and kind, and closed to writing')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    await sql.end()
    throw err
  }
}
await sql.end()

// ---------- The server's own code ----------
const admin = createClient(api, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const visitor = createClient(api, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = admin.storage.from(BUCKET)
const publicUrl = path => `${api}/storage/v1/object/public/${BUCKET}/${path}`

const work = join(process.cwd(), 'node_modules', '.cache', 'reviews-test')
mkdirSync(work, { recursive: true })
const here = p => join(process.cwd(), p).replace(/\\/g, '/')
// The server code uses these without importing them (Nuxt hands them out). Here each one is named.
const shared = []
for (const file of ['shared/utils/reviews.ts', 'shared/utils/siteMedia.ts', 'shared/utils/phrases.ts']) {
  const out = join(work, `${file.split('/').pop()}.mjs`)
  await build({ entryPoints: [file], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  shared.push(`export { ${Object.keys(await import(`${pathToFileURL(out).href}?${stamp}`)).join(', ')} } from '${here(file)}'`)
}
writeFileSync(join(work, 'globals.ts'), `
import { createClient } from '@supabase/supabase-js'
import { createError } from 'h3'
export { createError }
${shared.join('\n')}
const real = createClient(process.env.NUXT_SUPABASE_URL, process.env.NUXT_SUPABASE_SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
// Part 3 swaps the database for a stand-in, so that approving a test review never puts it on the real website.
let standIn = null
export const useStandIn = (db) => { standIn = db }
export const useAdminSupabase = () => standIn ?? real
export const useRuntimeConfig = () => ({ supabase: { url: process.env.NUXT_SUPABASE_URL, serviceKey: process.env.NUXT_SUPABASE_SERVICE_KEY } })
export const isSupabaseConfigured = () => true
export const isPublicHost = async () => true
export const publicFetch = (url, init) => globalThis.fetch(url, init)
export const dbError = (error, context) => { throw new Error(context + ': ' + error?.message) }
// The helpers that put a message in the reader's language (server/utils/phrases.ts). Here every reader reads English.
import { fillPhrase as fill } from '${here('shared/utils/phrases.ts')}'
export const st = (_event, english, values) => fill(english, values)
export const sayFor = () => fill
export const sayError = (statusCode, english, values, data) => createError({ statusCode, message: fill(english, values), data })
export const audit = []
export const logAdmin = async (_event, _staff, action, _target, detail) => { audit.push({ action, detail }) }
`)
await build({
  stdin: {
    contents: `export * from '${here('server/services/reviews.ts')}'; export * from '${here('server/services/admin/reviews.ts')}'; export * from '${here('server/services/avatar.service.ts')}'
export { audit, useStandIn, reviewFilePath, readReviewPath, REVIEW_FILES } from '${here('node_modules/.cache/reviews-test/globals.ts')}'`,
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: join(work, 'bundle.mjs'), logLevel: 'error', inject: [join(work, 'globals.ts')]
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

// Tiny files of each kind: a real 1 × 1 WebP, and the first bytes of a JPG and an MP4.
const webp = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64')
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from('JFIF\0'), Buffer.alloc(40)])
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(60)])
const page = Buffer.from(`<!doctype html><script>alert(1)</script>${' '.repeat(40)}`)
/** Sends a file to a one-time address exactly as app/utils/siteUpload.ts does: no key, only the address. */
async function send(signedUrl, bytes, type) {
  const form = new FormData()
  form.append('cacheControl', '31536000')
  form.append('', new File([bytes], 'file', { type }))
  return fetch(signedUrl, { method: 'PUT', headers: { 'x-upsert': 'true' }, body: form })
}
const sent = async (signedUrl, bytes, type) => {
  const res = await send(signedUrl, bytes, type)
  assert.ok(res.ok, `the upload is accepted (${res.status} ${res.ok ? '' : await res.text()})`)
}
const gone = async path => (await bucket.info(path)).data === null
const filesIn = async folder => ((await bucket.list(folder, { limit: 200 })).data ?? []).map(f => `${folder}/${f.name}`).sort()
const tickets = (userId, files) => s.reviewTickets(event, userId, check(s.reviewFilesSchema, { files }).files)
const input = more => check(s.customerReviewSchema, { name: 'Zz Automatic Test', role: 'Tester · Nowhere', rating: 5, text: 'This review only exists while the automatic test runs.', consent: true, ...more })

const made = []
async function login(name) {
  const email = `zz-automatic-test-${stamp}-${name}@example.invalid`
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true })
  assert.ifError(error)
  made.push(data.user.id)
  return { userId: data.user.id, accountId: data.user.id, email, user: data.user }
}

try {
  // ---------- Part 2: writing a review, with real uploads ----------
  const ann = await login('ann')
  const folder = s.reviewFolder(event, ann.userId)
  assert.match(folder, /^[a-f0-9]{24}$/)
  assert.ok(!folder.includes(ann.userId.slice(0, 8)), 'the folder does not give the account away')
  assert.equal(s.reviewFolder(event, ann.userId), folder, 'and is always the same for the same person')
  assert.equal(await s.reviewOf(event, ann.userId), null)

  // A visitor (the public key every browser has) can do nothing with the buckets or the table.
  assert.ok((await visitor.storage.from(BUCKET).upload(`${folder}/p-visitor00000.webp`, webp, { contentType: 'image/webp' })).error, 'a visitor cannot upload')
  const listed = await visitor.storage.from(BUCKET).list(folder)
  assert.ok(listed.error || !listed.data?.length, 'a visitor cannot list files')
  const peek = await visitor.from('site_reviews').select('id').limit(1)
  assert.ok(peek.error || !peek.data?.length, 'a visitor cannot read the table')
  assert.ok((await visitor.from('site_reviews').insert({ account_id: ann.userId, user_id: ann.userId, name: 'x', rating: 5, text: 'x', status: 'published' })).error, 'or write to it')

  // One-time addresses: only for a sensible set of files, each in the person's own folder.
  for (const bad of [[{ kind: 'avatar' }, { kind: 'avatar' }], [{ kind: 'photo' }, { kind: 'video' }], [{ kind: 'video' }, { kind: 'video' }]]) {
    assert.equal((await refusedBy(() => tickets(ann.userId, bad))).status, 422, `${bad.map(b => b.kind).join(' + ')} is not a review`)
  }
  assert.throws(() => check(s.reviewFilesSchema, { files: [] }))
  assert.throws(() => check(s.reviewFilesSchema, { files: [{ kind: 'program' }] }))
  assert.throws(() => check(s.reviewFilesSchema, { files: Array.from({ length: 6 }, () => ({ kind: 'photo' })) }))
  const [tAvatar, tPhoto, tJpeg, tBad] = await tickets(ann.userId, [{ kind: 'avatar' }, { kind: 'photo' }, { kind: 'photo', type: 'jpeg' }, { kind: 'photo' }])
  assert.deepEqual([tAvatar, tPhoto, tJpeg].map(t => s.readReviewPath(t.path)).map(p => [p.folder, p.kind, p.type]), [[folder, 'avatar', 'image/webp'], [folder, 'photo', 'image/webp'], [folder, 'photo', 'image/jpeg']])
  assert.equal(tAvatar.extra, null)
  assert.equal(tPhoto.extra.path, s.reviewFilePath(folder, 'thumb', s.readReviewPath(tPhoto.path).key, 'image/webp'), 'a photo comes with the address of its small copy')
  await sent(tAvatar.url, webp, 'image/webp')
  await sent(tPhoto.url, webp, 'image/webp')
  await sent(tPhoto.extra.url, webp, 'image/webp')
  await sent(tJpeg.url, jpeg, 'image/jpeg')
  await sent(tJpeg.extra.url, jpeg, 'image/jpeg')
  // Storage itself refuses a kind the bucket does not take, and an address only works for its own file.
  assert.ok(!(await send(tBad.url, page, 'text/html')).ok, 'a web page is refused by storage')
  assert.ok(!(await send(tBad.url, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml')).ok, 'and so is a drawing')
  assert.ok(!(await send(tBad.url.replace(/p-[a-z0-9]{12}\.webp/, 'p-elsewhere000.webp'), webp, 'image/webp')).ok, 'an upload address cannot be pointed at another file')
  // A web page that says it is a picture gets into storage, and is caught when the review is saved.
  await sent(tBad.url, page, 'image/webp')
  await sent(tBad.extra.url, webp, 'image/webp')
  const photoOf = t => ({ path: t.path, thumb: t.extra.path, width: 1600, height: 1200 })

  const fake = await refusedBy(() => s.saveReview(event, ann, input({ photos: [photoOf(tBad)] })))
  assert.equal(fake.status, 422)
  assert.match(fake.message, /not a file we can show/)
  assert.ok(await gone(tBad.path), 'the file that was not a picture is deleted')
  assert.equal(await s.reviewOf(event, ann.userId), null, 'and nothing was saved')

  // What a review may not be.
  for (const [what, more, says] of [
    ['no stars', { rating: 0 }, /stars/], ['half a star', { rating: 4.5 }, /stars/], ['too few words', { text: 'Good.' }, /few words/], ['too many words', { text: 'x'.repeat(1201) }, /too long/],
    ['no name', { name: '   ' }, /name/], ['photos and a video', { photos: [photoOf(tPhoto)], video: { link: 'https://youtu.be/dQw4w9WgXcQ' } }, /not both/],
    ['a link to another website', { video: { link: 'https://example.com/watch?v=dQw4w9WgXcQ' } }, /YouTube or Vimeo/],
    ['a picture that never arrived', { avatar: s.reviewFilePath(folder, 'avatar', 'neverarrived', 'image/webp') }, /did not arrive/],
    ['a file from someone else\'s folder', { avatar: s.reviewFilePath('0'.repeat(24), 'avatar', 'someoneelses', 'image/webp') }, /could not be used/],
    ['a photo used as the profile picture', { avatar: tPhoto.path }, /could not be used/],
    ['an address that is not a review file', { avatar: `../${folder}/a-aaaaaaaaaaaa.webp` }, /could not be used/],
    ['a small copy that belongs to another photo', { photos: [{ ...photoOf(tPhoto), thumb: tJpeg.extra.path }] }, /could not be used/],
    ['the same photo twice', { photos: [photoOf(tPhoto), photoOf(tPhoto)] }, /twice/]
  ]) {
    const no = await refusedBy(() => s.saveReview(event, ann, input(more)))
    assert.equal(no.status, 422, what)
    assert.match(no.message, says, what)
  }
  assert.throws(() => input({ consent: false }), 'a customer must agree that we show the review')
  assert.throws(() => input({ photos: Array.from({ length: 5 }, () => photoOf(tPhoto)) }), 'five photos')
  assert.equal(await s.reviewOf(event, ann.userId), null)
  console.log('✓ server: a file is only used after it has been looked at where it landed')

  // A new review: tidied, waiting for staff, with its files.
  const first = await s.saveReview(event, ann, input({ name: '  Zz   Automatic Test ', text: '  This review only exists\r\n\r\n\r\n\r\nwhile the automatic test runs.  ', avatar: tAvatar.path, photos: [photoOf(tPhoto), photoOf(tJpeg)] }))
  assert.deepEqual([first.status, first.source, first.on_home, first.updated_by, first.name, first.text, first.account_id, first.user_id],
    ['pending', 'customer', false, 'customer', 'Zz Automatic Test', 'This review only exists\n\nwhile the automatic test runs.', ann.accountId, ann.userId])
  assert.deepEqual(first.photos, [{ ...photoOf(tPhoto), bytes: webp.length }, { ...photoOf(tJpeg), bytes: jpeg.length }], 'the size is what storage says, not what the browser said')
  assert.deepEqual(await filesIn(folder), [tAvatar.path, tPhoto.path, tPhoto.extra.path, tJpeg.path, tJpeg.extra.path].sort(), 'what was sent and not used (the small copy of the refused photo) is gone')
  const base = s.reviewsBase(event)
  const mine = s.toMyReview(first, base)
  assert.deepEqual([mine.kind, mine.status, mine.avatar, mine.photos.length, mine.photos[1].thumbUrl, mine.video], ['photos', 'pending', publicUrl(tAvatar.path), 2, publicUrl(tJpeg.extra.path), null])
  const shown = await fetch(mine.photos[0].url)
  assert.deepEqual([shown.status, shown.headers.get('content-type')], [200, 'image/webp'], 'the address the review gives opens the photo')
  assert.match(shown.headers.get('cache-control') ?? '', /max-age=31536000/, 'browsers may keep it for a year')
  assert.deepEqual(Buffer.from(await shown.arrayBuffer()), webp)

  // Saving the same again changes nothing; a photo taken off is deleted; the order of the photos is the customer's.
  const again = await s.saveReview(event, ann, input({ avatar: tAvatar.path, photos: [photoOf(tPhoto), photoOf(tJpeg)], text: first.text }))
  assert.deepEqual([again.status, again.photos], [first.status, first.photos])
  const fewer = await s.saveReview(event, ann, input({ avatar: null, photos: [photoOf(tJpeg)], text: first.text }))
  assert.deepEqual([fewer.avatar_path, fewer.photos.map(p => p.path)], [null, [tJpeg.path]])
  assert.deepEqual(await filesIn(folder), [tJpeg.path, tJpeg.extra.path].sort(), 'the photo and the profile picture that were taken off are deleted')
  assert.ok(await gone(tPhoto.path) && await gone(tAvatar.path))
  console.log('✓ server: a customer writes a review with photos, and changes it')

  // A profile picture that is too large is refused and deleted. (The limit is the server's: storage would take it.)
  const [tBig] = await tickets(ann.userId, [{ kind: 'avatar' }])
  await sent(tBig.url, Buffer.concat([webp, Buffer.alloc(s.REVIEW_FILES.avatar.maxBytes)]), 'image/webp')
  const big = await refusedBy(() => s.saveReview(event, ann, input({ avatar: tBig.path, photos: [photoOf(tJpeg)] })))
  assert.match(big.message, /too large/)
  assert.ok(await gone(tBig.path))
  // A video sent to a photo's address is refused the same way: a file is what its address says, or nothing.
  const [tSwap] = await tickets(ann.userId, [{ kind: 'photo' }])
  await sent(tSwap.url, mp4, 'video/mp4')
  await sent(tSwap.extra.url, webp, 'image/webp')
  assert.match((await refusedBy(() => s.saveReview(event, ann, input({ photos: [photoOf(tSwap)] })))).message, /not a file we can show/)
  assert.ok(await gone(tSwap.path))

  // Asking for upload addresses clears what was sent before and never saved (a form closed half-way).
  const [tLeft] = await tickets(ann.userId, [{ kind: 'photo' }])
  await sent(tLeft.url, webp, 'image/webp')
  await sent(tLeft.extra.url, webp, 'image/webp')
  const [tVideo] = await tickets(ann.userId, [{ kind: 'video', poster: 'webp' }])
  assert.ok(await gone(tLeft.path) && await gone(tLeft.extra.path), 'files that were never saved do not pile up')
  assert.ok(!(await gone(tJpeg.path)), 'the files of the saved review stay')

  // From photos to a video: the photos are deleted. Then to a link: the video is deleted.
  assert.deepEqual([s.readReviewPath(tVideo.path).kind, s.readReviewPath(tVideo.extra.path).kind], ['video', 'poster'])
  await sent(tVideo.url, mp4, 'video/mp4')
  await sent(tVideo.extra.url, webp, 'image/webp')
  assert.match((await refusedBy(() => s.saveReview(event, ann, input({ video: { path: tVideo.path, poster: tVideo.extra.path, seconds: 200 } })))).message, /2 minutes/)
  const withVideo = await s.saveReview(event, ann, input({ video: { path: tVideo.path, poster: tVideo.extra.path, seconds: 41.6 }, text: first.text }))
  assert.deepEqual([withVideo.photos, withVideo.video_path, withVideo.video_poster_path, withVideo.video_seconds, Number(withVideo.video_bytes), withVideo.video_url], [[], tVideo.path, tVideo.extra.path, 42, mp4.length, null])
  assert.deepEqual(await filesIn(folder), [tVideo.path, tVideo.extra.path].sort())
  const video = s.toMyReview(withVideo, base)
  assert.deepEqual([video.kind, video.video.url, video.video.poster, video.video.seconds, video.video.embed], ['video', publicUrl(tVideo.path), publicUrl(tVideo.extra.path), 42, null])
  assert.equal((await fetch(video.video.url, { headers: { range: 'bytes=0-11' } })).headers.get('content-type'), 'video/mp4')
  const linked = await s.saveReview(event, ann, input({ video: { link: ' youtu.be/dQw4w9WgXcQ?si=tracking ' }, text: first.text }))
  assert.deepEqual([linked.video_url, linked.video_path, linked.video_poster_path, linked.video_seconds, linked.video_bytes], ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', null, null, null, null], 'the link is saved in one tidy form')
  assert.deepEqual(await filesIn(folder), [], 'the video file is deleted when a link takes its place')
  const link = s.toMyReview(linked, base).video
  assert.deepEqual([link.site, link.embed, link.url, link.poster], ['youtube', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0', null, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'])
  console.log('✓ server: photos, a video file and a video link replace each other, and nothing is left behind')

  // Staff: hide, bring back, translate, tick for the home page. None of it is approving.
  const patch = (id, body) => s.patchAdminReview(event, staff, id, check(s.adminReviewPatchSchema, body))
  const hidden = await patch(linked.id, { status: 'hidden', translation: '  This is the translation.  ' })
  assert.deepEqual([hidden.status, hidden.translation, hidden.email, hidden.updatedBy, hidden.publishedAt], ['hidden', 'This is the translation.', ann.email, staff.email, null])
  assert.equal((await refusedBy(() => patch(linked.id, { translation: 'x'.repeat(1201) }))).status, 422)
  assert.throws(() => check(s.adminReviewPatchSchema, { status: 'live' }))
  assert.equal((await refusedBy(() => patch('11111111-2222-4333-8444-555555555555', { status: 'hidden' }))).status, 404)
  // Staff cannot change the stars or words of a review the customer typed; they can change the name.
  const edited = await s.editAdminReview(event, staff, linked.id, check(s.reviewInputSchema, { name: 'Zz Automatic T.', role: '', rating: 1, text: 'Words the customer never wrote, typed by staff.', video: null }))
  assert.deepEqual([edited.name, edited.role, edited.rating, edited.text, edited.status, edited.source, edited.video, edited.translation, edited.updatedBy],
    ['Zz Automatic T.', '', 5, first.text, 'hidden', 'customer', null, 'This is the translation.', staff.email], 'staff took the video off and changed the name; the customer\'s stars and words stayed')
  // The customer changes their words: back to waiting, and the translation of the old words is dropped.
  const reworded = await s.saveReview(event, ann, input({ text: 'New words from the customer, after staff hid the review.' }))
  assert.deepEqual([reworded.status, reworded.translation, reworded.updated_by, reworded.name], ['pending', '', 'customer', 'Zz Automatic Test'])
  console.log('✓ server: staff hide and translate, but never rewrite a customer')

  // Staff type in a review for a customer who has an account. It waits like any other.
  const ben = await login('ben')
  const add = more => check(s.adminReviewAddSchema, { name: 'Zz Automatic Ben', rating: 4, text: 'Sent to us by email, typed in by staff during the automatic test.', ...more })
  assert.equal((await refusedBy(() => s.addAdminReview(event, staff, add({ email: `zz-nobody-${stamp}@example.invalid` })))).status, 422, 'someone without an account')
  assert.throws(() => add({ email: 'not an email' }))
  assert.throws(() => add({}), 'staff must say which customer it is from')
  const [benAvatar] = (await s.adminReviewTickets(event, check(s.adminReviewFilesSchema, { files: [{ kind: 'avatar' }], email: ben.email }))).tickets
  assert.equal(s.readReviewPath(benAvatar.path).folder, s.reviewFolder(event, ben.userId), 'staff upload into the customer\'s folder')
  assert.equal((await refusedBy(() => s.adminReviewTickets(event, check(s.adminReviewFilesSchema, { files: [{ kind: 'avatar' }] })))).status, 422)
  await sent(benAvatar.url, webp, 'image/webp')
  const typed = await s.addAdminReview(event, staff, add({ email: ben.email.toUpperCase(), avatar: benAvatar.path }))
  assert.deepEqual([typed.status, typed.source, typed.email, typed.rating, typed.avatar, typed.updatedBy, typed.onHome], ['pending', 'staff', ben.email, 4, publicUrl(benAvatar.path), staff.email, false])
  assert.equal((await refusedBy(() => s.addAdminReview(event, staff, add({ email: ben.email })))).status, 409, 'one review per person, also for staff')
  // Staff can correct what staff typed. The customer sees it as theirs, and from the moment they change it, it is theirs.
  const fixed = await s.editAdminReview(event, staff, typed.id, check(s.reviewInputSchema, { name: 'Zz Automatic Ben', rating: 5, text: 'Sent to us by email, typed in by staff, corrected by staff.', avatar: benAvatar.path }))
  assert.deepEqual([fixed.rating, fixed.text, fixed.source, fixed.status], [5, 'Sent to us by email, typed in by staff, corrected by staff.', 'staff', 'pending'])
  const [more] = (await s.adminReviewTickets(event, check(s.adminReviewFilesSchema, { files: [{ kind: 'avatar', type: 'jpeg' }], id: typed.id }))).tickets
  assert.equal(s.readReviewPath(more.path).folder, s.reviewFolder(event, ben.userId))
  assert.equal((await s.reviewOf(event, ben.userId)).id, typed.id, 'the customer finds it in their own dashboard')
  const owned = await s.saveReview(event, ben, input({ name: 'Zz Automatic Ben', text: 'Now in my own words, typed by me.', avatar: benAvatar.path }))
  assert.deepEqual([owned.source, owned.status, owned.updated_by], ['customer', 'pending', 'customer'])
  assert.deepEqual((await s.editAdminReview(event, staff, typed.id, check(s.reviewInputSchema, { name: 'Zz Automatic Ben', rating: 1, text: 'Staff trying to rewrite it again.', avatar: benAvatar.path }))).text, 'Now in my own words, typed by me.')

  const list = (await s.listAdminReviews(event)).reviews.filter(r => [linked.id, typed.id].includes(r.id))
  assert.deepEqual(list.map(r => [r.id, r.email, r.status]).sort(), [[linked.id, ann.email, 'pending'], [typed.id, ben.email, 'pending']].sort(), 'the admin list has both, with who wrote them')
  // The bubble in the admin menu: the number of reviews that wait, these two among them.
  const waitingNow = await s.countWaitingReviews(event)
  assert.ok(waitingNow >= 2)
  assert.equal(waitingNow, (await s.listAdminReviews(event)).reviews.filter(r => r.status === 'pending').length, 'the bubble says what the Waiting list shows')
  console.log('✓ server: staff add a review for a customer, who then owns it')

  // The picture of the account a customer logs in with: only from the logins we offer, kept private.
  for (const bad of ['http://lh3.googleusercontent.com/a/x', 'https://example.com/me.jpg', 'https://googleusercontent.com.evil.example/a.jpg', 'https://lh3.googleusercontent.com:8443/a/x', 'not a link', '', null, undefined,
    'https://static.licdn.com/static/pwe/ghost.png', 'https://ssl.pstatic.net/static/pwe/address/img_profile.png']) {
    assert.equal(await s.rememberSocialPhoto(event, ann.userId, bad), null, `${bad}: no picture is copied`)
  }
  assert.equal(await s.hasSocialPhoto(event, ann.user), false)
  assert.equal(await s.socialPhoto(event, ann.user), null, 'someone who signed up with a password has no account picture')
  assert.equal(s.googlePhotoUrl({ user_metadata: { avatar_url: 'https://lh3.googleusercontent.com/a/abc=s96-c' } }), 'https://lh3.googleusercontent.com/a/abc=s320-c', 'Google is asked for a picture large enough')
  assert.equal(s.googlePhotoUrl({ user_metadata: { picture: 'http://lh3.googleusercontent.com/a/abc' } }), null)
  assert.equal(s.googlePhotoUrl({ user_metadata: {} }), null)
  assert.ifError((await admin.storage.from(AVATARS).upload(ann.userId, jpeg, { contentType: 'image/jpeg', upsert: true })).error)
  assert.equal(await s.hasSocialPhoto(event, ann.user), true)
  const kept = await s.socialPhoto(event, ann.user)
  assert.deepEqual([kept.type, Buffer.from(kept.bytes)], ['image/jpeg', jpeg], 'the review form gets the copy we kept')
  assert.ok(!(await fetch(`${api}/storage/v1/object/public/${AVATARS}/${ann.userId}`)).ok, 'nobody else can open it')
  assert.ok((await visitor.storage.from(AVATARS).download(ann.userId)).error, 'not with the public key either')
  console.log('✓ server: account pictures come only from the logins we offer, and stay private')

  // Deleting: the customer's own, and by staff. The files go too.
  await s.removeReview(event, await s.reviewOf(event, ann.userId))
  assert.equal(await s.reviewOf(event, ann.userId), null)
  assert.deepEqual(await filesIn(folder), [])
  await s.deleteAdminReview(event, staff, typed.id)
  assert.deepEqual(await filesIn(s.reviewFolder(event, ben.userId)), [], 'the profile picture went with the review')
  assert.equal((await refusedBy(() => s.deleteAdminReview(event, staff, typed.id))).status, 404)
  // A login that is deleted: its files are cleared, with the copy of its account picture.
  await s.clearReviewFiles(event, ann.userId)
  assert.equal((await admin.storage.from(AVATARS).info(ann.userId)).data, null)
  console.log('✓ server: a deleted review takes its files with it')

  assert.deepEqual(s.audit.map(a => a.action), [
    'website.review_hide', 'website.review_translation', 'website.review_edit',
    'website.review_add', 'website.review_edit', 'website.review_edit', 'website.review_delete'
  ], 'what staff did was recorded for the activity log')
  s.audit.length = 0

  // ---------- Part 3: approving, the order, the home page ----------
  // The same server code, on a stand-in for the table that only this script can see.
  const row = (n, more = {}) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`, account_id: `10000000-0000-4000-8000-00000000000${n}`, user_id: `10000000-0000-4000-8000-00000000000${n}`,
    source: 'customer', name: `Person ${n}`, role: '', rating: 5, text: `Review number ${n}.`, translation: '', photos: [], video_url: null, video_path: null, video_poster_path: null,
    video_seconds: null, video_bytes: null, avatar_path: null, status: 'pending', on_home: false, position: 0,
    created_at: `2027-01-0${n}T00:00:00.000Z`, updated_at: `2027-01-0${n}T00:00:00.000Z`, published_at: null, updated_by: 'customer', ...more
  })
  const tables = {
    site_reviews: [
      row(1, { rating: 4, avatar_path: 'f/a-1.webp' }),
      row(2, { photos: [{ path: 'f/p-2.webp', thumb: 'f/s-2.webp', width: 1600, height: 1200, bytes: 9 }] }),
      row(3, { video_path: 'f/v-3.mp4', video_poster_path: 'f/c-3.webp', video_seconds: 42, video_bytes: 99 }),
      row(4, { rating: 3, video_url: 'https://vimeo.com/123456789' }),
      row(5, { rating: 1 })
    ],
    account_members: [1, 2, 3, 4, 5].map(n => ({ user_id: `10000000-0000-4000-8000-00000000000${n}`, account_id: `10000000-0000-4000-8000-00000000000${n}`, email: `person${n}@example.invalid` }))
  }
  const removed = []
  /** The accounts that got the thank-you credit, in the order they got it. The real rule is checked in Part 1. */
  const rewarded = []
  s.useStandIn(standIn(tables, {
    set_site_review_order: ({ p_ids }) => p_ids.forEach((id, i) => { const r = tables.site_reviews.find(x => x.id === id); if (r) r.position = i }),
    grant_reward_credit: ({ p_user, p_kind, p_ref }) => {
      assert.deepEqual([p_kind, p_ref], ['scan_full', 'review'])
      if (rewarded.includes(p_user)) return -2
      rewarded.push(p_user)
      return 1
    }
  }, removed))
  const ids = tables.site_reviews.map(r => r.id)
  const publicIds = async where => (await s.siteReviews(event, where)).reviews.map(r => r.id)
  const none = { summary: { count: 0, average: 0, faces: [] }, reviews: [] }

  s.forgetSiteReviews()
  assert.deepEqual(await s.siteReviews(event, 'page'), none, 'nothing is shown before staff approve it')
  assert.deepEqual(await s.siteReviews(event, 'home'), none)
  // Ticking "home page" on a review that is not approved shows nothing.
  await patch(ids[0], { onHome: true })
  assert.deepEqual(await s.siteReviews(event, 'home'), none)
  assert.deepEqual(rewarded, [], 'no thank-you credit before a review is approved')

  const approved = await patch(ids[0], { status: 'published' })
  assert.deepEqual([approved.status, approved.onHome, approved.position, typeof approved.publishedAt, approved.email], ['published', true, 0, 'string', 'person1@example.invalid'])
  assert.deepEqual([approved.reward, rewarded], ['given', [tables.site_reviews.find(r => r.id === ids[0]).account_id]], 'approving adds the thank-you credit to the account of the review, and tells staff')
  assert.deepEqual(await publicIds('page'), [ids[0]])
  assert.deepEqual((await s.siteReviews(event, 'page')).summary, { count: 1, average: 4, faces: [{ name: 'Person 1', avatar: `${base}/f/a-1.webp` }] })
  for (const n of [1, 2, 3]) await patch(ids[n], { status: 'published' })
  assert.deepEqual(await publicIds('page'), [ids[3], ids[2], ids[1], ids[0]], 'a review that is approved goes to the top')
  assert.deepEqual((await s.siteReviews(event, 'page')).summary.count, 4)
  assert.equal((await s.siteReviews(event, 'page')).summary.average, 4.3, 'the score is the average of the approved reviews only: (4 + 5 + 5 + 3) / 4')
  assert.ok(!(await publicIds('page')).includes(ids[4]), 'the one-star review that is still waiting is not counted, and neither is it hidden from staff')
  assert.equal((await s.listAdminReviews(event)).reviews.length, 5)

  // What a visitor gets: the page has photos and video, the home page never does.
  const onPage = (await s.siteReviews(event, 'page')).reviews
  assert.deepEqual(onPage.map(r => r.kind), ['video', 'video', 'photos', 'text'])
  assert.deepEqual([onPage[0].video.embed, onPage[0].video.url], ['https://player.vimeo.com/video/123456789?autoplay=1', null])
  assert.deepEqual([onPage[1].video.url, onPage[1].video.poster, onPage[1].video.seconds], [`${base}/f/v-3.mp4`, `${base}/f/c-3.webp`, 42])
  assert.deepEqual(onPage[2].photos, [{ path: 'f/p-2.webp', thumb: 'f/s-2.webp', url: `${base}/f/p-2.webp`, thumbUrl: `${base}/f/s-2.webp`, width: 1600, height: 1200 }])
  for (const r of onPage) assert.deepEqual(Object.keys(r).sort(), ['avatar', 'avatarPath', 'date', 'id', 'kind', 'name', 'photos', 'rating', 'role', 'text', 'translation', 'video'], 'a visitor gets no email, account or status')
  await patch(ids[1], { onHome: true })
  await patch(ids[2], { onHome: true })
  const onHome = (await s.siteReviews(event, 'home')).reviews
  assert.deepEqual(onHome.map(r => [r.id, r.kind, r.photos, r.video]), [[ids[2], 'video', [], null], [ids[1], 'photos', [], null], [ids[0], 'text', [], null]], 'the home page gets the ticked ones, words only, and knows which have more to see')
  assert.equal((await s.siteReviews(event, 'home')).summary.count, 4, 'the score on the home page counts every approved review')

  // The order staff choose.
  await s.orderAdminReviews(event, staff, check(s.adminReviewOrderSchema, { ids: [ids[0], ids[1], ids[2], ids[3]] }).ids)
  assert.deepEqual(await publicIds('page'), [ids[0], ids[1], ids[2], ids[3]])
  assert.deepEqual(await publicIds('home'), [ids[0], ids[1], ids[2]])
  assert.deepEqual((await s.siteReviews(event, 'page')).summary.faces.map(f => f.name), ['Person 1', 'Person 2', 'Person 3', 'Person 4'])
  assert.throws(() => check(s.adminReviewOrderSchema, { ids: [] }))
  assert.throws(() => check(s.adminReviewOrderSchema, { ids: ['not-an-id'] }))

  // Hiding, un-ticking and deleting take a review off at once (the next page view reads again).
  await patch(ids[1], { status: 'hidden' })
  assert.deepEqual([await publicIds('page'), await publicIds('home')], [[ids[0], ids[2], ids[3]], [ids[0], ids[2]]])
  await patch(ids[2], { onHome: false })
  assert.deepEqual(await publicIds('home'), [ids[0]])
  await s.deleteAdminReview(event, staff, ids[3])
  assert.deepEqual(await publicIds('page'), [ids[0], ids[2]])
  assert.equal((await s.siteReviews(event, 'page')).summary.average, 4.5)
  // Approved again, a review keeps the day it was first approved and goes back to the top.
  const firstDay = tables.site_reviews.find(r => r.id === ids[1]).published_at
  const back = await patch(ids[1], { status: 'published' })
  assert.equal(back.publishedAt, firstDay)
  assert.deepEqual(await publicIds('page'), [ids[1], ids[0], ids[2]])
  assert.deepEqual([back.reward, rewarded.length], [undefined, 4], 'approved a second time, the account gets no second credit')
  // A second person of an account that already had its credit: their review is approved, and nothing is added.
  tables.site_reviews.find(r => r.id === ids[4]).account_id = tables.site_reviews.find(r => r.id === ids[0]).account_id
  const teammate = await patch(ids[4], { status: 'published' })
  assert.deepEqual([teammate.status, teammate.reward, rewarded.length], ['published', undefined, 4], 'one credit per account, not per person')
  await patch(ids[4], { status: 'pending' })
  // A credit that cannot be added never undoes the approval: staff are told, and add it by hand.
  const before = s.audit.length
  tables.site_reviews.find(r => r.id === ids[4]).account_id = 'an-account-the-wallet-cannot-take'
  const hush = console.error
  console.error = () => {}
  try {
    rewarded.includes = () => { throw new Error('the wallet is down') }
    const unlucky = await patch(ids[4], { status: 'published' })
    assert.deepEqual([unlucky.status, unlucky.reward], ['published', 'failed'])
  } finally {
    console.error = hush
    delete rewarded.includes
  }
  assert.deepEqual(s.audit.slice(before).map(a => a.action), ['website.review_approve'], 'and no credit is written down as given')
  await patch(ids[4], { status: 'pending' })
  assert.deepEqual(await publicIds('page'), [ids[1], ids[0], ids[2]])
  // Sending the same again changes nothing and is not logged.
  const logged = s.audit.length
  await patch(ids[1], { status: 'published', onHome: true, translation: '' })
  assert.equal(s.audit.length, logged)

  // The pages keep what they read for a minute, and never fail: with the database down they show the last copy.
  tables.site_reviews.find(r => r.id === ids[0]).name = 'Changed behind the back of the server'
  assert.equal((await s.siteReviews(event, 'page')).reviews[1].name, 'Person 1', 'a page view within the minute does not ask the database again')
  s.useStandIn({ from: () => { throw new Error('the database is down') } })
  assert.equal((await s.siteReviews(event, 'page')).reviews.length, 3)
  s.forgetSiteReviews()
  const quiet = console.error
  console.error = () => {}
  try {
    assert.deepEqual(await s.siteReviews(event, 'page'), none, 'with nothing in memory and no database, the pages show no reviews instead of failing')
  } finally {
    console.error = quiet
  }
  assert.deepEqual(s.audit.map(a => a.action), [
    'website.review_home', 'website.review_approve', 'website.review_reward', 'website.review_approve', 'website.review_reward',
    'website.review_approve', 'website.review_reward', 'website.review_approve', 'website.review_reward',
    'website.review_home', 'website.review_home', 'website.review_order', 'website.review_hide', 'website.review_home', 'website.review_delete', 'website.review_approve',
    'website.review_approve', 'website.review_wait', 'website.review_approve', 'website.review_wait'
  ])
  console.log('✓ server: approving, the order, the home page, and what visitors get')
} finally {
  s.useStandIn(null)
  // Whatever a failed check left behind: the files, the account pictures, and the logins (their reviews go with them).
  for (const id of made) {
    const folder = s.reviewFolder(event, id)
    const left = await filesIn(folder)
    if (left.length) await bucket.remove(left)
    await admin.storage.from(AVATARS).remove([id])
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) console.error(`Could not remove the test login ${id}:`, error.message)
  }
  rmSync(work, { recursive: true, force: true })
}
for (const id of made) {
  assert.equal((await admin.from('site_reviews').select('id').eq('user_id', id)).data.length, 0, 'no test review is left')
  assert.deepEqual(await filesIn(s.reviewFolder(event, id)), [], 'no test file is left')
  assert.ok((await admin.auth.admin.getUserById(id)).error, 'no test login is left')
}
assert.equal((await admin.from('account_members').select('id').like('email', 'zz-automatic-test-%')).data.length, 0)
console.log('✓ everything the test made was removed')
console.log('reviews sql ok')

/**
 * A stand-in for the database with just what the review code asks of it: rows in memory that can be read with
 * filters, an order and a limit, changed and deleted.
 */
function standIn(tables, functions, removed) {
  const from = (name) => {
    const rows = tables[name]
    let action = 'select'
    let change = null
    const filters = []
    const orders = []
    let limit = Infinity
    const run = () => {
      let hit = rows.filter(r => filters.every(f => f(r)))
      if (action === 'update') hit.forEach(r => Object.assign(r, change))
      if (action === 'delete') hit.forEach(r => rows.splice(rows.indexOf(r), 1))
      hit = [...hit]
      for (const [column, up] of [...orders].reverse()) {
        hit.sort((a, b) => (a[column] === b[column] ? 0 : (a[column] ?? '') < (b[column] ?? '') ? -1 : 1) * (up ? 1 : -1))
      }
      return structuredClone(hit.slice(0, limit))
    }
    const q = {
      select: () => q,
      update: (values) => { action = 'update'; change = values; return q },
      delete: () => { action = 'delete'; return q },
      eq: (column, value) => { filters.push(r => r[column] === value); return q },
      in: (column, values) => { filters.push(r => values.includes(r[column])); return q },
      order: (column, how) => { orders.push([column, how?.ascending !== false]); return q },
      limit: (n) => { limit = n; return q },
      single: async () => { const data = run(); return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { message: 'not exactly one row' } } },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (done, failed) => Promise.resolve().then(() => ({ data: run(), error: null })).then(done, failed)
    }
    return q
  }
  return {
    from,
    rpc: async (name, args) => ({ data: functions[name](args) ?? null, error: null }),
    storage: { from: () => ({ list: async () => ({ data: [], error: null }), remove: async (paths) => { removed.push(...paths); return { error: null } } }) }
  }
}
