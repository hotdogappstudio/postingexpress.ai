// Checks the Social tab without touching a real network and without asking the AI. Run: npm run test:social
//
// Part 1 checks the small rules that need no network (which networks there are, how long a post is, where the link
// and the hashtags go, what the AI is asked, share windows, scheduling, what X charges).
// Part 2 runs the real code that talks to each network against a stand-in: it answers the way the network's
// documentation says it does, and the test checks what we sent. This catches mistakes in our own code.
// It cannot prove a network really behaves as documented: that needs one real post through each, which is why
// every network is still switched off (SOCIAL_NETWORK_LIVE).
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const work = join(process.cwd(), 'node_modules', '.cache', 'social-test')
mkdirSync(work, { recursive: true })
const here = p => join(process.cwd(), p).replace(/\\/g, '/')

// The server code uses these without importing them (Nuxt hands them out). Here the calls lead to the stand-in.
writeFileSync(join(work, 'globals.ts'), `
export { phrase } from '${here('shared/utils/phrases.ts')}'
export const loggedFetch = (service, url, init) => globalThis.__net(service, url, init)
`)
await build({
  stdin: {
    contents: ['shared/utils/socialNetworks.ts', 'shared/utils/plans.ts', 'server/services/social/net.ts', 'server/services/social/meta.ts', 'server/services/social/threads.ts',
      'server/services/social/linkedin.ts', 'server/services/social/x.ts', 'server/services/social/telegram.ts', 'server/services/social/googleBusiness.ts']
      .map(f => `export * from '${here(f)}'`).join('\n'),
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'bundle.mjs'), logLevel: 'error', inject: [join(work, 'globals.ts')],
  define: { 'import.meta.dev': 'false' }
})
const s = await import(`${pathToFileURL(join(work, 'bundle.mjs')).href}?${Date.now()}`)

// ====================== Part 1: the rules ======================

// ---------- The networks ----------
assert.deepEqual(s.SOCIAL_NETWORK_IDS, ['facebook', 'instagram', 'threads', 'linkedin', 'google_business', 'telegram', 'x',
  'tiktok', 'naver_blog', 'naver_cafe', 'naver_band', 'kakao_channel', 'line', 'xiaohongshu', 'whatsapp', 'pinterest'])
