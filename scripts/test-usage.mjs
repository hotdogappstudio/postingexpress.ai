// Checks the cost rules (the 50% budget, the plan check, the alarms) and the recorder that writes one row per paid call.
// No database and no AI is used: the recorder writes into a stand-in. Run: npm run test:usage
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'usage-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? 'value'}: expected ${b}, got ${a}`)

// ---------- The rules ----------
const {
  COST_SHARE, BUDGET_WATCH_AT, monthlyBudgetUsd, budgetState, budgetMonth, planPriceMap, fullAllowanceCostUsd, planCheck, PLANNED_UNIT_COSTS, PLAN_MONTH_TOPIC_SETS,
  isCostSpike, billGap, activityDayState, costAlertText, USAGE_FEATURES, USAGE_SECTIONS, USAGE_SECTION_IDS, usageFeatureLabel, usageStepLabel,
  moduleAllowanceCostUsd, moduleBudgetUsd, modulePlanCheck, contentReadingMonthUsd, budgetPriceMap
} = await load('./shared/utils/costs.ts', 'costs')
const {
  PLANS, SCAN_QUOTAS, COST_CEILING, FULL_SCAN_CEILING, scanCostCeiling, ANALYSIS_RESERVE, aiQuestionBudget, AI_SCAN_LIMITS, autopilotArticles, MAX_PLAN_ARTICLES,
  ACTION_LIMITS, ACTION_IDS, actionLimit, actionLabel, actionPeriod, actionResetDay, actionResetText, actionUsedUpMessage, actionNoPlanMessage,
  TRIAL_PERIOD, TRIAL_QUOTA, FAILED_SCANS_PER_DAY, FAILED_SCAN_COUNTS_AT
} = await load('./shared/utils/plans.ts', 'plans')
const { ARTICLE_WRITE_LIMIT, ARTICLE_IMAGE_LIMIT, TRIAL_ARTICLES, TRIAL_IMAGE_LIMIT, TRIAL_IDEA_REQUESTS } = await load('./shared/utils/schemas.ts', 'schemas')

// ---------- How often each button that spends AI money can be pressed ----------
// One number per account and month, whatever page, website or team member presses it. These are the owner's numbers.
assert.deepEqual(ACTION_LIMITS, {
  topic_ideas: { label: 'Suggest topics', trial: 3, plans: { starter: 10, growth: 20, agency: 25 } },
  plan_month: { label: 'Plan my month', trial: 0, plans: { starter: 4, growth: 5, agency: 5 } },
  keyword_topics: { label: 'Add to calendar', trial: 0, plans: { starter: 10, growth: 20, agency: 25 } },
  website_read: { label: 'Read my website again', trial: 1, plans: { starter: 3, growth: 5, agency: 6 } },
  review_reply: { label: 'Draft a reply with AI', trial: 5, plans: { starter: 30, growth: 100, agency: 300 } },
  // The Social tab: one set of posts from an article (the plan's articles), and posts sent to X, which X
  // charges for (the plan's articles, and none in a trial).
  social_posts: { label: 'Turn into social posts', trial: 1, plans: { starter: 4, growth: 12, agency: 40 } },
  x_posts: { label: 'Post to X', trial: 0, plans: { starter: 4, growth: 12, agency: 40 } }
})
assert.deepEqual(ACTION_IDS, ['topic_ideas', 'plan_month', 'keyword_topics', 'website_read', 'review_reply', 'social_posts', 'x_posts', 'article_write'])
// An article is written once: no "Write again". It can have 3 pictures: the first one and 2 made again.
assert.equal(ARTICLE_WRITE_LIMIT, 1, 'an article is written once; after that the text is changed in the editor')
assert.deepEqual([ARTICLE_IMAGE_LIMIT, TRIAL_IMAGE_LIMIT], [3, 1], '1 picture with the article and 2 made again; a trial has the one')
// The website's text says "3 AI articles" in many places (pricing, the home page, sign-up, the dashboard): a change
// here means changing those sentences and their translations too.
assert.equal(TRIAL_ARTICLES, 3, 'a free trial writes 3 articles, each with 1 picture')
assert.ok(TRIAL_ARTICLES <= PLANS.starter.articlesPerMonth, 'a trial never writes more articles than the smallest plan does in a month')
assert.equal(TRIAL_IDEA_REQUESTS, 3, 'the trial\'s topic ideas are the same number here and in the trial counter')
assert.equal(TRIAL_IDEA_REQUESTS, ACTION_LIMITS.topic_ideas.trial)
// Articles written follow the plan's own number, and a trial has its own few articles counted elsewhere.
assert.deepEqual(['starter', 'growth', 'agency'].map(p => actionLimit('article_write', p)), [4, 12, 40])
assert.equal(actionLimit('article_write', 'agency', true), 0)
assert.deepEqual(['starter', 'growth', 'agency'].map(p => actionLimit('review_reply', p)), [30, 100, 300])
assert.deepEqual(ACTION_IDS.map(a => actionLimit(a, 'growth', true)), [3, 0, 0, 1, 5, 1, 0, 0], 'a trial: its own numbers, for the whole trial')
for (const a of Object.keys(ACTION_LIMITS)) {
  const l = ACTION_LIMITS[a].plans
  assert.ok(l.starter > 0 && l.starter <= l.growth && l.growth <= l.agency, `${a}: a bigger plan never gets fewer`)
  assert.ok(ACTION_LIMITS[a].trial <= l.starter, `${a}: a trial never gets more than the smallest plan`)
}
// The month is a UTC calendar month; a trial has one count for the whole trial.
assert.equal(actionPeriod(false, new Date('2026-12-31T23:59:59Z')), '2026-12')
assert.equal(actionPeriod(false, new Date('2027-01-01T00:00:00Z')), '2027-01', 'a new month starts at midnight UTC')
assert.equal(actionPeriod(true, new Date('2026-12-31T23:59:59Z')), TRIAL_PERIOD)
assert.deepEqual([actionResetDay('2026-12'), actionResetDay('2027-01'), actionResetDay(TRIAL_PERIOD)], ['2027-01-01', '2027-02-01', null])
assert.deepEqual([actionResetText('2026-12'), actionResetText(TRIAL_PERIOD)], ['1 Jan', ''])
// What the person is told. The server refuses with these words and the pages show them next to the button.
assert.equal(actionUsedUpMessage('topic_ideas', 10, '2026-12', 'starter'), 'You have used all 10 "Suggest topics" for this month. It resets on 1 Jan.')
assert.equal(actionUsedUpMessage('article_write', 4, '2026-12', 'starter'), 'Your Explore plan writes 4 articles a month, and all 4 have been written this month. It starts again on 1 Jan.')
assert.equal(actionUsedUpMessage('plan_month', 0, TRIAL_PERIOD, 'starter'), '"Plan my month" starts with your paid plan.')
assert.equal(actionUsedUpMessage('website_read', 1, TRIAL_PERIOD, 'starter'), 'Your free trial includes 1 "Read my website again", and you have used it. Subscribe to get more every month.')
assert.equal(actionUsedUpMessage('review_reply', 5, TRIAL_PERIOD, 'starter'), 'Your free trial includes 5 "Draft a reply with AI", and you have used them all. Subscribe to get more every month.')
assert.match(actionUsedUpMessage('topic_ideas', 3, TRIAL_PERIOD, 'starter'), /^You have used the topic ideas in your free trial\./)
assert.equal(actionNoPlanMessage('review_reply'), '"Draft a reply with AI" is part of our plans. Choose a plan to use it.')
assert.equal(actionUsedUpMessage('social_posts', 4, '2026-12', 'starter'), 'You have used all 4 "Turn into social posts" for this month. It resets on 1 Jan.')
assert.equal(actionUsedUpMessage('x_posts', 0, TRIAL_PERIOD, 'starter'), '"Post to X" starts with your paid plan.')
assert.equal(actionLabel('article_write'), 'AI articles written')
// A scan that failed before spending real money is not counted, so the number of those in a day is bounded.
assert.equal(FAILED_SCANS_PER_DAY, 3)
near(FAILED_SCANS_PER_DAY * FAILED_SCAN_COUNTS_AT, 1.5, 'the most that uncounted failed scans can cost an account in a day')
console.log('✓ button allowances')

// Autopilot starts work by itself every hour, so it stays inside the plan even on a testing account with no limits.
// (Such an account once had the AI asked for 9,995 topics an hour, and each of them was then written.)
assert.equal(autopilotArticles('starter', 9999), 4, 'no limits by hand is still 4 a month for Autopilot')
assert.equal(autopilotArticles('agency', 9999), 40)
assert.equal(autopilotArticles('growth', 12), 12)
assert.equal(autopilotArticles('growth', 0), 0)
assert.equal(autopilotArticles('growth', -3), 0, 'never negative')
assert.equal(MAX_PLAN_ARTICLES, 40, 'the most topics one request may ask the AI for')
console.log('✓ Autopilot stays inside the plan')

// Half of what the customer pays, since the module plans (29 December 2026). It was a quarter.
assert.equal(COST_SHARE, 0.5)
near(monthlyBudgetUsd('starter', 'monthly'), 24.5, 'Starter monthly')
near(monthlyBudgetUsd('starter', 'yearly'), 19.5, 'Starter yearly')
near(monthlyBudgetUsd('growth', 'yearly'), 39.5, 'Growth yearly')
near(monthlyBudgetUsd('agency', 'monthly'), 124.5, 'Agency monthly')
assert.deepEqual(planPriceMap(), { 'starter/monthly': 4900, 'starter/yearly': 3900, 'growth/monthly': 9900, 'growth/yearly': 7900, 'agency/monthly': 24900, 'agency/yearly': 19900 })
assert.equal(budgetState(0, 19.75), 'ok')
assert.equal(budgetState(19.75 * BUDGET_WATCH_AT - 0.01, 19.75), 'ok')
assert.equal(budgetState(19.75 * BUDGET_WATCH_AT, 19.75), 'watch', 'from 80% a customer is on the watch list')
assert.equal(budgetState(19.75, 19.75), 'watch', 'exactly on budget is not over')
assert.equal(budgetState(19.76, 19.75), 'over')
assert.equal(budgetState(5, 0), 'none', 'no budget when nothing is paid')
assert.equal(budgetMonth(new Date('2026-12-31T23:59:59Z')), '2026-12-01')
assert.equal(budgetMonth(new Date('2027-01-01T00:00:00Z')), '2027-01-01', 'months are UTC calendar months')
console.log('✓ budgets and states')

