// Checks two emails about a plan:
//  - the reminder 2 days before a free trial ends, which the Cancellation policy promises
//    (shared/utils/trialReminder.ts, server/services/trialReminder.service.ts);
//  - the onboarding specialist's introduction to a new customer of the plan that includes one
//    (emailOnboardingIfDue in server/services/billing/fulfil.ts).
//
// Nothing real is touched: the database is a stand-in kept in memory, Stripe is a stand-in, and an email is only
// written down. No AI and no email service is called.
// Run: npm run test:plan-emails
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'plan-emails-'))

// ---------- Loading the code ----------
// The services around the two emails that do other work are swapped for stand-ins.
const STAND_INS = {
  'account.service': 'export const getUiLanguage = async (event, id) => globalThis.__world.languages[id] ?? null',
  'credits.service': 'export const grantPaidCredits = async () => null\nexport const reverseCredits = async () => null',
  'discounts.service': `
    export const accountDiscount = async id => (id ? globalThis.__world.discounts[id] ?? null : null)
    export const appliedDiscount = row => row
    export const discountEndsAt = () => null
    export const loadDiscountCode = async () => null
    export const recordRedemption = async () => {}`
}
const standIns = names => ({
  name: 'stand-ins',
  setup(b) {
    b.onResolve({ filter: /^~~\// }, args => ({ path: join(root, args.path.slice(3)) }))
    b.onResolve({ filter: /.*/ }, (args) => {
      const name = names.find(n => args.path.endsWith(`/${n}`))
      return name ? { path: name, namespace: 'stand-in' } : undefined
    })
    b.onLoad({ filter: /.*/, namespace: 'stand-in' }, args => ({ contents: STAND_INS[args.path], loader: 'js' }))
  }
})
const load = async (contents, name, swap = []) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [standIns(swap)] })
  return import(pathToFileURL(out).href)
}
const at = iso => new Date(iso).getTime()
const HOUR = 3600_000

// =====================================================================================================================
// Who is due a reminder, without a database
// =====================================================================================================================
const rules = await load("export * from './shared/utils/trialReminder.ts'", 'rules')
const { trialReminderDue, TRIAL_REMINDER_HOURS, TRIAL_REMINDER_LATEST_HOURS } = rules
assert.equal(TRIAL_REMINDER_HOURS, 48, 'the Cancellation policy says 2 days')

const END = '2027-01-10T08:00:00.000Z'
const trialRow = (more = {}) => ({ status: 'trialing', cancel_at_period_end: false, trial_end: END, trial_reminded_for: null, ...more })
const before = hours => at(END) - hours * HOUR

assert.equal(trialReminderDue(trialRow(), before(49)), false, 'more than 2 days left: not yet')
assert.equal(trialReminderDue(trialRow(), before(48)), true, 'exactly 2 days left')
assert.equal(trialReminderDue(trialRow(), before(47)), true, 'the job runs every hour, so within the hour after')
assert.equal(trialReminderDue(trialRow(), before(12)), true, 'an hour in which the job could not run is made up for')
assert.equal(trialReminderDue(trialRow(), before(TRIAL_REMINDER_LATEST_HOURS)), false, 'not as the card is about to be charged')
assert.equal(trialReminderDue(trialRow(), before(-1)), false, 'the trial is over')
// Only a running trial that will be charged.
assert.equal(trialReminderDue(trialRow({ cancel_at_period_end: true }), before(40)), false, 'someone who cancelled is not charged')
for (const status of ['active', 'past_due', 'canceled', 'free', 'expired', null]) {
  assert.equal(trialReminderDue(trialRow({ status }), before(40)), false, `${status} is not a trial`)
}
assert.equal(trialReminderDue(trialRow({ trial_end: null }), before(40)), false)
assert.equal(trialReminderDue(trialRow({ trial_end: 'not a date' }), before(40)), false)
// Once per trial end. The database may write the same moment another way.
assert.equal(trialReminderDue(trialRow({ trial_reminded_for: END }), before(40)), false, 'already reminded')
assert.equal(trialReminderDue(trialRow({ trial_reminded_for: '2027-01-10T08:00:00+00:00' }), before(40)), false, 'the same moment, written differently')
// Staff made the trial longer: the new end gets its own reminder, 2 days before it.
const longer = trialRow({ trial_end: '2027-01-17T08:00:00.000Z', trial_reminded_for: END })
assert.equal(trialReminderDue(longer, before(40)), false, 'the new end is still far away')
assert.equal(trialReminderDue(longer, at('2027-01-15T09:00:00Z')), true, 'reminded once more before the new end')
console.log('✓ a reminder is due 2 days before a trial ends, once for each trial end, and never for a cancelled trial')

