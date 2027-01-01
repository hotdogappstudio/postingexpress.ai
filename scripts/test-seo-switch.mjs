// Checks that the parts copied from SEOExpress.ai are closed while SEO_FEATURES_LIVE is off: no menu tab, no page, no
// server address and no timed job of them answers, and nothing else is closed by mistake (shared/utils/seoFeatures.ts).
//   npm run test:seo-switch
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'seo-switch-'))
async function load(contents, name) {
  const outfile = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error' })
  return import(pathToFileURL(outfile).href)
}
const read = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const files = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).replace(/\\/g, '/'))

const s = await load("export * from './shared/utils/seoFeatures.ts'; export { phrase } from './shared/utils/phrases.ts'; export { liveUiLanguages } from './shared/utils/uiLanguages.ts'", 'seo')
assert.equal(s.SEO_FEATURES_LIVE, false, 'off until the owner decides')

// ---------- Pages: every page of the website is on one of these two lists ----------
const pageAddress = file => file.replace(/^app\/pages/, '').replace(/\.vue$/, '').replace(/\/index$/, '').replace(/\[\w+\]/g, 'x') || '/'
const pages = files('app/pages').map(pageAddress)
const closed = pages.filter(p => s.seoPageClosed(p, false)).sort()
assert.deepEqual(closed, [
  '/app/ai-visibility', '/app/apps', '/app/content', '/app/content/x', '/app/local', '/app/pr', '/app/report/x', '/app/reports', '/app/seo', '/app/social', '/app/traffic',
  '/changelog', '/customer-stories/x', '/dashboard', '/free-check', '/integrations', '/learn', '/learn/how-we-benchmark', '/learn/how-we-test', '/learn/primary-sources', '/learn/x',
  '/research', '/research/x', '/results', '/tools', '/tools/internal-link-tools', '/tools/llms-txt-generator', '/tools/robots-checker', '/tools/schema-generator'
])
for (const open of ['/', '/app', '/app/brands', '/app/brands/x', '/app/campaigns', '/app/campaigns/x', '/app/approvals', '/app/calendar', '/app/billing', '/app/settings', '/app/review', '/pricing', '/login', '/scan', '/start', '/how-it-works', '/languages', '/faq', '/about', '/app/channels', '/app/autopilot', '/customer-stories', '/admin/articles', '/admin/editor/x']) {
  assert.ok(pages.includes(open), `${open} is a page`)
  assert.equal(s.seoPageClosed(open, false), false, `${open} stays open`)
}
assert.equal(s.liveUiLanguages().length, 10)
for (const { code } of s.liveUiLanguages()) if (code !== 'en') assert.ok(s.seoPageClosed(`/${code}/results`, false), `/${code}/results`)
for (const way of ['/results/', '/Results', '/learn?level=beginner', '/tools#top', '//results', '/app/content/']) assert.ok(s.seoPageClosed(way, false), way)
for (const near of ['/results-of-posting', '/toolset', '/app/contents']) assert.equal(s.seoPageClosed(near, false), false, near)
assert.deepEqual(pages.filter(p => s.seoPageClosed(p, true)), [], 'with the switch on every page is back')
console.log(`✓ ${closed.length} pages are closed, in every language and however the address is typed; the other ${pages.length - closed.length} stay open`)

const guard = read('app/middleware/01.seo-parts.global.ts')
assert.match(guard, /if \(!seoPageClosed\(to\.path\)\) return\n/)

// ---------- Server addresses ----------
const routes = files('server/api').map(f => f.replace(/^server/, '').replace(/\.(get|post|put|patch|delete)?\.?ts$/, '').replace(/\/index$/, ''))
const answered = [...new Set(routes.filter(r => !s.seoApiClosed(r, false)).map(r => r.split('/')[2]))].sort()
assert.deepEqual(answered, ['account', 'admin', 'articles', 'auth', 'billing', 'brands', 'campaigns', 'cron', 'email', 'join', 'newsletter', 'posts', 'reports', 'resend', 'reviews', 'scans', 'settings', 'site', 'sites', 'stripe', 'support', 'team', 'usage'])
assert.deepEqual(routes.filter(r => /^\/api\/(articles|scans)/.test(r) && !s.seoApiClosed(r, false)).sort(), ['/api/articles/usage', '/api/scans/usage'], 'of scans and articles only the two counts for Plan & billing answer')
for (const way of ['/api/scans?site=1', '/api/scans/', '//api/scans', '/API/Scans', '/embed/token', '/api/google/callback?code=1']) assert.ok(s.seoApiClosed(way, false), way)
assert.equal(s.seoApiClosed('/api/auth/google/callback', false), false, 'signing in with Google is not a Google connection')
assert.deepEqual(routes.filter(r => s.seoApiClosed(r, true)), [])

// The server file really stops them, before anything else runs.
Object.assign(globalThis, { defineEventHandler: fn => fn, createError: o => Object.assign(new Error('refused'), o) })
const { default: stop } = await load("export { default } from './server/middleware/01.seo-parts.ts'", 'stop')
assert.throws(() => stop({ path: '/api/scans' }), { statusCode: 404 })
assert.equal(stop({ path: '/api/brands' }), undefined)
console.log('✓ their server addresses answer "not found"; accounts, payments, brands and sign-in answer as before')