// Everything used: every scan, every article (written once) with all 3 of its pictures, and every press of every
// button that asks the AI. A full scan has one cost per plan, because its AI check is as big as the plan allows.
const everyPlan = usd => ({ starter: usd, growth: usd, agency: usd })
// Scans and articles only, to check those parts on their own: the buttons cost nothing here.
const unit = { scanFull: { starter: 0.5, growth: 1, agency: 2 }, scanLite: 0.1, article: 0.2, picture: 0.05, topics: 0, profile: 0, reviewReply: 0, social: 0, xPost: 0 }
const perArticle = 0.2 + ARTICLE_IMAGE_LIMIT * 0.05
near(perArticle, 0.35, 'an article is its text and 3 pictures')
near(fullAllowanceCostUsd('starter', unit), SCAN_QUOTAS.starter.full * 0.5 + SCAN_QUOTAS.starter.lite * 0.1 + PLANS.starter.articlesPerMonth * perArticle)
// The allowances themselves: what the pricing cards promise is what the server counts against.
assert.deepEqual(SCAN_QUOTAS, { starter: { full: 1, lite: 4 }, growth: { full: 3, lite: 12 }, agency: { full: 12, lite: 30 } })
assert.deepEqual(Object.values(PLANS).map(p => p.siteLimit), [1, 2, 5])
near(fullAllowanceCostUsd('agency', unit), 12 * 2 + 3 + 40 * 0.35, 'each plan is counted at the cost of its own full scan')
// The buttons: every press of each one is in the sum. "Plan my month" is counted as several sets of topic ideas.
assert.deepEqual(PLAN_MONTH_TOPIC_SETS, { starter: 1, growth: 2, agency: 4 })
const buttons = { ...unit, topics: 0.1, profile: 0.2, reviewReply: 0.01 }
const buttonsOnly = plan => fullAllowanceCostUsd(plan, buttons) - fullAllowanceCostUsd(plan, unit)
near(buttonsOnly('starter'), (10 + 10 + 4 * 1) * 0.1 + 3 * 0.2 + 30 * 0.01, 'Explore: 10 Suggest topics, 10 Add to calendar, 4 Plan my month, 3 readings, 30 replies')
near(buttonsOnly('growth'), (20 + 20 + 5 * 2) * 0.1 + 5 * 0.2 + 100 * 0.01)
near(buttonsOnly('agency'), (25 + 25 + 5 * 4) * 0.1 + 6 * 0.2 + 300 * 0.01)
// The Social tab: every set of posts, and every post to X.
const social = { ...unit, social: 0.1, xPost: 0.5 }
const socialOnly = plan => fullAllowanceCostUsd(plan, social) - fullAllowanceCostUsd(plan, unit)
near(socialOnly('starter'), 4 * 0.1 + 4 * 0.5, 'Explore: 4 sets of social posts, 4 posts to X')
near(socialOnly('growth'), 12 * 0.1 + 12 * 0.5)
near(socialOnly('agency'), 40 * 0.1 + 40 * 0.5)
for (const k of ['topics', 'profile', 'reviewReply', 'picture', 'article', 'social', 'xPost']) {
  assert.ok(fullAllowanceCostUsd('growth', { ...buttons, [k]: buttons[k] + 1 }) > fullAllowanceCostUsd('growth', buttons), `${k}: a dearer job makes the month dearer`)
}
const check = planCheck(unit, { ...unit, scanFull: everyPlan(10) })
assert.equal(check.length, 6, 'three plans at two prices')
const row = (plan, cycle) => check.find(r => r.plan === plan && r.cycle === cycle)
assert.deepEqual([row('growth', 'yearly').priceUsd, row('growth', 'yearly').budgetUsd], [79, 39.5])
near(row('growth', 'yearly').typicalUsd, 3 + 1.2 + 12 * 0.35)
assert.equal(row('growth', 'yearly').typicalOk, true)
near(row('growth', 'yearly').worstUsd, 30 + 1.2 + 12 * 0.35)
assert.equal(row('growth', 'yearly').worstOk, true)
// Accelerate has 12 full scans. If every one of them cost $10 the plan would be over its budget at both prices.
// The check has to say so, not hide it.
near(row('agency', 'yearly').typicalUsd, 24 + 3 + 14)
assert.equal(row('agency', 'yearly').typicalOk, true)
near(row('agency', 'yearly').worstUsd, 120 + 3 + 14)
assert.equal(row('agency', 'yearly').worstOk, false, '12 scans at $10 + 30 refreshes + 40 articles = $137, over $99.50')
assert.equal(row('agency', 'monthly').worstOk, false, 'and over the $124.50 of the monthly price')

// The planning figures. The content jobs are planned on the models they run on now: the article text, topic ideas
// and website reading on GPT-6.3 Astra (the owner's choice), one picture on Nano Banana 3, a review reply on
// the small helper model. A full scan and a quick refresh also write their summary on GPT-6.3 Astra.
// The article text, the picture, the topic ideas and the website reading are what those jobs cost on average from
// 21 to 29 December 2026, rounded up ($0.171, $0.037, $0.036 and $0.092). Before, they were guesses made the day
// the models changed ($0.32, $0.17, $0.08 and $0.08), and every sum below was about twice what it is.
// A set of social posts is one request to the article model. A post to X is not AI at all: it is X's own price for a
// post with a link in it, which is what a post about an article is.
assert.deepEqual(PLANNED_UNIT_COSTS, {
  scanFull: { starter: 1.05, growth: 1.5, agency: 3.9 }, scanLite: 0.28,
  article: 0.18, picture: 0.04, topics: 0.04, profile: 0.1, reviewReply: 0.001, social: 0.08, xPost: 0.2
})
assert.deepEqual(['article', 'picture', 'topics', 'profile', 'review_reply', 'social', 'x_post'].map(f => USAGE_FEATURES[f].planned), [0.18, 0.04, 0.04, 0.1, 0.001, 0.08, 0.2], 'the Costs page shows the same planning figures')
assert.ok(PLANNED_UNIT_COSTS.scanFull.starter < PLANNED_UNIT_COSTS.scanFull.growth && PLANNED_UNIT_COSTS.scanFull.growth < PLANNED_UNIT_COSTS.scanFull.agency, 'a bigger AI check costs more')
// A month with everything used, at the planning figures, part by part.
const plannedMonth = {
  // scans, articles (text + 3 pictures), topic sets, website readings, review replies, sets of social posts, posts to X
  starter: (1 * 1.05 + 4 * 0.28) + 4 * (0.18 + 3 * 0.04) + (10 + 10 + 4 * 1) * 0.04 + 3 * 0.1 + 30 * 0.001 + 4 * 0.08 + 4 * 0.2,
  growth: (3 * 1.5 + 12 * 0.28) + 12 * (0.18 + 3 * 0.04) + (20 + 20 + 5 * 2) * 0.04 + 5 * 0.1 + 100 * 0.001 + 12 * 0.08 + 12 * 0.2,
  agency: (12 * 3.9 + 30 * 0.28) + 40 * (0.18 + 3 * 0.04) + (25 + 25 + 5 * 4) * 0.04 + 6 * 0.1 + 300 * 0.001 + 40 * 0.08 + 40 * 0.2
}
near(plannedMonth.starter, 5.78)
near(plannedMonth.growth, 17.42)
near(plannedMonth.agency, 82.1)
for (const p of Object.keys(PLANS)) near(fullAllowanceCostUsd(p, PLANNED_UNIT_COSTS), plannedMonth[p], `${p}: every allowance used, at the planned costs`)
// Against half of the price (the rule since the module plans):
// Explore holds at both prices ($5.78 against $19.50 yearly and $24.50 monthly).
// Growth holds at both ($17.42 against $39.50 and $49.50).
// Accelerate holds at both as well: its 12 full scans ($46.80) and its 40 articles on GPT-6.3 Astra with 3
// pictures each ($12.00), with the quick refreshes, the buttons and the Social tab ($11.20), are $82.10, against
// $124.50 (monthly) and $99.50 (yearly). (With the guessed job costs it was $105.98, over the yearly price.)
const planned = planCheck(PLANNED_UNIT_COSTS, PLANNED_UNIT_COSTS)
for (const r of planned) assert.equal(r.typicalOk, true, `${r.plan} ${r.cycle}: every allowance used at the planned costs stays inside the budget`)
assert.ok(plannedMonth.starter <= monthlyBudgetUsd('starter', 'yearly'), 'Explore holds at the yearly price, so at the monthly one too')
assert.ok(plannedMonth.growth <= monthlyBudgetUsd('growth', 'yearly'), 'Growth holds at the yearly price, so at the monthly one too')
// The Social tab's part: $1.12 on Explore, $3.36 on Growth, $11.20 on Accelerate, most of it X's charge.
const plannedSocial = p => fullAllowanceCostUsd(p, PLANNED_UNIT_COSTS) - fullAllowanceCostUsd(p, { ...PLANNED_UNIT_COSTS, social: 0, xPost: 0 })
near(plannedSocial('starter'), 1.12)
near(plannedSocial('growth'), 3.36)
near(plannedSocial('agency'), 11.2)
// The buttons themselves are a small part of it: $1.29 on Explore, $2.60 on Growth, $3.70 on Accelerate.
const plannedButtons = p => fullAllowanceCostUsd(p, PLANNED_UNIT_COSTS) - fullAllowanceCostUsd(p, { ...PLANNED_UNIT_COSTS, topics: 0, profile: 0, reviewReply: 0 })
near(plannedButtons('starter'), 1.29)
near(plannedButtons('growth'), 2.6)
near(plannedButtons('agency'), 3.7)
assert.deepEqual(TRIAL_QUOTA, { full: 1, lite: 1 })
// A free trial that never pays: 1 full scan (the biggest plan), 1 quick refresh, 3 articles with 1 picture each, 3
// topic ideas, 1 extra website reading (the first one is free), 5 review replies and 1 set of social posts. A trial
// sends nothing to X, so X never charges us for an account that has not paid.
near(PLANNED_UNIT_COSTS.scanFull.agency + 0.28 + TRIAL_ARTICLES * (0.18 + TRIAL_IMAGE_LIMIT * 0.04) + ACTION_LIMITS.topic_ideas.trial * 0.04 + (1 + ACTION_LIMITS.website_read.trial) * 0.1 + ACTION_LIMITS.review_reply.trial * 0.001 + ACTION_LIMITS.social_posts.trial * 0.08, 5.245, 'the most a trial can cost at the planned costs')
assert.equal(ACTION_LIMITS.x_posts.trial, 0, 'a trial sends nothing to X')
// A plan whose every scan hit its ceiling: this is the most scans can ever cost.
assert.deepEqual(FULL_SCAN_CEILING, { starter: 1.5, growth: 2.5, agency: 5.5 })
assert.deepEqual(['starter', 'growth', 'agency'].map(p => scanCostCeiling('full', p)), [1.5, 2.5, 5.5])
assert.deepEqual(['starter', 'agency'].map(p => scanCostCeiling('lite', p)), [COST_CEILING.lite, COST_CEILING.lite], 'a quick refresh has the same ceiling on every plan')
for (const p of Object.keys(PLANS)) {
  assert.ok(FULL_SCAN_CEILING[p] <= COST_CEILING.full, `${p}: no plan's ceiling is above the highest one`)
  assert.ok(FULL_SCAN_CEILING[p] > PLANNED_UNIT_COSTS.scanFull[p], `${p}: a normal scan is never cut short by its ceiling`)
}
// The AI questions stop once the scan has spent its ceiling less the money kept for the written analysis, which comes
// after them. When that money was raised to $1.50 (21 December 2026), Explore's whole ceiling, every Explore scan
// asked no question at all. So each plan's share for the questions is checked against what a scan of its size really
// spent before the written analysis (keyword and backlink data, the questions), measured in December 2026, with a
// quarter more for tie-breakers and dearer assistants. And the money kept covers the dearest analysis measured ($0.85).
const SPENT_BEFORE_ANALYSIS = { starter: 0.13, growth: 0.88, agency: 2.88 }
assert.ok(ANALYSIS_RESERVE >= 0.85, 'the money kept for the written analysis covers the dearest one measured')
for (const p of Object.keys(PLANS)) {
  near(aiQuestionBudget('full', p), FULL_SCAN_CEILING[p] - ANALYSIS_RESERVE, `${p}: the questions may spend the ceiling less the money kept for the written analysis`)
  assert.ok(aiQuestionBudget('full', p) >= SPENT_BEFORE_ANALYSIS[p] * 1.25, `${p}: after the money kept for the written analysis ($${ANALYSIS_RESERVE}), $${aiQuestionBudget('full', p).toFixed(2)} is left for the AI questions, which need about $${SPENT_BEFORE_ANALYSIS[p]}`)
}
const ceiling = planCheck({ ...unit, scanFull: FULL_SCAN_CEILING, scanLite: COST_CEILING.lite }, unit)
const scansAtCeiling = plan => SCAN_QUOTAS[plan].full * FULL_SCAN_CEILING[plan] + SCAN_QUOTAS[plan].lite * COST_CEILING.lite
for (const r of ceiling) assert.ok(scansAtCeiling(r.plan) <= r.budgetUsd, `${r.plan} ${r.cycle}: scans at their ceiling stay inside the budget`)
// Accelerate is the close one: 12 × $5.50 + 30 × $1.00 = $96 with every scan at its ceiling, against $99.50 (yearly)
// and $124.50 (monthly). The scans alone fit; nothing is left for the articles at the yearly price.
near(scansAtCeiling('agency'), 96)
// At the planned costs a fully used Accelerate month ($82.10, see above) is inside its budget at the monthly price
// and at the yearly one. Its scans ($55.20) are two thirds of it.
near(12 * 3.9 + 30 * 0.28, 55.2)
assert.ok(12 * 3.9 + 30 * 0.28 <= monthlyBudgetUsd('agency', 'yearly'), 'Accelerate: the scans alone are inside the yearly budget at the planned cost')
assert.ok(fullAllowanceCostUsd('agency', PLANNED_UNIT_COSTS) <= monthlyBudgetUsd('agency', 'monthly'), 'with everything used it is inside the budget at the monthly price')
assert.ok(fullAllowanceCostUsd('agency', PLANNED_UNIT_COSTS) <= monthlyBudgetUsd('agency', 'yearly'), 'and at the yearly price')
console.log('✓ plan check')