// =====================================================================================================================
// The two emails, and who gets them, with stand-ins
// =====================================================================================================================

// ---------- The stand-in database ----------
let world
let sent = []
let mailBroken = false
const asTime = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).getTime() : v)
const compare = {
  eq: (a, b) => asTime(a) === asTime(b), gt: (a, b) => a != null && asTime(a) > asTime(b), lte: (a, b) => a != null && asTime(a) <= asTime(b)
}
const query = (table) => {
  const rowsOf = world.tables[table]
  if (!rowsOf) throw new Error(`unexpected table ${table}`)
  const filters = []
  let patch = null
  let sort = null
  let first = null
  const run = () => {
    if (world.dbBroken) return { data: null, error: { message: 'database is away' } }
    const hit = rowsOf.filter(r => filters.every(f => f(r)))
    if (patch) {
      for (const r of hit) Object.assign(r, patch)
      world.writes.push({ table, patch, rows: hit.length })
      return { data: hit.map(r => ({ ...r })), error: null }
    }
    let found = hit.map(r => ({ ...r }))
    if (sort) found.sort((a, b) => asTime(a[sort]) - asTime(b[sort]))
    if (first != null) found = found.slice(0, first)
    return { data: found, error: null }
  }
  const where = (column, test, value) => { filters.push(r => compare[test](r[column], value)); return q }
  const q = {
    select: () => q,
    update: (p) => { patch = p; return q },
    eq: (c, v) => where(c, 'eq', v), gt: (c, v) => where(c, 'gt', v), lte: (c, v) => where(c, 'lte', v),
    in: (c, list) => { filters.push(r => list.includes(r[c])); return q },
    is: (c, v) => { assert.equal(v, null); filters.push(r => r[c] == null); return q },
    order: (column) => { sort = column; return q },
    limit: (n) => { first = n; return q },
    maybeSingle: async () => { const r = run(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } },
    then: (ok, fail) => Promise.resolve(run()).then(ok, fail)
  }
  return q
}
const db = { from: query, auth: { admin: { getUserById: async id => ({ data: { user: world.users[id] ?? null } }) } } }

// ---------- What the code finds around it ----------
const shared = await Promise.all(['phrases', 'uiLanguages', 'plans', 'discounts', 'displayCurrency', 'loginMethod', 'company', 'trialReminder']
  .map(name => load(`export * from './shared/utils/${name}.ts'`, `shared-${name}`)))