// ---------- Timed jobs ----------
const jobs = JSON.parse(read('vercel.json')).crons.map(c => c.path.replace('/api/cron/', ''))
assert.deepEqual(jobs.filter(j => s.seoJobClosed(j, false)).sort(), [...s.SEO_JOBS].sort(), 'each closed job is a real job')
assert.deepEqual(jobs.filter(j => !s.seoJobClosed(j, false)).sort(), ['billing-ledger', 'billing-renew', 'broadcast-send', 'plan-mail', 'signup-remind', 'social-publish', 'switch-remind', 'trial-remind', 'usage-daily'])

const ran = []
Object.assign(globalThis, { requireCronCall: () => {}, getRouterParam: e => e.task, seoJobClosed: s.seoJobClosed, runTask: async (t) => { ran.push(t); return { result: 'done' } } })
const { default: cron } = await load("export { default } from './server/api/cron/[task].get.ts'", 'cron')
for (const job of s.SEO_JOBS.filter(j => j !== 'scan-queue')) assert.deepEqual((await cron({ task: job })).result, { off: true }, job)
assert.deepEqual(ran, [], 'none of them ran')
await cron({ task: 'billing-renew' })
assert.deepEqual(ran, ['billing:renew'])
const queue = read('server/api/cron/scan-queue.get.ts')
assert.ok(queue.indexOf("seoJobClosed('scan-queue')") > 0 && queue.indexOf("seoJobClosed('scan-queue')") > queue.indexOf('requireCronCall('))
console.log('✓ their timed jobs are called and do nothing: no cost, no email')

// ---------- The left menu ----------
Object.assign(globalThis, { phrase: s.phrase, BUSINESS_PROFILE_LIVE: false, AI_PR_LIVE: false, socialTabReady: () => false, SEO_FEATURES_LIVE: s.SEO_FEATURES_LIVE, seoPageClosed: s.seoPageClosed })
const dash = await load("export * from './app/utils/dashboard.ts'", 'dashboard')
assert.deepEqual(dash.shownHubs.map(h => h.id), ['home', 'brands', 'campaigns', 'approvals', 'calendar', 'channels', 'autopilot', 'settings'])
for (const id of ['channels', 'autopilot']) assert.ok(dash.shownHubs.find(h => h.id === id).soon, `${id} is greyed out: it is not built yet`)
assert.ok(dash.dashHubs.length > dash.shownHubs.length, 'the closed tabs are kept in the code')
for (const h of dash.shownHubs) assert.doesNotMatch(JSON.stringify([h.label, h.blurb, h.sections]), /SEO|scan|Google Search|website/i, h.id)
console.log('✓ the left menu shows Home, Brands, Campaigns, Approvals, Calendar, Channels (coming soon), Autopilot (coming soon) and Settings')