assert.deepEqual(s.PUBLISH_NETWORK_IDS, ['facebook', 'instagram', 'threads', 'linkedin', 'google_business', 'telegram', 'x'])
for (const n of s.SOCIAL_NETWORKS) {
  assert.ok(n.name && n.short && /^#[0-9a-f]{6}$/.test(n.color) && n.style.length > 20, n.id)
  assert.ok(n.aim > 0 && n.aim <= n.limit, `${n.id}: the length asked for fits the network`)
  // A network we post to for the person has a daily number; one we only hand over to has none.
  assert.equal(n.dailyLimit > 0, n.mode === 'publish', n.id)
  // Every post has room for its link and its hashtags, and still some for words.
  assert.ok(n.limit - 80 - n.hashtags * 15 >= 100, `${n.id}: room for words`)
}
assert.equal(s.isSocialNetworkId('line'), true)
assert.equal(s.isSocialNetworkId('myspace'), false)
assert.equal(s.isPublishNetworkId('x'), true)
assert.equal(s.isPublishNetworkId('line'), false)
assert.equal(s.MAX_POST_NETWORKS, 16)
console.log('✓ the 16 networks: 7 we can post to, 9 handed over')

// ---------- What is switched on ----------
// The tab and every network are off until the owner has seen a real post go out through it. When one is switched
// on, say here when its first real post went out.
assert.equal(s.SOCIAL_TAB_LIVE, false)
assert.deepEqual(s.SOCIAL_NETWORK_LIVE, { facebook: false, instagram: false, threads: false, linkedin: false, google_business: false, telegram: false, x: false })
// Built for the live website (import.meta.dev is false here), nothing is ready by itself.
assert.equal(s.socialTabReady(), false)
for (const id of s.PUBLISH_NETWORK_IDS) assert.equal(s.socialNetworkReady(id), false, id)
// The networks of the first release carry "Beta" once they can be connected. The owner says when one comes off.
assert.deepEqual(s.SOCIAL_NETWORK_BETA, ['facebook', 'instagram', 'threads'])
console.log('✓ the tab and every network are still switched off')

// ---------- The monthly numbers ----------
// One set of posts for each article of the plan (it was twice that until 29 December 2026).
for (const plan of ['starter', 'growth', 'agency']) assert.equal(s.ACTION_LIMITS.social_posts.plans[plan], s.PLANS[plan].articlesPerMonth, plan)
assert.deepEqual(s.ACTION_LIMITS.social_posts.plans, { starter: 4, growth: 12, agency: 40 })
assert.equal(s.ACTION_LIMITS.social_posts.trial, 1)
// A post to X costs us money each time: as many as the plan has articles, and none in a trial.
for (const plan of ['starter', 'growth', 'agency']) assert.equal(s.ACTION_LIMITS.x_posts.plans[plan], s.PLANS[plan].articlesPerMonth, plan)
assert.equal(s.ACTION_LIMITS.x_posts.trial, 0)
assert.deepEqual(s.SOCIAL_ACTION_IDS, ['social_posts', 'x_posts'])
console.log('✓ the monthly numbers: 8, 24, 80 sets of posts; 4, 12, 40 posts to X')

// ---------- What X charges ----------
assert.equal(s.xPostCostUsd('Read this https://shop.com/a'), 0.2)
assert.equal(s.xPostCostUsd('No link here'), 0.015)
assert.equal(s.hasLink('see http://a.co'), true)
assert.equal(s.hasLink('see a.co'), false)
console.log('✓ X: $0.20 for a post with a link, $0.015 without')

// ---------- How long a post is ----------
assert.equal(s.socialLength('x', 'hello'), 5)
// X counts every link as 23, however long it is.
assert.equal(s.socialLength('x', 'Read https://shop.com/a-very-long-address-that-goes-on-and-on'), 5 + 23)
// Chinese, Japanese, Korean and emoji count double on X.
assert.equal(s.socialLength('x', '你好'), 4)
assert.equal(s.socialLength('x', '안녕'), 4)
assert.equal(s.socialLength('x', 'a😀'), 3)
assert.equal(s.socialLength('x', 'café'), 4)
// Threads counts an emoji as its 4 bytes; Chinese is one each.
assert.equal(s.socialLength('threads', 'a😀'), 5)
assert.equal(s.socialLength('threads', '你好'), 2)
// The others count what a reader sees.
assert.equal(s.socialLength('facebook', 'a😀'), 2)
assert.equal(s.socialLength('instagram', '你好 https://a.co'), 15)
console.log('✓ a post is counted the way its network counts')

// ---------- Cutting to length ----------
assert.equal(s.trimToLength('facebook', '  short  ', 100), 'short')
const cut = s.trimToLength('facebook', 'The quick brown fox jumps over the lazy dog again and again', 30)
assert.ok(s.socialLength('facebook', cut) <= 30, cut)
assert.ok(cut.endsWith('…') && !/\s…$/.test(cut), cut)
// Cut at the end of a word, not in the middle of one.
assert.equal(cut, 'The quick brown fox jumps…')
// Chinese has no spaces: cut where the room ends.
const zh = s.trimToLength('x', '這是一段很長的中文內容用來測試裁切是否正確', 20)
assert.ok(s.socialLength('x', zh) <= 20 && zh.endsWith('…'), zh)
assert.equal(s.trimToLength('x', 'anything', 1), '')
console.log('✓ a long text is cut at a word, inside the limit')

// ---------- Hashtags ----------
assert.deepEqual(s.cleanHashtags(['#Coffee', 'coffee', 'Hong Kong', '2026', '', '咖啡店', 'a-b!'], 10), ['Coffee', 'HongKong', '咖啡店', 'ab'])
assert.deepEqual(s.cleanHashtags(['a', 'b', 'c'], 2), ['a', 'b'])
assert.deepEqual(s.cleanHashtags(['a'], 0), [])
// The person's own hashtags, typed into one box: with or without "#", spaces or commas between, at most 10.
assert.deepEqual(s.ownHashtags('#BloomCoffee, #hongkong  咖啡店、#bloomcoffee #2026 ＃cafe#latte'), ['BloomCoffee', 'hongkong', '咖啡店', 'cafe', 'latte'])
assert.deepEqual(s.ownHashtags('   '), [])
assert.equal(s.ownHashtags(Array(15).fill(0).map((_, i) => `#tag${i}`).join(' ')).length, s.MAX_OWN_HASHTAGS)
// The reminder with a draft says how many hashtags its network gets, and whether that is the network's rule or ours.
assert.equal(s.socialHashtagNote('threads'), 'Threads allows only one hashtag per post. If you typed your own, the first one is used.')
assert.equal(s.socialHashtagNote('instagram'), 'Instagram allows up to 5 hashtags per post. Yours go in first, then the ones we choose.')
assert.equal(s.socialHashtagNote('facebook'), 'We keep posts on Facebook to 3 hashtags, because a few work better there than many. Yours go in first. To add more, press Edit.')
assert.equal(s.socialHashtagNote('line'), 'Hashtags are not used on LINE, so none are added.')
assert.equal(s.socialHashtagNote('x', english => `[${english}]`), '[We keep posts on {network} to {count} hashtags, because a few work better there than many. Yours go in first. To add more, press Edit.]')
for (const n of s.SOCIAL_NETWORKS) assert.ok(s.socialHashtagNote(n.id).includes(n.name), n.id)
console.log('✓ hashtags are cleaned, never twice, never too many')

// ---------- Putting a post together ----------
const link = 'https://shop.com/blog/best-coffee'
// Facebook: the words, then the link, then at most 3 hashtags.
assert.equal(s.composeSocialPost('facebook', { text: 'Great coffee.', hashtags: ['coffee', 'hk', 'cafe', 'extra'], link }), `Great coffee.\n\n${link}\n\n#coffee #hk #cafe`)
// Whatever link or hashtags the AI wrote into the words are taken out: ours go in their place.
assert.equal(s.composeSocialPost('facebook', { text: 'Great coffee. https://other.com/x\n\n#old #tags', hashtags: ['coffee'], link }), `Great coffee.\n\n${link}\n\n#coffee`)
// Instagram: a link cannot be clicked there, so none is written.
assert.equal(s.composeSocialPost('instagram', { text: 'Great coffee.', hashtags: ['coffee'], link }), 'Great coffee.\n\n#coffee')
// Google Business Profile: the link is the "Learn more" button, and Google does not use hashtags.
assert.equal(s.composeSocialPost('google_business', { text: 'Great coffee.', hashtags: ['coffee'], link }), 'Great coffee.')
// LINE and KakaoTalk: the link, no hashtags.
assert.equal(s.composeSocialPost('line', { text: 'Great coffee.', hashtags: ['coffee'], link }), `Great coffee.\n\n${link}`)
// Threads takes one tag.
assert.equal(s.composeSocialPost('threads', { text: 'Great coffee.', hashtags: ['coffee', 'hk'], link }), `Great coffee.\n\n${link}\n\n#coffee`)
// Too long for X: only the words are cut. The link and the hashtags stay whole.
const longX = s.composeSocialPost('x', { text: 'word '.repeat(100), hashtags: ['coffee', 'hongkong'], link })
assert.ok(s.socialLength('x', longX) <= 280, String(s.socialLength('x', longX)))
assert.ok(longX.includes(link) && longX.endsWith('#coffee #hongkong') && longX.includes('…'), longX)
assert.equal(s.socialPostProblem('x', longX), '')
// A post with no link and no hashtags is just its words.
assert.equal(s.composeSocialPost('whatsapp', { text: 'Hello there.' }), 'Hello there.')
for (const n of s.SOCIAL_NETWORKS) {
  const post = s.composeSocialPost(n.id, { text: '好'.repeat(6000), hashtags: Array(12).fill(0).map((_, i) => `tag${i}`), link })
  assert.equal(s.socialPostProblem(n.id, post), '', `${n.id}: a very long text still fits`)
  assert.equal(post.includes(link), n.link === 'text', `${n.id}: the link is in the text only where it can be clicked`)
}
console.log('✓ each network gets its link and hashtags where it takes them, inside its limit')

// ---------- A post that cannot be saved ----------
assert.equal(s.socialPostProblem('x', '   '), 'Write something first: the post is empty.')
assert.equal(s.socialPostProblem('x', 'a'.repeat(281)), 'This post is 1 character too long for X. Shorten it a little.')
assert.equal(s.socialPostProblem('threads', 'a'.repeat(510)), 'This post is 10 characters too long for Threads. Shorten it a little.')
assert.equal(s.socialPostProblem('x', 'a'.repeat(280)), '')
// In the reader's own language when the page or the server hands over how to say it.
assert.equal(s.socialPostProblem('x', '', english => `[${english}]`), '[Write something first: the post is empty.]')
console.log('✓ an empty or too long post is refused in plain words')

// ---------- What the AI is asked ----------
const brief = { business: 'Bloom Coffee', voice: 'Warm and a little cheeky', language: 'Traditional Chinese', title: 'The best coffee', summary: 'A guide.', text: 'x'.repeat(9000), networks: ['facebook', 'x', 'line'] }
const asked = s.socialPrompt(brief)
assert.match(asked.prompt, /Write every post in Traditional Chinese\./)
assert.match(asked.prompt, /Brand voice: Warm and a little cheeky/)
assert.match(asked.prompt, /- facebook \(Facebook\): about 400 characters/)
assert.match(asked.prompt, /- x \(X\): about 170 characters, never more than 170\. Up to 2 hashtags\./)
assert.match(asked.prompt, /- line \(LINE\): .*No hashtags\./)
assert.doesNotMatch(asked.prompt, /instagram|tiktok/)
// The article is cut: its start says what it is about, and the rest only costs.
assert.equal(asked.prompt.match(/x{100,}/)[0].length, s.SOCIAL_ARTICLE_CHARS)
assert.match(asked.system, /Never invent facts/)
assert.match(asked.system, /Write no link/)
assert.match(s.socialPrompt({ ...brief, voice: ' ' }).prompt, /Brand voice: Friendly, clear and helpful\./)
console.log('✓ the AI is asked once, for the networks ticked, in the article\'s language')

// ---------- The AI's answer ----------
const answer = [
  { network: 'x', text: 'Short and sharp. https://wrong.com', hashtags: ['coffee'] },
  { network: ' Facebook ', text: 'A longer post.', hashtags: ['#coffee', 'coffee', 'hk'] },
  { network: 'tiktok', text: 'Not asked for.', hashtags: [] },
  { network: 'line', text: '   ', hashtags: [] }
]
assert.deepEqual(s.socialPostsFrom(answer, ['facebook', 'x', 'line'], link), [
  { network: 'facebook', text: `A longer post.\n\n${link}\n\n#coffee #hk` },
  { network: 'x', text: `Short and sharp.\n\n${link}\n\n#coffee` }
])
assert.deepEqual(s.socialPostsFrom([], ['facebook'], link), [])
// The person's own hashtags go first, then the AI's, none twice, as many as the network takes (Facebook 3, X 2,
// Threads 1). So where they do not all fit, the person's are the ones kept. A network that takes none gets none.
const tagged = [
  { network: 'facebook', text: 'A longer post.', hashtags: ['coffee', 'Bloom', 'hk'] },
  { network: 'x', text: 'Short and sharp.', hashtags: ['coffee', 'hk'] },
  { network: 'threads', text: 'One idea.', hashtags: ['coffee'] },
  { network: 'line', text: 'Hello.', hashtags: ['coffee'] }
]
assert.deepEqual(s.socialPostsFrom(tagged, ['facebook', 'x', 'threads', 'line'], link, ['bloom', 'mongkok']), [
  { network: 'facebook', text: `A longer post.\n\n${link}\n\n#bloom #mongkok #coffee` },
  { network: 'x', text: `Short and sharp.\n\n${link}\n\n#bloom #mongkok` },
  { network: 'threads', text: `One idea.\n\n${link}\n\n#bloom` },
  { network: 'line', text: `Hello.\n\n${link}` }
])
console.log('✓ the answer becomes finished posts; what was not asked for or is empty is dropped')

// ---------- Handing a post over ----------
const fb = `Great coffee.\n\n${link}\n\n#coffee`
assert.equal(s.socialShareUrl('facebook', { text: fb, link }), `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`)
assert.match(s.socialShareUrl('linkedin', { text: fb, link }), /^https:\/\/www\.linkedin\.com\//)
assert.match(s.socialShareUrl('line', { text: fb, link }), /^https:\/\/social-plugins\.line\.me\//)
const xShare = new URL(s.socialShareUrl('x', { text: fb, link }))
assert.equal(xShare.hostname, 'x.com')
assert.equal(xShare.searchParams.get('url'), link)
assert.equal(xShare.searchParams.get('text'), 'Great coffee.\n\n#coffee')
assert.equal(new URL(s.socialShareUrl('x', { text: 'No link.' })).searchParams.get('text'), 'No link.')
const wa = new URL(s.socialShareUrl('whatsapp', { text: fb, link }))
assert.ok(wa.searchParams.get('text').includes(link) && wa.searchParams.get('text').includes('Great coffee.'))
const tg = new URL(s.socialShareUrl('telegram', { text: fb, link }))
assert.equal(tg.searchParams.get('url'), link)
assert.equal(tg.searchParams.get('text'), 'Great coffee.\n\n#coffee')
assert.equal(new URL(s.socialShareUrl('threads', { text: fb, link })).searchParams.get('text'), fb)
assert.equal(new URL(s.socialShareUrl('naver_band', { text: fb, link })).searchParams.get('body'), fb)
const naver = new URL(s.socialShareUrl('naver_blog', { text: fb, link }))
assert.equal(naver.searchParams.get('url'), link)
assert.equal(naver.searchParams.get('title'), 'Great coffee.')
const pin = new URL(s.socialShareUrl('pinterest', { text: 'Pin this.', link, image: 'https://cdn.shop.com/a.jpg' }))
assert.equal(pin.searchParams.get('media'), 'https://cdn.shop.com/a.jpg')
assert.equal(s.socialShareUrl('pinterest', { text: 'Pin this.', link }), null)
// No share window: the person copies the text and opens the network themselves.
for (const id of ['instagram', 'tiktok', 'kakao_channel', 'xiaohongshu', 'google_business']) {
  assert.equal(s.socialShareUrl(id, { text: fb, link }), null, id)
  assert.match(s.socialNetwork(id).home, /^https:\/\//, `${id} has a page to open instead`)
}
// Facebook, LinkedIn and LINE only take a link: without one there is nothing to open.
for (const id of ['facebook', 'linkedin', 'line']) assert.equal(s.socialShareUrl(id, { text: 'No link.' }), null, id)
console.log('✓ share windows open with the post filled in, where the network has one')

// ---------- Telegram channel names ----------
for (const typed of ['@bloomcoffee', 'bloomcoffee', ' t.me/bloomcoffee ', 'https://t.me/bloomcoffee', 'https://telegram.me/bloomcoffee?start=1', 'https://t.me/bloomcoffee/42']) {
  assert.equal(s.cleanTelegramChannel(typed), '@bloomcoffee', typed)
}
assert.equal(s.cleanTelegramChannel('-1001234567890'), '-1001234567890')
for (const bad of ['', 'abc', 'https://t.me/+AbCdEf123', 'my channel', '@1abc2', 'https://evil.com/bloomcoffee', '-12345']) assert.equal(s.cleanTelegramChannel(bad), '', bad)
assert.equal(s.telegramPostUrl('-1001234567890', 'bloomcoffee', 42), 'https://t.me/bloomcoffee/42')
assert.equal(s.telegramPostUrl('-1001234567890', null, 42), 'https://t.me/c/1234567890/42')
console.log('✓ a Telegram channel is read from a name or an address, never from an invite link')

// ---------- LinkedIn's writing ----------
assert.equal(s.linkedinText('Save 20% (today) at A_B [new] #coffee'), 'Save 20% \\(today\\) at A\\_B \\[new\\] #coffee')
assert.equal(s.linkedinText('a*b|c{d}e@f<g>h~i\\j'), 'a\\*b\\|c\\{d\\}e\\@f\\<g\\>h\\~i\\\\j')
console.log('✓ LinkedIn gets its command signs written out, hashtags left alone')

// ---------- Scheduling ----------
const now = Date.parse('2027-02-10T04:00:00Z')
assert.equal(s.scheduleProblem(NaN, now), 'Choose a day and a time.')
assert.equal(s.scheduleProblem(now + 4 * 60_000, now), 'Choose a time at least 5 minutes from now.')
assert.equal(s.scheduleProblem(now - 86400_000, now), 'Choose a time at least 5 minutes from now.')
assert.equal(s.scheduleProblem(now + 5 * 60_000, now), '')
assert.equal(s.scheduleProblem(now + 60 * 86400_000, now), '')
assert.equal(s.scheduleProblem(now + 61 * 86400_000, now), 'Choose a time within the next 60 days.')
// Autopilot: the first post an hour after the article, the rest 45 minutes apart.
assert.equal(s.autopilotPostTime(now, 0), now + 60 * 60_000)
assert.equal(s.autopilotPostTime(now, 2), now + 150 * 60_000)
console.log('✓ a post can be scheduled from 5 minutes to 60 days ahead')

// ====================== Part 2: the networks, against stand-ins ======================

let calls = []
let reply = () => json(200, {})
const json = (status, body, headers = {}) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const asCall = (service, url, init = {}) => ({
  service, url, method: init.method ?? 'GET', headers: init.headers ?? {},
  form: typeof init.body === 'string' && String(init.headers?.['content-type']).includes('form') ? Object.fromEntries(new URLSearchParams(init.body)) : null,
  json: typeof init.body === 'string' && String(init.headers?.['content-type']).includes('json') ? JSON.parse(init.body) : null,
  bytes: init.body instanceof Uint8Array ? init.body : null,
  query: Object.fromEntries(new URL(url).searchParams), path: new URL(url).pathname, redirect: init.redirect
})
globalThis.__net = async (service, url, init) => { const call = asCall(service, url, init); calls.push(call); return reply(call, calls.length) }
// Anything that does not go through the logged call (Telegram, and fetching a picture) arrives here.
let direct = []
let directReply = () => json(200, {})
const realFetch = globalThis.fetch
globalThis.fetch = async (url, init) => { const call = asCall('direct', String(url), init); direct.push(call); return directReply(call, direct.length) }
const fresh = (answer, directAnswer = () => json(200, {})) => { calls = []; direct = []; reply = answer; directReply = directAnswer }
const fails = async (run, check) => {
  let thrown
  try { await run() } catch (err) { thrown = err }
  assert.ok(thrown, 'expected it to fail')
  check(thrown)
}
const app = { clientId: 'APP_ID', clientSecret: 'APP_SECRET' }
const back = 'https://www.postingexpress.ai/api/social/meta/callback'
const post = { text: fb, link, imageUrl: 'https://cdn.shop.com/cover.jpg', title: 'The best coffee', description: 'A guide.', language: 'Traditional Chinese' }

// ---------- The careful call ----------
await fails(() => s.socialCall('x', 'http://api.x.com/2/tweets'), err => assert.match(err.message, /not an https address/))
fresh(() => new Response(null, { status: 302, headers: { location: 'https://evil.com/' } }))
await fails(() => s.socialCall('x', 'https://api.x.com/2/tweets'), err => assert.match(err.message, /another address/))
assert.equal(calls[0].redirect, 'manual')
console.log('✓ a key is only ever sent over https, and never on to another address')

// ---------- Facebook and Instagram ----------
const approve = new URL(s.metaApproveUrl(app, back, 'STATE'))
assert.equal(`${approve.origin}${approve.pathname}`, 'https://www.facebook.com/v27.0/dialog/oauth')
assert.equal(approve.searchParams.get('redirect_uri'), back)
assert.equal(approve.searchParams.get('state'), 'STATE')
// business_management: without it a Page that sits in a business portfolio is left out of the person's list.
assert.equal(approve.searchParams.get('scope'), 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,business_management')
assert.equal(approve.searchParams.get('config_id'), null)
// With a configuration made in the Meta app, Meta is asked for that and not for the list: never both.
const withConfig = new URL(s.metaApproveUrl({ ...app, configId: '1234567890' }, back, 'STATE'))
assert.equal(withConfig.searchParams.get('config_id'), '1234567890')
assert.equal(withConfig.searchParams.get('scope'), null)
assert.equal(withConfig.searchParams.get('response_type'), 'code')

fresh((c, n) => json(200, { access_token: n === 1 ? 'SHORT' : 'LONG' }))
assert.equal(await s.metaUserKey(app, 'CODE', back), 'LONG')
assert.equal(calls.length, 2)
assert.equal(calls[0].query.code, 'CODE')
assert.equal(calls[0].query.redirect_uri, back)
assert.equal(calls[1].query.grant_type, 'fb_exchange_token')
assert.equal(calls[1].query.fb_exchange_token, 'SHORT')

fresh(() => json(200, { data: [
  { id: '111', name: 'Bloom Coffee', access_token: 'PAGE1', instagram_business_account: { id: '999', username: 'bloomcoffee' } },
  { id: '222', name: 'Bloom Tea', access_token: 'PAGE2' },
  { id: '333', name: 'No key' }
] }))
assert.deepEqual(await s.metaPages('LONG'), [
  { id: '111', name: 'Bloom Coffee', access: 'PAGE1', instagram: { id: '999', username: 'bloomcoffee' } },
  { id: '222', name: 'Bloom Tea', access: 'PAGE2', instagram: null }
])
assert.equal(calls[0].path, '/v27.0/me/accounts')
// When no Page comes back, what the person allowed and declined is read for the log.
fresh(() => json(200, { data: [{ permission: 'pages_show_list', status: 'granted' }, { permission: 'pages_manage_posts', status: 'declined' }, { permission: 'email', status: 'expired' }] }))
assert.deepEqual(await s.metaGranted('LONG'), { granted: ['pages_show_list'], declined: ['pages_manage_posts'] })
assert.equal(calls[0].path, '/v27.0/me/permissions')

// The cover is the post's picture and the words are its caption; the address kept is the post's, not the picture's.
fresh(() => json(200, { id: '777', post_id: '111_555' }))
assert.deepEqual(await s.publishFacebook({ accountId: '111', access: 'PAGE1', settings: {} }, post), { url: 'https://www.facebook.com/111_555' })
assert.equal(calls[0].method, 'POST')
assert.equal(calls[0].path, '/v27.0/111/photos')
assert.deepEqual(calls[0].form, { url: post.imageUrl, caption: fb, access_token: 'PAGE1' })
assert.equal(calls.length, 1)
// An article without a cover goes as words, and Facebook shows the article as a card under them.
fresh(() => json(200, { id: '111_556' }))
assert.deepEqual(await s.publishFacebook({ accountId: '111', access: 'PAGE1', settings: {} }, { ...post, imageUrl: null }), { url: 'https://www.facebook.com/111_556' })
assert.equal(calls[0].path, '/v27.0/111/feed')
assert.deepEqual(calls[0].form, { message: fb, link, access_token: 'PAGE1' })
// The key has stopped working (password changed, app removed): the person has to connect again.
fresh(() => json(400, { error: { message: 'Error validating access token', code: 190 } }))
await fails(() => s.publishFacebook({ accountId: '111', access: 'OLD', settings: {} }, post), (err) => {
  assert.ok(err instanceof s.SocialError && err.lapsed)
  assert.equal(err.message, s.SOCIAL_LAPSED)
  assert.equal(err.detail, 'Error validating access token')
})
fresh(() => json(403, { error: { message: '(#200) Requires pages_manage_posts', code: 200 } }))
await fails(() => s.publishFacebook({ accountId: '111', access: 'PAGE1', settings: {} }, post), err => assert.equal(err.message, s.SOCIAL_NOT_ALLOWED))
fresh(() => json(400, { error: { message: 'Application request limit reached', code: 4 } }))
await fails(() => s.publishFacebook({ accountId: '111', access: 'PAGE1', settings: {} }, post), err => assert.ok(err.message === s.SOCIAL_BUSY && !err.lapsed))
fresh(() => json(400, { error: { message: 'Invalid parameter', code: 100 } }))
await fails(() => s.publishFacebook({ accountId: '111', access: 'PAGE1', settings: {} }, post), err => assert.ok(err.message === s.SOCIAL_REFUSED && !err.lapsed))

// Instagram: hand the picture over, wait until Instagram has it, publish, read the address.
const ig = { accountId: '999', access: 'PAGE1', settings: {} }
const igPost = { ...post, text: 'Great coffee.\n\n#coffee' }
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status_code: 'IN_PROGRESS' }) : n === 3 ? json(200, { status_code: 'FINISHED' }) : n === 4 ? json(200, { id: 'MEDIA' }) : json(200, { permalink: 'https://www.instagram.com/p/abc/' }))
assert.deepEqual(await s.publishInstagram(ig, igPost, 0), { url: 'https://www.instagram.com/p/abc/' })
assert.equal(calls.length, 5)
assert.equal(calls[0].path, '/v27.0/999/media')
assert.deepEqual(calls[0].form, { image_url: post.imageUrl, caption: igPost.text, access_token: 'PAGE1' })
assert.equal(calls[1].path, '/v27.0/BOX')
assert.equal(calls[3].path, '/v27.0/999/media_publish')
assert.equal(calls[3].form.creation_id, 'BOX')
// A picture our AI made is said to be so, and Instagram labels the post. A picture the person uploaded is not.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status_code: 'FINISHED' }) : n === 3 ? json(200, { id: 'MEDIA' }) : json(200, { permalink: 'https://www.instagram.com/p/abc/' }))
await s.publishInstagram(ig, { ...igPost, aiPicture: true }, 0)
assert.deepEqual(calls[0].form, { image_url: post.imageUrl, caption: igPost.text, is_ai_generated: 'true', access_token: 'PAGE1' })
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status_code: 'FINISHED' }) : n === 3 ? json(200, { id: 'MEDIA' }) : json(200, { permalink: 'https://www.instagram.com/p/abc/' }))
await s.publishInstagram(ig, { ...igPost, aiPicture: false }, 0)
assert.equal('is_ai_generated' in calls[0].form, false)
// Which pictures are the person's own: the uploaded file itself, or the JPEG made from it for the networks.
const uploads = ['u1/a1/best-coffee-2.png', 'u1/a1/best-coffee-3.jpg']
assert.equal(s.isOwnPicture('u1/a1/social-best-coffee-2.jpg', uploads), true)
assert.equal(s.isOwnPicture('u1/a1/best-coffee-3.jpg', uploads), true)
assert.equal(s.isOwnPicture('u1/a1/social-best-coffee-1.jpg', uploads), false)
assert.equal(s.isOwnPicture('u1/a1/best-coffee-1.jpg', uploads), false)
// The same file name under another article is another picture.
assert.equal(s.isOwnPicture('u1/a2/social-best-coffee-2.jpg', uploads), false)
assert.equal(s.isOwnPicture('u1/a1/social-best-coffee-2.jpg', null), false)
assert.equal(s.isOwnPicture(null, uploads), false)
// No picture: Instagram is not asked at all.
fresh(() => json(200, {}))
await fails(() => s.publishInstagram(ig, { ...igPost, imageUrl: null }, 0), err => assert.equal(err.message, s.SOCIAL_NEEDS_PICTURE))
assert.equal(calls.length, 0)
// Instagram could not use the picture: nothing is published.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : json(200, { status_code: 'ERROR', status: 'Error: the image ratio is not supported' }))
await fails(() => s.publishInstagram(ig, igPost, 0), err => assert.ok(err.message === s.SOCIAL_REFUSED && /ratio/.test(err.detail)))
assert.equal(calls.length, 2)
// The post went out but its address could not be read: still a success.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status_code: 'FINISHED' }) : n === 3 ? json(200, { id: 'MEDIA' }) : json(500, {}))
assert.deepEqual(await s.publishInstagram(ig, igPost, 0), { url: null })
// The address is asked for three times, and never the post sent again.
assert.equal(calls.length, 6)
assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, 1)
// A fresh post is sometimes not readable at once: the address comes with the second ask.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status_code: 'FINISHED' }) : n === 3 ? json(200, { id: 'MEDIA' }) : n === 4 ? json(500, {}) : json(200, { permalink: 'https://www.instagram.com/p/abc/' }))
assert.deepEqual(await s.publishInstagram(ig, igPost, 0), { url: 'https://www.instagram.com/p/abc/' })
assert.equal(calls.length, 5)
console.log('✓ Facebook and Instagram: approve, choose a Page, post, and read a refusal right')