let config = { resend: { apiKey: 'test-key', from: 'PostingExpress.ai <hello@postingexpress.ai>' }, billingEmail: 'billing@postingexpress.ai', siteUrl: 'https://www.postingexpress.ai', billingProvider: 'stripe' }
Object.assign(globalThis, ...shared, {
  __world: null,
  useAdminSupabase: () => db,
  useRuntimeConfig: () => config,
  createError: ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }),
  dbError: (error, context) => { throw new Error(`${context}: ${error?.message}`) },
  debugLog: () => {},
  debugError: () => {},
  getCookie: () => undefined,
  stripeEnabled: () => config.billingProvider === 'stripe',
  // Stripe only knows the email a customer typed on its page.
  useStripe: () => ({ customers: { retrieve: async (id) => { world.stripeAsked.push(id); if (world.stripeBroken) throw new Error('Stripe is away'); return world.stripeEmails[id] ? { email: world.stripeEmails[id] } : { deleted: true } } } }),
  $fetch: async (url, options) => {
    if (mailBroken) throw Object.assign(new Error('Resend is away'), { statusCode: 500 })
    sent.push({ url, ...options.body })
  }
})
Object.assign(globalThis, await load("export * from './server/utils/phrases.ts'", 'server-phrases', []))
const code = await load(
  "export * from './server/services/billing/fulfil.ts'\nexport { runTrialReminders } from './server/services/trialReminder.service.ts'\nexport { sendTrialEndingEmail, sendOnboardingSpecialistEmail, ONBOARDING_SPECIALIST } from './server/services/email.service.ts'",
  'code', ['account.service', 'credits.service', 'discounts.service']
)
const { emailOnboardingIfDue, runTrialReminders, sendTrialEndingEmail, sendOnboardingSpecialistEmail, ONBOARDING_SPECIALIST } = code
const quiet = async (job) => {
  const { error, log, warn } = console
  console.error = console.log = console.warn = () => {}
  try { return await job() } finally { Object.assign(console, { error, log, warn }) }
}

const passwordUser = email => ({ email, user_metadata: { signup_method: 'password' } })
const socialUser = email => ({ email, user_metadata: { signup_method: 'google', full_name: 'Someone' }, app_metadata: { provider: 'google' } })
const sub = (user_id, more = {}) => ({
  user_id, plan: 'growth', status: 'trialing', billing_cycle: 'monthly', cancel_at_period_end: false, trial_end: END, trial_reminded_for: null,
  card_brand: 'Visa', card_last4: '4242', discount_code_id: null, discount_ends_at: null, provider: 'stripe', provider_customer_id: `cus_${user_id}`,
  onboarding_email_at: null, ...more
})
const rowOf = id => world.tables.subscriptions.find(r => r.user_id === id)
function newWorld(subscriptions) {
  sent = []
  mailBroken = false
  world = globalThis.__world = {
    tables: { subscriptions, profiles: [{ id: 'ann', full_name: 'Ann <b>' }, { id: 'ken', full_name: 'Ken' }] },
    users: { ann: passwordUser('ann@shop.hk'), ken: socialUser('ken@line.example'), yui: passwordUser('yui@shop.jp'), sim: passwordUser('sim@test.example'), bea: passwordUser('bea@shop.hk') },
    languages: { yui: 'jp' }, discounts: {}, stripeEmails: { cus_ken: 'ken@paid-with.example' }, stripeAsked: [], stripeBroken: false, dbBroken: false, writes: []
  }
}

