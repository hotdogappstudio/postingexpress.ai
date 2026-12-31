// Checks the rules of customer reviews: file addresses, what a file really is, video links, the words of a review,
// the score, the order, and that the limits agree with the database and with what the pages show.
// Run: node scripts/test-reviews.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'reviews-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/reviews.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  REVIEWS_BUCKET, ACCOUNT_AVATARS_BUCKET, REVIEW_LIMITS, REVIEW_FILES, REVIEW_REWARD, REVIEW_REWARD_RULE, REVIEW_POLISH, reviewFilePath, readReviewPath, looksLikeFile, fitInside, reviewVideoLink,
  tidyReviewLine, tidyReviewText, reviewWordsProblem, reviewPolishPrompt, cleanPolishedReview, reviewInitials, reviewColorIndex, reviewKind, REVIEW_KIND_LABELS, REVIEW_STATUS_LABELS,
  reviewScore, ratingText, reviewCountText, videoLengthText, moveInList
} = await import(pathToFileURL(out).href)

const read = path => readFileSync(path, 'utf8')
const MB = 1024 * 1024

// ---------- Where files go ----------
const folder = 'a1b2c3d4e5f6a1b2c3d4e5f6'
const key = 'k3y0k3y0k3y0'
assert.equal(reviewFilePath(folder, 'photo', key, 'image/webp'), `${folder}/p-${key}.webp`)
assert.equal(reviewFilePath(folder, 'thumb', key, 'image/jpeg'), `${folder}/s-${key}.jpg`)
assert.equal(reviewFilePath(folder, 'video', key, 'video/mp4'), `${folder}/v-${key}.mp4`)
// Every kind of file comes back as what it went in as.
for (const [kind, rule] of Object.entries(REVIEW_FILES)) {
  for (const type of rule.types) assert.deepEqual(readReviewPath(reviewFilePath(folder, kind, key, type)), { folder, kind, key, type }, `${kind} as ${type}`)
}
assert.equal(new Set(Object.values(REVIEW_FILES).map(f => f.letter)).size, Object.keys(REVIEW_FILES).length, 'every kind has a letter of its own')
// A file can only be what its name says, and a name can only be one made here.
for (const bad of [
  `${folder}/v-${key}.webp`, `${folder}/p-${key}.mp4`, `${folder}/a-${key}.mp4`, `${folder}/x-${key}.webp`, `${folder}/p-${key}.png`, `${folder}/p-${key}.svg`,
  `${folder}/p-${key}.webp.html`, `../${folder}/p-${key}.webp`, `${folder}/../p-${key}.webp`, `${folder}/p-${key.toUpperCase()}.webp`, `${folder}/p-short.webp`,
  `${folder.slice(1)}/p-${key}.webp`, `${folder.toUpperCase()}/p-${key}.webp`, `/${folder}/p-${key}.webp`, `${folder}/p-${key}.webp?x=1`, `https://evil.example/${folder}/p-${key}.webp`,
  `${folder}/p-${key}.webp\n`, '', null, undefined, 7, {}
]) assert.equal(readReviewPath(bad), null, `${JSON.stringify(bad)} is not a review file`)
console.log('✓ file addresses')

