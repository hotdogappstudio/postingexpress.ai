// Checks the gate in front of every button that spends AI money (server/services/allowance.service.ts): who may
// press, how often, what they are told, and that it refuses when it cannot read the count.
// No database and no AI is used: the subscription and the counts live in a stand-in that follows the same rules as
// the database functions (those are tried against the real database by `npm run test:allowance-sql`).
// Run: npm run test:allowance
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'allowance-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

// ---------- The stand-in for the database ----------
const soon = () => new Date(Date.now() + 20 * 86400_000).toISOString()
const past = () => new Date(Date.now() - 20 * 86400_000).toISOString()
/** account id -> subscription row. */
const subs = new Map()
/** `${account}|${action}|${period}` -> used. */
const uses = new Map()
const unlimited = new Set()
const broken = { subscriptions: false, rpc: false, uses: false }
const rpcCalls = []
const key = (account, action, period) => `${account}|${action}|${period}`

const rpc = async (fn, a) => {
  rpcCalls.push(fn)
  if (broken.rpc) return { data: null, error: { message: 'database is away' } }
  if (fn === 'take_action') {
    if (!(a.p_limit > 0)) return { data: false, error: null }
    const k = key(a.p_user, a.p_action, a.p_period)
    const now = uses.get(k) ?? 0
    if (now >= a.p_limit) return { data: false, error: null }
    uses.set(k, now + 1)
    return { data: true, error: null }
  }
  if (fn === 'release_action') {
    const k = key(a.p_user, a.p_action, a.p_period)
    if (uses.has(k)) uses.set(k, Math.max(0, uses.get(k) - 1))
    return { data: null, error: null }
  }
  if (fn === 'use_trial_idea') {
    const s = subs.get(a.p_user)
    if (!s || (s.trial_ideas_used ?? 0) >= a.p_max) return { data: false, error: null }
    s.trial_ideas_used = (s.trial_ideas_used ?? 0) + 1
    return { data: true, error: null }
  }
  if (fn === 'release_trial_idea') {
    const s = subs.get(a.p_user)
    if (s) s.trial_ideas_used = Math.max(0, (s.trial_ideas_used ?? 0) - 1)
    return { data: null, error: null }
  }
  throw new Error(`unexpected database function ${fn}`)
}
const query = (table) => {
  const where = {}
  const rows = () => {
    if (table === 'subscriptions') {
      if (broken.subscriptions) return { data: null, error: { message: 'database is away' } }
      const s = subs.get(where.user_id)
      return { data: s ? [s] : [], error: null }
    }
    if (table === 'action_uses') {
      if (broken.uses) return { data: null, error: { message: 'database is away' } }
      const found = [...uses].map(([k, used]) => { const [account_id, action, period] = k.split('|'); return { account_id, action, period, used } })
        .filter(r => Object.entries(where).every(([col, v]) => r[col] === v))
      return { data: found, error: null }
    }
    throw new Error(`unexpected table ${table}`)
  }
  const q = {
    select: () => q,
    eq: (col, v) => { where[col] = v; return q },
    maybeSingle: async () => { const r = rows(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } },
    then: (ok, fail) => Promise.resolve(rows()).then(ok, fail)
  }
  return q
}

const plans = await load('./shared/utils/plans.ts', 'plans')
const { accessFor } = await load('./server/utils/access.ts', 'access')
Object.assign(globalThis, plans, {
  accessFor,
  UNLIMITED: 9999,
  useAdminSupabase: () => ({ from: query, rpc }),
  isUnlimitedAccount: async id => unlimited.has(id),
  createError: ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }),
  dbError: (error, what) => { throw Object.assign(new Error(`db: ${what}: ${error?.message}`), { statusCode: 500 }) }
})
const { takeAction, tryTakeAction, giveBackAction, requirePlanFor, actionUsed, actionUsage } = await load('./server/services/allowance.service.ts', 'allowance')

const refusal = async (promise, statusCode, message) => {
  const err = await promise.then(() => null, e => e)
  assert.ok(err, 'expected the press to be refused')
  assert.equal(err.statusCode, statusCode, err.message)
  if (message instanceof RegExp) assert.match(err.message, message)
  else assert.equal(err.message, message)
}
const quiet = async (fn) => {
  const real = console.error
  const said = []
  console.error = (...args) => said.push(args.join(' '))
  try { return [await fn(), said] } finally { console.error = real }
}
const month = plans.actionPeriod(false)
const reset = plans.actionResetText(month)