// ---------- Threads ----------
const thBack = 'https://www.postingexpress.ai/api/social/threads/callback'
const thApprove = new URL(s.threadsApproveUrl(app, thBack, 'STATE'))
assert.equal(`${thApprove.origin}${thApprove.pathname}`, 'https://threads.com/oauth/authorize')
assert.equal(thApprove.searchParams.get('scope'), 'threads_basic,threads_content_publish')
fresh((c, n) => n === 1 ? json(200, { access_token: 'SHORT', user_id: 12345678901234567890 }) : n === 2 ? json(200, { access_token: 'LONG', expires_in: 5184000 }) : json(200, { id: '12345678901234567890', username: 'bloom' }))
const th = await s.threadsFirstKeys(app, 'CODE#_', thBack)
// The ID comes from the profile as text: as a number it is too long to survive.
assert.equal(th.userId, '12345678901234567890')
assert.equal(th.username, 'bloom')
assert.equal(th.access, 'LONG')
assert.ok(Math.abs(Date.parse(th.expires) - Date.now() - 5184000_000) < 5000)
assert.equal(calls[0].form.code, 'CODE')
assert.equal(calls[0].url, 'https://graph.threads.com/oauth/access_token')
assert.equal(calls[1].query.grant_type, 'th_exchange_token')
fresh(() => json(200, { access_token: 'LONGER', expires_in: 5184000 }))
assert.equal((await s.threadsNextKeys('LONG')).access, 'LONGER')
assert.equal(calls[0].query.grant_type, 'th_refresh_token')