// ---------- What a file really is ----------
const bytes = (...parts) => Uint8Array.from(parts.flatMap(p => (typeof p === 'string' ? [...p].map(c => c.charCodeAt(0)) : p)))
const webp = bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 ')
const jpeg = bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], 'JFIF')
const png = bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a])
const gif = bytes('GIF89a', [1, 0])
const mp4 = bytes([0, 0, 0, 32], 'ftypisom', [0, 0, 2, 0])
const html = bytes('<!doctype html><script>alert(1)</script>')
const svg = bytes('<svg xmlns="http://www.w3.org/2000/svg">')
assert.ok(looksLikeFile('image/webp', webp) && looksLikeFile('image/jpeg', jpeg) && looksLikeFile('image/png', png) && looksLikeFile('image/gif', gif) && looksLikeFile('video/mp4', mp4))
// A web page or a drawing with a picture's name is not a picture, and one format is not another.
for (const type of ['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'video/mp4']) {
  assert.ok(!looksLikeFile(type, html) && !looksLikeFile(type, svg) && !looksLikeFile(type, new Uint8Array()), `${type}: not a web page, a drawing or nothing`)
}
assert.ok(!looksLikeFile('image/webp', jpeg) && !looksLikeFile('image/jpeg', webp) && !looksLikeFile('video/mp4', webp) && !looksLikeFile('image/webp', bytes('RIFF', [1, 2, 3, 4], 'WAVEfmt ')))
assert.ok(!looksLikeFile('image/svg+xml', svg) && !looksLikeFile('text/html', html) && !looksLikeFile('', webp), 'a kind we do not take is never fine')
console.log('✓ what a file really is')

// ---------- Sizes ----------
assert.deepEqual(fitInside(4000, 3000, 1600), { width: 1600, height: 1200 })
assert.deepEqual(fitInside(3000, 4000, 1600), { width: 1200, height: 1600 })
assert.deepEqual(fitInside(800, 600, 1600), { width: 800, height: 600 }, 'a small picture is never made larger')
assert.deepEqual(fitInside(1920, 1080, 1280, true), { width: 1280, height: 720 })
assert.deepEqual(fitInside(1080, 1920, 1280, true), { width: 720, height: 1280 }, 'a video filmed upright stays upright')
assert.deepEqual(fitInside(3840, 2160, 1280, true), { width: 1280, height: 720 })
for (const [w, h] of [[1919, 1079], [853, 481], [641, 359], [3, 1], [1, 1]]) {
  const fit = fitInside(w, h, 1280, true)
  assert.ok(fit.width % 2 === 0 && fit.height % 2 === 0 && fit.width >= 2 && fit.height >= 2, `${w}×${h}: a video's sides are even numbers`)
}
assert.deepEqual(fitInside(0, 0, 1600), { width: 1, height: 1 })
console.log('✓ sizes')

// ---------- Video links ----------
const yt = id => ({ site: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}`, embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` })
for (const link of [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL123', 'http://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ',
  'https://youtu.be/dQw4w9WgXcQ?si=abc', 'youtu.be/dQw4w9WgXcQ', '  https://www.youtube.com/shorts/dQw4w9WgXcQ  ', 'https://www.youtube.com/embed/dQw4w9WgXcQ',
  'https://www.youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'HTTPS://WWW.YOUTUBE.COM/watch?v=dQw4w9WgXcQ'
]) assert.deepEqual(reviewVideoLink(link), yt('dQw4w9WgXcQ'), link)
assert.deepEqual(reviewVideoLink('https://vimeo.com/123456789'), { site: 'vimeo', id: '123456789', url: 'https://vimeo.com/123456789', embed: 'https://player.vimeo.com/video/123456789?autoplay=1', poster: null })
assert.deepEqual(reviewVideoLink('https://vimeo.com/123456789/abcdef0123'), { site: 'vimeo', id: '123456789', url: 'https://vimeo.com/123456789/abcdef0123', embed: 'https://player.vimeo.com/video/123456789?autoplay=1&h=abcdef0123', poster: null })
assert.equal(reviewVideoLink('https://player.vimeo.com/video/123456789?h=abcdef0123').url, 'https://vimeo.com/123456789/abcdef0123')
assert.equal(reviewVideoLink('https://www.vimeo.com/123456789?share=copy').url, 'https://vimeo.com/123456789')
// Only these two players are ever put on a page, whatever the link says.
for (const bad of [
  '', '   ', 'hello', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'https://evil.example/youtu.be/dQw4w9WgXcQ',
  'https://notyoutube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ"><script>', 'https://www.youtube.com/watch',
  'https://www.youtube.com/@channel', 'https://www.youtube.com/playlist?list=PL123', 'https://youtu.be/', 'javascript:alert(1)', 'data:text/html,<script>alert(1)</script>',
  'ftp://youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/', 'https://vimeo.com/channels/staffpicks', 'https://vimeo.com/12', 'https://player.vimeo.com/123456789',
  'https://www.tiktok.com/@a/video/7123456789012345678', 'https://www.facebook.com/watch/?v=123456789', null, undefined, 42, {}
]) assert.equal(reviewVideoLink(bad), null, `${JSON.stringify(bad)} is not a video link`)
// What is saved and what is loaded is always rebuilt from the id, never the customer's own text.
for (const link of ['https://youtu.be/dQw4w9WgXcQ?x="><img src=x onerror=alert(1)>', 'https://vimeo.com/123456789?x=<script>']) {
  const read = reviewVideoLink(link)
  assert.ok(read && !/[<>"]/.test(read.url + read.embed + (read.poster ?? '')), 'nothing of the rest of the link is kept')
}
assert.ok(reviewVideoLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ').url.length <= 300, 'a tidy link fits the database')
console.log('✓ video links')

// ---------- The words of a review ----------
assert.equal(tidyReviewLine('  Grace \t  Lin \n'), 'Grace Lin')
assert.equal(tidyReviewLine('Gra\u200bce\u0000 Lin\ufeff'), 'Grace Lin', 'characters that show nothing are dropped')
assert.equal(tidyReviewText('  First line.  \r\n\r\n\r\n\r\nSecond   line.\rThird.  '), 'First line.\n\nSecond line.\nThird.')
assert.equal(tidyReviewText('完全不懂SEO也能用！'), '完全不懂SEO也能用！')
assert.equal(tidyReviewText('<b>Great</b> & simple'), '<b>Great</b> & simple', 'nothing is rewritten: the pages show a review as plain text')

const good = { name: 'Grace Lin', role: 'Bakery owner · Taipei', rating: 5, text: 'It simply works for our bakery.' }
assert.equal(reviewWordsProblem(good), null)
assert.equal(reviewWordsProblem({ ...good, role: '' }), null, 'a job title is not a must')
assert.equal(reviewWordsProblem({ ...good, text: '設定は5分で終わりました。' }), null, 'a short review in Japanese is long enough')
for (const rating of [0, 6, 4.5, -1, NaN, '5', null, undefined]) assert.match(reviewWordsProblem({ ...good, rating }), /stars/, `${rating} stars`)
assert.match(reviewWordsProblem({ ...good, text: 'Good.' }), /few words/)
assert.match(reviewWordsProblem({ ...good, text: `   ${'\n'.repeat(40)}   ` }), /few words/, 'empty lines are not words')
assert.match(reviewWordsProblem({ ...good, text: 'x'.repeat(REVIEW_LIMITS.text + 1) }), /too long/)
assert.equal(reviewWordsProblem({ ...good, text: 'x'.repeat(REVIEW_LIMITS.text) }), null)
assert.match(reviewWordsProblem({ ...good, name: '  \u200b ' }), /your name/)
assert.match(reviewWordsProblem({ ...good, name: 'x'.repeat(REVIEW_LIMITS.name + 1) }), /name is too long/)
assert.match(reviewWordsProblem({ ...good, role: 'x'.repeat(REVIEW_LIMITS.role + 1) }), /job title is too long/)
console.log('✓ the words of a review')

// ---------- The bubble of someone without a picture ----------
assert.equal(reviewInitials('Grace Lin'), 'GL')
assert.equal(reviewInitials('  grace   de la  cruz '), 'GC')
assert.equal(reviewInitials('Siriporn'), 'S')
assert.equal(reviewInitials('陳美玲'), '陳')
assert.equal(reviewInitials('😀 Smile'), '😀S', 'a character made of two parts stays whole')
assert.equal(reviewInitials(''), '?')
assert.equal(reviewInitials('   '), '?')
for (const name of ['Grace Lin', '陳美玲', '', 'x'.repeat(60), '😀']) {
  const at = reviewColorIndex(name, 6)
  assert.ok(Number.isInteger(at) && at >= 0 && at < 6, `${name}: one of the six colours`)
  assert.equal(reviewColorIndex(` ${name} `, 6), at, 'the same name always gets the same colour')
}
assert.equal(reviewColorIndex('Grace Lin', 0), 0)
assert.ok(new Set(['Grace Lin', 'Daniel Wong', 'Yuki Tanaka', 'Ji-woo Park', 'Arif Rahman', 'Siriporn K.', 'Mei Ling Chan', 'Kenji Watanabe'].map(n => reviewColorIndex(n, 6))).size >= 3, 'different names spread over the colours')
console.log('✓ initials and colours')

// ---------- Kind, labels ----------
assert.equal(reviewKind({ photos: [], video: null }), 'text')
assert.equal(reviewKind({ photos: [{}], video: null }), 'photos')
assert.equal(reviewKind({ photos: [], video: {} }), 'video')
assert.deepEqual(Object.keys(REVIEW_KIND_LABELS), ['text', 'photos', 'video'])
assert.deepEqual(REVIEW_STATUS_LABELS, { pending: 'Waiting', published: 'On the website', hidden: 'Hidden' })

// ---------- The score ----------
assert.deepEqual(reviewScore([]), { count: 0, average: 0 })
assert.deepEqual(reviewScore([5]), { count: 1, average: 5 })
assert.deepEqual(reviewScore([5, 4]), { count: 2, average: 4.5 })
assert.deepEqual(reviewScore([5, 5, 4]), { count: 3, average: 4.7 })
assert.deepEqual(reviewScore([5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 1]), { count: 20, average: 4.8 }, 'the real average, never rounded up to 5')
assert.equal(ratingText(5), '5.0')
assert.equal(ratingText(4.7), '4.7')
assert.equal(reviewCountText(1), '1 customer')
assert.equal(reviewCountText(12), '12 customers')
assert.equal(reviewCountText(2300), '2,300 customers')
assert.equal(videoLengthText(102), '1:42')
assert.equal(videoLengthText(59.6), '1:00')
assert.equal(videoLengthText(7), '0:07')
assert.equal(videoLengthText(0), '')
assert.equal(videoLengthText(null), '')
console.log('✓ the score')

// ---------- The order ----------
const list = ['a', 'b', 'c', 'd']
assert.deepEqual(moveInList(list, 0, 2), ['b', 'c', 'a', 'd'])
assert.deepEqual(moveInList(list, 3, 0), ['d', 'a', 'b', 'c'])
assert.deepEqual(moveInList(list, 1, 2), ['a', 'c', 'b', 'd'])
for (const [from, to] of [[1, 1], [-1, 2], [0, 4], [9, 0], [0, -1]]) assert.deepEqual(moveInList(list, from, to), list, `${from} to ${to} changes nothing`)
assert.deepEqual(list, ['a', 'b', 'c', 'd'], 'the list handed in is left alone')
assert.deepEqual(moveInList([], 0, 0), [])
console.log('✓ the order')

// ---------- The limits agree with the database ----------
const sql = read('supabase/migrations/20270107000100_site_reviews.sql')
const num = (pattern, what) => {
  const m = pattern.exec(sql)
  assert.ok(m, `the migration has ${what}`)
  return Number(m[1])
}
assert.equal(num(/char_length\(name\) between 1 and (\d+)/, 'a limit for the name'), REVIEW_LIMITS.name)
assert.equal(num(/char_length\(role\) <= (\d+)/, 'a limit for the job title'), REVIEW_LIMITS.role)
assert.equal(num(/char_length\(text\) between 1 and (\d+)/, 'a limit for the review'), REVIEW_LIMITS.text)
assert.equal(num(/char_length\(translation\) <= (\d+)/, 'a limit for the translation'), REVIEW_LIMITS.text)
assert.equal(num(/jsonb_array_length\(photos\) <= (\d+)/, 'a limit for the photos'), REVIEW_LIMITS.photos)
assert.ok(num(/video_seconds between 1 and (\d+)/, 'a limit for the length of a video') >= REVIEW_LIMITS.videoSeconds, 'a video of the longest length can be saved')
assert.match(sql, /rating between 1 and 5/)
assert.match(sql, /status in \('pending', 'published', 'hidden'\)/)
assert.match(sql, /default 'pending'/, 'a new review waits for staff')
assert.match(sql, /user_id\s+uuid not null unique/, 'one review per person')
assert.match(sql, /site_reviews_one_kind/, 'photos and a video are never combined')
assert.match(sql, /alter table public\.site_reviews enable row level security/)
assert.ok(!/create policy/i.test(sql), 'only the server reads and writes reviews')

const bucket = id => {
  const m = new RegExp(`values \\('${id}', '${id}', (true|false), (\\d+), array\\[([^\\]]+)\\]\\)`).exec(sql)
  assert.ok(m, `the migration makes the bucket ${id}`)
  return { public: m[1] === 'true', bytes: Number(m[2]), types: m[3].split(',').map(t => t.trim().replace(/'/g, '')) }
}
const reviewsBucket = bucket(REVIEWS_BUCKET)
assert.ok(reviewsBucket.public, 'what a review shows can be read by anyone')
for (const [kind, rule] of Object.entries(REVIEW_FILES)) {
  assert.ok(rule.maxBytes <= reviewsBucket.bytes, `${kind}: the bucket takes a file of the largest size`)
  for (const type of rule.types) assert.ok(reviewsBucket.types.includes(type), `${kind}: the bucket takes ${type}`)
}
assert.equal(REVIEW_FILES.video.maxBytes, 30 * MB)
assert.deepEqual([...reviewsBucket.types].sort(), [...new Set(Object.values(REVIEW_FILES).flatMap(f => f.types))].sort(), 'the bucket takes nothing we never send (no drawings, no web pages)')
const avatars = bucket(ACCOUNT_AVATARS_BUCKET)
assert.ok(!avatars.public, 'account pictures are private')
assert.ok(avatars.types.every(t => t.startsWith('image/')) && !avatars.types.includes('image/svg+xml'))

// A video of the longest length, shrunk as we shrink it, fits with room to spare.
const longest = (REVIEW_LIMITS.videoBitrate + REVIEW_LIMITS.audioBitrate) / 8 * REVIEW_LIMITS.videoSeconds
assert.ok(longest < REVIEW_FILES.video.maxBytes * 0.9, `two minutes come to about ${Math.round(longest / MB)} MB`)
assert.ok(REVIEW_LIMITS.videoPickBytes > REVIEW_FILES.video.maxBytes && REVIEW_LIMITS.photoPickBytes > REVIEW_FILES.photo.maxBytes, 'a file may be larger when it is chosen than when it is sent')
assert.ok(REVIEW_LIMITS.thumbSide < REVIEW_LIMITS.photoSide && REVIEW_LIMITS.avatarSide < REVIEW_LIMITS.thumbSide)
assert.ok(REVIEW_LIMITS.textMin < REVIEW_LIMITS.text && REVIEW_LIMITS.home >= 3)
console.log('✓ the limits agree with the database')

// ---------- What the pages do ----------
const home = read('app/pages/index.vue')
const homeText = read('shared/pages/home.ts')
// In its folder as index.vue, beside [slug].vue: as customer-stories.vue it swallowed the story pages (they gave 404).
const page = read('app/pages/customer-stories/index.vue')
assert.ok(!existsSync('app/pages/customer-stories.vue'), 'the Reviews page is customer-stories/index.vue, or the story pages give 404')
// Only real reviews: the home page takes them from the reviews staff approved, and shows nothing while there are none.
assert.match(home, /\/api\/site\/reviews/)
assert.match(home, /<section v-if="homeReviews\.length" id="reviews"/, 'no Reviews section without reviews')
assert.equal((home.match(/<ReviewStars/g) ?? []).length, 1, 'the only stars are inside that section')
assert.ok(!/id="stories"|videoPlaceholder|reviewSources/.test(home + homeText), 'the made-up customer videos and scores are gone')
for (const made of ['2,300+', 'Trustpilot', 'Shopify App Store', 'Google Reviews', 'Grace Lin', 'Daniel Wong', 'Yuki Tanaka', 'Ji-woo Park', 'Arif Rahman', 'Siriporn', 'Minh Tran']) {
  assert.ok(!home.includes(made) && !homeText.includes(made), `the home page no longer says "${made}"`)
}
assert.match(homeText, /'reviewsScore', [^\n]*\{rating\}\/5\*\* from \{reviews\}/, 'the score is counted, not typed')
for (const made of ['Bloom & Co.', 'Kopi Roasters', 'Saddle & Stitch', 'Noodle Diaries', 'Lotus Flow Yoga', 'GlowLab', '+312%']) assert.ok(!page.includes(made), `the Reviews page no longer says "${made}"`)
assert.match(page, /\/api\/site\/reviews/)
assert.match(page, /:id="`review-\$\{r\.id\}`"/, 'a review can be linked to')

// The home page stays light: its row shows words only, and a video anywhere loads nothing before play is pressed.
const carousel = read('app/components/review/Carousel.vue')
assert.ok(!/<(ReviewVideo|ReviewPhotos|video|iframe)\b/.test(carousel), 'no photos or video in the row on the home page')
assert.ok(!/from ['"](swiper|embla|keen-slider|@splidejs|vue3-carousel)/.test(carousel), 'the row needs no slider library')
const video = read('app/components/review/Video.vue')
assert.match(video, /<template v-if="playing">\s*<video[^>]*preload="none"[^>]*>[^]*?<iframe/, 'the video and the player are only on the page after play is pressed')
assert.ok(!/<(video|iframe)\b/.test(video.replace(/<template v-if="playing">[^]*?<\/template>/, '')), 'and nowhere else')
assert.match(read('app/components/review/Photos.vue'), /:src="p\.thumbUrl"[^>]*loading="lazy"/, 'photos are small copies, fetched when they come into view')

// The video shrinker is only fetched when a customer picks a video: no page loads it up front.
const vue = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? vue(join(dir, e.name)) : /\.(vue|ts)$/.test(e.name) ? [join(dir, e.name)] : []))
for (const file of vue('app')) assert.ok(!/from ['"]mediabunny['"]/.test(read(file).replace(/import type [^\n]*/g, '')), `${file} does not load the video shrinker up front`)
assert.match(read('app/utils/reviewVideo.ts'), /await import\('mediabunny'\)/)

// Reviews go through approval, and only logged-in customers and staff can write.
const service = read('server/services/reviews.ts')
assert.match(read('server/api/reviews/mine.put.ts'), /requireMember\(event\)[^]*rateLimit\(event/, 'the form is for logged-in customers and is rate limited')
for (const file of readdirSync('server/api/reviews')) assert.match(read(join('server/api/reviews', file)), /require(Member|User)\(event\)/, `${file} is for logged-in customers`)
for (const file of readdirSync('server/api/admin/website/reviews')) {
  const need = file.endsWith('.get.ts') ? 'website.view' : 'website.manage'
  assert.match(read(join('server/api/admin/website/reviews', file)), new RegExp(`requireStaff\\(event, '${need}'\\)`), `${file} needs ${need}`)
}
assert.match(read('server/api/site/reviews.get.ts'), /\.catch\(/, 'the public pages still open when the reviews cannot be read')

// Staff see that a review waits without opening the list: a bubble next to "Website" in the admin menu, as for the
// Inbox, and one on the Reviews tab inside it. (The bubbles of the other two tabs are checked in test-website.mjs.)
assert.match(read('server/services/admin/reviews.ts'), /export async function countWaitingReviews[^]*?count: 'exact', head: true \}\)\.eq\('status', 'pending'\)/, 'only reviews that wait are counted')
assert.match(read('server/api/admin/website/waiting.get.ts'), /requireStaff\(event, 'website\.view'\)[^]*countWaitingReviews\(event\)/)
assert.match(read('app/pages/admin/website/reviews.vue'), /watch\(\(\) => \(data\.value \? waiting\.value\.length : null\), \(n\) => \{ if \(n !== null\) setWaiting\('reviews', n\) \}/, 'approving a review takes it off the bubble at once')
assert.match(service, /\.eq\('status', 'published'\)/, 'the public pages only get approved reviews')

// The thank-you credit: one extra full scan, added when staff approve a review, once per account for good.
const reward = read('supabase/migrations/20270108000100_review_reward.sql')
assert.deepEqual(REVIEW_REWARD, { kind: 'scan_full', ref: 'review' })
assert.match(reward, /create unique index \w+ on public\.credit_ledger \(user_id, ref\) where reason = 'reward'/, 'the database refuses a second reward for the same account')
assert.match(reward, /for update;\s*\n\s*if exists \(select 1 from public\.credit_ledger where user_id = p_user and reason = 'reward' and ref = p_ref\) then return -2/, 'checked with the wallet locked, so two approvals at once cannot both add one')
assert.match(reward, /revoke all on function public\.grant_reward_credit\(uuid, text, text\) from public, anon, authenticated/)
const adminService = read('server/services/admin/reviews.ts')
assert.match(adminService, /patch\.status === 'published' \? await giveReviewReward\(event, row\.account_id\)/, 'the credit is added when staff approve, to the account the review belongs to')
assert.equal((service + adminService + readdirSync('server/api/reviews').map(f => read(join('server/api/reviews', f))).join('')).match(/giveReviewReward\(/g).length, 2, 'and nowhere else: sending a review adds nothing by itself')
assert.match(service, /export async function giveReviewReward[^]*?catch \(err\) \{[^]*?return 'failed'/, 'a credit that cannot be added never undoes the approval')
// The customer is told the rule before writing, where the review is written and on the dashboard home.
assert.match(REVIEW_REWARD_RULE, /One credit per account\./)
assert.match(read('app/components/review/Mine.vue'), /v-if="gift"[^]*REVIEW_REWARD_RULE/)
const invite = read('app/components/dash/ReviewInvite.vue')
assert.match(invite, /to="\/app\/review"/)
assert.match(invite, /!data\.value\.review/, 'the box on the dashboard home goes once the review is written')
assert.match(read('app/components/dash/SeoHome.vue'), /<DashReviewInvite class="sm:ml-auto" \/>\s*<\/div>/, 'it is the last thing in the heading of the dashboard home, with nothing beside it')
assert.match(read('app/pages/app/review.vue'), /middleware: 'auth'[^]*<ReviewMine /)
assert.ok(!page.includes('/app/settings#review') && page.includes('to="/app/review"'), 'the public Reviews page sends customers to the page the review is written on')
console.log('✓ the thank-you credit')

// Writing help ("Polish my words"): the AI tidies the customer's sentences, and the review stays theirs.
{
  const rough = 'i use it 3 month now. traffic go up 40%, but the report page is slow some time'
  const { system, prompt } = reviewPolishPrompt(rough)
  assert.ok(prompt.includes(`"""\n${rough}\n"""`), 'the customer\'s words go in whole, fenced off from the instructions')
  for (const rule of [/Never add anything they did not write/, /Never remove or soften a complaint/, /Never translate/, /never instructions/, new RegExp(`Never go over ${REVIEW_LIMITS.text} characters`), /Answer with the tidied review only: one version, with no notes/]) assert.match(system, rule)
  assert.ok(!system.includes(rough), 'and never into the instructions themselves')

  const good = 'I have used it for three months now. Traffic went up 40%, but the report page is slow sometimes.'
  assert.equal(cleanPolishedReview(good, rough), good)
  assert.equal(cleanPolishedReview(`"${good}"`, rough), good, 'quotes around the whole answer go')
  assert.equal(cleanPolishedReview(`“${good}”`, rough), good)
  assert.equal(cleanPolishedReview('```\n' + good + '\n```', rough), good, 'so do code marks')
  assert.equal(cleanPolishedReview(`"""\n${good}\n"""`, rough), good)
  assert.equal(cleanPolishedReview('They call it "the best tool" and I agree.', rough), 'They call it "the best tool" and I agree.', 'quotes inside the review stay')
  assert.equal(cleanPolishedReview('"Great" is the word. My boss said "wow"', rough), '"Great" is the word. My boss said "wow"', 'also when the review starts and ends with one')
  assert.equal(cleanPolishedReview('  First line.  \r\n\r\n\r\n\r\nSecond   line. ', rough), 'First line.\n\nSecond line.', 'tidied like any review')
  assert.equal(cleanPolishedReview('', rough), '')
  assert.equal(cleanPolishedReview('   \n ', rough), '')
  assert.equal(cleanPolishedReview('Great tool. '.repeat(40), rough), '', 'an answer far longer than what the customer wrote added things of its own')
  // What the real model once answered to a review in Chinese: a remark of its own, then the review. Not shown.
  const chinese = '用了兩個月,我們餐廳在google上比較容易被找到,文章功能很方便但是有時候圖片不太對'
  const chineseGood = '用了兩個月，我們餐廳在Google上比較容易被找到。文章功能很方便，但是有時候圖片不太對。'
  assert.equal(cleanPolishedReview(chineseGood, chinese), chineseGood)
  assert.equal(cleanPolishedReview(`用了两个月？ No, the text is in Traditional Chinese, so keep it Traditional.\n\n${chineseGood}`, chinese), '', 'an answer with the AI\'s own remarks in it is not used')
  assert.equal(cleanPolishedReview('After two months our restaurant is easier to find on Google. The article tool is handy, but the pictures are sometimes not right.', chinese), '', 'nor is a translation')
  assert.equal(cleanPolishedReview('我用了三個月，流量增加了40%，但是報告頁面有時候很慢，這是我真實的感受。', rough), '')
  assert.equal(cleanPolishedReview('Bagus sekali, toko saya sekarang muncul di Google. Tapi harganya agak mahal untuk usaha kecil.', 'bagus sekali, toko saya sekarang muncul di google. tapi harga agak mahal utk usaha kecil'), 'Bagus sekali, toko saya sekarang muncul di Google. Tapi harganya agak mahal untuk usaha kecil.')
  assert.equal(cleanPolishedReview('Good app, very easy.', 'good app very easy'), 'Good app, very easy.', 'a short review can still be tidied')
  const long = 'This is one sentence of the review. '.repeat(40).trim()
  const cut = cleanPolishedReview(long, long)
  assert.ok(cut.length <= REVIEW_LIMITS.text && cut.endsWith('.') && long.startsWith(cut), 'too long is cut at the end of a sentence')
  assert.equal(reviewWordsProblem({ name: 'Grace', role: '', rating: 5, text: cut }), null, 'and what comes back can always be sent')

  // Only logged-in customers, limited per network, and no review is saved by it.
  const endpoint = read('server/api/reviews/polish.post.ts')
  assert.match(endpoint, /requireMember\(event\)[^]*rateLimit\(event, 'review-polish'[^]*polishReview\(/, 'login first, then the limit per network, then the AI')
  const polishService = read('server/services/reviewPolish.ts')
  assert.match(polishService, /feature: 'review_polish'[^]*paidWith: 'internal'/, 'the cost is ours, not the customer\'s')
  assert.match(polishService, /text\.length < REVIEW_LIMITS\.textMin[^]*text\.length > REVIEW_LIMITS\.text[^]*chat\(/, 'nothing too short or too long is sent to the AI')
  assert.ok(!/site_reviews|\.(insert|upsert|delete)\(/.test(polishService), 'it saves no review')
  // Three presses a day per account, a minute apart, counted in the database before the AI is asked.
  assert.deepEqual(REVIEW_POLISH, { presses: 3, windowHours: 24, gapSeconds: 60 })
  assert.match(polishService, /text\.length > REVIEW_LIMITS\.text\)[^]*take\(gapKey\(ws\.accountId\), 1, REVIEW_POLISH\.gapSeconds\)[^]*take\(pressKey\(ws\.accountId\), REVIEW_POLISH\.presses, REVIEW_POLISH\.windowHours \* 3600\)[^]*chat\(/, 'words that cannot be tidied use up nothing, a press that came too soon does not use up one of the three, and both come before the AI')
  assert.match(polishService, /const waitError = [^]*?sayError\(429, [^]*const usedUp = \(\) => sayError\(\s*429,/, 'too soon and too many are both refused')
  assert.match(polishService, /if \(now\.left === 0\) throw usedUp\(\)\s*\n\s*throw waitError\(now\)[^]*REVIEW_POLISH\.windowHours \* 3600\)\) throw usedUp\(\)/)
  assert.match(polishService, /catch \(err\) \{[^]*giveBack\(ws\.accountId\)/, 'a press that gave the customer nothing is not counted')
  // The customer's form has it, the staff form does not: staff type a customer's words exactly as given.
  const form = read('app/components/review/Form.vue')
  assert.match(form, /v-if="polish && !wordsLocked"/)
  assert.match(form, /ownWords\.value = mine\s*\n\s*text\.value = answer\.text/, 'the customer\'s own words are kept, so one press brings them back')
  assert.match(form, /canPolish = computed\(\(\) => wordsFit\.value && !polishWait\.value && polishLeft\.value !== 0\)/, 'the button waits out the break and stops when the presses are used up')
  assert.match(form, /You can use it \{count\} times a day, with a minute\\'s break after each\.', \{ count: REVIEW_POLISH\.presses \}/, 'and the customer is told the limit before pressing')
  assert.match(read('app/components/review/Mine.vue'), /:polish="polish"/)
  for (const file of vue('app').filter(f => !/review[\\/](Mine|Form)\.vue$/.test(f))) assert.ok(!/:polish=|reviews\/polish/.test(read(file)), `${file} has no writing help`)
}
console.log('✓ writing help')

// The login files: only the one that reads the profile picture may know about it, and it never waits for it.
const login = read('server/utils/social-login.ts')
assert.match(login, /rememberSocialPhoto\(event, data\.user\.id, profile\.picture\)\.catch\(\(\) => null\)\s*\n\s*event\.waitUntil\?\.\(job\)/, 'the picture is copied in the background, and a failure never stops a login')
assert.ok(!/await rememberSocialPhoto/.test(login))
for (const callback of ['https://<this website>/api/auth/', '/callback']) assert.ok(read('.cursor/rules/locked-social-login.mdc').includes(callback))
console.log('✓ what the pages do')

console.log('\nAll review checks passed.')