// ---------- The same check, module by module (the plans sold in modules) ----------
const { MODULES_ON_SALE, modulePrice } = await load('./shared/utils/modules.ts', 'modules-check')
const SIZE_IDS = Object.keys(PLANS)
// A fully used month is split between the modules by what each allowance belongs to (ACTION_MODULE): scans to
// SEO & GEO Scan; articles with their pictures, topic ideas and website readings to AI Content; sets of social posts
// and posts to X to Social Publish. Review reply drafts belong to no module. Nothing is lost and nothing counted twice.
const reviewReplies = { starter: 30 * 0.001, growth: 100 * 0.001, agency: 300 * 0.001 }
for (const p of SIZE_IDS) {
  const parts = ['scan', 'content', 'social'].map(m => moduleAllowanceCostUsd(m, p, PLANNED_UNIT_COSTS, false))
  near(parts.reduce((a, b) => a + b, 0) + reviewReplies[p], fullAllowanceCostUsd(p, PLANNED_UNIT_COSTS), `${p}: the modules and the review replies add up to the whole plan`)
}
near(moduleAllowanceCostUsd('scan', 'starter', PLANNED_UNIT_COSTS), 1 * 1.05 + 4 * 0.28)
near(moduleAllowanceCostUsd('scan', 'growth', PLANNED_UNIT_COSTS), 3 * 1.5 + 12 * 0.28)
near(moduleAllowanceCostUsd('scan', 'agency', PLANNED_UNIT_COSTS), 55.2)
for (const p of SIZE_IDS) near(moduleAllowanceCostUsd('social', p, PLANNED_UNIT_COSTS), plannedSocial(p), `${p}: Social Publish is the Social tab's part`)
// AI Content without its content readings: $2.46 on Explore, $6.10 on Growth, $15.40 on Accelerate.
near(moduleAllowanceCostUsd('content', 'starter', PLANNED_UNIT_COSTS, false), 4 * (0.18 + 3 * 0.04) + (10 + 10 + 4 * 1) * 0.04 + 3 * 0.1)
near(moduleAllowanceCostUsd('content', 'growth', PLANNED_UNIT_COSTS, false), 6.1)
near(moduleAllowanceCostUsd('content', 'agency', PLANNED_UNIT_COSTS, false), 15.4)
// The content reading of one website for a month: a monthly run ($0.15), the Brand DNA it writes ($0.10) and four
// weekly runs ($0.03 each). AI Content carries it for as many websites as the size allows (1, 2, 5): the dearest
// case, an account whose SEO & GEO Scan works on none of them.
near(contentReadingMonthUsd(PLANNED_UNIT_COSTS), 0.37)
for (const p of SIZE_IDS) {
  near(moduleAllowanceCostUsd('content', p, PLANNED_UNIT_COSTS) - moduleAllowanceCostUsd('content', p, PLANNED_UNIT_COSTS, false), PLANS[p].siteLimit * 0.37, `${p}: a content reading for each website the size allows`)
}
near(moduleAllowanceCostUsd('content', 'starter', PLANNED_UNIT_COSTS), 2.83)
near(moduleAllowanceCostUsd('content', 'growth', PLANNED_UNIT_COSTS), 6.84)
near(moduleAllowanceCostUsd('content', 'agency', PLANNED_UNIT_COSTS), 17.25)
// A module's budget is the cost rule applied to its own price.
for (const m of ['scan', 'content', 'social']) for (const p of SIZE_IDS) for (const c of ['monthly', 'yearly']) near(moduleBudgetUsd(m, p, c), modulePrice(m, p, c) * COST_SHARE, `${m} ${p} ${c}`)

// One row for each module on sale, at each size and price. Social Publish is not on sale, so it is not checked.
const moduleRows = modulePlanCheck(PLANNED_UNIT_COSTS, PLANNED_UNIT_COSTS)
const rowKey = r => `${r.module}/${r.size}/${r.cycle}`
assert.deepEqual(moduleRows.map(rowKey), MODULES_ON_SALE.flatMap(m => SIZE_IDS.flatMap(p => [`${m}/${p}/monthly`, `${m}/${p}/yearly`])))
assert.ok(!moduleRows.some(r => r.module === 'social'), 'a module that is not on sale is not in the check')
assert.equal(modulePlanCheck(PLANNED_UNIT_COSTS, PLANNED_UNIT_COSTS, ['social']).length, 6, 'but it can be asked for')
for (const r of moduleRows) {
  near(r.priceUsd, modulePrice(r.module, r.size, r.cycle))
  near(r.budgetUsd, r.priceUsd * COST_SHARE)
  near(r.typicalUsd, moduleAllowanceCostUsd(r.module, r.size, PLANNED_UNIT_COSTS))
  assert.equal(r.typicalOk, r.typicalUsd <= r.budgetUsd)
}
// Which rows are over half of their own price with everything used, at the planned costs.
//
// ACCEPTED_OVER: known and accepted by the owner (29 December 2026). AI Content at the Accelerate size paid yearly,
//
// AI Content holds everywhere else: $2.83 against a budget of $4.50 / $3.50 on Explore, $6.84 against $9.00 / $7.00
// on Growth, $17.25 against $18.00 on Accelerate paid monthly ($14.50 paid yearly: the accepted row).
//
// SEO & GEO Scan at Accelerate paid yearly is the other accepted row (the owner, 29 December 2026, asked with the
// numbers: its scans are $55.20 against $51.50, and the price and the 12 full scans stay as they are).
//
// FOUND_OVER: a row that is over and that nobody has accepted yet. Empty. A row that goes over is put here with
// its numbers and shown to the owner; bringing it inside is a pricing decision (the price, what a size allows, or
// a cheaper model). (Until the job costs were measured this list held five rows of AI Content, from guessed costs.)
//
// The check fails when any row that is on neither list goes over, and when a listed row stops being over (the
// list must then say so). The admin Costs page shows every row as it is.
const ACCEPTED_OVER = ['content/agency/yearly', 'scan/agency/yearly']
const FOUND_OVER = []
const listedOver = new Set([...ACCEPTED_OVER, ...FOUND_OVER])
assert.equal(listedOver.size, ACCEPTED_OVER.length + FOUND_OVER.length, 'a row is on one list only')
for (const r of moduleRows) {
  const listed = listedOver.has(rowKey(r))
  assert.equal(!r.typicalOk, listed, listed
    ? `${rowKey(r)} is listed as over its budget, and is inside it now ($${r.typicalUsd.toFixed(2)} against $${r.budgetUsd.toFixed(2)}): take it off the list`
    : `${rowKey(r)}: every allowance used at the planned costs is $${r.typicalUsd.toFixed(2)}, over the budget of $${r.budgetUsd.toFixed(2)}`)
}
// Both hold everywhere else, and Social Publish (not on sale) would hold at every size and price.
for (const r of modulePlanCheck(PLANNED_UNIT_COSTS, PLANNED_UNIT_COSTS, ['social'])) assert.ok(r.typicalOk, `${rowKey(r)} holds`)
// The prices the cost budget falls back on: the plans as before, and each module at each size and price.
assert.deepEqual(Object.fromEntries(Object.entries(budgetPriceMap()).filter(([k]) => !k.includes('/') || k.split('/').length === 2)), planPriceMap(), 'the plans keep their prices')
assert.equal(Object.keys(budgetPriceMap()).length, Object.keys(planPriceMap()).length + 3 * 3 * 2)
assert.equal(budgetPriceMap()['scan/growth/yearly'], 2400)
assert.equal(budgetPriceMap()['content/agency/monthly'], 3600)
assert.equal(budgetPriceMap()['social/starter/yearly'], 700)
console.log('✓ module check')
if (FOUND_OVER.length) console.log(`! ${FOUND_OVER.length} module row(s) over half of the price with everything used, not accepted by anyone yet: ${FOUND_OVER.join(', ')}. See FOUND_OVER in scripts/test-usage.mjs.`)