// ---------- Explore, paying: every button has its number, and the last press is the last ----------
subs.set('explore', { plan: 'starter', status: 'active', current_period_end: soon(), grace_until: null, trial_ideas_used: 0 })
for (let i = 0; i < 10; i++) assert.deepEqual(await takeAction('explore', 'topic_ideas'), { ok: true, period: month })
await refusal(takeAction('explore', 'topic_ideas'), 429, `You have used all 10 "Suggest topics" for this month. It resets on ${reset}.`)
await refusal(takeAction('explore', 'topic_ideas'), 429, /used all 10/)
assert.equal(await actionUsed('explore', 'topic_ideas', month), 10, 'a refused press is not counted')
// The same button pressed from another page, another website or by a team member is the same account: one count.
// Another button has its own.
for (let i = 0; i < 4; i++) await takeAction('explore', 'plan_month')
await refusal(takeAction('explore', 'plan_month'), 429, `You have used all 4 "Plan my month" for this month. It resets on ${reset}.`)
for (let i = 0; i < 3; i++) await takeAction('explore', 'website_read')
await refusal(takeAction('explore', 'website_read'), 429, /used all 3 "Read my website again"/)
// Presses that arrive together cannot both take the last one.
const together = await Promise.all(Array.from({ length: 15 }, () => tryTakeAction('explore', 'keyword_topics')))
assert.equal(together.filter(r => r.ok).length, 10, '15 presses at once on a button with 10: exactly 10 go through')
assert.ok(together.filter(r => !r.ok).every(r => r.reason === 'used-up' && r.statusCode === 429 && r.limit === 10))
// Articles written: the plan's own number, counted in the month they are written.
for (let i = 0; i < 4; i++) await takeAction('explore', 'article_write')
await refusal(takeAction('explore', 'article_write'), 429, `Your Explore plan writes 4 articles a month, and all 4 have been written this month. It starts again on ${reset}.`)
console.log('✓ a paid plan: each button stops at its number')

// ---------- Giving back ----------
// A press that bought nothing (the AI could not answer) is given back and can be used again, once.
await giveBackAction('explore', 'topic_ideas', month)
assert.equal(await actionUsed('explore', 'topic_ideas', month), 9)
assert.equal((await tryTakeAction('explore', 'topic_ideas')).ok, true)
assert.equal((await tryTakeAction('explore', 'topic_ideas')).ok, false)
// Nothing was counted (a testing account): nothing to give back, and the database is not even asked.
rpcCalls.length = 0
await giveBackAction('explore', 'topic_ideas', null)
await giveBackAction('explore', 'topic_ideas', undefined)
assert.deepEqual(rpcCalls, [])
// Giving back never throws, so it cannot hide the error that caused it.
broken.rpc = true
const [, said] = await quiet(() => giveBackAction('explore', 'topic_ideas', month))
broken.rpc = false
assert.match(said.join('\n'), /\[allowance\] give back topic_ideas database is away/)
assert.equal(await actionUsed('explore', 'topic_ideas', month), 10, 'and the count is as it was')
console.log('✓ giving back')

// ---------- No trial and no plan: nothing ----------
subs.set('free', { plan: 'starter', status: 'free', current_period_end: null, grace_until: null, trial_ideas_used: 0 })
subs.set('ended', { plan: 'growth', status: 'active', current_period_end: past(), grace_until: null, trial_ideas_used: 0 })
subs.set('cancelled', { plan: 'growth', status: 'cancelled', current_period_end: past(), grace_until: null, trial_ideas_used: 0 })
subs.set('trial-over', { plan: 'growth', status: 'trialing', current_period_end: past(), grace_until: null, trial_ideas_used: 0 })
subs.set('grace-over', { plan: 'growth', status: 'past_due', current_period_end: past(), grace_until: past(), trial_ideas_used: 0 })
for (const who of ['free', 'ended', 'cancelled', 'trial-over', 'grace-over', 'nobody']) {
  for (const action of plans.ACTION_IDS) {
    const res = await tryTakeAction(who, action)
    assert.deepEqual([res.ok, res.reason, res.statusCode], [false, 'no-plan', 402], `${who} ${action}`)
  }
  await refusal(takeAction(who, 'review_reply'), 402, '"Draft a reply with AI" is part of our plans. Choose a plan to use it.')
  await refusal(requirePlanFor(who, 'website_read'), 402, '"Read my website again" is part of our plans. Choose a plan to use it.')
  const u = await actionUsage(who)
  assert.deepEqual([u.allowed, u.trial, u.unlimited], [false, false, false])
  assert.ok(Object.values(u.actions).every(a => a.limit === 0 && a.left === 0), `${who}: nothing is left of anything`)
}
assert.equal([...uses.keys()].some(k => !k.startsWith('explore|')), false, 'nothing was counted for any of them')
console.log('✓ no trial and no plan: every button is refused')