// ---------- The reminder email itself ----------
const trial = {
  to: 'ann@example.com', name: 'Ann <b>', planName: 'Growth', cycle: 'monthly', amount: 'US$99.00', trialEnds: '10 Jan 2027',
  card: 'Visa ending 4242', dashboardUrl: 'https://www.postingexpress.ai/app', billingUrl: 'https://www.postingexpress.ai/app/billing'
}
await sendTrialEndingEmail(undefined, trial)
let mail = sent.pop()
assert.equal(mail.url, 'https://api.resend.com/emails')
assert.deepEqual(mail.to, ['ann@example.com'])
assert.equal(mail.from, 'PostingExpress.ai Billing <billing@postingexpress.ai>')
assert.equal(mail.reply_to, 'billing@postingexpress.ai')
assert.equal(mail.subject, 'Your free trial ends on 10 Jan 2027')
// Both versions name the plan, the day, the amount, the card and how to cancel: what the reminder is for.
for (const body of [mail.text, mail.html]) {
  assert.match(body, /your free trial of the PostingExpress\.ai Growth plan ends on 10 Jan 2027/)
  assert.match(body, /When your trial ends on 10 Jan 2027, your card \(Visa ending 4242\) is charged US\$99\.00 automatically for the Growth plan, and then every month until you cancel/)
  assert.match(body, /You do not need to do anything/)
  assert.match(body, /Cancel before 10 Jan 2027 from Plan &(amp;)? billing and you will not be charged/)
  assert.match(body, /https:\/\/www\.postingexpress\.ai\/app\/billing/)
}
assert.match(mail.text, /Plan: Growth \(monthly\)/)
assert.match(mail.text, /First payment: US\$99\.00 on 10 Jan 2027/)
assert.ok(mail.html.includes('Hi Ann &lt;b&gt;,') && !mail.html.includes('Ann <b>'), 'a name cannot put HTML in the email')
// A yearly plan, a card we cannot name and no address to link to.
await sendTrialEndingEmail(undefined, { ...trial, cycle: 'yearly', amount: 'US$948.00', card: null, billingUrl: null, name: null })
mail = sent.pop()
assert.match(mail.text, /your card is charged US\$948\.00 automatically for the Growth plan, and then every year until you cancel/)
assert.ok(mail.text.startsWith('Hi,\n') && !mail.text.includes('Card:') && !mail.text.includes('undefined') && !mail.text.includes('null'))
assert.ok(!mail.html.includes('<a ') && !mail.html.includes('undefined') && !mail.html.includes('null'))
// In Japanese every sentence of it has a translation.
const jp = JSON.parse(readFileSync(join(root, 'i18n/phrases/jp.json'), 'utf8'))
await sendTrialEndingEmail(undefined, trial, 'jp')
mail = sent.pop()
assert.equal(mail.subject, jp['Your free trial ends on {date}'].replace('{date}', '10 Jan 2027'))
assert.ok(!/[A-Za-z]{4,} [a-z]{3,} [a-z]{3,}/.test(mail.text.replace(/https?:\S+/g, '')), `no English sentence is left in the Japanese email:\n${mail.text}`)
console.log('✓ the reminder names the plan, the day, the amount, the card and how to cancel, in the reader\'s language')

// ---------- The onboarding email itself ----------
await sendOnboardingSpecialistEmail(undefined, { to: 'bea@shop.hk', name: 'Bea <i>', planName: 'Accelerate', dashboardUrl: 'https://www.postingexpress.ai/app' })
mail = sent.pop()
assert.equal(ONBOARDING_SPECIALIST, 'Tom Brenner')
assert.deepEqual(mail.to, ['bea@shop.hk'])
// It comes from the support address, so a reply lands in the support inbox.
assert.equal(mail.from, 'Tom Brenner <support@postingexpress.ai>')
assert.equal(mail.reply_to, 'support@postingexpress.ai')
assert.equal(mail.subject, 'I am Tom Brenner, your onboarding specialist at PostingExpress.ai')
for (const body of [mail.text, mail.html]) {
  assert.match(body, /My name is Tom Brenner and I am your onboarding specialist at PostingExpress\.ai/)
  assert.match(body, /part of your Accelerate plan/)
  assert.match(body, /Connecting your website, Google Search Console, Google Analytics and your blog/)
  assert.match(body, /Running your first scan and reading your report/)
  assert.match(body, /Setting up your articles and Autopilot/)
  assert.match(body, /Any question about how something in your dashboard works/)
  assert.match(body, /Just reply to this email/)
  assert.match(body, /https:\/\/www\.postingexpress\.ai\/app/)
  assert.match(body, /Onboarding specialist, PostingExpress\.ai/)
}
assert.ok(mail.html.includes('Hi Bea &lt;i&gt;,') && !mail.html.includes('Bea <i>'))
assert.ok(mail.text.trimEnd().endsWith('Best regards,\nTom Brenner\nOnboarding specialist, PostingExpress.ai'))
await sendOnboardingSpecialistEmail(undefined, { to: 'yui@shop.jp', name: null, planName: 'Accelerate', dashboardUrl: null }, 'jp')
mail = sent.pop()
assert.equal(mail.subject, jp['I am {specialist}, your onboarding specialist at PostingExpress.ai'].replace('{specialist}', 'Tom Brenner'))
assert.ok(mail.text.includes('Tom Brenner') && !mail.html.includes('<a '))
assert.ok(!/[A-Za-z]{4,} [a-z]{3,} [a-z]{3,}/.test(mail.text), `no English sentence is left in the Japanese email:\n${mail.text}`)
console.log('✓ the onboarding specialist introduces himself from the support address, in the reader\'s language')

