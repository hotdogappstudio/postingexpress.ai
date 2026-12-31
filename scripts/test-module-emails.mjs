// Checks the emails that name a plan, an amount or what a plan includes, for an account that holds SEO & GEO Scan
// and AI Content as separate plans, each in its own size (shared/utils/modules.ts):
//  - "your 7-day free trial has started" and the reminder 2 days before it ends;
//  - the receipt of a payment;
//  - the onboarding specialist's introduction.
// Four accounts read each of them: (a) AI Content only, (b) SEO & GEO Scan only, (c) both, in different sizes, and
// (d) one of the plans sold before them. (a) to (c) must read the plans they hold, by name, the amount they really
// pay, and only what their plans include. (d) must read word for word what it read before the separate plans.
//
// Nothing real is touched: the database is a stand-in kept in memory, Stripe is never called, and an email is only
// written down. No AI and no email service is called.
// Run: node scripts/test-module-emails.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// The emails write a day as the server's clock has it. The live server runs on UTC; so does this test, wherever it is run.
process.env.TZ = 'UTC'

const root = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'module-emails-'))

// ---------- Loading the code ----------
// The services around the emails that do other work are swapped for stand-ins.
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

// ---------- The stand-in database ----------
let world
let sent = []
const asTime = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).getTime() : v)
const compare = {
  eq: (a, b) => asTime(a) === asTime(b), gt: (a, b) => a != null && asTime(a) > asTime(b), lte: (a, b) => a != null && asTime(a) <= asTime(b)
}
const query = (table) => {
  const rowsOf = world.tables[table]
  if (!rowsOf) throw new Error(`unexpected table ${table}`)
  const filters = []
  let patch = null
  const run = () => {
    const hit = rowsOf.filter(r => filters.every(f => f(r)))
    if (patch) for (const r of hit) Object.assign(r, patch)
    return { data: hit.map(r => ({ ...r })), error: null }
  }
  const where = (column, test, value) => { filters.push(r => compare[test](r[column], value)); return q }
  const q = {
    select: () => q,
    update: (p) => { patch = p; return q },
    eq: (c, v) => where(c, 'eq', v), gt: (c, v) => where(c, 'gt', v), lte: (c, v) => where(c, 'lte', v),
    in: (c, list) => { filters.push(r => list.includes(r[c])); return q },
    is: (c, v) => { assert.equal(v, null); filters.push(r => r[c] == null); return q },
    order: () => q,
    limit: () => q,
    maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
    then: (ok, fail) => Promise.resolve(run()).then(ok, fail)
  }
  return q
}
const db = { from: query, auth: { admin: { getUserById: async id => ({ data: { user: world.users[id] ?? null } }) } } }

// ---------- What the code finds around it ----------
// The first build runs alone: on some computers esbuild refuses its working folder when its first builds start side by side.
const modules = await load("export * from './shared/utils/modules.ts'", 'shared-modules')
const shared = await Promise.all(['phrases', 'uiLanguages', 'plans', 'discounts', 'displayCurrency', 'loginMethod', 'company', 'trialReminder']
  .map(name => load(`export * from './shared/utils/${name}.ts'`, `shared-${name}`)))
const config = { resend: { apiKey: 'test-key', from: 'PostingExpress.ai <hello@postingexpress.ai>' }, billingEmail: 'billing@postingexpress.ai', siteUrl: 'https://www.postingexpress.ai', billingProvider: 'simulated' }
Object.assign(globalThis, ...shared, {
  __world: null,
  useAdminSupabase: () => db,
  useRuntimeConfig: () => config,
  createError: ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }),
  dbError: (error, context) => { throw new Error(`${context}: ${error?.message}`) },
  debugLog: () => {},
  debugError: () => {},
  getCookie: () => undefined,
  stripeEnabled: () => false,
  useStripe: () => { throw new Error('Stripe is never called') },
  $fetch: async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails')
    sent.push({ ...options.body })
  }
})
Object.assign(globalThis, await load("export * from './server/utils/phrases.ts'", 'server-phrases'))
const code = await load(
  "export * from './server/services/billing/fulfil.ts'\nexport { runTrialReminders } from './server/services/trialReminder.service.ts'\nexport { sendTrialStartedEmail, sendTrialEndingEmail, sendOnboardingSpecialistEmail, sendPlanSwitchedEmail, sendPlanReminderEmail } from './server/services/email.service.ts'",
  'code', ['account.service', 'credits.service', 'discounts.service']
)
const { emailTrialStarted, emailOnboardingIfDue, resendReceipt, runTrialReminders, sendTrialStartedEmail, sendTrialEndingEmail, sendOnboardingSpecialistEmail, sendPlanSwitchedEmail, sendPlanReminderEmail } = code
const { pickChargeAmount, pickMetadata } = modules
const quiet = async (job) => {
  const { error, log, warn } = console
  console.error = console.log = console.warn = () => {}
  try { return await job() } finally { Object.assign(console, { error, log, warn }) }
}

