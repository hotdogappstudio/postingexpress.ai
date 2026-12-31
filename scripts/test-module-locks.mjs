// Which tabs of the dashboard are locked for an account, by the modules it holds (shared/utils/moduleTabs.ts and
// the `modules` of each tab in app/utils/dashboard.ts), what the lock card offers, and the one sentence the server
// refuses with. Plain rules, no database, no network.
//   npm run test:module-locks
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'module-locks-'))
const load = async (contents, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const read = file => readFileSync(file, 'utf8')
const test = (name, run) => { run(); console.log(`✓ ${name}`) }

const plans = await load("export * from './shared/utils/plans.ts'", 'plans')
const e = await load("export * from './shared/utils/entitlements.ts'", 'entitlements')
const m = await load("export * from './shared/utils/modules.ts'", 'modules')
const t = await load("export * from './shared/utils/moduleTabs.ts'", 'moduleTabs')
const { phrase } = await load("export * from './shared/utils/phrases.ts'", 'phrases')
// app/utils/dashboard.ts reads these as names the website gives every file. The switches only decide "Coming
// soon", which is not what is checked here. The SEO parts are read as switched on (test-seo-switch.mjs has them off).
Object.assign(globalThis, { phrase, tabLock: t.tabLock, BUSINESS_PROFILE_LIVE: false, AI_PR_LIVE: false, socialTabReady: () => true, SEO_FEATURES_LIVE: true, seoPageClosed: () => false })
const dash = await load("export * from './app/utils/dashboard.ts'", 'dashboard')
// server/utils/moduleRefusal.ts makes its error with the server's own createError.
Object.assign(globalThis, { createError: ({ statusCode, message, data }) => Object.assign(new Error(message), { statusCode, data }) })
const { moduleNotHeld } = await load("export * from './server/utils/moduleRefusal.ts'", 'moduleRefusal')

/** The tabs that are locked for an account, each with the module its page offers. */
const locked = held => Object.fromEntries(dash.dashHubs.flatMap((h) => {
  const offer = t.tabLock(h.modules, held)
  return offer ? [[h.id, offer]] : []
}))
/** What a module account holds, from its row, the way the server works it out. */
const held = (extra) => {
  const { scan, content, social } = e.entitlementsOf({ plan: 'agency', billing_model: 'modules', scan_size: null, content_size: null, social_held: false, ...extra })
  return { scan, content, social }
}

test('each tab names the modules decided for it', () => {
  assert.deepEqual(Object.fromEntries(dash.dashHubs.map(h => [h.id, h.modules ?? []])), {
    home: ['scan', 'content'],
    brands: [],
    seo: ['scan'],
    ai: ['scan'],
    traffic: ['scan', 'content'],
    local: [],
    campaigns: [],
    approvals: [],
    calendar: [],
    content: ['content'],
    social: ['social'],
    ads: [],
    pr: [],
    reports: ['scan', 'content'],
    channels: [],
    autopilot: [],
    apps: [],
    settings: []
  })
})

test('an account on a plan sold before the modules has no locked tab', () => {
  for (const plan of Object.keys(plans.PLANS)) {
    const { scan, content, social } = e.entitlementsOf({ plan })
    assert.deepEqual(locked({ scan, content, social }), {}, plan)
    assert.equal(t.moduleToOffer({ scan, content, social }), null, plan)
  }
  // An account that could not be read (not signed in yet, say) locks nothing either.
  assert.deepEqual(locked(null), {})
  assert.deepEqual(locked(undefined), {})
})

test('each combination of modules locks exactly its tabs, and each locked page offers its module', () => {
  for (const size of Object.keys(plans.PLANS)) {
    // SEO & GEO Scan alone: Content and Social.
    assert.deepEqual(locked(held({ scan_size: size })), { content: 'content', social: 'social' })
    // AI Content alone: Google Search, AI Visibility and Social.
    assert.deepEqual(locked(held({ content_size: size })), { seo: 'scan', ai: 'scan', social: 'social' })
    // Both: Social only.
    assert.deepEqual(locked(held({ scan_size: size, content_size: size })), { social: 'social' })
    // AI Content with Social Publish: the two scan tabs.
    assert.deepEqual(locked(held({ content_size: size, social_held: true })), { seo: 'scan', ai: 'scan' })
    // All three: nothing.
    assert.deepEqual(locked(held({ scan_size: size, content_size: size, social_held: true })), {})
  }
  // Nothing held (cannot be bought, but the dashboard must still answer): every tab of a module, and the tabs that
  // two modules open offer the first one on sale.
  assert.deepEqual(locked(held({})), { home: 'scan', seo: 'scan', ai: 'scan', traffic: 'scan', content: 'content', social: 'social', reports: 'scan' })
})

test('the tabs of no module are never locked: Integrations, Settings and the "Coming soon" tabs', () => {
  const nothing = held({})
  for (const id of ['local', 'ads', 'pr', 'apps', 'settings']) assert.equal(t.tabLock(dash.findHub(id).modules, nothing), null, id)
  assert.equal(t.tabLock([], nothing), null)
  assert.equal(t.tabLock(undefined, nothing), null)
})

test('a tab that two modules open offers one that is on sale', () => {
  const nothing = held({})
  assert.equal(t.tabLock(['social', 'content'], nothing), 'content')
  assert.equal(t.tabLock(['social'], nothing), 'social')
})

test('Home offers the one of SEO & GEO Scan and AI Content the account does not hold', () => {
  assert.equal(t.moduleToOffer(held({ scan_size: 'starter' })), 'content')
  assert.equal(t.moduleToOffer(held({ content_size: 'growth' })), 'scan')
  assert.equal(t.moduleToOffer(held({ scan_size: 'starter', content_size: 'agency' })), null)
  assert.equal(t.moduleToOffer(null), null)
})

test('the lock card\'s price comes from MODULES: the lowest price of the module, per month when paid yearly', () => {
  for (const id of e.MODULE_IDS) {
    const prices = Object.values(m.MODULES[id].yearly)
    assert.equal(t.moduleFromPrice(id), Math.min(...prices), id)
    assert.ok(prices.every(p => p >= t.moduleFromPrice(id)), id)
    assert.equal(t.moduleFromPrice(id), m.modulePrice(id, 'starter', 'yearly'), id)
  }
  const card = read('app/components/dash/ModuleLocked.vue')
  assert.match(card, /formatUsd\(moduleFromPrice\(props\.module\), uiTag\(\)\)/, 'the price is written with formatUsd')
  assert.doesNotMatch(card, /\$\d/, 'no price typed into the card')
  assert.match(card, /`\/app\/billing\?add=\$\{props\.module\}`/, 'the button opens Plan & billing with the module')
  assert.match(card, /can\('billing\.plan'\)/, 'only a person who may change the plan sees the button')
  assert.match(card, /tx\('Ask the account owner to add \{module\}\.'/)
  assert.doesNotMatch(card, /tx\('New'\)/)
})

test('a refusal names the module, in one sentence the lock card shares', () => {
  assert.equal(t.moduleNotHeldMessage('scan'), 'SEO & GEO Scan is not part of your plan. Add it in Plan & billing.')
  assert.equal(t.moduleNotHeldMessage('content'), 'AI Content is not part of your plan. Add it in Plan & billing.')
  for (const id of e.MODULE_IDS) {
    const said = []
    const text = t.moduleNotHeldMessage(id, (english, values) => { said.push({ english, values }); return 'x' })
    assert.equal(text, 'x')
    assert.deepEqual(said, [{
      english: m.moduleOnSale(id) ? '{module} is not part of your plan. Add it in Plan & billing.' : '{module} is not part of your plan, and it is not on sale yet.',
      values: { module: m.MODULES[id].name }
    }], id)
  }
  // The server's error keeps the sentence and its values apart, so it is translated on the way out.
  const err = moduleNotHeld('content')
  assert.equal(err.statusCode, 402)
  assert.equal(err.message, 'AI Content is not part of your plan. Add it in Plan & billing.')
  assert.deepEqual(err.data.say, { english: '{module} is not part of your plan. Add it in Plan & billing.', values: { module: 'AI Content' } })
  assert.equal(moduleNotHeld('scan', 403).statusCode, 403)
})

test('the server refuses with that sentence where a module is missing', () => {
  assert.match(read('server/services/scans.service.ts'), /if \(account\.modules\.scan === null\) throw moduleNotHeld\('scan'\)/)
  assert.match(read('server/services/scanRoutine.service.ts'), /throw moduleNotHeld\('scan', 403\)/)
  assert.match(read('server/services/articles.service.ts'), /moduleNotHeld\('content'\)/)
  assert.match(read('server/services/allowance.service.ts'), /moduleNotHeldMessage\(module, say\)/)
})

test('the tour speaks of the modules the account holds', () => {
  const all = { scan: 'starter', content: 'starter', social: null }
  assert.deepEqual(dash.dashTourSteps(all), dash.DASH_TOUR_STEPS)
  assert.deepEqual(dash.dashTourSteps(null), dash.DASH_TOUR_STEPS)
  const text = (heldNow, id) => dash.dashTourSteps(heldNow).find(s => s.id === id).text
  const usual = id => dash.DASH_TOUR_STEPS.find(s => s.id === id).text
  // Without SEO & GEO Scan nothing is said about a scan.
  const contentOnly = { scan: null, content: 'starter', social: null }
  for (const id of ['home', 'content', 'apps', 'bell']) assert.doesNotMatch(text(contentOnly, id), /scan/i, id)
  assert.equal(text(contentOnly, 'apps'), usual('apps'))
  // Without AI Content nothing is said about articles, and Home still asks for the full scan.
  const scanOnly = { scan: 'starter', content: null, social: null }
  assert.equal(text(scanOnly, 'home'), usual('home'))
  assert.doesNotMatch(text(scanOnly, 'apps'), /article|blog/i)
})

test('a locked page shows the lock card in place of its content, and the menu shows a lock', () => {
  const pages = { seo: 'app/pages/app/seo.vue', ai: 'app/pages/app/ai-visibility.vue', content: 'app/pages/app/content/index.vue', social: 'app/pages/app/social.vue', home: 'app/components/dash/SeoHome.vue' }
  for (const [hub, file] of Object.entries(pages)) {
    const page = read(file)
    assert.ok(page.includes(`const lock = useTabLock('${hub}')`), `${file} asks whether its tab is locked`)
    assert.ok(page.includes(`<DashModuleLocked v-if="lock" :module="lock" hub="${hub}" />`), `${file} shows the lock card`)
  }
  // An article belongs to the Content tab.
  const article = read('app/pages/app/content/[id].vue')
  assert.ok(article.includes('const lock = useTabLock(\'content\')'))
  assert.ok(article.includes('<DashModuleLocked v-if="lock" :module="lock" hub="content" />'))
  // An article that exists stays readable and can be copied (test-articles-kept.mjs): the article itself is asked
  // for, and nothing of the month, the blog connection or the credits.
  assert.match(article, /if \(lock\.value\) return/, 'a locked article page asks for nothing but the article itself')
  assert.match(article, /if \(shut\.value\) return/, 'and a person with no seat in AI Content is asked nothing at all, as before')

  const layout = read('app/layouts/app.vue')
  assert.match(layout, /const lockOf = \(h: DashHub\) => tabLock\(h\.modules, account\.value\?\.modules\)/)
  assert.match(layout, /<span v-if="lockOf\(h\)"[^>]*><AppIcon name="lock"/, 'a lock beside a locked tab')

  // Home: one small card for the module of the two that is not held, and no scan or article it cannot have.
  const home = read('app/components/dash/SeoHome.vue')
  assert.equal(home.match(/<DashModuleLocked v-if="offer"[^>]* small \/>/g)?.length, 1, 'one small offer card')
  assert.match(home, /selected\.value && !noContent\.value/, 'no articles asked for without AI Content')
  // The scan bar (start a scan) is SEO & GEO Scan's; reports the account already has stay readable.
  assert.match(read('app/components/dash/PageHeader.vue'), /account\.value\?\.modules\.scan !== null/)
  const report = read('app/pages/app/report/[id].vue')
  assert.match(report, /<DashModuleLocked v-if="noScan[^>]* module="scan" small/)
  assert.doesNotMatch(report, /useTabLock/, 'a report the account already has is never locked')
  assert.doesNotMatch(read('app/pages/app/reports.vue'), /useTabLock/, 'the list of reports is never locked')
})

console.log('\nAll module lock checks passed.')