// ---------- A payment that failed, still inside its days of grace: the plan goes on ----------
subs.set('grace', { plan: 'growth', status: 'past_due', current_period_end: past(), grace_until: soon(), trial_ideas_used: 0 })
assert.deepEqual(await takeAction('grace', 'plan_month'), { ok: true, period: month })
assert.equal((await actionUsage('grace')).actions.plan_month.left, 4, 'Growth has 5')
await requirePlanFor('grace', 'website_read')

// ---------- A free trial: its own numbers, for the whole trial ----------
subs.set('trial', { plan: 'growth', status: 'trialing', current_period_end: soon(), grace_until: null, trial_ideas_used: 0 })
await requirePlanFor('trial', 'website_read')
await refusal(takeAction('trial', 'plan_month'), 429, '"Plan my month" starts with your paid plan.')
await refusal(takeAction('trial', 'keyword_topics'), 429, '"Add to calendar" starts with your paid plan.')
await refusal(takeAction('trial', 'article_write'), 429, /starts with your paid plan/)
assert.deepEqual(await takeAction('trial', 'website_read'), { ok: true, period: 'trial' })
await refusal(takeAction('trial', 'website_read'), 429, 'Your free trial includes 1 "Read my website again", and you have used it. Subscribe to get more every month.')
for (let i = 0; i < 5; i++) await takeAction('trial', 'review_reply')
await refusal(takeAction('trial', 'review_reply'), 429, 'Your free trial includes 5 "Draft a reply with AI", and you have used them all. Subscribe to get more every month.')
// The Social tab in a trial: one set of posts to see what it writes. Nothing is sent to X, which charges for every post.
assert.deepEqual(await takeAction('trial', 'social_posts'), { ok: true, period: 'trial' })
await refusal(takeAction('trial', 'social_posts'), 429, 'Your free trial includes 1 "Turn into social posts", and you have used it. Subscribe to get more every month.')
await giveBackAction('trial', 'social_posts', 'trial')
await refusal(takeAction('trial', 'x_posts'), 429, '"Post to X" starts with your paid plan.')
// The trial's topic ideas stay where they were counted before: on the subscription.
rpcCalls.length = 0
for (let i = 0; i < 3; i++) assert.deepEqual(await takeAction('trial', 'topic_ideas'), { ok: true, period: 'trial' })
await refusal(takeAction('trial', 'topic_ideas'), 429, 'You have used the topic ideas in your free trial. Type your own topic, or subscribe for more ideas.')
assert.deepEqual([...new Set(rpcCalls)], ['use_trial_idea'])
assert.equal(subs.get('trial').trial_ideas_used, 3)
assert.equal(uses.has(key('trial', 'topic_ideas', 'trial')), false)
await giveBackAction('trial', 'topic_ideas', 'trial')
assert.equal(subs.get('trial').trial_ideas_used, 2, 'a trial idea that bought nothing is given back the same way')
let usage = await actionUsage('trial')
assert.deepEqual([usage.allowed, usage.trial, usage.unlimited, usage.period, usage.resetsOn, usage.plan], [true, true, false, 'trial', null, 'growth'])
assert.deepEqual(Object.values(usage.actions).map(a => [a.action, a.used, a.limit, a.left]), [
  ['topic_ideas', 2, 3, 1], ['plan_month', 0, 0, 0], ['keyword_topics', 0, 0, 0], ['website_read', 1, 1, 0], ['review_reply', 5, 5, 0],
  ['social_posts', 0, 1, 1], ['x_posts', 0, 0, 0], ['article_write', 0, 0, 0]
])
// Paying starts the month's own counts from zero: what the trial used does not carry over.
Object.assign(subs.get('trial'), { status: 'active' })
usage = await actionUsage('trial')
assert.deepEqual([usage.trial, usage.period, usage.resetsOn], [false, month, plans.actionResetDay(month)])
assert.deepEqual(Object.values(usage.actions).map(a => [a.used, a.limit, a.left]), [[0, 20, 20], [0, 5, 5], [0, 20, 20], [0, 5, 5], [0, 100, 100], [0, 12, 12], [0, 12, 12], [0, 12, 12]])
console.log('✓ a free trial has its own numbers')