// ---------- Who gets the onboarding email ----------
// A new Accelerate trial: the email goes out, once, however often the plan is looked at again.
newWorld([sub('ann', { plan: 'agency' })])
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), true)
assert.equal(sent.length, 1)
assert.deepEqual(sent[0].to, ['ann@shop.hk'])
assert.match(sent[0].text, /part of your Accelerate plan/)
assert.ok(rowOf('ann').onboarding_email_at, 'the account is marked')
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), false)
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), false)
assert.equal(sent.length, 1, 'never a second one')
// The webhook and the thank-you page at the same moment: one email.
newWorld([sub('ann', { plan: 'agency', status: 'active', trial_end: null })])
assert.deepEqual((await quiet(() => Promise.all([emailOnboardingIfDue('ann'), emailOnboardingIfDue('ann')]))).sort(), [false, true])
assert.equal(sent.length, 1)
// The other plans have no onboarding specialist, and a plan that is ending or not running gets nothing.
newWorld([
  sub('ann', { plan: 'growth' }), sub('bea', { plan: 'starter', status: 'active' }), sub('yui', { plan: 'agency', cancel_at_period_end: true }),
  sub('ken', { plan: 'agency', status: 'canceled' }), sub('sim', { plan: 'agency', status: 'past_due' })
])
for (const id of ['ann', 'bea', 'yui', 'ken', 'sim', 'nobody']) assert.equal(await quiet(() => emailOnboardingIfDue(id)), false, id)
assert.equal(sent.length, 0)
assert.ok(world.tables.subscriptions.every(r => r.onboarding_email_at === null), 'and none of them is marked')
// An account that moves up to Accelerate later gets it then.
Object.assign(rowOf('ann'), { plan: 'agency', status: 'active' })
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), true)
assert.equal(sent.length, 1)
// An account that was on Accelerate before the email existed was marked by the migration: nothing goes out.
newWorld([sub('ann', { plan: 'agency', status: 'active', onboarding_email_at: '2026-12-29T00:00:00.000Z' })])
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), false)
assert.equal(sent.length, 0)
// Someone who logs in with Google gets it at the email they typed on Stripe's page, like their receipts, in their language.
newWorld([sub('ken', { plan: 'agency' }), sub('yui', { plan: 'agency' })])
await quiet(() => emailOnboardingIfDue('ken'))
assert.deepEqual(sent[0].to, ['ken@paid-with.example'])
assert.ok(sent[0].text.startsWith('Hi Ken,'))
await quiet(() => emailOnboardingIfDue('yui'))
assert.equal(sent[1].subject, jp['I am {specialist}, your onboarding specialist at PostingExpress.ai'].replace('{specialist}', 'Tom Brenner'))
// The mail service is away: the mark is taken off again, so the next look at the plan tries again.
newWorld([sub('ann', { plan: 'agency' })])
mailBroken = true
await assert.rejects(quiet(() => emailOnboardingIfDue('ann')))
assert.equal(rowOf('ann').onboarding_email_at, null)
mailBroken = false
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), true)
assert.equal(sent.length, 1)
console.log('✓ the onboarding email goes to a new Accelerate customer once, to the address their receipts go to')