// ---------- The four accounts ----------
const END = '2027-01-10T08:00:00.000Z'
const DAY = 'Jan 10, 2027'
const CARD = 'Visa ending 4242'
const HOUR = 3600_000
/** The plans each account holds, as a customer reads them, and the size its `plan` column holds (only the largest). */
const CASES = {
  a: { pick: { scan: null, content: 'growth', social: false }, plan: 'growth', names: ['AI Content Growth'] },
  b: { pick: { scan: 'agency', content: null, social: false }, plan: 'agency', names: ['SEO & GEO Scan Accelerate'] },
  c: { pick: { scan: 'agency', content: 'starter', social: false }, plan: 'agency', names: ['SEO & GEO Scan Accelerate', 'AI Content Explore'] },
  d: { pick: null, plan: 'agency', names: [] }
}
const MODULE_CASES = ['a', 'b', 'c']
const usd = dollars => `US$${dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const inWords = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0])
const rowOf = (pick, plan, more = {}) => ({
  user_id: 'ann', plan, status: 'trialing', billing_cycle: 'monthly', cancel_at_period_end: false, trial_end: END, trial_reminded_for: null,
  card_brand: 'Visa', card_last4: '4242', discount_code_id: null, discount_ends_at: null, provider: 'simulated', provider_customer_id: null,
  onboarding_email_at: null, switch_notice_at: null,
  ...(pick ? { billing_model: 'modules', scan_size: pick.scan, content_size: pick.content, social_held: false } : { billing_model: 'plan', scan_size: null, content_size: null, social_held: false }),
  ...more
})
function newWorld(row, language = null) {
  sent = []
  world = globalThis.__world = {
    tables: { subscriptions: [row], profiles: [{ id: 'ann', full_name: 'Ann' }] },
    users: { ann: { email: 'ann@shop.hk', user_metadata: { signup_method: 'password' } } },
    languages: language ? { ann: language } : {}, discounts: {}
  }
}
/** What a reader sees of the HTML version: the words, without the tags. */
const readable = html => html.replace(/<[^>]*>/g, '\n').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const bodies = mail => [mail.text, readable(mail.html)]
const sha = text => createHash('sha256').update(text).digest('hex')
/** An email must not show the marks that make words bold on a page, or a value that was never filled in. */
const clean = (mail) => {
  for (const body of [mail.text, mail.html]) assert.ok(!/\*\*|undefined|null|\{\w+\}/.test(body), `marks or an empty value in the email:\n${body}`)
  assert.ok(!/SEO & GEO/.test(mail.html), 'the & of a plan name is written as HTML in the HTML version')
}

// The prices differ from the old plans', so an amount that is right for the one is wrong for the other.
const old = { monthly: chargeAmount('agency', 'monthly'), yearly: chargeAmount('agency', 'yearly') }
for (const key of MODULE_CASES) {
  assert.notEqual(pickChargeAmount(CASES[key].pick, 'monthly'), chargeAmount(CASES[key].plan, 'monthly'), `${key}: the separate plans have their own price`)
}

// =====================================================================================================================
// (d) A plan from before: every email word for word what it was
// =====================================================================================================================
// What an account on the Accelerate plan read before the separate plans were built (written down on 29 December 2026
// from the code as it was). The text version is kept in full; of the HTML version its fingerprint. A change to one of
// these emails that the owner asked for changes these too: then, and only then, write the new ones here.
const BEFORE = {
  started: {
    subject: 'Your 7-day free trial has started',
    text: [
      'Hi Ann,', '',
      'You have successfully signed up for the 7-day free trial of the PostingExpress.ai Accelerate plan. Nothing was charged today.', '',
      'Plan: Accelerate (monthly)', 'Trial ends: Jan 10, 2027', 'First payment: US$249.00 on Jan 10, 2027', 'Card: Visa ending 4242', '',
      'When your trial ends on Jan 10, 2027, your card (Visa ending 4242) is charged US$249.00 automatically for the Accelerate plan, and then every month until you cancel.', '',
      'Changed your mind? Cancel before Jan 10, 2027 from Plan & billing and you will not be charged.', '',
      'Open your dashboard: https://www.postingexpress.ai/app', 'Plan & billing: https://www.postingexpress.ai/app/billing', '',
      '— PostingExpress.ai'
    ].join('\n'),
    html: 'e371f911a6dc45f10fc69dffea3e6c649a04ee594c68d66f20f417bce1bd93d1'
  },
  ending: {
    subject: 'Your free trial ends on Jan 10, 2027',
    text: [
      'Hi Ann,', '',
      'This is a reminder that your free trial of the PostingExpress.ai Accelerate plan ends on Jan 10, 2027.', '',
      'Plan: Accelerate (monthly)', 'Trial ends: Jan 10, 2027', 'First payment: US$249.00 on Jan 10, 2027', 'Card: Visa ending 4242', '',
      'When your trial ends on Jan 10, 2027, your card (Visa ending 4242) is charged US$249.00 automatically for the Accelerate plan, and then every month until you cancel.', '',
      'Want to keep your plan? You do not need to do anything.',
      'Changed your mind? Cancel before Jan 10, 2027 from Plan & billing and you will not be charged.', '',
      'Plan & billing: https://www.postingexpress.ai/app/billing', '',
      '— PostingExpress.ai'
    ].join('\n'),
    html: '2fb7bd29bfd13e889ec91528986390177ded519a9f10c59baf9ee5e12a693686'
  },
  onboarding: {
    subject: 'I am Tom Brenner, your onboarding specialist at PostingExpress.ai',
    text: [
      'Hi Ann,', '',
      'My name is Tom Brenner and I am your onboarding specialist at PostingExpress.ai. Personal help with getting started is part of your Accelerate plan, so I am here to make sure everything works for you.', '',
      'I can help you with:',
      '- Connecting your website, Google Search Console, Google Analytics and your blog',
      '- Running your first scan and reading your report',
      '- Setting up your articles and Autopilot',
      '- Any question about how something in your dashboard works', '',
      'Just reply to this email with your question, or tell me what you would like to set up first.', '',
      'Open your dashboard: https://www.postingexpress.ai/app', '',
      'Best regards,', 'Tom Brenner', 'Onboarding specialist, PostingExpress.ai'
    ].join('\n'),
    html: '17034d659107df16753ed5739262df06998f8cdfab9af2823daac8604e5df0a7'
  },
  receipt: {
    subject: 'Payment successful: your PostingExpress.ai receipt (invoice PX-0001)',
    text: [
      'Hi Ann,', '',
      'Thank you for your payment. It was successful.', '',
      'What: Accelerate plan (monthly)', 'Amount: US$129.00', 'Date: Jan 15, 2027', 'Invoice: PX-0001', '', '',
      'You can download every past invoice from Plan & billing: https://www.postingexpress.ai/app/billing', '',
      '— PostingExpress.ai'
    ].join('\n'),
    html: 'da8bce42364b7ca3af1a4145465e097aecc809bb439ace68a3fee8a32f04e4bc'
  }
}
const asBefore = (mail, before, what) => {
  assert.equal(mail.subject, before.subject, `${what}: the subject changed for an account on a plan from before`)
  assert.equal(mail.text, before.text, `${what}: the text changed for an account on a plan from before`)
  assert.equal(sha(mail.html), before.html, `${what}: the HTML version changed for an account on a plan from before (its fingerprint is now ${sha(mail.html)})`)
}

// ---------- The four emails, as the website sends them ----------
const NOW = new Date(END).getTime() - 40 * HOUR
const invoiceOf = (pick, cycle = 'monthly') => ({
  id: 'in_1', number: 'PX-0001', amount_paid: 12900, currency: 'usd', created: 1799999999, metadata: {}, invoice_pdf: null, hosted_invoice_url: null, customer_email: null,
  parent: { subscription_details: { metadata: pick ? pickMetadata(pick, cycle) : { cycle } } }
})
/** Every email one account gets: the trial started, the reminder, the onboarding specialist (when due) and a receipt. */
async function emailsOf(pick, plan, { cycle = 'monthly', language = null, more = {} } = {}) {
  const row = rowOf(pick, plan, { billing_cycle: cycle, ...more })
  const out = {}
  newWorld(row, language)
  await emailTrialStarted('ann', { plan, pick, cycle, trialEnd: END, cardBrand: 'Visa', cardLast4: '4242' }, null)
  out.started = sent.pop()
  const realNow = Date.now
  Date.now = () => NOW
  try {
    if (more.discount) world.discounts[row.discount_code_id] = more.discount
    const run = await quiet(() => runTrialReminders())
    assert.deepEqual({ due: run.due, sent: run.sent, failed: run.failed }, { due: 1, sent: 1, failed: 0 })
    out.reminderRow = run.emails[0]
  } finally {
    Date.now = realNow
  }
  out.ending = sent.pop()
  out.onboardingSent = await quiet(() => emailOnboardingIfDue('ann'))
  out.onboarding = out.onboardingSent ? sent.pop() : null
  await resendReceipt('ann', plan, invoiceOf(pick, cycle))
  out.receipt = sent.pop()
  assert.equal(sent.length, 0)
  return out
}

const mails = {}
for (const [key, c] of Object.entries(CASES)) mails[key] = await emailsOf(c.pick, c.plan)

asBefore(mails.d.started, BEFORE.started, 'trial started')
asBefore(mails.d.ending, BEFORE.ending, 'trial ending')
asBefore(mails.d.onboarding, BEFORE.onboarding, 'onboarding specialist')
asBefore(mails.d.receipt, BEFORE.receipt, 'receipt')
assert.equal(usd(old.monthly), 'US$249.00')
// Nothing written for the separate plans reaches it.
for (const mail of [mails.d.started, mails.d.ending, mails.d.onboarding, mails.d.receipt]) {
  for (const body of bodies(mail)) assert.ok(!/SEO & GEO Scan|AI Content|What your 7-day free trial includes|Plans|your plans|comes with/.test(body))
}
console.log('✓ (d) a plan from before: the trial started, the reminder, the onboarding specialist and the receipt read word for word what they did')

// =====================================================================================================================
// (a) to (c) The trial has started, and the reminder before it ends
// =====================================================================================================================
function checkTrialMails({ started, ending, reminderRow }, { names, amount, cycle = 'monthly', card = CARD }) {
  const several = names.length > 1
  const words = inWords(names)
  const every = cycle === 'yearly' ? 'year' : 'month'
  const charge = `When your trial ends on ${DAY}, your card${card ? ` (${card})` : ''} is charged ${amount} automatically for ${words}, and then every ${every} until you cancel.`
  const label = several ? 'Plans' : 'Plan'
  const row = `${names.join(' + ')} (${cycle})`

  for (const body of bodies(started)) {
    assert.ok(body.includes(`You have successfully signed up for the 7-day free trial of ${words} at PostingExpress.ai. Nothing was charged today.`), body)
    assert.ok(body.includes('What your 7-day free trial includes'), body)
  }
  for (const body of bodies(ending)) {
    assert.ok(body.includes(`This is a reminder that your free trial of ${words} at PostingExpress.ai ends on ${DAY}.`), body)
    assert.ok(body.includes(several ? 'Want to keep your plans? You do not need to do anything.' : 'Want to keep your plan? You do not need to do anything.'), body)
    assert.ok(!body.includes(several ? 'Want to keep your plan?' : 'Want to keep your plans?'))
    // The reminder is about the charge: what the trial includes was said when it started.
    assert.ok(!body.includes('What your 7-day free trial includes'))
    // The offer to switch to the new plans is for an account on a plan from before.
    assert.ok(!body.includes('Would you rather take one of our new plans'))
  }
  assert.equal(started.subject, 'Your 7-day free trial has started')
  assert.equal(ending.subject, `Your free trial ends on ${DAY}`)
  for (const mail of [started, ending]) {
    clean(mail)
    for (const body of bodies(mail)) {
      // The amount it really pays, with the card, the day and the cycle.
      assert.ok(body.includes(charge), `${charge}\n is not in:\n${body}`)
      assert.ok(body.includes(`${amount} on ${DAY}`))
      assert.ok(body.includes(row))
      // Not one plan with a long name: no "the … plan" around the names, and not the price of the old plan of that size.
      assert.ok(!/the PostingExpress\.ai|automatically for the /.test(body), body)
      for (const name of names) assert.ok(!body.includes(`${name} plan`), body)
      assert.ok(!body.includes(usd(old[cycle])), 'the price of the old Accelerate plan is not named')
      assert.ok(body.includes('Cancel before Jan 10, 2027 from Plan & billing and you will not be charged.'))
    }
    assert.ok(mail.text.includes(`\n${label}: ${row}\n`), mail.text)
    assert.ok(mail.text.includes(`\nFirst payment: ${amount} on ${DAY}\n`))
    assert.ok(mail.html.includes(`>${label}</td>`), 'the row is named "Plans" when more than one is held')
  }
  // The line under the trial-started email: "your plans" for an account that holds more than one.
  assert.ok(readable(started.html).includes(several ? 'You can change or cancel your plans at any time from' : 'You can change or cancel your plan at any time from'))
  if (reminderRow) assert.deepEqual({ plan: reminderRow.plan, amount: reminderRow.amount }, { plan: names.join(' + '), amount }, 'what staff are told a trial run would send')
}
/** What the trial includes is listed for the plans held, and for no other. */
function checkIncluded(started, pick) {
  const list = started.text.slice(started.text.indexOf('What your 7-day free trial includes'), started.text.indexOf('Open your dashboard'))
  assert.equal(list.includes('\n- SEO & GEO Scan\n'), !!pick.scan)
  assert.equal(list.includes('\n- AI Content\n'), !!pick.content)
  assert.equal(/full scan/.test(list), !!pick.scan, 'a scan is only promised with SEO & GEO Scan')
  assert.equal(/all of it opens once SEO & GEO Scan is paid/.test(list), !!pick.scan)
  assert.equal(/AI articles/.test(list), !!pick.content, 'articles are only promised with AI Content')
  assert.equal((started.html.match(/<li /g) ?? []).length, (pick.scan ? 1 : 0) + (pick.content ? 1 : 0))
  assert.equal(/full scan/.test(started.html), !!pick.scan)
  assert.equal(/AI articles/.test(started.html), !!pick.content)
  assert.ok(!/Social Publish/.test(started.text + started.html), 'Social Publish is not on sale')
}
for (const key of MODULE_CASES) {
  const c = CASES[key]
  checkTrialMails(mails[key], { names: c.names, amount: usd(pickChargeAmount(c.pick, 'monthly')) })
  checkIncluded(mails[key].started, c.pick)
}
// The amounts, written out once: what each of the three really pays a month.
assert.ok(mails.a.started.text.includes(`First payment: ${usd(pickChargeAmount({ scan: null, content: 'growth', social: false }, 'monthly'))} on`))
assert.equal(pickChargeAmount(CASES.c.pick, 'monthly'), pickChargeAmount(CASES.b.pick, 'monthly') + pickChargeAmount({ scan: null, content: 'starter', social: false }, 'monthly'), 'two plans cost what each costs alone')
assert.ok(mails.c.started.text.includes('of SEO & GEO Scan Accelerate and AI Content Explore at PostingExpress.ai'))
assert.ok(mails.c.started.text.includes('\nPlans: SEO & GEO Scan Accelerate + AI Content Explore (monthly)\n'))
assert.ok(mails.a.started.text.includes('\nPlan: AI Content Growth (monthly)\n'))
assert.ok(mails.b.ending.text.includes('automatically for SEO & GEO Scan Accelerate, and then every month'))

// Paid by the year: the yearly amount, and "every year".
const yearly = await emailsOf(CASES.c.pick, 'agency', { cycle: 'yearly' })
checkTrialMails(yearly, { names: CASES.c.names, amount: usd(pickChargeAmount(CASES.c.pick, 'yearly')), cycle: 'yearly' })
assert.notEqual(pickChargeAmount(CASES.c.pick, 'yearly'), pickChargeAmount(CASES.c.pick, 'monthly'))
// A card we cannot name: the same sentence without it.
const noCard = await emailsOf(CASES.a.pick, 'growth', { more: { card_brand: null, card_last4: null } })
newWorld(rowOf(CASES.a.pick, 'growth'))
await emailTrialStarted('ann', { plan: 'growth', pick: CASES.a.pick, cycle: 'monthly', trialEnd: END, cardBrand: null, cardLast4: null }, null)
checkTrialMails({ started: sent.pop(), ending: noCard.ending }, { names: CASES.a.names, amount: usd(pickChargeAmount(CASES.a.pick, 'monthly')), card: null })
assert.ok(!noCard.ending.text.includes('Card:'))
// A discount code lowers the first payment: the reminder names the amount that will really be charged.
const discount = { code: 'SCAN10', kind: 'percent', percentOff: 10, amountOffCents: null, duration: 'once', durationMonths: null, endsAt: null }
const reduced = await emailsOf(CASES.c.pick, 'agency', { more: { discount_code_id: 'code-1', discount } })
const lower = usd(pickChargeAmount(CASES.c.pick, 'monthly') * 0.9)
assert.ok(reduced.ending.text.includes(`is charged ${lower} automatically for SEO & GEO Scan Accelerate and AI Content Explore, and then every month`), reduced.ending.text)
assert.ok(reduced.ending.text.includes(`First payment: ${lower} on ${DAY}`))
// An account that was told about the new plans and then took them is not offered the switch again.
const switched = await emailsOf(CASES.b.pick, 'agency', { more: { switch_notice_at: new Date(NOW - 5 * 24 * HOUR).toISOString() } })
assert.ok(!switched.ending.text.includes('Would you rather take one of our new plans'))
// A name cannot put HTML in the email.
await sendTrialStartedEmail(undefined, {
  to: 'ann@shop.hk', name: 'Ann <b>', planName: 'SEO & GEO Scan Growth + AI Content Explore', pick: { scan: 'growth', content: 'starter', social: false },
  cycle: 'monthly', amount: 'US$30.00', trialEnds: '10 Jan 2027', card: null, dashboardUrl: null, billingUrl: null
})
let mail = sent.pop()
assert.ok(mail.html.includes('Hi Ann &lt;b&gt;,') && !mail.html.includes('Ann <b>'))
assert.ok(mail.text.includes('of SEO & GEO Scan Growth and AI Content Explore at PostingExpress.ai'), 'the owner\'s own example')
assert.ok(mail.html.includes('SEO &amp; GEO Scan Growth and AI Content Explore'))
assert.ok(!mail.html.includes('<a '), 'no link without an address to link to')
clean(mail)
console.log('✓ (a) to (c) the trial started and the reminder: each plan held by name, the amount really paid, and only what those plans include')

// =====================================================================================================================
// (a) to (c) The receipt
// =====================================================================================================================
for (const key of MODULE_CASES) {
  const { receipt } = mails[key]
  const what = `${CASES[key].names.join(' + ')} (monthly)`
  assert.ok(receipt.text.includes(`\nWhat: ${what}\n`), receipt.text)
  assert.ok(readable(receipt.html).includes(what))
  // The amount is the one Stripe took: it is read from the invoice, whatever the account holds.
  assert.ok(receipt.text.includes('\nAmount: US$129.00\n'))
  for (const body of bodies(receipt)) assert.ok(!/ plan \((monthly|yearly)\)/.test(body), 'no "plan" after the names of several plans')
  clean(receipt)
}
assert.ok(yearly.receipt.text.includes('\nWhat: SEO & GEO Scan Accelerate + AI Content Explore (yearly)\n'))
// A receipt sent again later names what was paid for on the day, not what the account holds now.
newWorld(rowOf(CASES.a.pick, 'growth', { status: 'active' }))
await resendReceipt('ann', 'growth', invoiceOf(CASES.c.pick))
assert.ok(sent.pop().text.includes('\nWhat: SEO & GEO Scan Accelerate + AI Content Explore (monthly)\n'))
// And a payment made on a plan from before still reads "Growth plan", also when the account holds the new plans today.
await resendReceipt('ann', 'growth', invoiceOf(null))
assert.ok(sent.pop().text.includes('\nWhat: Growth plan (monthly)\n'))
console.log('✓ (a) to (c) the receipt names the plans that were paid for, without "plan" after them')

// =====================================================================================================================
// (a) to (c) The onboarding specialist
// =====================================================================================================================
const SCAN_HELP = 'Running your first scan and reading your report'
const CONTENT_HELP = 'Setting up your articles and Autopilot'
const WITH_BLOG = 'Connecting your website, Google Search Console, Google Analytics and your blog'
const NO_BLOG = 'Connecting your website, Google Search Console and Google Analytics'
function checkOnboarding(mail, { comesWith, scan, content }) {
  assert.equal(mail.subject, 'I am Tom Brenner, your onboarding specialist at PostingExpress.ai')
  assert.equal(mail.from, 'Tom Brenner <support@postingexpress.ai>')
  clean(mail)
  for (const body of bodies(mail)) {
    assert.ok(body.includes(`Personal help with getting started comes with ${comesWith}, so I am here to make sure everything works for you.`), body)
    assert.ok(!/part of your|Accelerate plan/.test(body), body)
    assert.equal(body.includes(SCAN_HELP), scan, 'help with a scan only for an account that holds SEO & GEO Scan')
    assert.equal(body.includes(CONTENT_HELP), content, 'help with articles only for an account that holds AI Content')
    assert.equal(body.includes(WITH_BLOG), content, 'the blog is connected for AI Content')
    assert.equal(body.includes(`${NO_BLOG}\n`), !content)
    assert.ok(body.includes('Any question about how something in your dashboard works'))
    assert.ok(body.includes('Just reply to this email'))
  }
}
// (a) AI Content Growth: no plan of it comes with the specialist, so no email.
assert.equal(mails.a.onboardingSent, false)
// (b) SEO & GEO Scan Accelerate alone: nothing about articles or a blog.
assert.equal(mails.b.onboardingSent, true)
checkOnboarding(mails.b.onboarding, { comesWith: 'SEO & GEO Scan Accelerate', scan: true, content: false })
// (c) SEO & GEO Scan Accelerate with AI Content Explore: the specialist comes with the first, and helps with both.
checkOnboarding(mails.c.onboarding, { comesWith: 'SEO & GEO Scan Accelerate', scan: true, content: true })
// The other way round, AI Content alone at the Accelerate size, and both at it.
const others = [
  [{ scan: 'growth', content: 'agency', social: false }, { comesWith: 'AI Content Accelerate', scan: true, content: true }],
  [{ scan: null, content: 'agency', social: false }, { comesWith: 'AI Content Accelerate', scan: false, content: true }],
  [{ scan: 'agency', content: 'agency', social: false }, { comesWith: 'SEO & GEO Scan Accelerate and AI Content Accelerate', scan: true, content: true }]
]
for (const [pick, expected] of others) {
  newWorld(rowOf(pick, 'agency'))
  assert.equal(await quiet(() => emailOnboardingIfDue('ann')), true)
  checkOnboarding(sent.pop(), expected)
  assert.equal(await quiet(() => emailOnboardingIfDue('ann')), false, 'once per account')
}
// Neither plan at the Accelerate size: no email, and the account is not marked.
newWorld(rowOf({ scan: 'growth', content: 'starter', social: false }, 'growth'))
assert.equal(await quiet(() => emailOnboardingIfDue('ann')), false)
assert.equal(sent.length, 0)
assert.equal(world.tables.subscriptions[0].onboarding_email_at, null)
console.log('✓ (a) to (c) the onboarding specialist names the plans he comes with, and offers help only with what the account holds')

// =====================================================================================================================
// In the reader's language
// =====================================================================================================================
const LANGUAGES = ['zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl']
const sentencesOf = mail => mail.text.split('\n').filter(line => line.length > 45 && !/^\S*https?:/.test(line))
const english = mails.c
for (const language of LANGUAGES) {
  const own = await emailsOf(CASES.c.pick, 'agency', { language })
  for (const kind of ['started', 'ending', 'onboarding', 'receipt']) {
    const theirs = own[kind]
    clean(theirs)
    // The start of each English sentence is enough to find it: further on come the plans, the day and the amount.
    for (const sentence of sentencesOf(english[kind])) assert.ok(!theirs.text.includes(sentence.slice(0, 22)), `${language}, ${kind}: still English: ${sentence}`)
    // The names of the plans are the same in every language.
    const names = kind === 'onboarding' ? ['SEO & GEO Scan Accelerate'] : CASES.c.names
    for (const name of names) assert.ok(theirs.text.includes(name), `${language}, ${kind}: ${name} is named`)
    assert.ok(!theirs.text.includes('SEO & GEO Scan Accelerate + AI Content Explore plan'))
  }
  assert.notEqual(own.started.subject, english.started.subject, language)
  // The amount is the same in every language.
  assert.ok(own.ending.text.includes(String(pickChargeAmount(CASES.c.pick, 'monthly'))), `${language}: the amount is named`)
  // A language that is not written in our letters has no English sentence left at all.
  if (['zh-tw', 'zh-cn', 'jp', 'kr', 'th'].includes(language)) {
    for (const kind of ['started', 'ending', 'onboarding', 'receipt']) {
      const text = own[kind].text.replace(/https?:\S+/g, '')
      assert.ok(!/[A-Za-z]{4,} [a-z]{3,} [a-z]{3,}/.test(text), `${language}, ${kind}: no English sentence is left:\n${text}`)
    }
  }
}
// The old plan in another language is untouched too: it holds no sentence of the separate plans.
const jp = JSON.parse(readFileSync(join(root, 'i18n/phrases/jp.json'), 'utf8'))
const oldJp = await emailsOf(null, 'agency', { language: 'jp' })
const fill = (sentence, values) => sentence.replace(/\{(\w+)\}/g, (_, key) => values[key])
assert.ok(oldJp.started.text.includes(fill(jp['You have successfully signed up for the 7-day free trial of the PostingExpress.ai {plan} plan. Nothing was charged today.'], { plan: 'Accelerate' })))
assert.ok(oldJp.ending.text.includes(fill(jp['This is a reminder that your free trial of the PostingExpress.ai {plan} plan ends on {date}.'], { plan: 'Accelerate', date: oldJp.reminderRow.trialEnds })))
assert.ok(oldJp.receipt.text.includes(fill(jp['{plan} plan (monthly)'], { plan: 'Accelerate' })))
assert.ok(oldJp.onboarding.text.includes(jp['Connecting your website, Google Search Console, Google Analytics and your blog']))
assert.ok(!oldJp.started.text.includes(jp['What your 7-day free trial includes']))
console.log('✓ every sentence of these emails is in the nine languages, and the plans keep their names')

// =====================================================================================================================
// The emails about the switch, which were written for the separate plans
// =====================================================================================================================
// "You have switched": the old plan by its name, the new plans one by one, and the amounts it is handed.
await sendPlanSwitchedEmail(undefined, {
  to: 'ann@shop.hk', name: 'Ann', fromPlan: 'Growth', modules: 'SEO & GEO Scan Growth + AI Content Explore', cycle: 'monthly', trial: false,
  paid: 'US$30.00', refund: 'US$38.32', nextAmount: 'US$30.00', nextDate: '20 Feb 2027', billingUrl: 'https://www.postingexpress.ai/app/billing'
})
mail = sent.pop()
for (const body of bodies(mail)) {
  assert.ok(body.includes('You have switched from the Growth plan to SEO & GEO Scan Growth + AI Content Explore. Your new plans started today.'), body)
  assert.ok(body.includes('SEO & GEO Scan Growth + AI Content Explore (monthly)'))
  assert.ok(body.includes('We are refunding US$38.32, the unused part of your last payment, to the card you paid with. It usually arrives within 5 to 10 business days.'))
  assert.ok(!body.includes('Explore plan'))
}
clean(mail)
// The notice about the new plans is for accounts on a plan from before: an account that holds the new plans never gets it.
const notice = readFileSync(join(root, 'server/services/planNotice.service.ts'), 'utf8')
assert.ok(notice.includes(".select(COLUMNS).eq('billing_model', 'plan')"), 'who is found')
assert.ok(notice.includes(".eq('billing_model', 'plan').is('switch_notice_at', null)"), 'who is marked')
console.log('✓ the emails about the switch name the old plan and the new plans, and the notice only goes to a plan from before')

// The follow-ups to the notice: every 7 days, and one very last time on the last day. Each names the customer's own
// last day, says what it means for them in the notice's own words, and links to the switch page.
const reminder = { to: 'ann@shop.hk', name: 'Ann', planName: 'Growth', kind: 'paying', startDate: '10 Jan 2027', deadline: '9 Feb 2027', endDate: '1 Feb 2027', amount: 'US$99.00', scanPrice: 'US$12', contentPrice: 'US$15', switchUrl: 'https://www.postingexpress.ai/app/switch' }
await sendPlanReminderEmail(undefined, { ...reminder, last: false })
mail = sent.pop()
assert.equal(mail.subject, '[Action required] Reminder: you can switch to the new plans until 9 Feb 2027')
for (const body of bodies(mail)) {
  assert.ok(body.includes('You can still switch to the new plans'), body)
  assert.ok(body.includes('On 10 Jan 2027 we wrote to you that SEO & GEO Scan and AI Content are now two separate plans'), body)
  assert.ok(body.includes('SEO & GEO Scan from US$12 a month, AI Content from US$15 a month. You are still on your old plan.'))
  assert.ok(body.includes('You are on the Growth plan. You have two choices. Stay on your plan: nothing changes'))
  assert.ok(body.includes('To switch, open the page below, read the terms and confirm by 9 Feb 2027.'))
  assert.ok(body.includes('We will remind you again before the offer ends on 9 Feb 2027.'))
  assert.ok(!body.includes('This is our last reminder'))
}
assert.ok(mail.text.includes('https://www.postingexpress.ai/app/switch') && mail.html.includes('href="https://www.postingexpress.ai/app/switch"'))
clean(mail)
await sendPlanReminderEmail(undefined, { ...reminder, kind: 'trial', last: true })
mail = sent.pop()
assert.equal(mail.subject, '[Action required] Last reminder: 9 Feb 2027 is the last day to switch to the new plans')
for (const body of bodies(mail)) {
  assert.ok(body.includes('The offer to switch ends on 9 Feb 2027'), body)
  assert.ok(body.includes('You are in your 7-day free trial of the Growth plan.'))
  assert.ok(body.includes('This is our last reminder. After 9 Feb 2027 the offer to switch is closed.'))
  assert.ok(!body.includes('We will remind you again'))
}
clean(mail)
// In another language nothing is left in English, and no value is left unfilled.
for (const last of [false, true]) {
  await sendPlanReminderEmail(undefined, { ...reminder, last }, 'jp')
  mail = sent.pop()
  assert.ok(mail.subject.startsWith('[要対応]') && mail.subject.includes('9 Feb 2027'), mail.subject)
  for (const english of ['Reminder', 'reminder', 'switch', 'You are', 'plans']) assert.ok(!mail.text.replace('https://www.postingexpress.ai/app/switch', '').includes(english), `still English (${english}):\n${mail.text}`)
  clean(mail)
}
console.log('✓ the follow-ups to the notice: two wordings, the last day of that customer, and the paragraph that fits them')

console.log('module emails ok')