// ---------- What the pages are shown ----------
usage = await actionUsage('explore')
assert.deepEqual([usage.allowed, usage.trial, usage.unlimited, usage.period, usage.plan], [true, false, false, month, 'starter'])
assert.deepEqual(Object.values(usage.actions).map(a => [a.label, a.used, a.limit, a.left]), [
  ['Suggest topics', 10, 10, 0], ['Plan my month', 4, 4, 0], ['Add to calendar', 10, 10, 0],
  ['Read my website again', 3, 3, 0], ['Draft a reply with AI', 0, 30, 30],
  ['Turn into social posts', 0, 4, 4], ['Post to X', 0, 4, 4], ['AI articles written', 4, 4, 0]
])
// A post to X that X did not take is given back, like every other use that bought nothing.
const xTaken = await takeAction('explore', 'x_posts')
assert.equal((await actionUsage('explore')).actions.x_posts.left, 3)
await giveBackAction('explore', 'x_posts', xTaken.period)
assert.equal((await actionUsage('explore')).actions.x_posts.left, 4)
// Moving to a smaller plan mid-month never shows less than nothing.
subs.set('moved', { plan: 'agency', status: 'active', current_period_end: soon(), grace_until: null, trial_ideas_used: 0 })
for (let i = 0; i < 25; i++) await takeAction('moved', 'topic_ideas')
subs.get('moved').plan = 'starter'
assert.deepEqual((({ used, limit, left }) => [used, limit, left])((await actionUsage('moved')).actions.topic_ideas), [25, 10, 0])
await refusal(takeAction('moved', 'topic_ideas'), 429, /used all 10/)
// A plan the code does not know is the smallest one.
subs.set('odd', { plan: 'platinum', status: 'active', current_period_end: soon(), grace_until: null, trial_ideas_used: 0 })
assert.equal((await actionUsage('odd')).actions.review_reply.limit, 30)
console.log('✓ what is left, for the pages')

// ---------- A testing account with no limits ----------
subs.set('tester', { plan: 'starter', status: 'active', current_period_end: soon(), grace_until: null, trial_ideas_used: 0 })
unlimited.add('tester')
rpcCalls.length = 0
for (let i = 0; i < 50; i++) assert.deepEqual(await takeAction('tester', 'topic_ideas'), { ok: true, period: null })
assert.deepEqual(rpcCalls, [], 'nothing is counted for it')
usage = await actionUsage('tester')
assert.deepEqual([usage.unlimited, usage.actions.topic_ideas.limit, usage.actions.article_write.limit], [true, 9999, 9999])
// Work that starts by itself (Autopilot writing articles) is held to the plan's number even there.
for (let i = 0; i < 4; i++) assert.deepEqual(await tryTakeAction('tester', 'article_write', { planLimitOnly: true }), { ok: true, period: month })
assert.equal((await tryTakeAction('tester', 'article_write', { planLimitOnly: true })).ok, false, 'Autopilot stops at the 4 articles of Explore')
assert.equal((await tryTakeAction('tester', 'article_write')).ok, true, 'a person on the testing account can still write by hand')
// Its trial is a normal trial.
subs.set('tester-trial', { plan: 'starter', status: 'trialing', current_period_end: soon(), grace_until: null, trial_ideas_used: 0 })
unlimited.add('tester-trial')
await refusal(takeAction('tester-trial', 'plan_month'), 429, /starts with your paid plan/)
assert.equal((await actionUsage('tester-trial')).unlimited, false)
console.log('✓ a testing account')

// ---------- When the count cannot be read, the press is refused ----------
const before = new Map(uses)
broken.subscriptions = true
let [, log] = await quiet(async () => {
  for (const fn of [() => takeAction('explore', 'review_reply'), () => tryTakeAction('explore', 'review_reply'), () => requirePlanFor('explore', 'review_reply'), () => actionUsage('explore')]) {
    await refusal(fn(), 503, 'Please try again in a minute.')
  }
})
assert.match(log.join('\n'), /\[allowance\] subscription database is away/)
broken.subscriptions = false
broken.rpc = true
;[, log] = await quiet(() => refusal(takeAction('explore', 'review_reply'), 503, 'Please try again in a minute.'))
assert.match(log.join('\n'), /\[allowance\] take review_reply database is away/)
;[, log] = await quiet(() => refusal(takeAction('trial', 'topic_ideas'), 503, 'Please try again in a minute.'))
broken.rpc = false
broken.uses = true
await refusal(actionUsed('explore', 'article_write', month), 500, /load allowance/)
await refusal(actionUsage('explore'), 500, /load allowances/)
broken.uses = false
assert.deepEqual([...uses], [...before], 'and nothing was counted while it could not be read')
console.log('✓ fails closed')

console.log('allowance ok')