// ---------- What only the bigger plans include ----------
const { PLAN_EXTRAS, planIncludes, plansWith, planFeatures, KEYWORD_LIMITS, KEYWORD_IDEAS } = await load('./shared/utils/plans.ts', 'plans-extras')
assert.deepEqual(PLAN_EXTRAS, { starter: [], growth: ['backlinks', 'personas', 'ux', 'rivals'], agency: ['backlinks', 'personas', 'ux', 'rivals'] })
assert.deepEqual(['backlinks', 'personas', 'ux', 'rivals'].map(x => planIncludes('starter', x)), [false, false, false, false], 'Explore has none of them')
assert.equal(plansWith('backlinks'), 'Growth and Accelerate')
assert.equal(plansWith('rivals'), 'Growth and Accelerate', 'Competitor gap is in the same plans as backlinks')
// The pricing card says what the plan really has. A row has stars around the words the card shows in bold (held
// further down); everything here is about the words alone.
const words = text => text.replaceAll('**', '')
const card = id => planFeatures(id).filter(f => f.included).map(f => words(f.text))
const crossedOut = id => planFeatures(id).filter(f => !f.included).map(f => words(f.text))
// Every card has the same 13 rows in the same order, so they can be compared line by line. What a plan does not
// include stays on its card, crossed out, with the same words as on the card of the plan that has it.
const rowNames = id => planFeatures(id).map(f => words(f.text))
for (const id of Object.keys(PLANS)) assert.equal(planFeatures(id).length, 13, `${id}: 13 rows`)
assert.deepEqual(crossedOut('starter'), [
  'Backlink analysis: total links, referring domains & top linking sites',
  'Target audience personas & UX suggestions',
  'Dedicated onboarding specialist',
  'API & custom CMS webhooks'
])
assert.deepEqual(crossedOut('growth'), ['Dedicated onboarding specialist', 'API & custom CMS webhooks'])
assert.deepEqual(crossedOut('agency'), [], 'the top plan has every row')
for (const id of ['starter', 'growth']) {
  const rows = planFeatures(id)
  rows.forEach((f, i) => { if (!f.included) assert.equal(words(f.text), rowNames('agency')[i], `${id} row ${i + 1}: crossed out in the same place it is offered`) })
}
assert.deepEqual(rowNames('starter').map((_, i) => [6, 8, 11, 12].includes(i)), planFeatures('starter').map(f => !f.included), 'the rows are in the same order on every card')
assert.deepEqual(card('starter').slice(0, 4), [
  '1 full scan + 4 quick refreshes per month',
  '4 articles per month, each written for both SEO & GEO',
  '1 AI visibility check per month, one in every full scan',
  'Each check asks 1 AI assistant of your choice 5 customer questions'
])
// What a card shows in bold is what differs from one plan to the next (the owner's rule, 29 December 2026): every
// amount, and the name of everything only the bigger plans have. The stars mark those words. A row that reads the
// same on every card, with every plan having it, has none.
assert.deepEqual(planFeatures('agency').map(f => f.text), [
  '**12 full scans** + **30 quick refreshes** per month',
  '**40 articles** per month, each written for both SEO & GEO',
  '**12 AI visibility checks** per month, one in every full scan',
  'Each check asks up to **6 AI assistants** of your choice **20 customer questions** each',
  'Choose from ChatGPT, Gemini, DeepSeek, Perplexity, Claude, Meta AI & Grok',
  'SEO & GEO optimization suggestions',
  '**Backlink analysis**: total links, referring domains & top linking sites',
  'Keyword analysis: your top **50 Google rankings** & up to **25 keywords** to target',
  '**Target audience personas** & **UX suggestions**',
  'Up to **5 websites** connected',
  '**6 team seats**',
  '**Dedicated onboarding specialist**',
  '**API & custom CMS webhooks**'
])
assert.deepEqual([0, 3, 9, 10].map(i => planFeatures('starter')[i].text), [
  '**1 full scan** + **4 quick refreshes** per month',
  'Each check asks **1 AI assistant** of your choice **5 customer questions**',
  '**1 website** connected',
  '**1 team seat**'
])
for (const [i] of planFeatures('agency').entries()) {
  const rows = Object.keys(PLANS).map(id => planFeatures(id)[i])
  const differs = new Set(rows.map(f => `${words(f.text)}|${f.included}`)).size > 1
  for (const f of rows) {
    assert.equal(f.text.includes('**'), differs, `row ${i + 1} "${words(f.text)}": bold exactly when it differs between plans`)
    // Every pair of stars holds words, with no space right inside them: otherwise the page would show the stars.
    assert.ok(f.text.split('**').length % 2 === 1 && f.text.split('**').every((part, n) => n % 2 === 0 || (part && part === part.trim())), f.text)
  }
}
assert.ok(!card('starter').some(f => /backlink|persona|UX/i.test(f)), 'Explore does not advertise what it does not have')
assert.ok(card('starter').includes('1 website connected'))
// Keyword analysis: a bigger plan measures more ranked keywords and gets a longer keyword plan. The card says how many.
assert.deepEqual(KEYWORD_LIMITS, {
  starter: { ranked: 10, reportRanked: 5, planAsk: '5–10', planMax: 10 },
  growth: { ranked: 25, reportRanked: 15, planAsk: '10–20', planMax: 20 },
  agency: { ranked: 50, reportRanked: 25, planAsk: '15–25', planMax: 25 }
})
assert.equal(KEYWORD_IDEAS, 40, 'the raw ideas the keyword plan is written from are the same on every plan')
for (const l of Object.values(KEYWORD_LIMITS)) {
  assert.ok(l.reportRanked <= l.ranked, 'the report never lists more than was measured')
  assert.equal(Number(l.planAsk.split('–')[1]), l.planMax, 'the AI is asked for no more than the plan may keep')
}
assert.deepEqual(['starter', 'growth', 'agency'].map(id => ({ ...planFeatures(id)[7], text: words(planFeatures(id)[7].text) })), [
  { text: 'Keyword analysis: your top 10 Google rankings & up to 10 keywords to target', included: true },
  { text: 'Keyword analysis: your top 25 Google rankings & up to 20 keywords to target', included: true },
  { text: 'Keyword analysis: your top 50 Google rankings & up to 25 keywords to target', included: true }
])
assert.deepEqual(card('growth').slice(0, 4), [
  '3 full scans + 12 quick refreshes per month',
  '12 articles per month, each written for both SEO & GEO',
  '3 AI visibility checks per month, one in every full scan',
  'Each check asks up to 3 AI assistants of your choice 10 customer questions each'
])
assert.deepEqual(card('agency').slice(0, 4), [
  '12 full scans + 30 quick refreshes per month',
  '40 articles per month, each written for both SEO & GEO',
  '12 AI visibility checks per month, one in every full scan',
  'Each check asks up to 6 AI assistants of your choice 20 customer questions each'
])
// There are seven assistants and no plan asks them all (Accelerate picks six), so every card says "Choose from" and names the seven.
for (const id of ['starter', 'growth', 'agency']) assert.ok(card(id).includes('Choose from ChatGPT, Gemini, DeepSeek, Perplexity, Claude, Meta AI & Grok'), `${id}: the assistants to pick from`)
for (const id of ['growth', 'agency']) {
  assert.ok(card(id).includes('Backlink analysis: total links, referring domains & top linking sites'), `${id}: backlink analysis`)
  assert.ok(card(id).includes('Target audience personas & UX suggestions'), `${id}: personas and UX`)
}
assert.ok(card('growth').includes('Up to 2 websites connected'))
assert.ok(card('agency').includes('Up to 5 websites connected'))
assert.ok(!Object.keys(PLANS).some(id => card(id).some(f => /SEO \+ GEO/.test(f))), 'no row reads as two sets of articles')