const thLogin = { accountId: '12345678901234567890', access: 'LONG', settings: {} }
// Hand the post over, ask whether Threads has it ready, publish, read the address.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status: 'FINISHED', id: 'BOX' }) : n === 3 ? json(200, { id: 'POST' }) : json(200, { permalink: 'https://www.threads.com/@bloom/post/abc' }))
assert.deepEqual(await s.publishThreads(thLogin, post, 0), { url: 'https://www.threads.com/@bloom/post/abc' })
// The cover is the post's picture; the article's address is in the words, and no card is asked for.
assert.deepEqual(calls[0].form, { media_type: 'IMAGE', text: fb, access_token: 'LONG', image_url: post.imageUrl })
assert.equal(calls[0].path, '/v1.0/12345678901234567890/threads')
assert.equal(calls[1].path, '/v1.0/BOX')
assert.equal(calls[1].query.fields, 'status,error_message')
assert.equal(calls[2].path, '/v1.0/12345678901234567890/threads_publish')
assert.equal(calls[2].form.creation_id, 'BOX')
assert.equal(calls.length, 4)
// Words that Threads is still working on are waited for, not published early.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n <= 3 ? json(200, { status: 'IN_PROGRESS' }) : n === 4 ? json(200, { status: 'FINISHED' }) : n === 5 ? json(200, { id: 'POST' }) : json(200, { permalink: 'https://www.threads.com/@bloom/post/abc' }))
await s.publishThreads(thLogin, post, 0)
assert.equal(calls[4].path, '/v1.0/12345678901234567890/threads_publish')
// Threads could not use the post: nothing is published, and its own reason is kept.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : json(200, { status: 'ERROR', error_message: 'UNKNOWN' }))
await fails(() => s.publishThreads(thLogin, post, 0), err => assert.ok(err.message === s.SOCIAL_REFUSED && err.detail === 'UNKNOWN' && !err.lapsed))
assert.equal(calls.length, 2)
// Still not ready after every check: "busy", so the person can try again, and nothing was published.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : json(200, { status: 'IN_PROGRESS' }))
await fails(() => s.publishThreads(thLogin, post, 0), err => assert.ok(err.message === s.SOCIAL_BUSY && !err.lapsed))
assert.ok(calls.every(c => !c.path.endsWith('/threads_publish')))
// Without a link the cover is still the post's picture, and Threads is given time to fetch it.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status: 'IN_PROGRESS' }) : n === 3 ? json(200, { status: 'FINISHED' }) : n === 4 ? json(200, { id: 'POST' }) : json(200, { permalink: 'https://www.threads.com/@bloom/post/abd' }))
await s.publishThreads(thLogin, { ...post, link: null, text: 'Great coffee.' }, 0)
assert.equal(calls[0].form.media_type, 'IMAGE')
assert.equal(calls[0].form.image_url, post.imageUrl)
assert.equal(calls.length, 5)
// An article without a cover goes as text, and Threads shows the article as a card under the words.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status: 'FINISHED' }) : n === 3 ? json(200, { id: 'POST' }) : json(200, { permalink: 'https://www.threads.com/@bloom/post/abe' }))
await s.publishThreads(thLogin, { ...post, imageUrl: null }, 0)
assert.deepEqual(calls[0].form, { media_type: 'TEXT', text: fb, access_token: 'LONG', link_attachment: link })
// Threads sometimes does not find a post it was handed a moment ago (its error 24). That is waited out, both when
// asking whether the post is ready and when publishing it, and the same post is sent again, never a new one.
const notFound = () => json(400, { error: { message: 'The media with ID BOX cannot be found', type: 'OAuthException', code: 24, error_subcode: 4279009 } })
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? notFound() : n === 3 ? json(200, { status: 'FINISHED' }) : n <= 5 ? notFound() : n === 6 ? json(200, { id: 'POST' }) : json(200, { permalink: 'https://www.threads.com/@bloom/post/abc' }))
assert.deepEqual(await s.publishThreads(thLogin, post, 0), { url: 'https://www.threads.com/@bloom/post/abc' })
assert.deepEqual(calls.map(c => c.path.split('/').pop()), ['threads', 'BOX', 'BOX', 'threads_publish', 'threads_publish', 'threads_publish', 'POST'])
assert.ok(calls.filter(c => c.path.endsWith('/threads_publish')).every(c => c.form.creation_id === 'BOX'))
assert.equal(calls.filter(c => c.path.endsWith('/threads')).length, 1)
// Still not found after every try: "busy", so the person can try again, with what Threads said.
fresh((c) => c.path.endsWith('/threads') ? json(200, { id: 'BOX' }) : c.path.endsWith('/threads_publish') ? notFound() : json(200, { status: 'FINISHED' }))
await fails(() => s.publishThreads(thLogin, post, 0), err => assert.ok(err.message === s.SOCIAL_BUSY && !err.lapsed && /cannot be found/.test(err.detail)))
assert.equal(calls.filter(c => c.path.endsWith('/threads_publish')).length, 4)
// Threads said "not found" but published it all the same: it counts as posted, so it is not sent a second time.
let looks = 0
fresh((c) => c.path.endsWith('/threads') ? json(200, { id: 'BOX' }) : c.path.endsWith('/threads_publish') ? notFound() : json(200, { status: ++looks === 1 ? 'FINISHED' : 'PUBLISHED' }))
assert.deepEqual(await s.publishThreads(thLogin, post, 0), { url: null })
// The post is out but Threads does not find it yet when asked for its address: asked again, the address is there.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status: 'FINISHED' }) : n === 3 ? json(200, { id: 'POST' }) : n === 4 ? notFound() : json(200, { permalink: 'https://www.threads.com/@bloom/post/abc' }))
assert.deepEqual(await s.publishThreads(thLogin, post, 0), { url: 'https://www.threads.com/@bloom/post/abc' })
assert.deepEqual(calls.map(c => c.path.split('/').pop()), ['threads', 'BOX', 'threads_publish', 'POST', 'POST'])
// Never found: still a success, without an address, after three asks and one publish.
fresh((c, n) => n === 1 ? json(200, { id: 'BOX' }) : n === 2 ? json(200, { status: 'FINISHED' }) : n === 3 ? json(200, { id: 'POST' }) : notFound())
assert.deepEqual(await s.publishThreads(thLogin, post, 0), { url: null })
assert.deepEqual(calls.map(c => c.path.split('/').pop()), ['threads', 'BOX', 'threads_publish', 'POST', 'POST', 'POST'])
fresh(() => json(400, { error: { message: 'Session has expired', code: 190 } }))
await fails(() => s.publishThreads(thLogin, post, 0), err => assert.ok(err.lapsed && err.message === s.SOCIAL_LAPSED))
console.log('✓ Threads: approve, keep the key alive, post with the cover as the picture, and wait out "not found"')

