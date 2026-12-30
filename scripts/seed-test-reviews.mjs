// Puts the 50 made-up test reviews of test-reviews/reviews.json into a LOCAL Supabase database, each with its own
// made-up login and profile picture. They arrive under "Waiting" in the admin area (Website → Reviews).
//
// These reviews are invented: nobody wrote them. They are for trying the Reviews pages on this computer only. So
// this script refuses every database that is not on this computer (127.0.0.1 or localhost), and it never reads
// .env, which points at the database of the live website.
//
//   npm run db:seed-test-reviews -- --check     checks the reviews and their pictures. Touches no database.
//   npm run db:seed-test-reviews                adds them. Safe to run again: what is already there is left alone.
//   npm run db:seed-test-reviews -- --remove    deletes the test logins, their reviews and their pictures.
//
// Needs the local database running (`supabase start`) and its service key, the same one the local website uses:
//   $env:LOCAL_SUPABASE_SERVICE_KEY = "<the service_role key that `supabase status` shows>"
// LOCAL_SUPABASE_URL is http://127.0.0.1:54321 unless set.
import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const dir = new URL('../test-reviews/', import.meta.url)
const mode = process.argv.includes('--check') ? 'check' : process.argv.includes('--remove') ? 'remove' : 'seed'
const BUCKET = 'site-reviews'
// The same limits as shared/utils/reviews.ts and the site_reviews table.
const LIMITS = { name: 60, role: 80, textMin: 10, text: 1200, avatarBytes: 150 * 1024 }
const emailOf = n => `zz-test-review-${String(n).padStart(2, '0')}@example.invalid`
const isTestEmail = email => /^zz-test-review-\d{2}@example\.invalid$/.test(email ?? '')
const chars = value => [...value].length

// ---------- The reviews and their pictures ----------
const reviews = JSON.parse(await readFile(new URL('reviews.json', dir), 'utf8'))
const pictures = new Map()
const problems = []
for (const r of reviews) {
  const say = what => problems.push(`Review ${r.n} (${r.name}): ${what}`)
  if (!Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5) say('the stars must be 1 to 5')
  if (!r.name || chars(r.name) > LIMITS.name) say(`the name must be 1 to ${LIMITS.name} characters`)
  if (chars(r.role) > LIMITS.role) say(`the job title is over ${LIMITS.role} characters`)
  if (chars(r.text) < LIMITS.textMin || chars(r.text) > LIMITS.text) say(`the words must be ${LIMITS.textMin} to ${LIMITS.text} characters`)
  if (chars(r.translation) > LIMITS.text) say(`the translation is over ${LIMITS.text} characters`)
  if (r.lang !== 'en' && !r.translation) say('a review that is not in English needs a translation')
  if (!['asia', 'other'].includes(r.region)) say('the region must be "asia" or "other"')
  try {
    const bytes = await readFile(new URL(`avatars/${r.avatar}`, dir))
    if (bytes.length > LIMITS.avatarBytes) say('the profile picture is over 150 KB')
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) say('the profile picture is not a JPG')
    pictures.set(r.n, bytes)
  } catch {
    say(`the profile picture test-reviews/avatars/${r.avatar} is missing. Run test-reviews/make-avatars.ps1 first.`)
  }
}
if (new Set(reviews.map(r => r.n)).size !== reviews.length) problems.push('Two reviews have the same number.')
if (new Set(reviews.map(r => r.name)).size !== reviews.length) problems.push('Two reviews have the same name.')
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}

const asia = reviews.filter(r => r.region === 'asia')
const local = asia.filter(r => r.lang !== 'en')
const share = (part, all) => `${part} of ${all} (${Math.round(part / all * 100)}%)`
console.log(`${reviews.length} reviews from ${new Set(reviews.map(r => r.country)).size} countries, each with a profile picture`)
console.log(`  from Asia: ${share(asia.length, reviews.length)}`)
console.log(`  of those, in the local language: ${share(local.length, asia.length)}, in English: ${share(asia.length - local.length, asia.length)}`)
console.log(`  stars: ${[5, 4, 3, 2, 1].map(s => `${s}★ × ${reviews.filter(r => r.rating === s).length}`).join(', ')} (average ${(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)})`)
if (mode === 'check') process.exit(0)

// ---------- Only a database on this computer ----------
const url = (process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:54321').replace(/\/$/, '')
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_KEY
let host = ''
try { host = new URL(url).hostname } catch { /* not an address: refused below */ }
if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) {
  console.error(`Refused: ${url} is not a database on this computer. The test reviews are invented and only go into a local database.`)
  process.exit(1)
}
if (!serviceKey) {
  console.error('Set LOCAL_SUPABASE_SERVICE_KEY to the service_role key that `supabase status` shows.')
  process.exit(1)
}

const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = db.storage.from(BUCKET)
const must = (answer, what) => { if (answer.error) throw new Error(`${what}: ${answer.error.message}`); return answer.data }
/** The folder the website keeps one person's review files in (see reviewFolder in server/services/reviews.ts). */
const folderOf = userId => createHash('sha256').update(`reviews:${userId}:${serviceKey}`).digest('hex').slice(0, 24)

/** The test logins that exist: email to id. */
async function testLogins() {
  const found = new Map()
  for (let page = 1; ; page++) {
    const { users } = must(await db.auth.admin.listUsers({ page, perPage: 200 }), 'list logins')
    for (const u of users) if (isTestEmail(u.email)) found.set(u.email, u.id)
    if (users.length < 200) return found
  }
}

try {
  const logins = await testLogins()

  if (mode === 'remove') {
    for (const [email, id] of logins) {
      const files = must(await bucket.list(folderOf(id), { limit: 200 }), 'list pictures').map(f => `${folderOf(id)}/${f.name}`)
      if (files.length) must(await bucket.remove(files), 'delete pictures')
      // The login takes its review with it.
      must(await db.auth.admin.deleteUser(id), `delete ${email}`)
    }
    console.log(`Removed ${logins.size} test logins with their reviews and pictures.`)
    process.exit(0)
  }

  let added = 0
  for (const r of reviews) {
    const email = emailOf(r.n)
    let userId = logins.get(email)
    if (!userId) {
      userId = must(await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: r.name } }), `create ${email}`).user.id
    }
    const has = must(await db.from('site_reviews').select('id').eq('user_id', userId).maybeSingle(), 'look for the review')
    if (has) continue

    const path = `${folderOf(userId)}/a-${randomBytes(6).toString('hex')}.jpg`
    must(await bucket.upload(path, pictures.get(r.n), { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true }), `send the picture of ${r.name}`)
    // 'staff', not 'customer': no customer typed these, and it lets their words be changed in the admin area.
    must(await db.from('site_reviews').insert({
      account_id: userId, user_id: userId, source: 'staff', name: r.name, role: r.role, rating: r.rating,
      text: r.text, translation: r.translation, avatar_path: path, status: 'pending', updated_by: 'test-seed'
    }), `add the review of ${r.name}`)
    added++
  }
  console.log(`Added ${added} test reviews under "Waiting"${added < reviews.length ? ` (${reviews.length - added} were already there)` : ''}.`)
} catch (err) {
  console.error(`Failed: ${err.message}`)
  process.exitCode = 1
}