// ---------- The compare chart on the Pricing page ----------
// One function per row, one plan per column: a tick (true), a cross (false) or the plan's own number in words.
const { planComparison } = await load('./shared/utils/planCompare.ts', 'plan-compare')
const cardFacts = await load('./shared/utils/plans.ts', 'plans-compare')
const cardCrosses = id => cardFacts.planFeatures(id).filter(f => !f.included).map(f => words(f.text))
const chart = planComparison()
const chartRows = chart.flatMap(g => g.rows)
const chartRow = (label) => {
  const row = chartRows.find(r => r.label === label)
  assert.ok(row, `the chart has the row: ${label}`)
  return [row.cells.starter, row.cells.growth, row.cells.agency]
}
assert.deepEqual(chart.map(g => g.title), ['Scans', 'AI visibility', 'AI articles', 'Analysis', 'Account and support'])
assert.equal(chartRows.length, 22)
assert.equal(new Set(chartRows.map(r => r.label)).size, chartRows.length, 'no function is listed twice')
for (const r of chartRows) assert.deepEqual(Object.keys(r.cells), Object.keys(PLANS), `${r.label}: one cell for every plan, in the order of the cards`)
assert.deepEqual(chartRow('Full scans per month'), ['1', '3', '12'])
assert.deepEqual(chartRow('Quick refreshes per month'), ['4', '12', '30'])
assert.deepEqual(chartRow('AI visibility checks per month, one in every full scan'), ['1', '3', '12'])
// "1", "Up to 3", and "All" only for a plan that asks every assistant there is, like its card.
assert.deepEqual(chartRow('AI assistants asked in each check'), Object.keys(PLANS).map((id) => {
  const asked = cardFacts.AI_SCAN_LIMITS[id].engines
  return asked === 1 ? '1' : asked >= cardFacts.AI_ASSISTANTS ? `All ${asked}` : `Up to ${asked}`
}))
assert.deepEqual(chartRow('AI assistants asked in each check').slice(0, 2), ['1', 'Up to 3'])
assert.deepEqual(chartRow('Customer questions asked to each AI assistant'), ['5', '10', '20'])
// The assistants to pick from are named in the words of the smallest plan's card, so the names are written once.
const pickFrom = cardFacts.planFeatures('starter')[4].text
assert.match(pickFrom, /^Choose from ChatGPT, /, 'the fifth row of a card names the assistants to pick from')
assert.deepEqual(chartRow(pickFrom), [true, true, true])
assert.deepEqual(chartRow('Articles per month'), ['4', '12', '40'])
assert.deepEqual(chartRow('Keyword analysis: your top Google rankings'), ['Top 10', 'Top 25', 'Top 50'])
assert.deepEqual(chartRow('Keyword analysis: keywords to target'), ['Up to 10', 'Up to 20', 'Up to 25'])
assert.deepEqual(chartRow('Websites connected'), ['1', 'Up to 2', 'Up to 5'])
assert.deepEqual(chartRow('Team seats'), ['1', '3', '6'])
// Only the platforms that are switched on are named (SHOPLINE is not, yet).
assert.deepEqual(chartRow('Publish straight to Shopify, Wix, WordPress and Cafe24'), [true, true, true])
// What a card crosses out is a cross in the chart, and nothing else is.
assert.deepEqual(chartRow('Backlink analysis: total links, referring domains & top linking sites'), [false, true, true])
assert.deepEqual(chartRow('Target audience personas'), [false, true, true])
assert.deepEqual(chartRow('UX suggestions'), [false, true, true])
assert.deepEqual(chartRow('Dedicated onboarding specialist'), [false, false, true])
assert.deepEqual(chartRow('API & custom CMS webhooks'), [false, false, true])
for (const [i, id] of Object.keys(PLANS).entries()) {
  const crosses = chartRows.filter(r => r.cells[id] === false).map(r => r.label)
  assert.equal(crosses.length, [5, 2, 0][i], `${id}: as many crosses as the card has, with personas and UX counted one each`)
  for (const label of crosses) assert.ok(cardCrosses(id).some(text => text.includes(label)), `${id}: "${label}" is crossed out on the card too`)
}

// A report as each plan may read it. The part is taken out on the server, whatever the scan itself collected.
const { reportForPlan, reportExtrasNotIn, backlinksNotInPlan, rankedKeywordsText } = await load('./shared/utils/planReport.ts', 'plan-report')
assert.deepEqual([reportExtrasNotIn('starter'), reportExtrasNotIn('growth'), reportExtrasNotIn('agency')], [['backlinks', 'ux', 'rivals'], [], []])
const fullReport = () => ({
  level: 'full', notices: [],
  rivalGap: { available: true, rivals: ['rival.com'], skipped: [], measuredAt: '2026-12-28T00:00:00.000Z', rows: [{ keyword: 'gap keyword', volume: 900, intent: 'commercial', rival: 'rival.com', rank: 4, url: 'https://rival.com/page' }] },
  backlinks: { available: true, backlinks: 120, referringDomains: 14, rank: 31, brokenBacklinks: 0, nofollowShare: 20, anchors: [{ anchor: 'shop', backlinks: 9 }], topDomains: [{ domain: 'a.com', backlinks: 4, rank: 50 }] },
  analysis: {
    summary: 's', topFixes: [],
    seo: { summary: 's', keywords: [{ keyword: 'k' }], ux: ['Make the buy button bigger'] },
    geo: { faqs: [{ question: 'q', answer: 'a' }], backlinks: { assessment: 'ok', anchorText: ['x'], linkBuilding: ['y'] }, visibility: { summary: 'v', actions: [] } }
  }
})
const made = fullReport()
assert.equal(reportForPlan(made, 'growth'), made, 'a plan that has everything gets the report as it is')
const explore = reportForPlan(made, 'starter')
assert.deepEqual(explore.notInPlan, ['backlinks', 'ux', 'rivals'])
assert.ok(!('rivalGap' in explore) && !JSON.stringify(explore).includes('gap keyword') && !JSON.stringify(explore).includes('rival.com'), 'Competitor gap does not leave the server on a plan without it')
assert.equal(made.rivalGap.rows.length, 1, 'and the stored report keeps it')
assert.deepEqual([explore.backlinks.available, explore.backlinks.backlinks, explore.backlinks.referringDomains, explore.backlinks.anchors, explore.backlinks.topDomains], [false, null, null, [], []], 'no backlink number leaves the server')
assert.equal(explore.backlinks.reason, 'Backlink analysis is part of the Growth and Accelerate plans.')
assert.ok(!('ux' in explore.analysis.seo) && !('backlinks' in explore.analysis.geo), 'the written UX and link advice are gone too')
assert.deepEqual([explore.analysis.seo.keywords, explore.analysis.geo.faqs, explore.analysis.geo.visibility], [made.analysis.seo.keywords, made.analysis.geo.faqs, made.analysis.geo.visibility], 'everything else is untouched')
assert.ok(!JSON.stringify(explore).includes('Make the buy button bigger') && !JSON.stringify(explore).includes('a.com'))
assert.deepEqual([made.backlinks.backlinks, made.analysis.seo.ux.length, made.notInPlan], [120, 1, undefined], 'the stored report is not changed')
// A scan that ran on Explore, read after moving up: still without the parts, and it says a new scan brings them.
const { rivalGap: _notMeasured, ...withoutGap } = fullReport()
const ranOnExplore = { ...withoutGap, backlinks: backlinksNotInPlan(), notInPlan: ['backlinks', 'ux', 'rivals'] }
const movedUp = reportForPlan(ranOnExplore, 'agency')
assert.deepEqual(movedUp.notInPlan, ['backlinks', 'ux', 'rivals'])
assert.ok(!('rivalGap' in movedUp), 'no Competitor gap either: the Google Search tab asks for a new full scan')
// A report made before Competitor gap existed, on a plan that has it now: nothing to take out, and no list.
assert.equal(reportForPlan(withoutGap, 'growth'), withoutGap)
assert.match(movedUp.backlinks.reason, /ran on a plan without backlink analysis\. Run a new scan/)
// A quick refresh has no written analysis at all.
const quick = reportForPlan({ ...fullReport(), level: 'lite', analysis: { summary: 's', topFixes: [], seo: null, geo: null } }, 'starter')
assert.deepEqual([quick.backlinks.available, quick.analysis.seo, quick.analysis.geo], [false, null, null])

// The keyword lists are cut to the reader's plan on every read too, so reports made before the limits follow them.
const names = (n, word) => Array.from({ length: n }, (_, i) => ({ keyword: `${word} ${i + 1}` }))
// A report from before the limits: 30 ranked keywords (no rankedLimit), 40 ideas and a 25-keyword plan.
const oldReport = () => {
  const r = fullReport()
  return { ...r, keywords: { available: true, ranked: names(30, 'ranked'), ideas: names(40, 'idea') }, analysis: { ...r.analysis, seo: { ...r.analysis.seo, keywords: names(25, 'plan') } } }
}
const stored = oldReport()
const sizes = r => [r.keywords.ranked.length, r.analysis.seo.keywords.length, r.keywords.ideas.length]
assert.deepEqual(sizes(reportForPlan(stored, 'starter')), [10, 10, 40], 'Explore: 10 ranked, a plan of 10')
assert.deepEqual(sizes(reportForPlan(stored, 'growth')), [25, 20, 40], 'Growth: 25 ranked, a plan of 20')
assert.deepEqual(sizes(reportForPlan(stored, 'agency')), [30, 25, 40], 'Accelerate: an old report has no more than it measured')
assert.equal(reportForPlan(stored, 'agency'), stored, 'nothing to take out: the report as it is')
const cutForExplore = reportForPlan(stored, 'starter')
assert.deepEqual([cutForExplore.keywords.ranked[0].keyword, cutForExplore.keywords.ranked[9].keyword], ['ranked 1', 'ranked 10'], 'the top ones are kept, in order')
assert.deepEqual([cutForExplore.analysis.seo.keywords[0].keyword, cutForExplore.analysis.seo.keywords[9].keyword], ['plan 1', 'plan 10'])
assert.ok(!JSON.stringify(cutForExplore).includes('ranked 11') && !JSON.stringify(cutForExplore).includes('plan 11'), 'the rest does not leave the server')
assert.ok(!('ux' in cutForExplore.analysis.seo) && cutForExplore.backlinks.available === false, 'together with the parts Explore leaves out')
const cutForGrowth = reportForPlan(stored, 'growth')
assert.ok(cutForGrowth.analysis.seo.ux.length === 1 && cutForGrowth.backlinks.backlinks === 120 && cutForGrowth.notInPlan === undefined, 'Growth keeps its parts: only the keyword lists are cut')
assert.deepEqual(sizes(stored), [30, 25, 40], 'the stored report is not changed')
// A scan on Accelerate today measures 50. Moving down a plan cuts what is read; moving back up shows it again.
const fifty = { ...oldReport(), keywords: { available: true, ranked: names(50, 'ranked'), ideas: names(40, 'idea'), rankedLimit: 50 } }
assert.deepEqual([reportForPlan(fifty, 'agency'), reportForPlan(fifty, 'growth').keywords.ranked.length, reportForPlan(fifty, 'starter').keywords.ranked.length], [fifty, 25, 10])
// Short lists and reports without a keyword part are left alone.
const small = { ...oldReport(), keywords: { available: true, ranked: names(3, 'ranked'), ideas: [], rankedLimit: 25 } }
assert.equal(reportForPlan(small, 'growth').keywords.ranked.length, 3)
assert.equal(reportForPlan(made, 'growth'), made, 'a report from before keywords were stored still reads')
// "10+" on the dashboard means the list is full, so there may be more than the plan measures.
const kw = (n, rankedLimit) => ({ available: true, ranked: names(n, 'k'), ideas: [], ...(rankedLimit ? { rankedLimit } : {}) })
assert.deepEqual([rankedKeywordsText(kw(10, 10), 'starter'), rankedKeywordsText(kw(7, 10), 'starter'), rankedKeywordsText(kw(50, 50), 'agency'), rankedKeywordsText(kw(31, 50), 'agency')], ['10+', '7', '50+', '31'])
assert.deepEqual([rankedKeywordsText(kw(30), 'agency'), rankedKeywordsText(kw(12), 'agency')], ['30+', '12'], 'a report from before the limits was full at 30')
assert.equal(rankedKeywordsText(reportForPlan(stored, 'growth').keywords, 'growth'), '25+', 'an old report cut to the plan is full at the plan’s size')
assert.equal(rankedKeywordsText(kw(10, 10), 'agency'), '10+', 'a scan that ran on Explore, read after moving up, was full at 10')
console.log('✓ plan extras')