// ---------- The words a visitor or customer reads: nothing is left of the SEO product ----------
// Only what is shown with the switch off: the closed branches keep their words for the day the owner decides.
const OLD_WORDS = /\bSEO\b|\bGEO\b|\bscan(s|ned)?\b|\barticles?\b|\bbacklink|\brankings?\b|ChatGPT|Google (Search|Analytics)|AI visibility|free trial|Shopify/i
for (const file of ['app/pages/how-it-works.vue', 'app/pages/languages.vue', 'app/pages/start.vue', 'app/pages/about.vue', 'app/pages/faq.vue', 'app/pages/pricing.vue', 'app/pages/contact.vue', 'app/pages/index.vue', 'app/components/PageCta.vue', 'app/components/NextPages.vue', 'shared/pages/home.ts', 'shared/pages/faq.ts', 'app/pages/app/channels.vue', 'app/pages/app/autopilot.vue', ...files('app/pages/app/brands'), ...files('app/pages/app/campaigns')]) {
  for (const [, words] of read(file).matchAll(/(?:tx|phrase)\('((?:[^'\\]|\\.)*)'|(?:^|[ {(,])(?:q|a|title|body|text): '((?:[^'\\]|\\.)*)'/gm)) if (words) assert.doesNotMatch(words, OLD_WORDS, file)
}
const { SITE_PAGES } = await load("export * from './shared/utils/sitePages.ts'", 'pages')
for (const p of SITE_PAGES.filter(p => !s.seoPageClosed(p.path, false))) assert.doesNotMatch([p.name, p.summary, p.title, p.description].join(' '), OLD_WORDS, p.path)
assert.ok(!SITE_PAGES.some(p => !s.seoPageClosed(p.path, false) && /\{/.test(p.title + p.description)), 'no title waits for a price')
for (const file of ['app/components/AppHeader.vue', 'app/components/PageCta.vue', 'app/pages/index.vue', 'app/pages/login.vue']) assert.ok(read(file).includes('to="/start"') || read(file).includes("'/start'"), `${file} leads to /start`)
console.log('✓ the public pages, their search titles and the new dashboard pages no longer speak of SEO, scans, articles or a free trial')

// ---------- What Google and AI assistants are told ----------
for (const file of ['server/routes/sitemap.xml.get.ts', 'server/routes/llms-full.txt.get.ts']) assert.match(read(file), /SEO_FEATURES_LIVE|seoPageClosed/, file)

// ---------- Until launch no search engine lists the website (shared/utils/searchHidden.ts) ----------
const { SITE_HIDDEN_FROM_SEARCH } = await load("export * from './shared/utils/searchHidden.ts'", 'hidden')
assert.equal(SITE_HIDDEN_FROM_SEARCH, true, 'on until the owner says the website may be found')
const setHeader = (e, k, v) => { e.sent[k] = v }
Object.assign(globalThis, { setResponseHeader: setHeader, setResponseHeaders: (e, all) => Object.entries(all).forEach(([k, v]) => setHeader(e, k, v)), publicSiteUrl: () => 'https://site.example' })
const { default: headers } = await load("export { default } from './server/middleware/00.headers.ts'", 'headers')
const { default: robots } = await load("export { default } from './server/routes/robots.txt.get.ts'", 'robots')
const answer = (fn, path, hidden) => { globalThis.SITE_HIDDEN_FROM_SEARCH = hidden; const e = { path, sent: {} }; const body = fn(e); return { body, ...e.sent } }
for (const path of ['/', '/jp/pricing', '/login', '/app', '/embed/x', '/sitemap.xml', '/admin']) assert.equal(answer(headers, path, true)['X-Robots-Tag'], 'noindex, nofollow', path)
for (const path of ['/', '/jp/pricing']) assert.equal(answer(headers, path, false)['X-Robots-Tag'], undefined, `${path} can be found after launch`)
assert.equal(answer(headers, '/Admin/x', false)['X-Robots-Tag'], 'noindex, nofollow', 'the staff area never')
const shut = answer(robots, '/robots.txt', true)
assert.match(shut.body, /^User-agent: \*\nAllow: \/\nDisallow: \/api\/\n\n/, 'Google may come in, or it never reads "do not list me"')
assert.match(shut.body, /User-agent: GPTBot\nDisallow: \/\n/)
assert.doesNotMatch(shut.body, /Sitemap/)
assert.match(shut['Content-Type'], /text\/plain/)
assert.match(answer(robots, '/robots.txt', false).body, /Sitemap: https:\/\/site\.example\/sitemap\.xml/)
assert.match(read('app/app.vue'), /isUnlisted = computed\(\(\) => SITE_HIDDEN_FROM_SEARCH \|\|/)
console.log('✓ until launch every page tells search engines not to list it, and one switch turns that back')

// ---------- New code does not lean on the closed parts, and the owner's list names every one of them ----------
for (const file of [...files('server/api/brands'), 'server/services/brands.service.ts', 'server/services/brandBrain.service.ts', 'server/services/brandMarkets.service.ts', 'server/services/brandReading.service.ts', ...files('server/services/ai'), 'shared/utils/brandBrain.ts', 'app/components/dash/SocialHome.vue', 'app/components/dash/BrandProgress.vue', ...files('app/pages/app/brands'), ...files('server/api/campaigns'), 'server/services/campaigns.service.ts', 'server/services/brandPictures.service.ts', 'shared/utils/campaigns.ts', 'app/components/dash/CampaignPicture.vue', 'app/components/dash/CampaignProduct.vue', 'app/components/dash/CampaignIdeas.vue', 'app/components/dash/CampaignPost.vue', 'app/components/dash/CampaignPosts.vue', 'app/components/dash/PostsToolbar.vue', 'app/components/dash/CampaignTemplates.vue', 'server/services/campaignTemplates.service.ts', ...files('app/pages/app/campaigns'), ...files('server/api/posts'), 'server/services/postPlan.service.ts', 'shared/utils/postPlan.ts', 'app/components/dash/PostPlan.vue', 'app/components/dash/PlannedPost.vue', 'app/pages/app/approvals.vue', 'app/pages/app/calendar.vue']) {
  const text = read(file)
  assert.doesNotMatch(text, /from '[./]*(?:services\/)?(scan|content|aiPr|articles|google|connections|fixes)/, file)
  for (const [address] of text.matchAll(/\/api\/[a-z-]+/g)) assert.equal(s.seoApiClosed(address, false), false, `${file}: ${address}`)
}
const list = read('docs/SEO_LEFTOVERS.md')
for (const part of [...s.SEO_PAGES, ...s.SEO_SUBPAGES, ...s.SEO_API, ...s.SEO_JOBS]) assert.ok(list.includes(`\`${part}`), `docs/SEO_LEFTOVERS.md names ${part}`)
const tables = files('supabase/migrations').flatMap(f => [...read(f).matchAll(/create table (?:if not exists )?public\.(\w+)/gi)].map(m => m[1]))
for (const table of new Set(tables)) assert.ok(list.includes(`\`${table}\``), `docs/SEO_LEFTOVERS.md names the table ${table}`)
console.log('✓ new code does not use them, and docs/SEO_LEFTOVERS.md names each page, address, job and table')