// ---------- Who gets the reminder ----------
const NOW = before(40)
const realNow = Date.now
Date.now = () => NOW
try {
  const soon = hours => new Date(NOW + hours * HOUR).toISOString()
  const everyone = () => [
    sub('ann'),                                                         // due: a password login
    sub('ken', { plan: 'agency', billing_cycle: 'yearly' }),            // due: logs in with Google
    sub('yui', { trial_end: soon(30), plan: 'starter' }),               // due: reads Japanese
    sub('bea', { trial_end: soon(100) }),                               // not yet
    sub('c1', { cancel_at_period_end: true }),                          // cancelled
    sub('c2', { status: 'active', trial_end: null }),                   // already paying
    sub('c3', { trial_reminded_for: END }),                             // already reminded
    sub('c4', { trial_end: soon(2) }),                                  // too late
    sub('sim', { provider: 'simulated', provider_customer_id: null })   // a test account of the simulated provider
  ]

  // A trial run says who would get it, and changes nothing.
  newWorld(everyone())
  let run = await quiet(() => runTrialReminders({ dryRun: true }))
  assert.deepEqual({ dryRun: run.dryRun, due: run.due, sent: run.sent, failed: run.failed }, { dryRun: true, due: 3, sent: 0, failed: 0 })
  assert.deepEqual(run.emails.map(e => e.to).sort(), ['ann@shop.hk', 'ken@paid-with.example', 'yui@shop.jp'])
  assert.equal(sent.length, 0)
  assert.equal(world.writes.length, 0, 'a trial run marks nothing')

  // The real run: three emails, each account marked with the trial end it was reminded for.
  run = await quiet(() => runTrialReminders())
  assert.deepEqual({ due: run.due, sent: run.sent, failed: run.failed }, { due: 3, sent: 3, failed: 0 })
  assert.deepEqual(sent.map(m => m.to[0]).sort(), ['ann@shop.hk', 'ken@paid-with.example', 'yui@shop.jp'])
  const to = address => sent.find(m => m.to[0] === address)
  assert.match(to('ann@shop.hk').text, /your card \(Visa ending 4242\) is charged US\$99\.00 automatically for the Growth plan, and then every month/)
  assert.match(to('ken@paid-with.example').text, /is charged US\$2,388\.00 automatically for the Accelerate plan, and then every year/)
  assert.equal(to('yui@shop.jp').subject.includes('Your free trial'), false, 'in Japanese for a Japanese reader')
  assert.equal(at(rowOf('ann').trial_reminded_for), at(END))
  assert.equal(at(rowOf('yui').trial_reminded_for), at(soon(30)))
  for (const id of ['bea', 'c1', 'c2', 'c4', 'sim']) assert.equal(rowOf(id).trial_reminded_for, null, `${id} is left alone`)
  // An hour later nobody gets a second one.
  sent = []
  run = await quiet(() => runTrialReminders())
  assert.deepEqual({ due: run.due, sent: run.sent }, { due: 0, sent: 0 })
  assert.equal(sent.length, 0)

  // A discount code on the plan: the reminder names the amount that will really be charged.
  newWorld([sub('ann', { discount_code_id: 'code-1' })])
  world.discounts['code-1'] = { code: 'SCAN10', kind: 'percent', percentOff: 10, amountOffCents: null, duration: 'once', durationMonths: null, endsAt: null }
  await quiet(() => runTrialReminders())
  assert.match(sent[0].text, /is charged US\$89\.10 automatically/)

  // Another run took the account a moment earlier: this one sends nothing.
  newWorld([sub('ann')])
  const first = world.tables.subscriptions[0]
  const realFrom = db.from
  db.from = (table) => {
    const q = realFrom(table)
    const update = q.update
    q.update = (patch) => { if ('trial_reminded_for' in patch) first.trial_reminded_for = END; return update(patch) }
    return q
  }
  run = await quiet(() => runTrialReminders())
  db.from = realFrom
  assert.deepEqual({ due: run.due, sent: run.sent, failed: run.failed }, { due: 1, sent: 0, failed: 0 })
  assert.equal(sent.length, 0)

  // The mail service is away: the mark is put back, and the next run sends it.
  newWorld([sub('ann'), sub('yui')])
  mailBroken = true
  run = await quiet(() => runTrialReminders())
  assert.deepEqual({ due: run.due, sent: run.sent, failed: run.failed }, { due: 2, sent: 0, failed: 2 })
  assert.ok(world.tables.subscriptions.every(r => r.trial_reminded_for === null))
  mailBroken = false
  run = await quiet(() => runTrialReminders())
  assert.equal(run.sent, 2)

  // Stripe cannot be asked for the email: the reminder still goes out, to the account's own address.
  newWorld([sub('ken')])
  world.stripeBroken = true
  run = await quiet(() => runTrialReminders())
  assert.equal(run.sent, 1)
  assert.deepEqual(sent[0].to, ['ken@line.example'])

  // Staff made a trial longer after its reminder: it is reminded once more, before the new end.
  newWorld([sub('ann', { trial_end: soon(30), trial_reminded_for: '2026-12-20T00:00:00.000Z' })])
  run = await quiet(() => runTrialReminders())
  assert.equal(run.sent, 1)
  assert.equal(at(rowOf('ann').trial_reminded_for), at(soon(30)))

  // In test mode (no real payments) the simulated trials are the ones to remind, and Stripe is never asked.
  config = { ...config, billingProvider: 'simulated' }
  newWorld(everyone())
  run = await quiet(() => runTrialReminders())
  assert.ok(run.emails.some(e => e.to === 'sim@test.example'))
  assert.equal(world.stripeAsked.length, 0)
  config = { ...config, billingProvider: 'stripe' }

  // Without the website's address the email would have no link to cancel: nothing is sent or marked.
  config = { ...config, siteUrl: '' }
  newWorld(everyone())
  run = await quiet(() => runTrialReminders())
  assert.deepEqual({ due: run.due, sent: run.sent }, { due: 0, sent: 0 })
  assert.equal(world.writes.length, 0)
  config = { ...config, siteUrl: 'https://www.postingexpress.ai' }
} finally {
  Date.now = realNow
}
console.log('✓ the reminder goes once to every trial that ends within 2 days and will be charged, and is tried again when it fails')