// The size of a full scan's AI check follows the plan: more assistants and more questions on a dearer plan.
assert.deepEqual(AI_SCAN_LIMITS, { starter: { engines: 1, questions: 5 }, growth: { engines: 3, questions: 10 }, agency: { engines: 6, questions: 20 } })

// What one scan really asks. This is the rule the scan itself applies, whatever the form or the request said.
const { aiCheckFor } = await load('./server/services/scan/models.ts', 'models')
const ids = c => c.engines.map(e => e.id)
// The seven there are to pick from, and the six a scan asks when nothing is ticked: Grok, the newest, is last.
const ALL = ['chatgpt', 'gemini', 'deepseek', 'perplexity', 'claude', 'meta', 'grok']
const FIRST_SIX = ALL.slice(0, 6)
const { SCAN_ENGINE_IDS } = await load('./shared/utils/scanSurvey.ts', 'scan-survey')
assert.deepEqual(SCAN_ENGINE_IDS, ALL, 'the form offers exactly the assistants a scan can ask, in the same order')
// Explore: one assistant, 5 questions. The others show as locked.
let c = aiCheckFor('full', 'starter', ['claude'])
assert.deepEqual([ids(c), c.questions, c.lockedQuestions], [['claude'], 5, 15])
assert.deepEqual(c.lockedEngines, ['ChatGPT', 'Gemini', 'DeepSeek', 'Perplexity', 'Meta AI', 'Grok'])
c = aiCheckFor('full', 'starter', ['grok'])
assert.deepEqual([ids(c), c.engines[0].model, c.engines[0].search, c.engines[0].reasoning], [['grok'], 'x-ai/grok-4.3', 'plugin', 'low'], 'Grok can be the one pick')
c = aiCheckFor('full', 'starter', ['meta'])
assert.deepEqual([ids(c), c.engines[0].model, c.engines[0].reasoning], [['meta'], 'meta/muse-spark-1.3', 'minimal'], 'Meta AI can be the one pick')
assert.deepEqual(ids(aiCheckFor('full', 'starter', ALL)), ['chatgpt'], 'more ticks than the plan allows are cut, never asked')
assert.deepEqual(ids(aiCheckFor('full', 'starter')), ['chatgpt'], 'nothing ticked: the first assistant')
assert.deepEqual(ids(aiCheckFor('full', 'starter', ['not-an-assistant'])), ['chatgpt'], 'an unknown id is ignored')
// Growth: up to three, 10 questions.
c = aiCheckFor('full', 'growth', ['claude', 'gemini', 'perplexity'])
assert.deepEqual([ids(c), c.questions, c.lockedQuestions], [['gemini', 'perplexity', 'claude'], 10, 10])
assert.deepEqual(c.lockedEngines, ['ChatGPT', 'DeepSeek', 'Meta AI', 'Grok'], 'with every pick used, the rest need a bigger plan')
c = aiCheckFor('full', 'growth', ['gemini'])
assert.deepEqual([ids(c), c.questions, c.lockedEngines], [['gemini'], 10, []], 'picking fewer than allowed locks nothing: the rest are simply not tested')
assert.deepEqual(ids(aiCheckFor('full', 'growth', ALL)), ['chatgpt', 'gemini', 'deepseek'])
assert.deepEqual(ids(aiCheckFor('full', 'growth')), ['chatgpt', 'gemini', 'deepseek'])
// Accelerate: six of the seven, 20 questions. Nothing is locked on the biggest plan: the one left over is not
// waiting for a bigger plan, because there is none.
c = aiCheckFor('full', 'agency', ALL)
assert.deepEqual([ids(c), c.questions, c.lockedQuestions, c.lockedEngines], [FIRST_SIX, 20, 0, []], 'seven ticks are cut to six, and the seventh is not "with a bigger plan"')
assert.deepEqual(ids(aiCheckFor('full', 'agency')), FIRST_SIX, 'nothing ticked: the same six as before Grok was added')
c = aiCheckFor('full', 'agency', ['grok', 'chatgpt', 'gemini', 'deepseek', 'perplexity', 'claude'])
assert.deepEqual([ids(c), c.lockedEngines], [['chatgpt', 'gemini', 'deepseek', 'perplexity', 'claude', 'grok'], []], 'Grok in place of Meta AI: six asked, nothing locked')
c = aiCheckFor('full', 'agency', ['meta', 'claude', 'perplexity', 'gemini', 'chatgpt'])
assert.deepEqual([ids(c), c.lockedEngines], [['chatgpt', 'gemini', 'perplexity', 'claude', 'meta'], []], 'one left unticked is simply not tested')
c = aiCheckFor('full', 'agency', ['perplexity', 'chatgpt'])
assert.deepEqual([ids(c), c.questions, c.lockedEngines], [['chatgpt', 'perplexity'], 20, []])
// A quick refresh asks no assistant on any plan.
for (const p of Object.keys(PLANS)) {
  c = aiCheckFor('lite', p, ALL)
  assert.deepEqual([ids(c), c.questions, c.limits, c.lockedEngines.length, c.lockedQuestions], [[], 0, null, 7, 0])
  const full = aiCheckFor('full', p, ALL)
  assert.deepEqual([full.engines.length, full.questions, full.limits], [AI_SCAN_LIMITS[p].engines, AI_SCAN_LIMITS[p].questions, AI_SCAN_LIMITS[p]], `${p}: a full scan is exactly the plan's size`)
}
console.log('✓ AI check sizes')

assert.equal(isCostSpike(20, [5, 5, 5]), true)
assert.equal(isCostSpike(14, [5, 5, 5]), false, 'under three times the usual day')
assert.equal(isCostSpike(4, [0.5, 0.5, 0.5]), false, 'a small amount is never a spike')
assert.equal(isCostSpike(50, [5, 5]), false, 'not enough days to know what is usual')
assert.equal(isCostSpike(6, [0, 0, 0]), true, 'spending after days of nothing')
assert.deepEqual([billGap(10, 9.8).flagged, billGap(10, 9.4).flagged, billGap(0.3, 0.26).flagged, billGap(0.3, 0.2).flagged, billGap(5, 6).flagged], [false, true, false, true, true])
near(billGap(10, 9.4).gap, 0.6)

// OpenRouter's figure for a day against ours: only a full day on both sides is compared.
const dayState = (day, billedUsd, recordedUsd, over = {}) => activityDayState({ day, today: '2026-12-10', readDay: '2026-12-10', firstRecordedDay: '2026-12-07', billedUsd, recordedUsd, ...over })
assert.equal(dayState('2026-12-10', null, 3), 'open', 'today is not over, so OpenRouter has no figure for it yet')
assert.equal(dayState('2026-12-09', 4, 4, { readDay: '2026-12-09' }), 'waiting', 'a day that ended after the figures were last read')
assert.equal(dayState('2026-12-09', null, 4, { readDay: null }), 'waiting', 'nothing was ever read')
assert.equal(dayState('2026-12-06', 0.19, 0), 'before', 'spending from before we recorded is not a gap')
assert.equal(dayState('2026-12-07', 0.16, 0.005), 'partial', 'neither is the day our records began')
assert.equal(dayState('2026-12-08', 4.126, 4.124), 'match')
assert.equal(dayState('2026-12-09', 4, 3), 'gap', 'we recorded less than OpenRouter charged')
assert.equal(dayState('2026-12-09', null, 0.5), 'gap', 'we recorded spending OpenRouter has no figure for')
assert.equal(dayState('2026-12-09', 2, 2, { firstRecordedDay: null }), 'before')
assert.match(costAlertText({ kind: 'over_budget', period: '2026-12', detail: { email: 'a@b.co', plan: 'growth', cycle: 'yearly', budgetUsd: 19.75, costUsd: 25, share: 1.2658 } }), /a@b\.co \(Growth, yearly\) is over budget in 2026-12: \$25\.00 spent against \$19\.75 \(127%\)/)
assert.match(costAlertText({ kind: 'bill_gap', period: 'openrouter:2026-12-09', detail: { provider: 'openrouter', billedUsd: 3, recordedUsd: 2, from: '2026-12-08T00:15:00Z', to: '2026-12-09T00:15:00Z' } }), /openrouter charged \$3\.00 where we recorded \$2\.00/)
assert.deepEqual(Object.keys(USAGE_SECTIONS).sort(), [...USAGE_SECTION_IDS].sort())
assert.equal(usageFeatureLabel('scan_full'), 'Full scan')
assert.equal(usageFeatureLabel('something_new'), 'something_new', 'an unknown feature still shows')
assert.equal(usageStepLabel('ask'), 'Asking the AI assistants')
assert.ok(Object.keys(USAGE_FEATURES).includes('untagged'))
console.log('✓ alarms and labels')

// ---------- The recorder ----------
const saved = []
let failNext = false
globalThis.useAdminSupabase = () => ({
  from: (table) => ({
    insert: async (rows) => {
      assert.equal(table, 'ai_usage')
      if (failNext) { failNext = false; return { error: { message: 'database is away' } } }
      saved.push(...rows)
      return { error: null }
    }
  })
})
const { withUsage, recordUsage, flushUsage, usageSpent, currentUsage } = await load('./server/utils/usage.ts', 'recorder')
const call = (over = {}) => ({ section: 'geo', step: 'ask', provider: 'openrouter', model: 'm', costUsd: 0.01, ok: true, ...over })

// A scan: every call lands on its owner, failed ones count as spent, and nothing is saved twice.
const scanId = '11111111-1111-4111-8111-111111111111'
const total = await withUsage({ accountId: 'acc', siteId: 'site', feature: 'scan_full', refKind: 'scan', refId: scanId, paidWith: 'credit' }, async (scope) => {
  await recordUsage(call({ engine: 'chatgpt', tokensIn: 10, tokensOut: 20 }))
  await recordUsage(call({ ok: false, error: 'x'.repeat(500), costUsd: 0.02 }))
  await recordUsage(call({ section: 'seo', step: 'keywords', provider: 'dataforseo', costUsd: 0.05 }))
  await Promise.all(Array.from({ length: 100 }, () => recordUsage(call({ costUsd: 0.001 }))))
  assert.equal(currentUsage(), scope)
  near(usageSpent(), scope.spent)
  return scope.spent
})
near(total, 0.01 + 0.02 + 0.05 + 0.1, 'failed calls and the 100 parallel ones are all counted')
assert.equal(saved.length, 103, 'everything is saved by the time the job ends')
near(saved.reduce((n, r) => n + r.cost_usd, 0), total, 'the saved rows add up to what the job says it spent')
assert.ok(saved.every(r => r.account_id === 'acc' && r.site_id === 'site' && r.feature === 'scan_full' && r.ref_id === scanId && r.ref_kind === 'scan' && r.paid_with === 'credit' && r.trigger === 'customer'))
assert.deepEqual([saved[0].engine, saved[0].tokens_in, saved[0].tokens_out, saved[0].ok], ['chatgpt', 10, 20, true])
assert.deepEqual([saved[1].ok, saved[1].error.length, saved[1].engine], [false, 300, ''])
const keys = Object.keys(saved[0]).sort().join()
assert.ok(saved.every(r => Object.keys(r).sort().join() === keys), 'every row has the same columns, so none is stored half empty')
assert.equal(usageSpent(), 0, 'outside a job nothing is being spent')
console.log('✓ a job records every call against its owner')

