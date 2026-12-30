// The plan survey, "Help me choose my plan" (shared/utils/planSurvey.ts, app/components/PlanSurvey.vue,
// server/services/planSurvey.service.ts): a few questions that end in a suggestion of plans and sizes. Every finished
// survey is kept, with what the customer took afterwards, so the admin area can say whether the survey helps.
// What is held here: the questions read their numbers from the settings, every path of answers ends in plans that
// can be bought, the server works the suggestion out itself, keeping a survey can never stop a payment, and how
// "suggested" is compared with "taken".
// Plain rules and file reads: no database, no network, no AI.
//   npm run test:plan-survey
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'plan-survey-'))
const out = join(dir, 'all.mjs')
await build({
  stdin: {
    contents: [
      "export * from './shared/utils/planSurvey.ts'",
      "export { pickProblem, MODULES_ON_SALE } from './shared/utils/modules.ts'",
      "export { PLANS, SCAN_QUOTAS, AI_SCAN_LIMITS, PLAN_EXTRAS } from './shared/utils/plans.ts'",
      "export { checkoutSchema, startTrialSchema } from './shared/utils/schemas.ts'"
    ].join('\n'),
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const m = await import(pathToFileURL(out).href)
const read = file => readFileSync(file, 'utf8')
const test = (name, run) => { run(); console.log(`✓ ${name}`) }

const SIZES = Object.keys(m.PLANS)
const [SMALL, MIDDLE, LARGE] = SIZES
const questions = m.surveyQuestions()
const question = id => questions.find(q => q.id === id)
/** Every complete set of answers there is. */
function everyPath() {
  const paths = []
  for (const goal of question('goal').options) {
    let sets = [{ goal: goal.id }]
    for (const id of m.surveyPath({ goal: goal.id }).slice(1)) {
      sets = sets.flatMap(set => question(id).options.map(o => ({ ...set, [id]: o.id })))
    }
    paths.push(...sets)
  }
  return paths
}
/** The smallest answer to every question asked for a goal, then the ones given. */
const answers = (goal, given = {}) =>
  ({ ...Object.fromEntries(m.surveyPath({ goal }).map(id => [id, id === 'goal' ? goal : question(id).options.find(o => o.size === SMALL).id])), ...given })

// ---------- The questions ----------

test('five to ten questions, the first one decides which of them are asked', () => {
  assert.equal(questions[0].id, 'goal')
  assert.deepEqual(question('goal').options.map(o => o.id), ['scan', 'content', 'both'])
  assert.deepEqual(m.surveyPath({}), ['goal'], 'nothing else before the first answer')
  const scan = m.surveyPath({ goal: 'scan' })
  const content = m.surveyPath({ goal: 'content' })
  const both = m.surveyPath({ goal: 'both' })
  assert.deepEqual(both, questions.map(q => q.id))
  for (const path of [scan, content, both]) assert.ok(path.length >= 5 && path.length <= 10, String(path.length))
  // A customer who only wants articles is not asked about scans, and the other way round.
  for (const id of ['changes', 'checks', 'assistants', 'rivals']) assert.ok(scan.includes(id) && !content.includes(id), id)
  for (const id of ['articles', 'audience']) assert.ok(content.includes(id) && !scan.includes(id), id)
  // Websites and people count for both plans.
  for (const id of ['sites', 'team']) assert.ok(scan.includes(id) && content.includes(id), id)
})

test('every number in an answer is read from the settings the server counts with', () => {
  const sizeOf = (id, option) => question(id).options.find(o => o.id === option).size
  const labels = id => question(id).options.map(o => o.label)
  // One answer for each size, and the answer needs that size.
  for (const id of ['sites', 'team', 'checks', 'assistants', 'articles']) {
    assert.deepEqual(question(id).options.map(o => o.id), SIZES, id)
    for (const size of SIZES) assert.equal(sizeOf(id, size), size, id)
  }
  const has = (labelsOf, number) => SIZES.forEach((size, i) => assert.ok(labelsOf[i].includes(String(number(size))), `${labelsOf[i]} names ${number(size)}`))
  has(labels('sites'), size => m.PLANS[size].siteLimit)
  // How often the website changes: the owner's own list (29 December 2026: "1 time, 2 time, 4 times, 6 times or
  // over"; the quick refreshes of the sizes, up to 30 a month, were "too often, not realistic"). Each answer needs
  // the smallest size that has a quick refresh for every change.
  assert.deepEqual(m.CHANGES_ASKED, [1, 2, 4, 6])
  assert.deepEqual(question('changes').options.map(o => o.id), ['1', '2', '4', '6+'])
  assert.deepEqual(labels('changes'), ['Once a month', '2 times a month', '4 times a month', '6 times a month or more'])
  for (const [i, count] of m.CHANGES_ASKED.entries()) {
    assert.equal(question('changes').options[i].size, SIZES.find(size => m.SCAN_QUOTAS[size].lite >= count), `${count} changes a month`)
  }
  assert.deepEqual(question('changes').options.map(o => o.size), [SMALL, SMALL, SMALL, MIDDLE])
  has(labels('assistants'), size => m.AI_SCAN_LIMITS[size].engines)
  has(labels('articles'), size => m.PLANS[size].articlesPerMonth)
  // "Just me" and "Once a month" stand for 1.
  assert.equal(m.PLANS[SMALL].seatLimit, 1)
  assert.equal(m.SCAN_QUOTAS[SMALL].full, 1)
  for (const size of [MIDDLE, LARGE]) {
    assert.ok(labels('team')[SIZES.indexOf(size)].includes(String(m.PLANS[size].seatLimit)))
    assert.ok(labels('checks')[SIZES.indexOf(size)].includes(String(m.SCAN_QUOTAS[size].full)))
  }
  // "Yes" needs the smallest size that really has it.
  const smallestWith = extras => SIZES.find(size => extras.every(e => m.PLAN_EXTRAS[size].includes(e)))
  assert.equal(sizeOf('rivals', 'yes'), smallestWith(['rivals', 'backlinks']))
  assert.equal(sizeOf('audience', 'yes'), smallestWith(['personas']))
  assert.equal(sizeOf('rivals', 'no'), SMALL)
  assert.equal(sizeOf('audience', 'no'), SMALL)
  // No number is typed into the file: the questions are made from the tables.
  const source = read('shared/utils/planSurvey.ts').replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '')
  assert.ok(!/phrase\('[^']*\d[^']*'\)/.test(source), 'no sentence with a number typed in')
})

// ---------- The suggestion ----------

test('every path of answers ends in plans that can be bought', () => {
  const paths = everyPath()
  assert.ok(paths.length > 500, `${paths.length} paths`)
  for (const path of paths) {
    const pick = m.surveySuggestion(path)
    assert.ok(pick, JSON.stringify(path))
    assert.equal(m.pickProblem(pick), null, JSON.stringify(path))
    assert.equal(pick.social, false, 'Social Publish is not on sale, so it is never suggested')
    assert.equal(!!pick.scan, path.goal !== 'content')
    assert.equal(!!pick.content, path.goal !== 'scan')
  }
})

test('a plan gets the largest size one of its answers asks for, and no more', () => {
  // Nothing asks for more than the smallest size.
  assert.deepEqual(m.surveySuggestion(answers('both')), { scan: SMALL, content: SMALL, social: false })
  assert.deepEqual(m.surveySuggestion(answers('scan')), { scan: SMALL, content: null, social: false })
  assert.deepEqual(m.surveySuggestion(answers('content')), { scan: null, content: SMALL, social: false })
  // An answer about scans sizes SEO & GEO Scan only, an answer about articles AI Content only.
  assert.deepEqual(m.surveySuggestion(answers('both', { checks: LARGE })), { scan: LARGE, content: SMALL, social: false })
  assert.deepEqual(m.surveySuggestion(answers('both', { articles: MIDDLE })), { scan: SMALL, content: MIDDLE, social: false })
  assert.deepEqual(m.surveySuggestion(answers('both', { rivals: 'yes', audience: 'no' })).content, SMALL)
  // Websites and people size both: each plan works on as many websites, and for as many people, as its own size.
  assert.deepEqual(m.surveySuggestion(answers('both', { sites: MIDDLE })), { scan: MIDDLE, content: MIDDLE, social: false })
  assert.deepEqual(m.surveySuggestion(answers('both', { team: LARGE })), { scan: LARGE, content: LARGE, social: false })
  // The largest wins; a smaller answer never pulls a plan down.
  assert.equal(m.surveySuggestion(answers('scan', { changes: '6+', checks: LARGE, assistants: SMALL })).scan, LARGE)
  // A website that changes 6 times a month or more needs more quick refreshes than the smallest size has.
  assert.equal(m.surveySuggestion(answers('scan', { changes: '6+' })).scan, MIDDLE)
  assert.equal(m.surveySuggestion(answers('scan', { changes: '4' })).scan, SMALL)
  // The reason shown with a size is the answer that asked for it. The smallest size needs none.
  assert.deepEqual(m.surveyReasons(answers('both', { checks: LARGE, articles: MIDDLE })), { scan: ['checks'], content: ['articles'] })
  assert.deepEqual(m.surveyReasons(answers('both')), { scan: [], content: [] })
  assert.deepEqual(m.surveyReasons(answers('scan', { sites: MIDDLE, rivals: 'yes' })), { scan: ['sites', 'rivals'], content: [] })
})

test('answers from outside: whole or not at all, and nothing that was not asked', () => {
  assert.equal(m.cleanSurveyAnswers(null), null)
  assert.equal(m.cleanSurveyAnswers('both'), null)
  assert.equal(m.cleanSurveyAnswers({}), null)
  assert.equal(m.cleanSurveyAnswers({ goal: 'everything' }), null)
  const whole = answers('scan')
  assert.deepEqual(m.cleanSurveyAnswers(whole), whole)
  // One answer missing, or one that is not on the list.
  const { checks, ...short } = whole
  assert.ok(checks)
  assert.equal(m.cleanSurveyAnswers(short), null)
  assert.equal(m.cleanSurveyAnswers({ ...whole, checks: 'daily' }), null)
  assert.equal(m.surveySuggestion({ ...whole, checks: 'daily' }), null)
  // An answer to a question that is not on the path (the visitor went back and changed the first answer) is dropped.
  assert.deepEqual(m.cleanSurveyAnswers({ ...whole, articles: LARGE, extra: 'x' }), whole)
  assert.deepEqual(m.surveySuggestion({ ...whole, articles: LARGE }), { scan: SMALL, content: null, social: false })
})

// ---------- Suggested against taken ----------

test('what the customer took, against what was suggested', () => {
  const f = (suggested, picked) => m.surveyFollowed(suggested, picked)
  const both = (scan, content) => ({ scan, content })
  assert.equal(f(both(MIDDLE, SMALL), both(MIDDLE, SMALL)), 'same')
  assert.equal(f(both(MIDDLE, null), both(MIDDLE, null)), 'same')
  assert.equal(f(both(MIDDLE, SMALL), both(LARGE, SMALL)), 'bigger')
  assert.equal(f(both(MIDDLE, SMALL), both(MIDDLE, MIDDLE)), 'bigger')
  assert.equal(f(both(MIDDLE, MIDDLE), both(SMALL, MIDDLE)), 'smaller')
  assert.equal(f(both(MIDDLE, MIDDLE), both(SMALL, LARGE)), 'mixed')
  // One more, one fewer, or the other one: other plans, whatever the sizes.
  assert.equal(f(both(MIDDLE, null), both(MIDDLE, SMALL)), 'other')
  assert.equal(f(both(MIDDLE, SMALL), both(MIDDLE, null)), 'other')
  assert.equal(f(both(MIDDLE, null), both(null, MIDDLE)), 'other')
  // Social Publish is not part of it: the survey never suggests it.
  assert.equal(f({ scan: null, content: SMALL }, { scan: null, content: SMALL, social: true }), 'same')
})

test('the admin report counts one version of the questions at a time', () => {
  const fact = (n, over = {}) => ({
    id: `id-${n}`, at: `2027-01-${String(10 + n).padStart(2, '0')}T00:00:00Z`, version: m.SURVEY_VERSION,
    answers: answers('both'), suggested: { scan: SMALL, content: SMALL }, used: false, place: 'cards',
    language: 'en', country: 'HK', device: 'mobile', linked: false, picked: null, ...over
  })
  const facts = [
    fact(1, { used: true, linked: true, picked: { scan: SMALL, content: SMALL } }),
    fact(2, { used: true, linked: true, picked: { scan: MIDDLE, content: SMALL } }),
    fact(3, { linked: true, picked: { scan: SMALL, content: null } }),
    fact(4, { linked: true }),
    fact(5, { answers: answers('scan', { checks: LARGE }), suggested: { scan: LARGE, content: null } }),
    fact(6, { version: '2026-01-01', answers: { goal: 'old-answer' } })
  ]
  const r = m.surveyReport(facts)
  assert.equal(r.version, m.SURVEY_VERSION)
  assert.deepEqual(r.versions, [{ version: m.SURVEY_VERSION, finished: 5 }, { version: '2026-01-01', finished: 1 }])
  assert.deepEqual([r.finished, r.used, r.linked, r.started], [5, 2, 4, 3])
  assert.deepEqual(r.outcomes, { same: 1, bigger: 1, smaller: 0, mixed: 0, other: 1 })
  assert.deepEqual([r.usedStarted, r.usedSame], [2, 1])
  assert.equal(r.suggestions[0].finished, 4)
  assert.deepEqual([r.suggestions[0].started, r.suggestions[0].same], [3, 1])
  assert.equal(r.suggestions[1].finished, 1)
  // Each answer is counted among the people who were asked the question.
  const goal = r.questions.find(q => q.id === 'goal')
  assert.equal(goal.asked, 5)
  assert.deepEqual(goal.options.map(o => o.times), [1, 0, 4])
  assert.equal(r.questions.find(q => q.id === 'articles').asked, 4)
  // Newest first.
  assert.equal(r.recent[0].id, 'id-5')
  assert.equal(r.recent.find(x => x.id === 'id-2').outcome, 'bigger')
  assert.equal(r.recent.find(x => x.id === 'id-4').outcome, null)
  // An older version is reported by itself when asked for, with answers that are no longer on the list named as they were kept.
  const old = m.surveyReport(facts, '2026-01-01')
  assert.equal(old.finished, 1)
  assert.ok(old.questions.find(q => q.id === 'goal').options.some(o => o.id === 'old-answer' && o.times === 1))
  // Nothing kept yet: an empty report of today's version.
  assert.equal(m.surveyReport([]).version, m.SURVEY_VERSION)
  assert.equal(m.surveyReport([]).finished, 0)
})

// ---------- The survey never stands in the way ----------

const service = read('server/services/planSurvey.service.ts')
/** The text of one exported function of the service. */
const part = (name) => {
  const from = service.indexOf(`export async function ${name}(`)
  assert.ok(from >= 0, name)
  const next = service.indexOf('\nexport ', from + 1)
  return service.slice(from, next < 0 ? undefined : next)
}

test('a survey id that is not an id is read as "no survey": the plan starts all the same', () => {
  const id = '3f2b8c1e-5d4a-4b7f-9a6e-1c2d3e4f5a6b'
  const pick = { scan: MIDDLE, content: null, social: false }
  for (const bad of ['nonsense', 42, null, { id }]) {
    const checkout = m.checkoutSchema.safeParse({ modules: pick, cycle: 'yearly', surveyId: bad })
    assert.ok(checkout.success, `checkout with ${JSON.stringify(bad)}`)
    assert.equal(checkout.data.surveyId, undefined)
    const trial = m.startTrialSchema.safeParse({ modules: pick, cycle: 'yearly', wallet: 'apple', surveyId: bad })
    assert.ok(trial.success, `trial with ${JSON.stringify(bad)}`)
    assert.equal(trial.data.surveyId, undefined)
  }
  assert.equal(m.checkoutSchema.parse({ modules: pick, surveyId: id }).surveyId, id)
  assert.equal(m.startTrialSchema.parse({ modules: pick, wallet: 'apple', surveyId: id }).surveyId, id)
  assert.equal(m.checkoutSchema.parse({ modules: pick }).surveyId, undefined)
})

test('the server works the suggestion out itself, and no failure of the survey reaches a customer', () => {
  // What a browser says it suggested is never kept: the answers are cleaned and the suggestion made from them.
  const save = part('savePlanSurvey')
  assert.ok(/cleanSurveyAnswers\(input\.answers\)/.test(save) && /surveySuggestion\(answers\)/.test(save))
  assert.ok(/isRobotAgent\(/.test(save), 'robots are not kept')
  assert.ok(/test: import\.meta\.dev/.test(save), 'a developer\'s own surveys stay out of the numbers')
  // Nothing about the person: no address of any kind goes into the table.
  assert.ok(!/getRequestIP|email|x-forwarded-for/i.test(save))
  // Every function that is called on the way to a payment swallows its own failures, and does nothing while the
  // table is not there.
  for (const name of ['savePlanSurvey', 'markPlanSurveyUsed', 'linkPlanSurvey', 'recordSurveyPick']) {
    const text = part(name)
    assert.ok(/if \(!SURVEY_IN_DATABASE/.test(text), `${name} waits for the table`)
    assert.ok(/try \{[^]*\} catch \(err\) \{\s*console\.warn\(/.test(text), `${name} swallows a failure`)
    assert.ok(!/createError|throw (?!new Error\()/.test(text), `${name} never answers with an error`)
  }
  // Written once: a later change of plans is not an answer to the survey.
  assert.ok(/\.eq\('account_id', accountId\)\.is\('picked_at', null\)/.test(part('recordSurveyPick')))
  // A survey that belongs to an account is never handed to another, or written over from a browser.
  assert.ok(/\.eq\('id', surveyId\)\.is\('account_id', null\)/.test(part('linkPlanSurvey')))
  assert.ok(/\.eq\('id', input\.id\)\.is\('account_id', null\)/.test(save))

  // The three places a plan starts.
  const checkout = read('server/api/billing/checkout.post.ts')
  assert.ok(checkout.indexOf('createPlanCheckout(event, ws, input)') < checkout.indexOf('linkPlanSurvey('), 'the payment page first')
  const trial = read('server/api/billing/trial.post.ts')
  assert.ok(trial.indexOf('.startTrial(ws.accountId, input)') < trial.indexOf('linkPlanSurvey('), 'the trial first')
  assert.ok(/recordSurveyPick\(ws\.accountId, input\.modules, input\.cycle\)/.test(trial))
  assert.ok(/if \(pick && \(status === 'trialing' \|\| status === 'active'\)\) await recordSurveyPick\(accountId, pick, cycle\)/.test(read('server/services/billing/fulfil.ts')))

  // The public route: limited, and its answer is only an id.
  const route = read('server/api/site/plan-survey.post.ts')
  assert.ok(/rateLimit\(event, 'plan-survey'/.test(route))
  assert.ok(!/createError|requireMember|getCurrentUser/.test(route))
  // The admin tab is for staff.
  assert.ok(/requireStaff\(event, 'subscriptions\.view'\)/.test(read('server/api/admin/subscriptions/survey.get.ts')))
  assert.ok(/\/admin\/subscriptions\/survey/.test(read('app/components/admin/SubscriptionTabs.vue')))
})

test('the visitor sees the suggestion whether or not it could be kept', () => {
  const box = read('app/components/PlanSurvey.vue')
  // The suggestion comes from the shared rule, in the browser, not from the answer of the server.
  assert.ok(/surveySuggestion\(answers\.value\)/.test(box))
  assert.ok(/\.catch\(\(\) => null\)/.test(box), 'a survey that could not be kept is not an error')
  assert.ok(!/role="alert"|text-rose/.test(box), 'and nothing red is shown for it')
  // Above the sign-up box (z-[70]), which already holds the page still.
  assert.ok(/z-\[80\]/.test(box) && !/document\.body/.test(box))
  // Prices are read from the settings, for the cycle the page is on.
  assert.ok(/modulePrice\(m, size, props\.cycle\)/.test(box) && /pickMonthlyPrice\(suggestion\.value, props\.cycle\)/.test(box))
  assert.ok(!/US\$\s*\d|\$\d/.test(box), 'no price typed in')
  // Prices and plans never say "Beta" (the owner, 29 December 2026): not the survey, and not the buttons that
  // open it. Never "New" either.
  const button = read('app/components/PlanSurveyButton.vue')
  const cards = read('app/components/ModulePriceCards.vue')
  const signup = read('app/pages/scan.vue')
  for (const [name, text] of [['PlanSurvey.vue', box], ['PlanSurveyButton.vue', button], ['scan.vue', signup]]) {
    assert.ok(/tx\('Help me choose my plan'\)/.test(text) && !/tx\('Beta'\)/.test(text), `${name} names the survey, without Beta`)
  }
  assert.ok(!/tx\('New'\)/.test(box))
  assert.ok(/<PlanSurvey :open="open" :cycle="props\.billing" place="cards"/.test(button))
  assert.ok(/<PlanSurvey :open="surveyOpen" :cycle="cycle" place="signup"/.test(signup))
  // Where the button is (the owner, 29 December 2026): not inside the box of the price cards and not on the home
  // page, but a large one in the middle of the Pricing page, twice: above the price cards and under the compare
  // chart, only where the new plans are sold. The home page has a large button that opens that chart.
  assert.ok(!/Help me choose my plan'\)|<PlanSurvey\b/.test(cards), 'no button in the price cards')
  const pricing = read('app/pages/pricing.vue')
  assert.ok(/<PlanSurveyButton v-if="modules" :billing="billing"[^>]*\/>\s*<PricingCards v-model:billing="billing" \/>/.test(pricing), 'above the price cards')
  assert.ok(/<PlanCompare :billing="billing" class="mt-8" \/>[^]{0,400}<PlanSurveyButton v-if="modules" :billing="billing"/.test(pricing), 'under the compare chart')
  assert.equal((pricing.match(/<PlanSurveyButton\b/g) ?? []).length, 2)
  // Its words: "Help me choose my plan", on every button and on the survey itself. The shorter wording is gone.
  for (const text of [box, button, signup]) assert.ok(!/tx\('Help me choose'\)/.test(text))
  // Monthly or yearly is chosen inside the "Pick your plans" box, in its top right corner, and the page follows
  // (the compare chart reads the same choice). The pages' own switch is for the plans sold before.
  assert.ok(/tx\('Pick your plans'\)[^]{0,700}<div class="ml-auto inline-flex[^"]*">\s*<button[^>]*@click="emit\('update:billing', 'monthly'\)">\{\{ tx\('Monthly'\) \}\}<\/button>\s*<button[^>]*@click="emit\('update:billing', 'yearly'\)">\{\{ tx\('Yearly'\) \}\}/.test(cards), 'the switch, on the right of the title')
  assert.ok(/<div v-if="!modules" class="mt-8 inline-flex[^"]*">\s*<button[^>]*@click="billing = 'monthly'"/.test(pricing))
  assert.ok(/<div v-if="!modules" class="mt-8 inline-flex[^"]*">\s*<button[^>]*@click="billing = 'monthly'"/.test(read('app/pages/index.vue')))
  assert.ok(/<LazyPricingCards v-model:billing="billing"/.test(read('app/pages/index.vue')))
  assert.ok(/flex flex-col items-center/.test(button) && /min-h-14[^"]*text-lg/.test(button), 'in the middle, and large')
  const home = read('app/pages/index.vue')
  assert.ok(!/PlanSurvey|Help me choose my plan/.test(home), 'no button on the home page')
  assert.ok(/<NuxtLinkLocale :to="modules \? '\/pricing#compare' : '\/pricing'" :class="modules \? 'inline-flex min-h-14[^']*text-lg[^']*' : 'font-bold text-primary hover:underline'">/.test(home), 'a large button to the compare chart; the old link as it was')
  assert.ok(/<section id="compare"/.test(pricing))
  // "Use these plans" reaches the price cards, which show the plans in their picker and come back into view.
  assert.ok(/suggestion\.value = \{ \.\.\.wanted \}/.test(button) && /usePlanSuggestion\(\)/.test(button))
  assert.ok(/watch\(suggestion, \(wanted\) => \{[^]{0,200}pick\.value = \{ \.\.\.wanted \}[^]{0,200}scrollIntoView/.test(cards))
  assert.ok(/tx\('These are the plans your answers lead to\. You can still change them\.'\)/.test(cards))
  // Only where the new plans are sold.
  assert.ok(/<div v-if="moduleSales" class="mt-3">\s*<button[^>]*@click="surveyOpen = true"/.test(signup))
  // The survey's id goes along with every request that starts a plan.
  assert.ok((signup.match(/\.\.\.surveyBody\(\)/g) ?? []).length === 2, 'the Stripe page and the card form of the sign-up box')
  assert.ok((read('app/pages/app/billing.vue').match(/\.\.\.surveyBody\(\)/g) ?? []).length === 2, 'the same on Plan & billing')
  for (const place of m.SURVEY_PLACES) assert.ok(new RegExp(`place="${place}"`).test(button + signup), place)
})

test('the database change only adds, and keeps nothing about the person', () => {
  const file = 'supabase/migrations/20270213000100_plan_survey.sql'
  assert.ok(existsSync(file))
  const sql = read(file).replace(/--.*$/gm, '')
  assert.ok(/create table public\.plan_surveys/.test(sql))
  assert.ok(/alter table public\.plan_surveys enable row level security/.test(sql), 'server-only')
  assert.ok(!/create policy/i.test(sql))
  assert.ok(!/\b(drop|delete|truncate|update|insert)\b/i.test(sql.replace(/on delete (cascade|set null)/gi, '')), 'nothing that exists is touched')
  assert.ok(!/\b(email|name|ip|address|phone)\b/i.test(sql), 'no name, no email, no IP address')
  // The sizes, the places and the cycles the code can write are the ones the table takes.
  for (const column of ['suggested_scan', 'suggested_content', 'picked_scan', 'picked_content']) {
    assert.ok(new RegExp(`${column}\\s+text check \\(${column} in \\(${SIZES.map(s => `'${s}'`).join(', ')}\\)\\)`).test(sql), column)
  }
  assert.ok(new RegExp(`place\\s+text not null check \\(place in \\(${m.SURVEY_PLACES.map(p => `'${p}'`).join(', ')}\\)\\)`).test(sql))
  // Every column the service reads or writes is in the table.
  const columns = [...service.matchAll(/\b(suggested_scan|suggested_content|picked_scan|picked_content|picked_cycle|picked_at|linked_at|account_id|created_at|version|answers|used|place|language|country|device|test)\b/g)].map(x => x[1])
  for (const column of new Set(columns)) assert.ok(new RegExp(`^\\s+${column}\\s`, 'm').test(sql), column)
  // Kept off until the change is applied, which only the owner decides.
  assert.ok(/export const SURVEY_IN_DATABASE: boolean = (true|false)/.test(read('server/utils/standing.ts')))
})

console.log('\nAll plan survey tests passed.')
