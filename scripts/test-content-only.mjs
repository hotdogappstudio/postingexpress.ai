// A customer who holds AI Content without SEO & GEO Scan can use the dashboard: the Content page works from the
// website's content reading instead of a scan, the setup guide starts by itself, and what leads to a plan the
// account does not hold is shown as an offer of that plan. An account on a plan sold before the separate plans, and
// one with both plans, keep the sentences and buttons they had.
// Plain rules and the words of the pages, read from the source files. No database, no network, nothing paid.
//   node scripts/test-content-only.mjs
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'content-only-'))
const load = async (contents, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const read = file => readFileSync(file, 'utf8')
const test = (name, run) => { run(); console.log(`✓ ${name}`) }
/** True when `text` holds `part`, whatever the line breaks and spaces between its words. */
const has = (text, part) => text.replace(/\s+/g, ' ').includes(part.replace(/\s+/g, ' '))
const must = (file, part, why) => assert.ok(has(read(file), part), `${file}: ${why ?? 'expected'}: ${part}`)
const mustNot = (file, part, why) => assert.ok(!has(read(file), part), `${file}: ${why ?? 'not expected'}: ${part}`)

const plans = await load("export * from './shared/utils/plans.ts'", 'plans')
const e = await load("export * from './shared/utils/entitlements.ts'", 'entitlements')
const m = await load("export * from './shared/utils/modules.ts'", 'modules')
const t = await load("export * from './shared/utils/moduleTabs.ts'", 'moduleTabs')
const reading = await load("export * from './shared/utils/contentReading.ts'", 'contentReading')

/** An account as the pages know it (`Account`), from its `subscriptions` row. */
const account = (row) => {
  const held = e.entitlementsOf(row)
  return { billingModel: e.isModuleAccount(row) ? 'modules' : 'plan', planName: plans.PLANS[held.account].name, modules: { scan: held.scan, content: held.content, social: held.social } }
}
const oldPlan = plan => account({ plan })
const sold = extra => account({ plan: 'agency', billing_model: 'modules', scan_size: null, content_size: null, social_held: false, ...extra })
const SCAN = m.MODULES.scan.name
const CONTENT = m.MODULES.content.name

// ---------- What a plan is called to the account ----------

test('an account on a plan sold before the separate plans is called by its plan, as it always was', () => {
  for (const plan of Object.keys(plans.PLANS)) {
    for (const about of [undefined, 'scan', 'content', 'social']) assert.equal(m.heldPlanName(oldPlan(plan), about), plans.PLANS[plan].name)
  }
  assert.equal(m.heldPlanName(null), '')
  assert.equal(m.heldPlanName(undefined, 'content'), '')
})

test('an account sold in separate plans is told what it holds', () => {
  const contentOnly = sold({ content_size: 'growth' })
  assert.equal(m.heldPlanName(contentOnly), `${CONTENT} Growth`)
  assert.equal(m.heldPlanName(contentOnly, 'content'), `${CONTENT} Growth`)
  // A sentence about a plan it does not hold names everything it does hold, never a plan it has not got.
  assert.equal(m.heldPlanName(contentOnly, 'scan'), `${CONTENT} Growth`)
  const both = sold({ scan_size: 'agency', content_size: 'starter' })
  assert.equal(m.heldPlanName(both, 'content'), `${CONTENT} ${plans.PLANS.starter.name}`)
  assert.equal(m.heldPlanName(both, 'scan'), `${SCAN} ${plans.PLANS.agency.name}`)
  assert.equal(m.heldPlanName(both), `${SCAN} ${plans.PLANS.agency.name} + ${CONTENT} ${plans.PLANS.starter.name}`)
  // Its largest size alone ("Accelerate") is never the answer: that is what `planName` holds.
  assert.notEqual(m.heldPlanName(both, 'content'), both.planName)
})

test('the report names the sizes of SEO & GEO Scan to an account sold in separate plans, and the old names to everyone else', () => {
  const small = plans.AI_SCAN_LIMITS.starter
  const say = (english, values = {}) => english.replace(/\{(\w+)\}/g, (_, k) => String(values[k]))
  const asBefore = plans.biggerAiChecks(small, say)
  assert.ok(asBefore.length && asBefore.every(line => !line.includes(SCAN)))
  assert.ok(asBefore[0].startsWith(`${plans.PLANS.growth.name}: `))
  const named = plans.biggerAiChecks(small, say, size => m.modulePartName('scan', size))
  assert.equal(named.length, asBefore.length)
  assert.ok(named.every((line, i) => line === `${SCAN} ${asBefore[i]}`))
  assert.equal(plans.plansWith('ux', say), `${plans.PLANS.growth.name} and ${plans.PLANS.agency.name}`)
  assert.equal(plans.plansWith('ux', say, size => m.modulePartName('scan', size)), `${SCAN} ${plans.PLANS.growth.name} and ${SCAN} ${plans.PLANS.agency.name}`)
  must('app/pages/app/report/[id].vue', "auth.account.value?.billingModel === 'modules' ? modulePartName('scan', size) : PLANS[size].name")
  must('app/components/report/Facts.vue', 'biggerAiChecks(aiLimits.value, tx, sizeName)')
  must('app/components/report/Facts.vue', "plan: sizeName(aiLimits.plan)")
  must('app/components/report/Ongoing.vue', "plansWith('ux', tx, sizeName)")
})

// ---------- Which website is read instead of scanned ----------

test('only a website that AI Content works on without SEO & GEO Scan gets a content reading', () => {
  const site = { id: 's1', created_at: '2027-01-01T00:00:00Z', scan_covered: true, content_covered: true }
  /** What the rule reads of an account (`ReadingAccount`), from its row. */
  const acc = (row, standing) => ({ ...e.entitlementsOf(row), modules: e.isModuleAccount(row), paid: false, trial: false, ...standing })
  const modules = extra => ({ plan: 'agency', billing_model: 'modules', scan_size: null, content_size: null, social_held: false, ...extra })
  const needs = (row, standing = { paid: true }) => reading.needsContentReading('s1', acc(row, standing), [site])
  assert.equal(needs(modules({ content_size: 'growth' })), true, 'AI Content alone, paying')
  assert.equal(needs(modules({ content_size: 'growth' }), { trial: true }), true, 'AI Content alone, in its free trial')
  assert.equal(needs(modules({ content_size: 'growth' }), {}), false, 'neither paying nor in a trial')
  assert.equal(needs(modules({ scan_size: 'growth', content_size: 'growth' })), false, 'both plans work from full scans')
  assert.equal(needs(modules({ scan_size: 'growth' })), false, 'SEO & GEO Scan alone has no writer to read for')
  for (const plan of Object.keys(plans.PLANS)) assert.equal(needs({ plan }), false, `a plan sold before the separate plans (${plan}) works from full scans`)
  // For such an account the server does not even ask the table, so the pages are told `reading: null`.
  must('server/services/content/readingStore.ts', 'if (sub.error || !isModuleAccount(sub.data)) return null')
})

test('what the page is told: reading until the first one is there, failed after a try that did not end well', () => {
  const now = Date.parse('2027-03-01T12:00:00Z')
  assert.equal(reading.readingStatus(null, now), 'reading')
  assert.equal(reading.readingDue(null, now, true), 'first')
  assert.equal(reading.readingDue(null, now, false), 'first', 'a trial gets its first reading too')
  for (const s of [reading.READING_RUNNING, reading.READING_SITE_DOWN, reading.READING_FAILED, reading.READING_TRIED_ENOUGH]) assert.ok(!/[!！]/.test(s), s)
  // "Roughly how long" is in the sentence the server sends while it reads.
  assert.match(reading.READING_RUNNING, /a few minutes/)
})

// ---------- The note: grey while we read, red when it failed ----------

test('the note is grey while the website is read and red with what to do when the reading failed', () => {
  const note = read('app/components/dash/ContentReading.vue')
  const [waiting, failed] = note.split("v-else-if=\"reading.status === 'failed'\"")
  assert.ok(waiting && failed, 'the note has a waiting part and a failed part')
  assert.match(waiting, /v-if="reading\.status === 'reading'" role="status" class="[^"]*text-muted-foreground/)
  assert.ok(!/rose/.test(waiting.split('<template>')[1]), 'nothing red while waiting')
  assert.match(failed, /^ role="alert" class="[^"]*bg-rose-50[^"]*font-semibold text-rose-700/)
  // What to do: try again (who may), ask the owner (who may not), or write to us once trying again is over.
  assert.ok(has(failed, `<button v-if="reading.canRetry && canEdit"`) && has(failed, "tx('Try again')") && has(failed, '@click="retry"'))
  assert.ok(has(failed, "tx('Ask the account owner to try again, or to let you write articles.')"))
  assert.ok(has(failed, `<NuxtLinkLocale v-else-if="!reading.canRetry" to="/contact"`))
  // Nothing is said once the website has been read.
  assert.ok(!/status === 'ready'/.test(note))
  // "Try again" asks the server's own route, and the answer is kept until the page looks again.
  must('app/composables/useContentReading.ts', "$fetch<{ reading: ContentReadingState | null }>('/api/content/reading', { method: 'POST', body: { domain } })")
  must('server/api/content/reading.post.ts', 'retryReading')
})

test('the Content page works from the reading, and asks for no scan while there is one', () => {
  const page = 'app/pages/app/content/index.vue'
  must(page, 'const reading = computed(() => contentReading.stateOf(data.value?.reading))')
  must(page, `<DashContentReading v-else-if="reading && reading.status !== 'ready'" class="mt-4" :reading="reading" :can-edit="canEdit" />`)
  // The amber "Run a full scan of {site} first." is for a website that works from full scans only.
  must(page, `v-else-if="!data.hasAnalysis && !reading"`)
  must(page, ':reading="reading" :can-edit="canEdit"')
  must(page, `:scanned="reading ? reading.status === 'ready' && !brandComing : !!latest" :reading="reading"`)
  // It looks again by itself while the website is read, and stops when it leaves.
  must(page, "if (reading.value?.status !== 'reading' && !brandComing.value) return")
  must(page, 'onBeforeUnmount(() => clearTimeout(readingTimer))')

  const steps = 'app/components/dash/ContentSteps.vue'
  must(steps, "{{ reading ? tx('Website read') : tx('Full scan done') }}")
  must(steps, `<li v-else-if="reading"><DashContentReading :reading="reading" :can-edit="!!canEdit" /></li> <li v-else><NuxtLink to="/app" :class="linkClass"><AppIcon name="search" class="h-3.5 w-3.5 shrink-0" />{{ tx('Run a full scan') }}</NuxtLink></li>`, 'the scan link only shows without a reading')
  must(steps, "tx('A full scan reads your website, and every topic and article is written from what it finds.")
  must(steps, "tx('We read your website, and every topic and article is written from what we find.")

  const brand = 'app/components/dash/BrandDna.vue'
  // The card has a busy flag of its own called `reading`: the reading of the website goes by another name.
  must(brand, 'const siteReading = computed(() => props.reading ?? null)')
  must(brand, `<template v-if="siteReading && siteReading.status !== 'ready'"> <DashContentReading :reading="siteReading" :can-edit="canEdit" />`)
  must(brand, `<template v-else-if="!scanned">{{ tx("Run a full scan first and we'll learn your brand from your pages and products. You can also fill it in yourself below.") }}</template>`)

  const keywords = 'app/components/dash/ContentKeywords.vue'
  must(keywords, `<div v-else-if="!data?.available && reading && reading.status !== 'ready'"`)
  must(keywords, `<DashContentReading :reading="reading" :can-edit="canEdit" />`)
  must(keywords, "tx('Run a full scan of {domain} first. Your keywords come from it.', { domain })")
  // Without a reading the scan sentences are said as before: each new one sits behind `reading`.
  for (const sentence of ["Your keywords come from what we find on your website.", "We didn't find keywords for this website yet. You can type a topic in the writer below."]) {
    const at = read(keywords).indexOf(sentence)
    assert.ok(at > 0, sentence)
    assert.match(read(keywords).slice(0, at).split('\n').slice(-4).join('\n'), /reading/, `"${sentence}" is only said with a reading`)
  }
})

test('Home says where the reading stands, and opens the setup guide for a trial with AI Content alone', () => {
  const home = 'app/components/dash/SeoHome.vue'
  must(home, 'const reading = computed(() => contentReading.stateOf(articleMonth.value?.reading))')
  must(home, `<DashContentReading v-if="reading && reading.status !== 'ready'" class="mt-4" :reading="reading" :can-edit="can('content.publish')" />`)
  must(home, "const firstContentSetup = computed(() => account.value?.status === 'trialing' && noScan.value && !noContent.value && !!selected.value")
  must(home, 'if (first && selected.value && !guide.doneBefore(selected.value)) guide.start(selected.value)')
  // Only an account sold in separate plans can be without SEO & GEO Scan: the others hold every plan. (How Home
  // works out `noScan` belongs to the work on websites and seats per plan, and is checked there.)
  for (const plan of Object.keys(plans.PLANS)) assert.notEqual(oldPlan(plan).modules.scan, null)
  assert.notEqual(sold({ scan_size: 'starter', content_size: 'starter' }).modules.scan, null)
  assert.equal(sold({ content_size: 'starter' }).modules.scan, null)
  // Finished or skipped once, the guide does not open by itself again for that website.
  must('app/composables/useSetupGuide.ts', 'rememberDone(domain.value)')
  must('app/composables/useSetupGuide.ts', 'const doneBefore = (site: string): boolean => import.meta.client && doneList().includes(site)')
  // Its question about the country speaks of articles, not of scans.
  must('app/components/dash/SetupGuide.vue', "noScan ? tx('We don\\'t know where this business is yet. Add it so your articles are written for the right country.')")
})

test('the Autopilot switch says what it does for what the account holds', () => {
  const layout = 'app/layouts/app.vue'
  must(layout, "tx('Autopilot for {site}: your article calendar', { site")
  must(layout, "tx('Autopilot for {site}: a monthly check-up with an email of the result', { site")
  must(layout, "tx('Autopilot for {site}: a monthly check-up with an email of the result, and your article calendar', { site")
  must(layout, `:title="can('autopilot.toggle') ? autopilotTitle : tx('Ask the account owner to change Autopilot')"`)
  must(layout, "account.billingModel === 'modules' ? tx('{plans} · free trial', { plans: heldPlanName(account) }) : tx('{plan} plan · free trial', { plan: account.planName })")
})

// ---------- An account with SEO & GEO Scan alone: what leads to Content is an offer ----------

test('a button that leads to a locked tab is the offer of the lock card', () => {
  const offer = read('app/components/dash/ModuleOffer.vue')
  const card = read('app/components/dash/ModuleLocked.vue')
  for (const sentence of [
    "tx('Add {module}', { module: name })", "tx('Ask the account owner to add {module}.', { module: name })", "tx('{module} is not on sale yet.', { module: name })",
    // A plan the account holds that does not work on this website, or in which this person has no seat, is not
    // offered again: the offer says what the lock card says.
    "tx('Choose websites')", "tx('Ask the account owner to choose this website for {module}, or to move up a size.', { module: name })", "tx('Ask the account owner to give you a seat.')"
  ]) {
    assert.ok(has(offer, sentence) && has(card, sentence), `the offer and the lock card both say ${sentence}`)
  }
  assert.ok(has(offer, "const why = computed(() => planCover.whyNot(props.module) ?? 'module')"))
  assert.ok(has(offer, `<template v-if="why === 'site'">`) && has(offer, `<span v-else-if="why === 'seat'"`))
  assert.ok(has(offer, ':to="`/app/billing?add=${module}`"') && has(card, '`/app/billing?add=${props.module}`'))
  assert.ok(has(offer, "can('billing.plan')") && has(card, "can('billing.plan')"))

  // Which plan is offered: AI Content to an account with SEO & GEO Scan alone, nothing to one that can open Content.
  assert.equal(t.tabLock(['content'], sold({ scan_size: 'growth' }).modules), 'content')
  assert.equal(t.tabLock(['content'], sold({ scan_size: 'growth', content_size: 'starter' }).modules), null)
  for (const plan of Object.keys(plans.PLANS)) assert.equal(t.tabLock(['content'], oldPlan(plan).modules), null)

  for (const [file, link, label] of [
    ['app/components/dash/TrafficImpact.vue', 'to="/app/content"', "tx('Write an article')"],
    ['app/pages/app/apps.vue', 'to="/app/content"', "tx('Open the calendar')"]
  ]) {
    must(file, "const contentLock = useTabLock('content')")
    must(file, '<DashModuleOffer v-if="contentLock" :module="contentLock"')
    // The link everyone else has is still there, after the offer.
    const text = read(file)
    const at = text.indexOf('<DashModuleOffer v-if="contentLock"')
    assert.ok(has(text.slice(at), `<NuxtLink v-else ${link}`) && has(text.slice(at), label), `${file} keeps ${label}`)
  }
})

// ---------- A report kept by an account without SEO & GEO Scan ----------

test('paying for AI Content alone never opens a trial report, so it is offered SEO & GEO Scan and not "Subscribe"', () => {
  for (const status of ['active', 'past_due']) {
    assert.equal(e.reportLocked('full', status, 'trial', false), true, 'without SEO & GEO Scan it stays blurred')
    assert.equal(e.reportLocked('full', status, 'trial', true), false, 'it opens once SEO & GEO Scan is paid for')
  }
  const page = 'app/pages/app/report/[id].vue'
  const text = read(page)
  const banners = text.split('<div v-if="locked"').slice(1)
  assert.equal(banners.length, 2, 'the report has its two trial banners')
  for (const banner of banners) {
    const part = banner.split('</div>')[0]
    assert.ok(has(part, '<p v-if="noScan">') && has(part, '<DashModuleOffer v-if="noScan" module="scan"'), 'an account without SEO & GEO Scan is offered it')
    assert.ok(has(part, '<button v-else type="button"') && has(part, '@click="upgrade"'), 'everyone else keeps "Subscribe now"')
    assert.ok(has(part, 'The full report opens with your first payment: when your free trial ends, or sooner if you pay now.'))
  }
  must(page, "const inMyPlan = (part: PlanExtra) => !noScan.value && planIncludes(myPlan.value, part)")
  must(page, "const myPlan = computed<PlanId>(() => auth.account.value?.modules.scan ?? auth.account.value?.plan ?? 'starter')")
  // On a plan sold before the separate plans the size of SEO & GEO Scan is the plan itself: nothing changes there.
  for (const plan of Object.keys(plans.PLANS)) assert.equal(oldPlan(plan).modules.scan, plan)

  const facts = 'app/components/report/Facts.vue'
  must(facts, `<DashModuleLocked v-else-if="locked && noScan" module="scan" small`)
  must(facts, `<DashAiLocked v-else-if="locked" :busy="subscribing" @subscribe="subscribe" />`)
  must(facts, `<DashModuleOffer v-if="noScan" module="scan" class="font-bold text-primary hover:underline" /> <NuxtLink v-else-if="!inMyPlan('backlinks')" to="/app/billing"`)
  must('app/components/report/Ongoing.vue', `<DashModuleOffer v-if="noScan" module="scan" class="font-bold text-primary hover:underline" /> <NuxtLink v-else-if="!inMyPlan('ux')" to="/app/billing"`)
})

test('the thank-you scan credit says when an account without SEO & GEO Scan can use it', () => {
  const mine = 'app/components/review/Mine.vue'
  must(mine, 'const creditNeedsScan = computed(() => !!account.value && account.value.modules.scan === null)')
  must(mine, `<template v-if="creditNeedsScan">{{ ' ' + tx('You can use it once {module} is part of your plan.', { module: MODULES.scan.name }) }}</template><template v-else-if="creditWaits">{{ ' ' + tx('You can use it once your paid plan has started.') }}</template>`)
})

test('the sample dashboard names both plans where they are sold, and the old plan where they are not', () => {
  const demo = 'app/components/demo/Dashboard.vue'
  must(demo, "? tx('{plans} · free trial', { plans: pickName({ scan: POPULAR_SIZE, content: POPULAR_SIZE, social: false }) })")
  must(demo, ": tx('Growth plan · free trial'))")
  must(demo, 'const moduleSales = useModuleSales()')
  assert.equal(m.pickName({ scan: m.POPULAR_SIZE, content: m.POPULAR_SIZE, social: false }), `${SCAN} ${plans.PLANS[m.POPULAR_SIZE].name} + ${CONTENT} ${plans.PLANS[m.POPULAR_SIZE].name}`)
  // The live website does not sell them yet.
  assert.equal(m.MODULE_PLANS_RELEASED, false)
  assert.equal(m.OLD_PLANS_ON_SALE, true)
})

// ---------- Nothing is asked behind a lock card ----------

test('the locked Google Search page asks Google for nothing', () => {
  must('app/pages/app/seo.vue', 'useSearchTraffic(undefined, { off: !!lock.value })')
  must('app/pages/app/seo.vue', 'useSiteScan({ full: true, off: !!lock.value })')
  must('app/composables/useSearchTraffic.ts', '...(opts.off ? { immediate: false, watch: false as const } : {}),')
  // Every other page asks as before: only the locked page hands `off` over.
  for (const file of ['app/components/dash/SeoHome.vue', 'app/pages/app/reports.vue', 'app/pages/app/apps.vue', 'app/pages/app/traffic.vue', 'app/components/dash/setup/GoogleStep.vue']) {
    assert.ok(!/useSearchTraffic\([^)]*off/.test(read(file)), file)
  }
})

// ---------- The first reading starts with the trial or the plan ----------

test('the first reading is started when the trial or the plan starts, and can never stop either', () => {
  for (const [file, domain] of [['server/api/billing/trial.post.ts', 'input.domain'], ['server/api/billing/checkout-status.get.ts', 'summary.domain']]) {
    const text = read(file)
    must(file, "import { openReadingFor } from '../../services/content/reading'")
    const ensure = text.indexOf('ensureSite(event, ws.accountId')
    const open = text.indexOf(`openReadingFor(event, ws, ${domain})`)
    assert.ok(ensure > 0 && open > ensure, `${file}: the website is there before it is read`)
    must(file, `openReadingFor(event, ws, ${domain}).catch(`, 'a reading that cannot start never stops the trial')
  }
  // It goes through the one door every reading goes through, where its cost is recorded.
  const service = read('server/services/content/reading.ts')
  assert.ok(has(service, "feature: 'content_reading', refKind: 'reading', refId: claim.runId"))
  assert.ok(has(service, 'return await withUsage({'))
  assert.ok(has(service, "runContentReading(siteId, { trigger: 'customer', only: 'first', force })"))
  // Neither billing file talks to an AI service itself.
  for (const file of ['server/api/billing/trial.post.ts', 'server/api/billing/checkout-status.get.ts']) assert.ok(!/openrouter|chat\(|withUsage/i.test(read(file)), file)
})

// ---------- The words ----------

const SENTENCES = {
  'app/components/dash/ArticleShareDialog.vue': ['Topics can be planned once we have read this website and its Brand DNA is saved.'],
  'app/components/dash/BrandDna.vue': ['We learn your brand from your pages and products. You can also fill it in yourself below.'],
  'app/components/dash/ContentKeywords.vue': [
    'Keywords we found for your website, plus any you add yourself. Pick the ones your next articles should target.',
    'Your keywords come from what we find on your website.',
    "We didn't find keywords for this website yet. Add your own above, or type a topic in the writer below.",
    "We didn't find keywords for this website yet. You can type a topic in the writer below."
  ],
  'app/components/dash/ContentReading.vue': [
    'You do not have to wait here: this page fills in by itself when it is done.',
    'Ask the account owner to try again, or to let you write articles.'
  ],
  'app/components/dash/ContentSteps.vue': [
    'We read your website, and every topic and article is written from what we find. Connect your blog and articles are published there, by you or by themselves on their date. No blog to connect? Copy each article in.',
    'On a paid plan, Autopilot plans your topics and writes each article two days before its date. A free trial writes a few articles when you ask for them.',
    'Autopilot is on for {domain}. It starts planning once we have read the website and your Brand DNA is saved.',
    'Website read'
  ],
  'app/components/dash/SetupGuide.vue': ["We don't know where this business is yet. Add it so your articles are written for the right country."],
  'app/components/dash/TrafficImpact.vue': ['Articles are part of {module}. Once your first article is live, this card shows how your visits from Google change from that day on.'],
  'app/layouts/app.vue': ['{plans} · free trial', 'Autopilot for {site}: your article calendar', 'Autopilot for {site}: a monthly check-up with an email of the result'],
  'app/components/report/Facts.vue': ['New scans are part of {module}.', 'This scan did not ask the AI assistants. Asking them is part of a full scan.'],
  'app/components/review/Mine.vue': ['You can use it once {module} is part of your plan.'],
  'app/pages/app/report/[id].vue': [
    'About 50% of every section is readable and the rest is blurred. The full report is part of {module}: add it to your plan, and the report opens with your first payment for it.',
    'The full report is part of {module}: add it to your plan, and the report opens with your first payment for it.'
  ]
}
const LANGUAGES = ['zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl']
const valuesIn = text => [...text.matchAll(/(?<!\{)\{(\w+)\}(?!\})/g)].map(x => x[1]).sort().join(',')

test('every new sentence is in the code as one whole sentence, without an exclamation mark or the word "module"', () => {
  for (const [file, sentences] of Object.entries(SENTENCES)) {
    const text = read(file).replaceAll("\\'", "'")
    for (const sentence of sentences) {
      assert.ok(text.includes(sentence), `${file}: ${sentence}`)
      assert.ok(!/[!！<>]|&\w+;/.test(sentence), sentence)
      assert.ok(!/\bmodules?\b/i.test(sentence.replaceAll('{module}', '')), `customers are told "plan": ${sentence}`)
    }
  }
})

test('every new sentence is translated into the nine languages, with the same {values}', () => {
  for (const lang of LANGUAGES) {
    const table = JSON.parse(read(`i18n/phrases/${lang}.json`))
    for (const sentence of Object.values(SENTENCES).flat()) {
      const own = table[sentence]
      assert.ok(typeof own === 'string' && own.trim(), `${lang}: no translation of "${sentence}"`)
      assert.equal(valuesIn(own), valuesIn(sentence), `${lang}: the {values} differ in "${sentence}"`)
      assert.ok(!/[!！<>*]/.test(own), `${lang}: a sign that does not belong in "${sentence}"`)
    }
    // Left where it is, as asked: in the language files, used by no page.
    assert.ok(table['The scan routine is part of SEO & GEO Scan. Add SEO & GEO Scan to your plan to use it.'], `${lang}: the scan routine sentence is still there`)
  }
})

console.log('\nAll content-only checks passed.')