// A picture made while an article is written: its own feature, the article's customer, and the cost counts for both.
saved.length = 0
let inner = 0
const outer = await withUsage({ accountId: 'acc', siteId: 'site', feature: 'article', refKind: 'article', refId: scanId, trigger: 'autopilot' }, async (scope) => {
  await recordUsage(call({ section: 'content', step: 'write', costUsd: 0.2 }))
  await recordUsage(call({ section: 'content', step: 'picture', feature: 'picture', costUsd: 0.04 }))
  await withUsage({ feature: 'profile' }, async (nested) => {
    await recordUsage(call({ section: 'content', step: 'profile', costUsd: 0.03 }))
    inner = nested.spent
    assert.deepEqual([nested.accountId, nested.siteId, nested.trigger, nested.paidWith, nested.refId], ['acc', 'site', 'autopilot', 'plan', scanId], 'a job inside a job keeps the customer')
  })
  return scope.spent
})
near(inner, 0.03)
near(outer, 0.27, 'what a nested job spends also counts for the job around it')
assert.deepEqual(saved.map(r => r.feature), ['article', 'picture', 'profile'])
assert.ok(saved.every(r => r.trigger === 'autopilot' && r.account_id === 'acc'))
console.log('✓ nested jobs')

// Two jobs at the same time never mix their numbers.
saved.length = 0
const wait = ms => new Promise(r => setTimeout(r, ms))
const [a, b] = await Promise.all([
  withUsage({ accountId: 'A', feature: 'scan_full' }, async (s) => { await wait(5); await recordUsage(call({ costUsd: 1 })); await wait(5); await recordUsage(call({ costUsd: 1 })); return s.spent }),
  withUsage({ accountId: 'B', feature: 'scan_lite' }, async (s) => { await recordUsage(call({ costUsd: 0.5 })); await wait(8); return s.spent })
])
assert.deepEqual([a, b], [2, 0.5])
assert.deepEqual(saved.filter(r => r.account_id === 'A').map(r => r.feature), ['scan_full', 'scan_full'])
assert.deepEqual(saved.filter(r => r.account_id === 'B').map(r => r.feature), ['scan_lite'])
console.log('✓ jobs running side by side')

// Our own guides are always "Internal". A call outside any job is saved at once, as untagged, so it cannot hide.
saved.length = 0
await withUsage({ feature: 'editor', trigger: 'staff', paidWith: 'internal' }, () => recordUsage(call({ section: 'content', step: 'guide' })))
assert.deepEqual([saved[0].section, saved[0].account_id, saved[0].trigger, saved[0].paid_with], ['internal', null, 'staff', 'internal'])
await recordUsage(call({ costUsd: 0.07 }))
assert.deepEqual([saved[1].feature, saved[1].trigger, saved[1].paid_with, saved[1].cost_usd], ['untagged', 'system', 'internal', 0.07])
// What X charges for a post is on the books like an AI call, under its own provider.
await withUsage({ accountId: 'acc', siteId: 'site', feature: 'x_post' }, () => recordUsage(call({ section: 'content', step: 'x_post', provider: 'x', model: 'post-with-link', costUsd: 0.2 })))
assert.deepEqual([saved[2].feature, saved[2].provider, saved[2].model, saved[2].cost_usd, saved[2].account_id, saved[2].paid_with], ['x_post', 'x', 'post-with-link', 0.2, 'acc', 'plan'])
saved.length = 2
// Odd numbers from a provider never break the books.
await recordUsage(call({ costUsd: Number.NaN }))
await recordUsage(call({ costUsd: -1 }))
assert.deepEqual([saved[2].cost_usd, saved[3].cost_usd], [0, 0])
console.log('✓ internal use and untagged calls')

// A job that throws still saves what it spent, and a database that is away never breaks the job.
saved.length = 0
await assert.rejects(withUsage({ accountId: 'acc', feature: 'article' }, async () => { await recordUsage(call({ costUsd: 0.3 })); throw new Error('the AI gave up') }), /the AI gave up/)
assert.equal(saved.length, 1, 'the cost of a failed job is saved')
failNext = true
const errors = []
const realError = console.error
console.error = (...args) => errors.push(args.join(' '))
const kept = await withUsage({ accountId: 'acc', feature: 'article' }, async () => { await recordUsage(call({ costUsd: 0.4 })); return 'article' })
console.error = realError
assert.equal(kept, 'article', 'the job still finishes')
assert.match(errors.join('\n'), /1 calls worth \$0\.4000 could not be recorded/, 'and the loss is written to the log')
await flushUsage()
console.log('✓ failures')

// ---------- The AI call itself ----------
// An answer that is cut off is paid for and thrown away. The next try must get more room, not repeat the same request.
const asked = []
const answers = [
  { choices: [{ finish_reason: 'length', message: { content: '{"topics": ["half an ans' } }], usage: { cost: 0.002, prompt_tokens: 100, completion_tokens: 2500, completion_tokens_details: { reasoning_tokens: 2100 } } },
  { choices: [{ finish_reason: 'stop', message: { content: '{"topics": ["a", "b"]}' } }], usage: { cost: 0.003, prompt_tokens: 100, completion_tokens: 2600 } }
]
globalThis.useRuntimeConfig = () => ({ openrouterApiKey: 'test-key' })
globalThis.recordUsage = recordUsage
globalThis.loggedFetch = async (_name, _url, init) => {
  asked.push(JSON.parse(init.body))
  return { ok: true, status: 200, json: async () => answers[asked.length - 1] }
}
const { chat } = await load('./server/services/scan/openrouter.ts', 'openrouter')
const { z } = await import('zod')
saved.length = 0
const topics = await withUsage({ accountId: 'acc', feature: 'topics' }, async (scope) => {
  const res = await chat({ model: 'm', prompt: 'p', schema: z.object({ topics: z.array(z.string()) }), maxTokens: 2500, usage: { section: 'content', step: 'topics' } })
  near(scope.spent, 0.005, 'the cut-off answer is paid for too')
  return res.data.topics
})
assert.deepEqual(topics, ['a', 'b'])
assert.deepEqual(asked.map(b => b.max_tokens), [2500, 5000], 'the second try has twice the room')
assert.deepEqual(saved.map(r => [r.ok, r.cost_usd, r.tokens_out]), [[false, 0.002, 2500], [true, 0.003, 2600]])
assert.equal(saved[0].error, 'The answer was cut off at 2500 tokens (2100 of them thinking)')
console.log('✓ a cut-off answer is retried with more room')

// A call can show the model pictures: the words first, then each picture by its address. Without pictures the
// message stays plain text, as every other call sends it.
assert.equal(asked[0].messages.at(-1).content, 'p')
asked.length = 0
answers.splice(0, answers.length, { choices: [{ finish_reason: 'stop', message: { content: '{"topics": ["a rose"]}' } }], usage: { cost: 0.0002, prompt_tokens: 1500, completion_tokens: 20 } })
saved.length = 0
await withUsage({ accountId: 'acc', feature: 'scan_full' }, () => chat({ model: 'm', prompt: 'What is this?', images: ['https://shop.example/rose.jpg'], schema: z.object({ topics: z.array(z.string()) }), tries: 1, usage: { section: 'seo', step: 'image_alt' } }))
assert.deepEqual(asked[0].messages.at(-1), { role: 'user', content: [{ type: 'text', text: 'What is this?' }, { type: 'image_url', image_url: { url: 'https://shop.example/rose.jpg' } }] })
assert.deepEqual(saved.map(r => [r.step, r.ok, r.cost_usd]), [['image_alt', true, 0.0002]], 'and it is on the books like any other call')
console.log('✓ a call with a picture')

// With no more room to give, a cut-off answer is not asked for again: it would cost the same and be cut off the same.
const half = { choices: [{ finish_reason: 'length', message: { content: '{"topics": ["half an ans' } }], usage: { cost: 0.2, prompt_tokens: 100, completion_tokens: 16000 } }
asked.length = 0
answers.splice(0, answers.length, { ...half, usage: { ...half.usage, cost: 0.15, completion_tokens: 12000 } }, half, half)
saved.length = 0
await assert.rejects(
  withUsage({ accountId: 'acc', feature: 'scan_full' }, () => chat({ model: 'm', prompt: 'p', schema: z.object({ topics: z.array(z.string()) }), maxTokens: 12000, usage: { section: 'seo', step: 'analysis_seo' } })),
  /cut off at 16000 tokens/
)
assert.deepEqual(asked.map(b => b.max_tokens), [12000, 16000], 'it stops at the most a call may ask for')
assert.deepEqual(saved.map(r => [r.ok, r.cost_usd]), [[false, 0.15], [false, 0.2]], 'and both tries are on the books')
console.log('✓ a cut-off answer with no more room is not paid for again')