// ---------- LinkedIn ----------
const liBack = 'https://www.postingexpress.ai/api/social/linkedin/callback'
const liApprove = new URL(s.linkedinApproveUrl(app, liBack, 'STATE'))
assert.equal(liApprove.searchParams.get('scope'), 'openid profile w_member_social')
assert.equal(liApprove.searchParams.get('redirect_uri'), liBack)
fresh((c, n) => n === 1 ? json(200, { access_token: 'LI', expires_in: 5184000 }) : json(200, { sub: 'abc123', name: 'Mei Chan' }))
const li = await s.linkedinFirstKeys(app, 'CODE', liBack)
assert.equal(li.userId, 'abc123')
assert.equal(li.name, 'Mei Chan')
assert.equal(li.refresh, undefined)
assert.deepEqual(calls[0].form, { grant_type: 'authorization_code', code: 'CODE', redirect_uri: liBack, client_id: 'APP_ID', client_secret: 'APP_SECRET' })
assert.equal(calls[1].headers.authorization, 'Bearer LI')

const liLogin = { accountId: 'abc123', access: 'LI', settings: {} }
const liPost = { ...post, text: `Save 20% (today).\n\n${link}\n\n#coffee` }
// The cover is put on LinkedIn first (three steps), then the post is made with it as the card's picture.
fresh((c, n) => n === 1 ? json(200, { value: { uploadUrl: 'https://www.linkedin.com/dms-uploads/abc', image: 'urn:li:image:1' } }) : n === 2 ? json(201, undefined) : json(201, undefined, { 'x-restli-id': 'urn:li:share:777' }),
  () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/jpeg' } }))
assert.deepEqual(await s.publishLinkedin(liLogin, liPost), { url: 'https://www.linkedin.com/feed/update/urn:li:share:777/' })
assert.equal(direct[0].url, post.imageUrl)
assert.deepEqual(calls[0].json, { initializeUploadRequest: { owner: 'urn:li:person:abc123' } })
assert.equal(calls[1].method, 'PUT')
assert.equal(calls[1].bytes.length, 3)
const sentLi = calls[2]
assert.equal(sentLi.url, 'https://api.linkedin.com/rest/posts')
assert.equal(sentLi.headers['linkedin-version'], '202611')
assert.equal(sentLi.headers['x-restli-protocol-version'], '2.0.0')
assert.equal(sentLi.headers.authorization, 'Bearer LI')
assert.equal(sentLi.json.author, 'urn:li:person:abc123')
assert.equal(sentLi.json.commentary, `Save 20% \\(today\\).\n\n${link}\n\n#coffee`)
assert.deepEqual(sentLi.json.content, { article: { source: link, title: 'The best coffee', description: 'A guide.', thumbnail: 'urn:li:image:1' } })
assert.equal(sentLi.json.visibility, 'PUBLIC')
assert.equal(sentLi.json.lifecycleState, 'PUBLISHED')
// The picture could not be fetched: the post still goes out, with a plain card.
fresh(() => json(201, undefined, { 'x-restli-id': 'urn:li:share:778' }), () => new Response(null, { status: 404 }))
assert.deepEqual(await s.publishLinkedin(liLogin, liPost), { url: 'https://www.linkedin.com/feed/update/urn:li:share:778/' })
assert.equal(calls.length, 1)
assert.equal(calls[0].json.content.article.thumbnail, undefined)
fresh(() => json(401, { message: 'The token used in the request has expired', status: 401 }), () => new Response(null, { status: 404 }))
await fails(() => s.publishLinkedin(liLogin, liPost), err => assert.ok(err.lapsed && /expired/.test(err.detail)))
fresh(() => json(422, { message: 'Content is a duplicate of urn:li:share:777', status: 422 }), () => new Response(null, { status: 404 }))
await fails(() => s.publishLinkedin(liLogin, liPost), err => assert.ok(!err.lapsed && err.message === s.SOCIAL_REFUSED && /duplicate/.test(err.detail)))
// The code was already used: the person starts again. Our own secret being wrong is not theirs to fix.
fresh(() => json(400, { error: 'invalid_grant', error_description: 'authorization code expired' }))
await fails(() => s.linkedinFirstKeys(app, 'OLD', liBack), err => assert.ok(err instanceof s.SocialError && err.lapsed))
fresh(() => json(401, { error: 'invalid_client', error_description: 'Client authentication failed' }))
await fails(() => s.linkedinFirstKeys(app, 'CODE', liBack), err => assert.ok(!(err instanceof s.SocialError)))
console.log('✓ LinkedIn: approve, post with the article as a card, and read a refusal right')

// ---------- X ----------
const xBack = 'https://www.postingexpress.ai/api/social/x/callback'
const xApprove = s.xApproveUrl(app, xBack, 'STATE', 'CHALLENGE')
assert.ok(xApprove.startsWith('https://x.com/i/oauth2/authorize?'))
assert.ok(xApprove.includes('scope=tweet.read%20tweet.write%20users.read%20offline.access'), xApprove)
assert.equal(new URL(xApprove).searchParams.get('code_challenge'), 'CHALLENGE')
assert.equal(new URL(xApprove).searchParams.get('code_challenge_method'), 'S256')
fresh((c, n) => n === 1 ? json(200, { access_token: 'XA', refresh_token: 'XR', expires_in: 7200 }) : json(200, { data: { id: '42', username: 'bloomcoffee', name: 'Bloom' } }))
const xKeys = await s.xFirstKeys(app, 'CODE', xBack, 'VERIFIER')
assert.deepEqual({ access: xKeys.access, refresh: xKeys.refresh, userId: xKeys.userId, username: xKeys.username }, { access: 'XA', refresh: 'XR', userId: '42', username: 'bloomcoffee' })
assert.equal(calls[0].url, 'https://api.x.com/2/oauth2/token')
assert.equal(calls[0].headers.authorization, `Basic ${Buffer.from('APP_ID:APP_SECRET').toString('base64')}`)
assert.deepEqual(calls[0].form, { grant_type: 'authorization_code', code: 'CODE', redirect_uri: xBack, code_verifier: 'VERIFIER', client_id: 'APP_ID' })
assert.ok(Math.abs(Date.parse(xKeys.expires) - Date.now() - 7200_000) < 5000)
fresh(() => json(200, { access_token: 'XA2', refresh_token: 'XR2', expires_in: 7200 }))
assert.deepEqual((({ access, refresh }) => ({ access, refresh }))(await s.xNextKeys(app, 'XR')), { access: 'XA2', refresh: 'XR2' })
assert.deepEqual(calls[0].form, { grant_type: 'refresh_token', refresh_token: 'XR', client_id: 'APP_ID' })
// The refresh key was already used or has run out: only the person connecting again helps.
fresh(() => json(400, { error: 'invalid_request', error_description: 'Value passed for the token was invalid.' }))
await fails(() => s.xNextKeys(app, 'XR'), err => assert.ok(err instanceof s.SocialError && err.lapsed))
// X is down: the keys may still be fine, so the account is not marked.
fresh(() => json(503, {}))
await fails(() => s.xNextKeys(app, 'XR'), err => assert.ok(!(err instanceof s.SocialError)))

const xLogin = { accountId: '42', access: 'XA', settings: { username: 'bloomcoffee' } }
fresh(() => json(201, { data: { id: '1900000000000000001', text: fb } }))
assert.deepEqual(await s.publishX(xLogin, post), { url: 'https://x.com/bloomcoffee/status/1900000000000000001' })
assert.equal(calls[0].url, 'https://api.x.com/2/tweets')
assert.deepEqual(calls[0].json, { text: fb })
assert.equal(calls[0].headers.authorization, 'Bearer XA')
// Our own credit at X has run out: not the person's doing, and the connection is fine.
fresh(() => json(402, { title: 'CreditsDepleted', detail: 'Your enrolled account does not have any credits to fulfill this request.' }))
await fails(() => s.publishX(xLogin, post), err => assert.ok(err.outOfCredit && !err.lapsed && err.message === s.X_NO_CREDIT))
fresh(() => json(401, { title: 'Unauthorized', detail: 'Unauthorized' }))
await fails(() => s.publishX(xLogin, post), err => assert.ok(err.lapsed && !err.outOfCredit))
// X has had this post before: refused, but the account stays connected.
fresh(() => json(403, { title: 'Forbidden', detail: 'You are not allowed to create a Tweet with duplicate content.' }))
await fails(() => s.publishX(xLogin, post), err => assert.ok(!err.lapsed && !err.outOfCredit && err.message === s.SOCIAL_REFUSED && /duplicate/.test(err.detail)))
fresh(() => json(429, { title: 'Too Many Requests' }))
await fails(() => s.publishX(xLogin, post), err => assert.ok(err.message === s.SOCIAL_BUSY && !err.outOfCredit))
console.log('✓ X: approve with PKCE, renew the keys, post, and tell "no credit" from a refusal')

// ---------- Telegram ----------
const TOKEN = '123456:SECRET-bot-key'
const tgOk = result => json(200, { ok: true, result })
fresh(() => json(200, {}), () => tgOk({ id: 777, username: 'PostingExpressBot' }))
assert.deepEqual(await s.telegramBot(TOKEN), { id: 777, username: 'PostingExpressBot' })
// The bot's key is in the address, so these calls never pass the logger.
assert.equal(calls.length, 0)
assert.equal(direct[0].url, `https://api.telegram.org/bot${TOKEN}/getMe`)
fresh(() => json(200, {}), () => json(401, { ok: false, error_code: 401, description: 'Unauthorized' }))
assert.equal(await s.telegramBot('wrong'), null)

fresh(() => json(200, {}), (c, n) => n === 1 ? tgOk({ id: -1001234567890, type: 'channel', title: 'Bloom Coffee', username: 'bloomcoffee' }) : tgOk({ status: 'administrator', can_post_messages: true }))
assert.deepEqual(await s.telegramChannel(TOKEN, 777, '@bloomcoffee'), { chatId: '-1001234567890', title: 'Bloom Coffee', username: 'bloomcoffee' })
assert.deepEqual(direct[0].json, { chat_id: '@bloomcoffee' })
assert.deepEqual(direct[1].json, { chat_id: -1001234567890, user_id: 777 })
// The bot is in the channel but may not post.
fresh(() => json(200, {}), (c, n) => n === 1 ? tgOk({ id: -1001234567890, type: 'channel', title: 'Bloom Coffee' }) : tgOk({ status: 'administrator', can_post_messages: false }))
await fails(() => s.telegramChannel(TOKEN, 777, '@bloomcoffee'), err => assert.equal(err.message, s.TELEGRAM_NOT_ADMIN))
// The bot is not in the channel, or the name is wrong: Telegram says the same for both.
fresh(() => json(200, {}), () => json(400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' }))
await fails(() => s.telegramChannel(TOKEN, 777, '@nobody'), err => assert.ok(err.message === s.TELEGRAM_NOT_ADMIN && /chat not found/.test(err.detail)))
fresh(() => json(200, {}), () => tgOk({ id: 5, type: 'private' }))
await fails(() => s.telegramChannel(TOKEN, 777, '@someone'), err => assert.equal(err.message, s.TELEGRAM_NOT_CHANNEL))

const tgLogin = { accountId: '-1001234567890', access: '', settings: { username: 'bloomcoffee' } }
fresh(() => json(200, {}), () => tgOk({ message_id: 42 }))
assert.deepEqual(await s.publishTelegram(TOKEN, tgLogin, post), { url: 'https://t.me/bloomcoffee/42' })
assert.ok(direct[0].url.endsWith('/sendMessage'))
assert.deepEqual(direct[0].json, { chat_id: '-1001234567890', text: fb })
// Without a link the cover goes out as the post's picture.
fresh(() => json(200, {}), () => tgOk({ message_id: 43 }))
await s.publishTelegram(TOKEN, tgLogin, { ...post, link: null, text: 'Great coffee.' })
assert.ok(direct[0].url.endsWith('/sendPhoto'))
assert.deepEqual(direct[0].json, { chat_id: '-1001234567890', photo: post.imageUrl, caption: 'Great coffee.' })
// The bot was taken out of the channel: the person has to add it again.
fresh(() => json(200, {}), () => json(403, { ok: false, error_code: 403, description: 'Forbidden: bot is not a member of the channel chat' }))
await fails(() => s.publishTelegram(TOKEN, tgLogin, post), err => assert.ok(err.lapsed && err.message === s.SOCIAL_LAPSED))
// Telegram cannot be reached: the error never carries the address, which has the bot's key in it.
fresh(() => json(200, {}), () => { throw new Error(`connect ECONNREFUSED https://api.telegram.org/bot${TOKEN}/sendMessage`) })
await fails(() => s.publishTelegram(TOKEN, tgLogin, post), err => assert.ok(!err.message.includes('SECRET') && /could not be reached/.test(err.message), err.message))
assert.equal(calls.length, 0)
console.log('✓ Telegram: the bot is checked in the channel, posts, and its key is never logged')

// ---------- Google Business Profile ----------
const gLogin = { accountId: 'accounts/1/locations/2', access: 'GOOGLE', settings: {} }
const gPost = { ...post, text: 'Great coffee.' }
fresh(() => json(200, { name: 'accounts/1/locations/2/localPosts/9', searchUrl: 'https://local.google.com/place?id=1&use=posts&lpsid=9' }))
assert.deepEqual(await s.publishGoogleBusiness(gLogin, gPost), { url: 'https://local.google.com/place?id=1&use=posts&lpsid=9' })
assert.equal(calls[0].url, 'https://mybusiness.googleapis.com/v4/accounts/1/locations/2/localPosts')
assert.equal(calls[0].headers.authorization, 'Bearer GOOGLE')
assert.deepEqual(calls[0].json, {
  languageCode: 'zh-TW', summary: 'Great coffee.', topicType: 'STANDARD',
  callToAction: { actionType: 'LEARN_MORE', url: link }, media: [{ mediaFormat: 'PHOTO', sourceUrl: post.imageUrl }]
})
// No business was chosen: Google is not asked.
fresh(() => json(200, {}))
await fails(() => s.publishGoogleBusiness({ ...gLogin, accountId: 'pending' }, gPost), err => assert.ok(err.lapsed))
assert.equal(calls.length, 0)
// No quota is what Google answers until it approves our app: ours to fix, so the connection is left alone.
fresh(() => json(429, { error: { message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } }))
await fails(() => s.publishGoogleBusiness(gLogin, gPost), err => assert.ok(!err.lapsed && err.message === s.SOCIAL_BUSY))
console.log('✓ Google Business Profile: an update with a "Learn more" button and the cover')

globalThis.fetch = realFetch
console.log('\nAll social checks passed.')