// ---------- The timed job ----------
const crons = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).crons
assert.ok(crons.some(c => c.path === '/api/cron/trial-remind' && /^\d+ \* \* \* \*$/.test(c.schedule)), 'every hour')
assert.match(readFileSync(join(root, 'server/api/cron/[task].get.ts'), 'utf8'), /'trial-remind': 'billing:trialRemind'/)
const ran = []
globalThis.defineTask = task => task
const taskCode = readFileSync(join(root, 'server/tasks/billing/trialRemind.ts'), 'utf8').replace(/^import .*$/m, 'const runTrialReminders = options => { globalThis.__ran.push(options); return { dryRun: options.dryRun, due: 0, sent: 0, failed: 0, emails: [] } }')
globalThis.__ran = ran
const task = async (dev) => {
  const out = join(dir, `task-${dev}.mjs`)
  await build({ stdin: { contents: taskCode, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.dev': String(dev) } })
  return (await import(pathToFileURL(out).href)).default
}
const liveTask = await task(false)
const devTask = await task(true)
assert.equal(liveTask.meta.name, 'billing:trialRemind')
await liveTask.run({ payload: {} })
assert.deepEqual(ran, [{ dryRun: false }], 'the live timer hands over nothing, and that is a real run')
ran.length = 0
// On a developer's computer the database is the live one: nothing runs unless it is asked for.
assert.ok((await devTask.run({ payload: {} })).result.skipped)
assert.equal(ran.length, 0)
await devTask.run({ payload: { dryRun: 'true' } })
assert.deepEqual(ran, [{ dryRun: true }])
console.log('✓ the job: every hour on the live website, a trial run on request, and quiet on a developer\'s computer')

console.log('plan emails ok')