// ---------- A scan we gave back ----------
// When a fault of ours spoiled a report, the scan is given back (scripts/give-scan-back.mjs): it no longer uses up the
// allowance, and the dashboard is told which website to offer again, until a new full scan is started.
const shared = await load('./shared/utils/plans.ts', 'plans-quota')
for (const name of ['hasFullAccess', 'SCAN_QUOTAS', 'TRIAL_QUOTA', 'FAILED_SCAN_COUNTS_AT', 'QUOTA_WINDOW_DAYS', 'noCredits', 'canUseCredits']) globalThis[name] = shared[name]
Object.assign(globalThis, { phrase: text => text, UNLIMITED: 9999, isUnlimitedAccount: async () => false, dbError: (error, what) => { throw new Error(`${what}: ${error.message}`) } })
const scanRows = []
/** The other tables the email about a scan we gave back reads (further down). */
const accountRows = { subscriptions: [], profiles: [] }
/** A stand-in for the database that filters the rows above the way the real one would. */
const scanDb = { auth: { admin: { getUserById: async id => ({ data: { user: id === 'acc' ? { email: 'owner@shop.example' } : null } }) } }, from: (table) => {
  let rows = table === 'scans' ? [...scanRows] : [...(accountRows[table] ?? [])]
  let change = null
  const keep = (test) => { rows = rows.filter(test); return query }
  const query = {
    select: () => query,
    update: (values) => { change = values; return query },
    maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
    eq: (col, value) => keep(r => r[col] === value),
    neq: (col, value) => keep(r => r[col] !== value),
    in: (col, list) => keep(r => list.includes(r[col])),
    is: (col, value) => keep(r => (r[col] ?? null) === value),
    gte: (col, value) => keep(r => r[col] >= value),
    or: (rule) => {
      assert.equal(rule, `or(status.neq.failed,cost_usd.gte.${FAILED_SCAN_COUNTS_AT})`)
      return keep(r => r.status !== 'failed' || r.cost_usd >= FAILED_SCAN_COUNTS_AT)
    },
    order: (col, { ascending }) => { rows.sort((a, b) => (a[col] < b[col] ? -1 : 1) * (ascending ? 1 : -1)); return query },
    limit: (count) => { rows = rows.slice(0, count); return query },
    then: (done, fail) => {
      if (change) for (const row of rows) Object.assign(row, change)
      return Promise.resolve({ data: rows, error: null }).then(done, fail)
    }
  }
  return query
} }
const { scanUsage } = await load('./server/services/scan/quota.ts', 'quota')
const ago = hours => new Date(Date.now() - hours * 3600_000).toISOString()
const trialAccount = { access: 'full', status: 'trialing', plan: 'agency' }
const fullUse = async (account = trialAccount) => {
  const u = await scanUsage(scanDb, 'acc', account)
  return [u.main?.used ?? null, u.givenBack]
}
const spoiled = { user_id: 'acc', domain: 'shop.example', level: 'full', status: 'done', paid_with: 'trial', cost_usd: 3.15, created_at: ago(20) }
scanRows.push(spoiled, { ...spoiled, user_id: 'someone-else', given_back_at: ago(1) })
assert.deepEqual(await fullUse(), [1, null], "the trial's one full scan is used, and another account's scan changes nothing")
spoiled.given_back_at = ago(1)
assert.deepEqual(await fullUse(), [0, 'shop.example'], 'given back: the full scan is free again, and the dashboard is told which website')
const again = { ...spoiled, given_back_at: null, status: 'running', cost_usd: 0, created_at: ago(0.1) }
scanRows.push(again)
assert.deepEqual(await fullUse(), [1, null], 'run again: it is used, and the notice is gone')
Object.assign(again, { status: 'failed', cost_usd: 0.02 })
assert.deepEqual(await fullUse(), [0, 'shop.example'], 'a second run that failed for almost nothing leaves the offer standing')
Object.assign(again, { status: 'done', cost_usd: 3.5 })
assert.deepEqual(await fullUse(), [1, null])
// A paying account: the same, on the plan's own 30-day count.
scanRows.length = 0
scanRows.push({ ...spoiled, paid_with: 'plan' }, { ...spoiled, paid_with: 'plan', domain: 'other.example', given_back_at: null, created_at: ago(200) })
assert.deepEqual(await fullUse({ access: 'full', status: 'active', plan: 'starter' }), [1, 'shop.example'], 'only the scan that was given back is taken off the count')
assert.deepEqual(await fullUse({ access: 'none', status: 'canceled', plan: 'starter' }), [null, null], 'an account without a plan is offered nothing')
// The same website may be scanned again at once, although a full scan is otherwise not repeated within a day.
assert.match(readFileSync('server/services/scans.service.ts', 'utf8'), /recent\?\.find\(s => s\.level === level && !s\.given_back_at\)/)
assert.match(readFileSync('supabase/migrations/20270201000100_scan_given_back.sql', 'utf8'), /alter table public\.scans add column given_back_at timestamptz;/)
console.log('✓ a scan we gave back is free to run again, and the dashboard says so until it is')

// ---------- The email about a scan we gave back ----------
// The same words as the dashboard notice, to the account owner, once (server/services/scan/givenBack.ts).
const { translatePhrase } = await load('./shared/utils/phrases.ts', 'phrases')
const languages = await load('./shared/utils/uiLanguages.ts', 'ui-languages')
const { accessFor } = await load('./server/utils/access.ts', 'access')
const zhTw = JSON.parse(readFileSync('i18n/phrases/zh-tw.json', 'utf8'))
const resendCalls = []
let resendDown = false
Object.assign(globalThis, {
  accessFor, isPlanId: shared.isPlanId, normalizeUiLanguage: languages.normalizeUiLanguage, UI_LANGUAGE_DEFAULT: languages.UI_LANGUAGE_DEFAULT,
  stIn: (language, english, values) => translatePhrase(language === 'zh-tw' ? zhTw : undefined, english, values),
  useAdminSupabase: () => scanDb,
  useRuntimeConfig: () => ({ siteUrl: 'https://www.postingexpress.ai/', supportEmail: 'help@postingexpress.ai', resend: { apiKey: 'test-key', from: 'PostingExpress.ai <noreply@postingexpress.ai>' } }),
  debugLog: () => {}, debugError: () => {}, createError: e => Object.assign(new Error(e.message), e),
  $fetch: async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails')
    if (resendDown) throw new Error('Resend is away')
    resendCalls.push(init.body)
  }
})
const { givenBackEmail, sendGivenBackEmail } = await load('./server/services/scan/givenBack.ts', 'given-back')
const TRIAL_WORDS = 'A problem on our side left part of your last report for shop.example missing, and we are sorry. You can run the full scan again during your free trial.'
const PAID_WORDS = 'A problem on our side left part of your last report for shop.example missing, and we are sorry. You can run the full scan again at no extra cost.'
const subscription = { user_id: 'acc', plan: 'agency', status: 'trialing', current_period_end: new Date(Date.now() + 5 * 86400_000).toISOString(), grace_until: null }
const profile = { id: 'acc', full_name: null, ui_language: 'en' }
accountRows.subscriptions.push(subscription)
accountRows.profiles.push(profile)
scanRows.length = 0
const back = { ...spoiled, id: 'scan-1', given_back_at: null }
scanRows.push(back)
const quietly = async (fn) => {
  const { error } = console
  console.error = () => {}
  try { return await fn() } finally { console.error = error }
}

assert.match((await sendGivenBackEmail('scan-gone')).skipped, /no such scan/)
assert.match((await sendGivenBackEmail('scan-1')).skipped, /was not given back/, 'nothing to tell about a scan that still counts')
back.given_back_at = ago(1)
// A trial run shows the email and leaves everything as it was.
let mail = await sendGivenBackEmail('scan-1', { dryRun: true })
assert.deepEqual([mail.sent, mail.dryRun, mail.to, mail.language, mail.subject], [false, true, 'owner@shop.example', 'en', 'We have given back your full scan of shop.example'])
assert.deepEqual(mail.text.split('\n\n'), [
  'Hi,', TRIAL_WORDS,
  'We have fixed the problem. Open your dashboard and run the full scan again whenever you are ready.',
  'Open my dashboard: https://www.postingexpress.ai/app',
  'Questions? Reply to this email and we will help you.',
  '— PostingExpress.ai'
], 'a trial is told it can run the scan again during the trial')
assert.deepEqual([resendCalls.length, back.given_back_emailed_at ?? null], [0, null], 'a trial run sends nothing and marks nothing')
// A mail service that is away: not marked as sent, so it can be tried again.
resendDown = true
await assert.rejects(quietly(() => sendGivenBackEmail('scan-1')), /could not send the email/)
assert.equal(back.given_back_emailed_at, null)
resendDown = false
// Sent once, to the owner, and an answer goes to the support inbox.
mail = await sendGivenBackEmail('scan-1')
assert.deepEqual([mail.sent, resendCalls.length], [true, 1])
assert.deepEqual([resendCalls[0].from, resendCalls[0].to, resendCalls[0].reply_to, resendCalls[0].subject, resendCalls[0].text],
  ['PostingExpress.ai <noreply@postingexpress.ai>', ['owner@shop.example'], 'help@postingexpress.ai', mail.subject, mail.text])
assert.ok(resendCalls[0].html.includes(TRIAL_WORDS) && resendCalls[0].html.includes('href="https://www.postingexpress.ai/app"'), 'the page says the same and has the button')
assert.ok(back.given_back_emailed_at, 'marked as sent')
assert.match((await sendGivenBackEmail('scan-1')).skipped, /already emailed/)
assert.equal(resendCalls.length, 1, 'never a second time')
// Not when the customer has run the scan again already, and not when the plan has ended.
back.given_back_emailed_at = null
const rerun = { ...back, id: 'scan-2', given_back_at: null, status: 'running', created_at: ago(0.1) }
scanRows.push(rerun)
assert.match((await sendGivenBackEmail('scan-1')).skipped, /already run a newer full scan/)
scanRows.pop()
subscription.current_period_end = ago(72)
assert.match((await sendGivenBackEmail('scan-1')).skipped, /no running plan/)
// A paying customer who reads Traditional Chinese, greeted by name.
Object.assign(subscription, { status: 'active', current_period_end: new Date(Date.now() + 5 * 86400_000).toISOString() })
Object.assign(profile, { full_name: ' Mei ', ui_language: 'zh-hk' })
Object.assign(back, { paid_with: 'plan' })
mail = await sendGivenBackEmail('scan-1', { dryRun: true })
assert.deepEqual([mail.language, mail.subject], ['zh-tw', zhTw['We have given back your full scan of {site}'].replace('{site}', 'shop.example')])
assert.ok(mail.text.includes(zhTw['Hi {name},'].replace('{name}', 'Mei')) && mail.text.includes(zhTw[PAID_WORDS.replace(/shop\.example/g, '{site}')].replace('{site}', 'shop.example')), 'in their language, with the paid wording')
assert.equal(resendCalls.length, 1)
// Whatever a customer typed as their name is text, never a piece of the page.
const page = givenBackEmail({ name: '<b>Mei</b> & co', domain: 'shop.example', trial: false, dashboardUrl: 'https://www.postingexpress.ai/app' }).html
assert.ok(page.includes('Hi &lt;b&gt;Mei&lt;/b&gt; &amp; co,') && page.includes(PAID_WORDS) && !page.includes('<b>Mei'))
assert.match(readFileSync('server/tasks/scans/givenBack.ts', 'utf8'), /sendGivenBackEmail\(scan, \{ dryRun: !send \}\)/, 'the task only sends when asked to in so many words')
console.log('✓ the email about a scan we gave back: once, to the owner, in their language')

console.log('usage ok')
