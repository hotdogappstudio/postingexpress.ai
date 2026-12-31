// The switch offer: a customer on one of the plans sold before the modules moves to the modules
// (shared/utils/planSwitch.ts, server/services/billing/switch.ts, app/pages/app/switch.vue). What is held here:
// the amounts (the refund is the unused part only, by the day), until when the offer runs, what the request must
// carry, and the order the money moves in (agreement, then the charge, then the refund).
// Plain rules and file reads: no database, no network, no Stripe, no email, no AI.
//   npm run test:plan-switch
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'plan-switch-'))
const out = join(dir, 'all.mjs')
await build({
  stdin: {
    contents: [
      "export * from './shared/utils/planSwitch.ts'",
      "export { MODULES, pickChargeAmount } from './shared/utils/modules.ts'",
      "export { planSwitchSchema } from './shared/utils/schemas.ts'"
    ].join('\n'),
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const m = await import(pathToFileURL(out).href)
const read = file => readFileSync(file, 'utf8')
const test = (name, run) => { run(); console.log(`✓ ${name}`) }

const at = iso => new Date(iso).getTime()
const BOTH = { scan: 'growth', content: 'growth', social: false }
const full = (pick, cycle) => m.pickChargeAmount(pick, cycle) * 100
/** Growth at $99, paid on 1 January for the month that ends on 1 February. */
const january = (payments = [{ id: 1, amountCents: 9900, refundedCents: 0, paidAt: '2027-01-01T03:00:00Z' }]) =>
  ({ plan: 'growth', cycle: 'monthly', trial: false, periodStart: '2027-01-01T03:00:00Z', periodEnd: '2027-02-01T03:00:00Z', payments })

// ---------- The amounts ----------

test('the owner\'s example: $99 paid on 1 January, switched on 20 January, $38.32 comes back', () => {
  const q = m.switchQuote(january(), BOTH, 'monthly', at('2027-01-20T09:00:00Z'))
  assert.equal(q.totalDays, 31)
  assert.equal(q.unusedDays, 12)
  assert.equal(q.refundCents, 3832)
  assert.deepEqual(q.refunds, [{ paymentId: 1, cents: 3832 }])
  // The new plans are charged in full that day, and again a month later: the switching day is the new charge day.
  assert.equal(q.chargeCents, full(BOTH, 'monthly'))
  assert.equal(q.nextPaymentCents, full(BOTH, 'monthly'))
  assert.equal(q.nextPaymentAt.slice(0, 10), '2027-02-20')
  assert.equal(q.trial, false)
})

test('the refund is the unused part only: never the whole payment after the first day, nothing once the period is over', () => {
  const cents = day => m.switchQuote(january(), BOTH, 'monthly', at(day)).refundCents
  // The time of day does not change the amount: the days are counted by their dates.
  assert.equal(cents('2027-01-20T00:00:01Z'), cents('2027-01-20T23:59:59Z'))
  // It goes down by the day, from the whole payment on the day it was made to nothing on the renewal day.
  assert.equal(cents('2027-01-01T04:00:00Z'), 9900)
  assert.equal(cents('2027-01-02T04:00:00Z'), Math.round(9900 * 30 / 31))
  assert.equal(cents('2027-01-31T04:00:00Z'), Math.round(9900 * 1 / 31))
  assert.equal(cents('2027-02-01T01:00:00Z'), 0)
  assert.equal(cents('2027-02-03T01:00:00Z'), 0, 'a renewal that is late gives nothing back of the period that is over')
  let last = Infinity
  for (let day = 1; day <= 31; day++) {
    const now = cents(`2027-01-${String(day).padStart(2, '0')}T12:00:00Z`)
    assert.ok(now <= last && now >= 0 && now <= 9900, `day ${day}`)
    last = now
  }
})

test('what was already given back is not given back twice', () => {
  const now = at('2027-01-20T09:00:00Z')
  // Refunded in full by staff (the four paying customers of 29 December 2026 are like this): nothing is left.
  const gone = m.switchQuote(january([{ id: 1, amountCents: 9900, refundedCents: 9900, paidAt: '2027-01-01T03:00:00Z' }]), BOTH, 'monthly', now)
  assert.equal(gone.refundCents, 0)
  assert.deepEqual(gone.refunds, [])
  assert.equal(gone.chargeCents, full(BOTH, 'monthly'), 'the new plans are still charged in full')
  // Refunded in part: the unused share of what is left.
  const part = m.switchQuote(january([{ id: 1, amountCents: 9900, refundedCents: 4000, paidAt: '2027-01-01T03:00:00Z' }]), BOTH, 'monthly', now)
  assert.equal(part.refundCents, Math.round(5900 * 12 / 31))
  // More given back than paid (should never happen) is read as nothing left, not as a negative refund.
  const over = m.switchQuote(january([{ id: 1, amountCents: 9900, refundedCents: 12000, paidAt: '2027-01-01T03:00:00Z' }]), BOTH, 'monthly', now)
  assert.equal(over.refundCents, 0)
})

test('a payment for a bigger plan made halfway covers the days from that day on', () => {
  // $99 on 1 January, then $50 more on 16 January for a bigger plan. Switched on 20 January.
  const facts = january([
    { id: 1, amountCents: 9900, refundedCents: 0, paidAt: '2027-01-01T03:00:00Z' },
    { id: 2, amountCents: 5000, refundedCents: 0, paidAt: '2027-01-16T10:00:00Z' }
  ])
  const q = m.switchQuote(facts, BOTH, 'monthly', at('2027-01-20T09:00:00Z'))
  assert.deepEqual(q.refunds, [{ paymentId: 1, cents: 3832 }, { paymentId: 2, cents: Math.round(5000 * 12 / 16) }])
  assert.equal(q.refundCents, 3832 + 3750)
  // Each payment gives back at most itself.
  for (const r of q.refunds) assert.ok(r.cents <= facts.payments.find(p => p.id === r.paymentId).amountCents)
  // A payment with nothing to give back is not listed: no refund of nothing is asked of Stripe.
  const late = m.switchQuote(facts, BOTH, 'monthly', at('2027-02-01T01:00:00Z'))
  assert.deepEqual(late.refunds, [])
})

test('a yearly plan: the unused days of the year, and the next payment a year later when the new plans are yearly', () => {
  const facts = { plan: 'starter', cycle: 'yearly', trial: false, periodStart: '2026-07-01T00:00:00Z', periodEnd: '2027-07-01T00:00:00Z', payments: [{ id: 7, amountCents: 46800, refundedCents: 0, paidAt: '2026-07-01T00:05:00Z' }] }
  const now = at('2027-01-01T08:00:00Z')
  const yearly = m.switchQuote(facts, { scan: 'starter', content: null, social: false }, 'yearly', now)
  assert.equal(yearly.totalDays, 365)
  assert.equal(yearly.unusedDays, 181)
  assert.equal(yearly.refundCents, Math.round(46800 * 181 / 365))
  assert.equal(yearly.chargeCents, m.MODULES.scan.yearly.starter * 12 * 100, 'twelve months at once')
  assert.equal(yearly.nextPaymentAt.slice(0, 10), '2028-01-01')
  // The customer may change the billing cycle at the switch: yearly plan, monthly modules.
  const monthly = m.switchQuote(facts, { scan: 'starter', content: null, social: false }, 'monthly', now)
  assert.equal(monthly.chargeCents, m.MODULES.scan.monthly.starter * 100)
  assert.equal(monthly.refundCents, yearly.refundCents, 'the refund does not depend on what is picked')
  assert.equal(monthly.nextPaymentAt.slice(0, 10), '2027-02-01')
})

test('in a free trial nothing is charged and nothing is refunded: the trial ends on the same day', () => {
  const facts = { plan: 'growth', cycle: 'monthly', trial: true, periodStart: '2026-12-28T05:00:00Z', periodEnd: '2027-01-04T05:00:00Z', payments: [] }
  const q = m.switchQuote(facts, BOTH, 'monthly', at('2026-12-30T09:00:00Z'))
  assert.equal(q.trial, true)
  assert.equal(q.chargeCents, 0)
  assert.equal(q.refundCents, 0)
  assert.deepEqual(q.refunds, [])
  // The first payment is for the new plans, on the day the trial was always going to end.
  assert.equal(q.nextPaymentAt, facts.periodEnd)
  assert.equal(q.nextPaymentCents, full(BOTH, 'monthly'))
  // A payment listed by mistake on a trial is never refunded.
  const odd = m.switchQuote({ ...facts, payments: [{ id: 3, amountCents: 9900, refundedCents: 0, paidAt: '2026-12-28T05:00:00Z' }] }, BOTH, 'monthly', at('2026-12-30T09:00:00Z'))
  assert.equal(odd.refundCents, 0)
})

test('a "first payment only" code on a trial lowers the first payment of the new plans, and only that one', () => {
  const half = { kind: 'percent', percentOff: 50, amountOffCents: null, duration: 'once', durationMonths: null, endsAt: null }
  const facts = { plan: 'growth', cycle: 'monthly', trial: true, periodStart: '2026-12-28T05:00:00Z', periodEnd: '2027-01-04T05:00:00Z', payments: [], firstPaymentDiscount: half }
  const q = m.switchQuote(facts, BOTH, 'monthly', at('2026-12-30T09:00:00Z'))
  assert.equal(q.nextPaymentCents, full(BOTH, 'monthly') / 2)
  assert.equal(q.chargeCents, 0)
  // A paying customer's code ends with the old plan: the new plans are charged in full today.
  const paying = m.switchQuote({ ...january(), firstPaymentDiscount: half }, BOTH, 'monthly', at('2027-01-20T09:00:00Z'))
  assert.equal(paying.chargeCents, full(BOTH, 'monthly'))
  assert.equal(paying.nextPaymentCents, full(BOTH, 'monthly'))
})

// ---------- Until when ----------

test('the offer runs for 30 days from the notice, and the last day is a date', () => {
  assert.equal(m.SWITCH_OFFER_DAYS, 30)
  assert.equal(m.switchDeadline('2027-01-05T10:30:00Z'), '2027-02-04T00:00:00.000Z')
  // Whatever the time of day the notice went out, the last day is the same date.
  assert.equal(m.switchDeadline('2027-01-05T00:00:00Z'), m.switchDeadline('2027-01-05T23:59:59Z'))
  assert.equal(m.switchDeadline(null), null)
  assert.equal(m.switchDeadline(undefined), null)
})

test('who has the offer: a running old plan, while the new plans can be bought, until the last day is over everywhere', () => {
  const old = { billing_model: 'plan', status: 'active', switch_notice_at: '2027-01-05T10:30:00Z' }
  const state = (row, buyable, now) => m.switchOfferState(row, buyable, at(now))
  assert.equal(state(old, true, '2027-01-05T11:00:00Z'), 'open')
  assert.equal(state(old, true, '2027-02-04T23:59:00Z'), 'open', 'the whole last day')
  // The last day is still running in Honolulu half a day after it ended in UTC.
  assert.equal(state(old, true, '2027-02-05T11:59:00Z'), 'open')
  assert.equal(state(old, true, '2027-02-05T12:00:00Z'), 'ended')
  assert.equal(state(old, true, '2027-03-01T00:00:00Z'), 'ended')
  // Before the notice the offer has no end: the owner tries the switch on the live website first.
  assert.equal(state({ billing_model: 'plan', status: 'trialing', switch_notice_at: null }, true, '2030-01-01T00:00:00Z'), 'open')
  assert.equal(state({ billing_model: 'plan', status: 'trialing' }, true, '2027-01-05T11:00:00Z'), 'open')
  assert.equal(state({ billing_model: 'plan', status: 'past_due' }, true, '2027-01-05T11:00:00Z'), 'open', 'the page then asks for the card first')
  // Nothing to offer: the new plans are not on sale here, the account has them already, or has no running plan.
  assert.equal(state(old, false, '2027-01-05T11:00:00Z'), 'none')
  assert.equal(state({ ...old, billing_model: 'modules' }, true, '2027-01-05T11:00:00Z'), 'none')
  assert.equal(state({ ...old, status: 'canceled' }, true, '2027-01-05T11:00:00Z'), 'none')
  assert.equal(state({ ...old, status: 'free' }, true, '2027-01-05T11:00:00Z'), 'none')
  assert.equal(state(null, true, '2027-01-05T11:00:00Z'), 'none')
})

// ---------- What the request must carry ----------

test('a switch is refused without the tick, the wording agreed to, or the two amounts the customer read', () => {
  const good = { modules: BOTH, cycle: 'monthly', agreed: true, termsVersion: m.SWITCH_TERMS_VERSION, chargeCents: 4800, refundCents: 3832 }
  assert.ok(m.planSwitchSchema.safeParse(good).success)
  assert.ok(m.planSwitchSchema.safeParse({ ...good, refundCents: 0 }).success, 'nothing to refund is an amount too')
  const refused = body => assert.ok(!m.planSwitchSchema.safeParse(body).success, JSON.stringify(body))
  refused({ ...good, agreed: false })
  refused({ ...good, agreed: 'yes' })
  for (const key of Object.keys(good)) { const { [key]: _, ...rest } = good; refused(rest) }
  refused({ ...good, chargeCents: -1 })
  refused({ ...good, refundCents: 38.32 })
  refused({ ...good, chargeCents: '4800' })
  refused({ ...good, cycle: 'weekly' })
  refused({ ...good, termsVersion: '' })
  const tick = m.planSwitchSchema.safeParse({ ...good, agreed: false })
  assert.match(tick.error.issues[0].message, /tick the box/)
})

// ---------- The order the money moves in ----------

test('the server: agreement first, then the charge, then the refund; a refused card changes nothing', () => {
  const s = read('server/services/billing/switch.ts')
  const body = s.slice(s.indexOf('export async function switchToModules'))
  const order = ['switchQuote(facts, agreed.modules, agreed.cycle)', "from('plan_switches').insert(", 'chargeOnStripe(ws.accountId', 'refundInvoice(payment.invoiceId', "status: failures.length ? 'refund_owed' : 'done'", 'alertRefundOwed(', 'emailSwitched(']
  const places = order.map(part => body.indexOf(part))
  places.forEach((place, i) => assert.ok(place >= 0, `has: ${order[i]}`))
  assert.deepEqual([...places].sort((a, b) => a - b), places, 'in this order')
  // The amounts are worked out again and compared with what the customer read, before anything is stored or charged.
  assert.match(body, /quote\.chargeCents !== agreed\.chargeCents \|\| quote\.refundCents !== agreed\.refundCents/)
  assert.ok(body.indexOf('quote.chargeCents !== agreed.chargeCents') < body.indexOf("from('plan_switches').insert("))
  assert.match(body, /agreed\.termsVersion !== SWITCH_TERMS_VERSION/)
  assert.match(body, /if \(!SWITCH_IN_DATABASE \|\| !modulesBuyable\(\)\) throw notYet\(\)/)
  // A charge that fails closes the agreement as failed and answers the error: the refund step is never reached.
  assert.match(body, /catch \(err\) \{\s*await finish\(\{ status: 'failed'[^]*?throw err\s*\}/)
  // Stripe: nothing taken off for the old period (it is refunded instead), the whole change refused when the card is.
  assert.match(s, /proration_behavior: 'none'/)
  assert.match(s, /payment_behavior: 'error_if_incomplete'/)
  assert.match(s, /if \(trialEnd\) change\.trial_end = trialEnd\s*else change\.billing_cycle_anchor = \{ type: 'now' \}/)
  // Pressing twice never charges or refunds twice.
  assert.match(s, /idempotencyKey: `plan-switch:\$\{switchId\}`/)
  assert.match(s, /idempotencyKey: `switch-refund:\$\{switchId\}:\$\{payment\.id\}`/)
  // The refund is asked for each payment's own unused part, never a round sum.
  assert.match(body, /for \(const part of quote\.refunds\)/)
  // The confirmation email can never undo a switch.
  assert.match(body, /emailSwitched\([^]*?\.catch\(/)
})

test('the database change only adds, and the code waits for it', () => {
  const file = 'supabase/migrations/20270212000100_plan_switch.sql'
  assert.ok(existsSync(file))
  const sql = read(file).replace(/--.*$/gm, '')
  assert.match(sql, /alter table public\.subscriptions\s+add column (if not exists )?switch_notice_at timestamptz/)
  assert.match(sql, /create table (if not exists )?public\.plan_switches/)
  assert.match(sql, /unique index (if not exists )?plan_switches_one_at_a_time[^;]*where status = 'started'/)
  assert.match(sql, /alter table public\.plan_switches enable row level security/)
  // ("on delete cascade" is what happens to an agreement when its account is deleted: not a statement.)
  assert.ok(!/\b(drop|delete|truncate|update)\b/i.test(sql.replace(/on delete (cascade|set null)/g, '')), 'nothing is removed or changed')
  assert.ok(!/create policy/i.test(sql), 'only the server reads and writes the agreements')
  const standing = read('server/utils/standing.ts')
  assert.match(standing, /export const SWITCH_IN_DATABASE: boolean = (true|false)/)
  assert.match(standing, /SWITCH_NOTICE_COLUMN = \(SWITCH_IN_DATABASE \? ', switch_notice_at' : ''\)/)
  // No list of columns names the new column by itself: it comes through the constant, empty until the column exists.
  for (const f of ['server/services/account.service.ts', 'server/services/billing/switch.ts', 'server/services/trialReminder.service.ts']) {
    assert.match(read(f), /\$\{SWITCH_NOTICE_COLUMN\}/, f)
  }
})

test('the two routes: only a person who may change the plan, and the answer carries the new account', () => {
  const get = read('server/api/billing/switch.get.ts')
  const post = read('server/api/billing/switch.post.ts')
  for (const route of [get, post]) assert.match(route, /requireMember\(event, 'billing\.plan'\)/)
  assert.match(post, /rateLimit\(event, 'billing'/)
  assert.match(post, /validateBody\(event, planSwitchSchema\)/)
  assert.ok(post.indexOf('validateBody(event, planSwitchSchema)') < post.indexOf('switchToModules('))
  assert.match(post, /me: await getMe\(/)
})

// ---------- The page ----------

test('the switch page: the amounts come from the shared rules, the button waits for the tick, failures are red', () => {
  const page = read('app/pages/app/switch.vue')
  assert.match(page, /switchQuote\(facts\.value, pick\.value, cycle\.value\)/)
  assert.match(page, /termsVersion: SWITCH_TERMS_VERSION, chargeCents: q\.chargeCents, refundCents: q\.refundCents/)
  assert.match(page, /:disabled="!agreed \|\| busy"/)
  // A new pick is a new agreement.
  assert.match(page, /watch\(\[pick, cycle\], \(\) => \{ agreed\.value = false \}/)
  // No price and no amount is typed into the page.
  assert.ok(!/\$\d/.test(page.replace(/\$\{/g, '')), 'no dollar amount typed in')
  // Prices and plans never say "Beta" (the owner, 29 December 2026: the one exception to beta-before-new.mdc).
  assert.ok(!/tx\('Beta'\)/.test(page))
  assert.ok(!/tx\('New'\)/.test(page))
  // What did not work is red (red-notices.mdc).
  assert.match(page, /<p v-if="error" role="alert" class="[^"]*bg-rose-50[^"]*text-rose-700/)
  // The way back to staying is always there, and needs nothing.
  assert.match(page, /tx\('Stay on my current plan'\)/)
  // The terms name what cannot be undone, and what is kept.
  assert.match(page, /tx\('A switch cannot be undone: you cannot go back to the \{plan\} plan\.'/)
  assert.match(page, /usually arrives within 5 to 10 business days/)
  // The dashboard stays in the customer's language: links inside /app are plain NuxtLink.
  assert.match(page, /<NuxtLink to="\/app\/billing"/)
  const billing = read('app/pages/app/billing.vue')
  assert.ok(!/tx\('Beta'\)/.test(billing), 'no "Beta" on Plan & billing either')
  // The only way to the switch page is the button in the emails (the owner, 30 December 2026): no page and no menu
  // of the dashboard links to it.
  for (const file of ['app/pages/app/billing.vue', 'app/pages/app/index.vue', 'app/components/dash/SeoHome.vue', 'app/layouts/app.vue', 'app/utils/dashboard.ts']) {
    assert.ok(!/to="\/app\/switch"|to: '\/app\/switch'|navigateTo\('\/app\/switch'/.test(read(file)), `${file}: no link to the switch page`)
  }
  // The page lists what each size picked includes, so the customer reads what they get before agreeing.
  assert.match(page, /<template #details="\{ module, size \}">/)
  assert.match(page, /moduleFeatures\(module, size, tx\)/)
})

// ---------- The notice ----------

test('the notice goes once, only to customers on an old plan who pay through Stripe, and only once the new plans are live', () => {
  const s = read('server/services/planNotice.service.ts')
  assert.match(s, /\.eq\('billing_model', 'plan'\)\.in\('status', \['trialing', 'active', 'past_due'\]\)/)
  assert.match(s, /if \(stripeEnabled\(\)\) query = query\.eq\('provider', 'stripe'\)/)
  assert.match(s, /if \(!SWITCH_IN_DATABASE\) return 'The database change/)
  assert.match(s, /if \(!MODULE_PLANS_RELEASED\) return 'The new plans are not released/)
  // A real run stops at a blocker; a trial run sends nothing and marks nothing.
  assert.match(s, /if \(!dryRun\) \{\s*const blocker = planNoticeBlocker\(\)\s*if \(blocker\) throw/)
  assert.match(s, /if \(!dryRun && !await claim\(/)
  assert.match(s, /if \(dryRun\) continue\s*await sendPlanNoticeEmail\(/)
  // Marked in the step that takes it, and only while nobody else has: two runs cannot both send.
  assert.match(s, /update\(\{ switch_notice_at: at \}\)\s*\.eq\('user_id', accountId\)\.eq\('billing_model', 'plan'\)\.is\('switch_notice_at', null\)/)
  // Each of the four kinds of customer has its own paragraph.
  const mail = read('server/services/email.service.ts')
  for (const kind of ['paying', 'trial', 'paying-ending', 'trial-ending']) assert.ok(mail.includes(`'${kind}'`), kind)
  assert.match(mail, /\[Action required\] Important notice: new module plans start on \{date\}/)
  // Sending is a staff action of its own: a person who may manage subscriptions, the number they were shown, logged.
  const send = read('server/api/admin/subscriptions/switch-notice.post.ts')
  assert.match(send, /requireStaff\(event, 'subscriptions\.manage'\)/)
  assert.match(send, /if \(due !== expect\) throw/)
  assert.match(send, /logAdmin\(event, staff, 'plan_notice\.send'/)
  assert.ok(send.indexOf('if (board.blocker) throw') < send.indexOf('runPlanNotices()'))
  // It is the notice of the release day, whatever the hour it goes out: the day it names, the mark on the account
  // and the 30 days are counted from that day.
  assert.match(s, /const noticeAt = noticeMoment\(now, MODULE_RELEASE_DAY\)\s*const deadlineAt = switchDeadline\(noticeAt\)!/)
  assert.match(s, /if \(!dryRun && !await claim\(row\.user_id, noticeAt\)\) continue/)
  assert.match(s, /noticeFor\(row, \{ to, name \}, language, now, deadlineAt, `\$\{base\}\/app\/switch`, noticeAt\)/)
  assert.match(s, /startDate: day\(noticeAt, 'UTC'\)/)
})

// ---------- The emails that go out by themselves ----------

test('when the emails go out: the announcement from 18:00 on 30 December until the release, the notice from 23:59 on 31 December once released', () => {
  const DAY = '2027-01-01'
  const due = (when, released) => m.planMailDue(at(when), released, DAY)
  assert.equal(m.PLAN_ANNOUNCEMENT_FROM, '2026-12-30T10:00:00Z', '18:00 in Hong Kong')
  assert.equal(m.PLAN_NOTICE_FROM, '2026-12-31T15:59:00Z', '23:59 in Hong Kong')
  // Before 18:00 nothing, from 18:00 the announcement, and never the notice while the new plans are not released.
  assert.deepEqual(due('2026-12-30T09:59:59Z', false), { announce: false, notice: false })
  assert.deepEqual(due('2026-12-30T10:00:00Z', false), { announce: true, notice: false })
  assert.deepEqual(due('2026-12-31T14:00:00Z', false), { announce: true, notice: false })
  assert.deepEqual(due('2026-12-31T15:59:30Z', false), { announce: true, notice: false }, 'not released: no notice, whatever the time')
  // "Coming on 1 January" is never sent on 1 January (Hong Kong), released or not.
  assert.deepEqual(due('2026-12-31T16:00:00Z', false), { announce: false, notice: false })
  // Released at about 23:00: the announcement stops at once, the notice waits for 23:59.
  assert.deepEqual(due('2026-12-31T15:05:00Z', true), { announce: false, notice: false })
  assert.deepEqual(due('2026-12-31T15:58:59Z', true), { announce: false, notice: false })
  assert.deepEqual(due('2026-12-31T15:59:00Z', true), { announce: false, notice: true })
  assert.deepEqual(due('2027-01-02T00:00:00Z', true), { announce: false, notice: true }, 'an email that failed is made up')
  assert.deepEqual(due('2027-01-03T16:00:00Z', true), { announce: false, notice: false }, 'and then the job is done')
  // The day on the account: never before the release day, so the last day is 31 January for everybody.
  assert.equal(m.noticeMoment(at('2026-12-31T15:59:20Z'), DAY), '2027-01-01T00:00:00.000Z')
  assert.equal(m.switchDeadline(m.noticeMoment(at('2026-12-31T15:59:20Z'), DAY)).slice(0, 10), '2027-01-31')
  assert.equal(m.noticeMoment(at('2027-01-02T03:00:00Z'), DAY), '2027-01-02T03:00:00.000Z')
  // The first follow-up is then on 8 January, and the offer is open from the minute the notice goes out.
  const told = { billing_model: 'plan', status: 'active', switch_notice_at: '2027-01-01T00:00:00.000Z' }
  assert.equal(m.switchOfferState(told, true, at('2026-12-31T15:59:30Z')), 'open')
  assert.equal(m.switchReminderDue(told, at('2026-12-31T15:59:30Z')), null)
  assert.deepEqual(m.switchReminderDue(told, at('2027-01-08T01:10:00Z')), { day: 7, last: false })
})

test('the announcement goes once to everybody, by itself, and never after the release', () => {
  const s = read('server/services/planNotice.service.ts')
  const part = s.slice(s.indexOf('// ---------- The early announcement'), s.indexOf('// ---------- The follow-ups ----------'))
  assert.ok(part.length > 1000)
  // Nothing without the column, after the release, before its time, or without an address for the links.
  const blocker = part.slice(part.indexOf('export function planAnnouncementBlocker'), part.indexOf('export function planNewsLiveBlocker'))
  assert.match(blocker, /if \(!SWITCH_ANNOUNCEMENT_IN_DATABASE\) return /)
  assert.match(blocker, /if \(MODULE_PLANS_RELEASED\) return /)
  assert.match(blocker, /if \(!planMailDue\(now, MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY\)\.announce\) return /)
  assert.match(blocker, /if \(!jobSiteUrl\(\)\) return /)
  assert.match(part, /if \(!SWITCH_ANNOUNCEMENT_IN_DATABASE \|\| \(!dryRun && result\.skipped\)\) return result/)
  // Only accounts that have not had it. A customer is on a running old plan paid through Stripe, like the notice;
  // one whose plan ends before the release day reads the news without "you can switch from that day".
  assert.match(part, /\.is\('switch_announced_at', null\)/)
  assert.match(part, /RUNNING\.includes\(row\.status\) && row\.billing_model === 'plan' && isPlanId\(row\.plan\) && \(!stripeEnabled\(\) \|\| row\.provider === 'stripe'\)/)
  assert.match(part, /customers: rows\.filter\(row => onOldPlan\(row\) && !endsBeforeRelease\(row\)\)/)
  assert.match(part, /others: rows\.filter\(row => !RUNNING\.includes\(row\.status\) \|\| \(onOldPlan\(row\) && endsBeforeRelease\(row\)\)\)/)
  // Everybody else: only the logins a broadcast may go to (confirmed, not suspended, not unsubscribed).
  assert.match(part, /db\.rpc\('broadcast_audience'\)/)
  assert.match(part, /broadcastUnsubscribeUrl\(site, token\)/)
  // Marked in the step that takes it, only while nobody else has; an email that could not be sent takes the mark off.
  assert.match(part, /update\(\{ switch_announced_at: at \}\)\s*\.eq\('user_id', accountId\)\.is\('switch_announced_at', null\)/)
  assert.match(part, /if \(!dryRun && !await claimAnnounced\(accountId, at\)\) return/)
  assert.match(part, /if \(!dryRun\) await unclaimAnnounced\(accountId, at\)/)
  // A trial run sends nothing.
  assert.match(part, /if \(!dryRun\) await sendPlanAnnouncementEmail\(undefined, mail, language\)/)
  assert.match(part, /if \(!dryRun\) await sendPlanNewsEmail\(undefined, newsFor\(reader, site\), reader\.language\)/)
  // The short email of the release day: those who had the announcement and have no running plan, once.
  const live = part.slice(part.indexOf('export async function runPlanNewsLive'), part.indexOf('async function announcementBoard'))
  assert.match(live, /\.not\('switch_announced_at', 'is', null\)\.is\('switch_notice_at', null\)/)
  assert.match(live, /filter\(row => !RUNNING\.includes\(row\.status\)\)/)
  assert.match(live, /update\(\{ switch_notice_at: at \}\)\s*\.eq\('user_id', reader\.userId\)\.is\('switch_notice_at', null\)\.not\('status', 'in', /)
  assert.match(live, /if \(dryRun\) continue\s*await sendPlanNewsLiveEmail\(/)
  assert.match(part, /const blocker = planNoticeBlocker\(\)\s*if \(blocker\) return blocker\s*if \(!planMailDue\(now, MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY\)\.notice\) return /)

  // The database change only adds one column, and the code waits for it.
  const file = 'supabase/migrations/20270216000100_switch_announcement.sql'
  assert.ok(existsSync(file))
  assert.match(read(file).replace(/--.*$/gm, ''), /^\s*alter table public\.subscriptions add column switch_announced_at timestamptz;\s*$/)
  assert.match(read('server/utils/standing.ts'), /export const SWITCH_ANNOUNCEMENT_IN_DATABASE: boolean = (true|false)/)

  // The timed job: every minute, and it asks the time rules what to send. Never a real run on a developer's computer.
  const crons = JSON.parse(read('vercel.json')).crons
  assert.ok(crons.some(c => c.path === '/api/cron/plan-mail' && c.schedule === '* * * * *'))
  assert.match(read('server/api/cron/[task].get.ts'), /'plan-mail': 'billing:planMail'/)
  const task = read('server/tasks/billing/planMail.ts')
  assert.match(task, /meta: \{ name: 'billing:planMail'/)
  assert.match(task, /if \(import\.meta\.dev && !dryRun\) return \{ result: \{ skipped: /)
  assert.match(task, /const due = planMailDue\(Date\.now\(\), MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY\)/)
  assert.match(task, /announcements: due\.announce \? await runPlanAnnouncements\(\) : null/)
  assert.match(task, /notices: due\.notice \? await runPlanNotices\(\) : null/)
  assert.match(task, /news: due\.notice \? await runPlanNewsLive\(\) : null/)
})

test('the announcement emails: no button before the release, the price cards button on the day, an unsubscribe link for people without a plan', () => {
  const mail = read('server/services/email.service.ts')
  const cut = (from, to) => mail.slice(mail.indexOf(from), mail.indexOf(to, mail.indexOf(from) + 1))
  const customer = cut('export async function sendPlanAnnouncementEmail', 'export interface PlanNewsMail')
  assert.match(customer, /Coming on \{date\}: SEO & GEO Scan and AI Content as separate plans, at lower prices/)
  assert.match(customer, /What happens next/)
  assert.ok(!/mailButton\(/.test(customer), 'the switch page is not open yet')
  const news = cut('export async function sendPlanNewsEmail', 'export async function sendPlanNewsLiveEmail')
  assert.match(news, /The new plans go on sale on \{date\}\. We will email you that day with a link to the new price cards\./)
  assert.ok(!/mailButton\(/.test(news), 'the price page still shows the old prices')
  assert.ok(!/What this means for you|What happens next/.test(news))
  const live = cut('export async function sendPlanNewsLiveEmail', 'export async function sendPlanNoticeEmail')
  assert.match(live, /Let me see the price cards/)
  assert.match(live, /mailButton\(m\.pricingUrl, /)
  // Both emails to people without a plan say why they get it and how to stop.
  for (const part of [news, live]) assert.match(part, /planNewsFooter\(lang, m\.unsubscribeUrl\)/)
  assert.match(mail, /'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'/)
  // Our logo is in the top left corner of every email about the new plans (the owner, 30 December 2026).
  const reminder = cut('export async function sendPlanReminderEmail', 'export interface PlanSwitchedMail')
  const notice = cut('export async function sendPlanNoticeEmail', 'export interface PlanReminderMail')
  for (const part of [customer, news, live, notice, reminder]) assert.match(part, /padding:24px;color:#1f2430">\s+\$\{mailLogo\(\)\}\s+\$\{p\(hello\)\}/)
  assert.match(mail, /const mailLogo = \(\) => \{\s*const site = jobSiteUrl\(\)\s*return site \? `<div style="margin:0 0 24px">\$\{emailLogoHtml\(site\)\}<\/div>` : ''/)
  const company = read('shared/utils/company.ts')
  assert.match(company, /emailLogo: \{ path: '\/email-logo\.png', width: 140, height: 20 \}/)
  assert.match(company, /<img src="\$\{home\}\$\{path\}" width="\$\{width\}" height="\$\{height\}" alt="\$\{COMPANY\.name\}"/)
  assert.ok(existsSync('public/email-logo.png'))
  // The notice says it follows the announcement only to a customer who had it.
  assert.match(mail, /m\.announced\s*\? [\s\S]{0,40}'Following up on our earlier announcement: /)
  // Staff see when it goes out and how many are still due, and can list them without sending.
  const page = read('app/pages/admin/subscriptions/switch.vue')
  assert.match(page, /board\.announcement\.customersDue/)
  assert.match(page, /query: \{ announcement: 1 \}/)
  const get = read('server/api/admin/subscriptions/switch.get.ts')
  assert.ok(get.indexOf("requireStaff(event, 'subscriptions.manage')") < get.indexOf('runPlanAnnouncements({ dryRun: true })'))
})

// ---------- The follow-ups ----------

// The notice went out on 10 January 2027, so the last day to switch is 9 February (30 days later).
const NOTICE = '2027-01-10T04:00:00Z'
const onDay = (day, time = '01:10:00') => at(new Date(Date.UTC(2027, 0, 10 + day)).toISOString().slice(0, 11) + time + 'Z')
const told = (remindedOnDay = null) => ({ switch_notice_at: NOTICE, switch_reminded_at: remindedOnDay === null ? null : new Date(onDay(remindedOnDay)).toISOString() })

test('the follow-ups: every 7 days (day 7, 14, 21 and 28), and one very last time on the last day', () => {
  assert.equal(m.SWITCH_REMINDER_EVERY_DAYS, 7)
  assert.equal(m.switchDeadline(NOTICE).slice(0, 10), '2027-02-09')
  // An account that never acts, with the job running every day: which day it is written to, and which email it is.
  const sent = []
  let row = told()
  for (let day = 0; day <= 40; day++) {
    const due = m.switchReminderDue(row, onDay(day))
    if (!due) continue
    sent.push([day, due.day, due.last])
    row = told(day)
  }
  assert.deepEqual(sent, [[7, 7, false], [14, 14, false], [21, 21, false], [28, 28, false], [30, 30, true]])
  // The last one goes out on the day the email names as the last day.
  assert.equal(new Date(onDay(30)).toISOString().slice(0, 10), m.switchDeadline(NOTICE).slice(0, 10))
})

test('the follow-ups: nobody gets the same one twice, and the time of day does not matter', () => {
  // The job runs three times a morning: the second and third run find nothing left to send.
  assert.deepEqual(m.switchReminderDue(told(), onDay(7, '01:10:00')), { day: 7, last: false })
  assert.equal(m.switchReminderDue(told(7), onDay(7, '05:10:00')), null)
  assert.equal(m.switchReminderDue(told(7), onDay(7, '09:10:00')), null)
  assert.equal(m.switchReminderDue(told(30), onDay(30, '09:10:00')), null, 'the last one goes once too')
  // Days are counted by their dates: a notice sent late in the evening and a job early in the morning are 7 days apart.
  const late = { switch_notice_at: '2027-01-10T23:50:00Z', switch_reminded_at: null }
  assert.equal(m.switchReminderDue(late, at('2027-01-16T23:59:00Z')), null, 'day 6')
  assert.deepEqual(m.switchReminderDue(late, at('2027-01-17T00:05:00Z')), { day: 7, last: false })
  // Nothing before day 7, nothing between two follow-ups, nothing once the offer is over.
  for (const day of [0, 1, 6]) assert.equal(m.switchReminderDue(told(), onDay(day)), null, `day ${day}`)
  for (const day of [9, 13, 16, 20, 23, 27]) assert.equal(m.switchReminderDue(told(), onDay(day)), null, `day ${day}`)
  for (const day of [31, 32, 60]) assert.equal(m.switchReminderDue(told(), onDay(day)), null, `day ${day}`)
  // No notice, or one that cannot be read: nothing.
  assert.equal(m.switchReminderDue({ switch_notice_at: null }, onDay(7)), null)
  assert.equal(m.switchReminderDue({ switch_notice_at: 'not a date' }, onDay(7)), null)
  assert.equal(m.switchReminderDue(null, onDay(7)), null)
})

test('the follow-ups: a day the job could not send is made up the next day, never later, and the last one only on the last day', () => {
  assert.deepEqual(m.switchReminderDue(told(), onDay(8)), { day: 7, last: false }, 'a day late')
  assert.equal(m.switchReminderDue(told(), onDay(9)), null, 'two days late: the next one is close enough')
  // Made up on day 8, then the next one on its own day.
  assert.equal(m.switchReminderDue(told(8), onDay(8, '05:10:00')), null)
  assert.deepEqual(m.switchReminderDue(told(8), onDay(14)), { day: 14, last: false })
  // The one of day 28 made up on day 29, and the last one still goes out the day after.
  assert.deepEqual(m.switchReminderDue(told(21), onDay(29)), { day: 28, last: false })
  assert.deepEqual(m.switchReminderDue(told(29), onDay(30)), { day: 30, last: true })
  // "The last day is 9 February" is never sent on 10 February.
  assert.equal(m.switchReminderDue(told(28), onDay(31)), null)
})

test('the follow-ups go only to customers who have not acted, by themselves, and only once the database remembers them', () => {
  const s = read('server/services/planNotice.service.ts')
  const sender = s.slice(s.indexOf('// ---------- The follow-ups ----------'))
  // Still on an old plan, not set to end, told, and through Stripe, like the notice.
  assert.match(sender, /\.eq\('billing_model', 'plan'\)\.in\('status', \['trialing', 'active', 'past_due'\]\)\.eq\('cancel_at_period_end', false\)/)
  assert.match(sender, /\.gte\('switch_notice_at', /)
  assert.match(sender, /if \(stripeEnabled\(\)\) query = query\.eq\('provider', 'stripe'\)/)
  assert.match(sender, /switchOfferState\(row, true, now\) === 'open'/)
  assert.match(sender, /const reminder = switchReminderDue\(row, now\)/)
  // Nothing without the column, and a real run stops at what stops the notice (the new plans are not live, no address).
  assert.match(sender, /if \(!SWITCH_REMINDERS_IN_DATABASE\) return 'The database change for the follow-up emails is not applied yet\.'\s*return planNoticeBlocker\(\)/)
  assert.match(sender, /if \(!SWITCH_REMINDERS_IN_DATABASE \|\| \(!dryRun && result\.skipped\)\) return result/)
  // A trial run sends nothing and marks nothing.
  assert.match(sender, /if \(!dryRun && !await claimReminder\(row, at\)\) continue/)
  assert.match(sender, /if \(dryRun\) continue\s*await sendPlanReminderEmail\(/)
  // Marked in the step that takes it, only while the mark is still the one that was read, and only while the
  // account has not acted meanwhile. An email that could not be sent puts the mark back.
  assert.match(sender, /update\(\{ switch_reminded_at: at \}\)\s*\.eq\('user_id', row\.user_id\)\.eq\('billing_model', 'plan'\)\.eq\('cancel_at_period_end', false\)\.eq\('switch_notice_at', row\.switch_notice_at\)/)
  assert.match(sender, /row\.switch_reminded_at \? update\.eq\('switch_reminded_at', row\.switch_reminded_at\) : update\.is\('switch_reminded_at', null\)/)
  assert.match(sender, /if \(!dryRun\) await unclaimReminder\(row, at\)/)
  assert.match(sender, /update\(\{ switch_reminded_at: row\.switch_reminded_at \?\? null \}\)\s*\.eq\('user_id', row\.user_id\)\.eq\('switch_reminded_at', at\)/)
  // The email names the customer's own last day and the day their notice went out.
  assert.match(sender, /const deadlineAt = switchDeadline\(row\.switch_notice_at\)!/)
  assert.match(sender, /noticeFor\(row, \{ to, name \}, language, now, deadlineAt, `\$\{base\}\/app\/switch`, row\.switch_notice_at\)/)

  // The database change only adds one column, and the code waits for it.
  const file = 'supabase/migrations/20270215000100_switch_reminders.sql'
  assert.ok(existsSync(file))
  const sql = read(file).replace(/--.*$/gm, '')
  assert.match(sql, /^\s*alter table public\.subscriptions add column switch_reminded_at timestamptz;\s*$/)
  const standing = read('server/utils/standing.ts')
  assert.match(standing, /export const SWITCH_REMINDERS_IN_DATABASE: boolean = (true|false)/)
  assert.match(standing, /SWITCH_REMINDED_COLUMN = \(SWITCH_REMINDERS_IN_DATABASE \? ', switch_reminded_at' : ''\)/)
  assert.match(sender, /\$\{SWITCH_REMINDED_COLUMN\}/)

  // A timed job of its own, a few times each morning in Asia, so a run that failed is made up the same day.
  const crons = JSON.parse(read('vercel.json')).crons
  assert.ok(crons.some(c => c.path === '/api/cron/switch-remind' && /^\d+ \d+(,\d+)+ \* \* \*$/.test(c.schedule)), 'a few times a day')
  assert.match(read('server/api/cron/[task].get.ts'), /'switch-remind': 'billing:switchRemind'/)
  const task = read('server/tasks/billing/switchRemind.ts')
  assert.match(task, /meta: \{ name: 'billing:switchRemind'/)
  // On a developer's computer it only runs when asked for: local and live share one database.
  assert.match(task, /if \(import\.meta\.dev && asked === undefined\) return \{ result: \{ skipped: /)
  assert.match(task, /await runSwitchReminders\(\{ dryRun: asked === true \}\)/)
})

test('the follow-up email: two wordings, the paragraph of the notice, and the customer\'s own last day', () => {
  const mail = read('server/services/email.service.ts')
  const send = mail.slice(mail.indexOf('export async function sendPlanReminderEmail'), mail.indexOf('export interface PlanSwitchedMail'))
  assert.match(send, /\[Action required\] Reminder: you can switch to the new plans until \{deadline\}/)
  assert.match(send, /\[Action required\] Last reminder: \{deadline\} is the last day to switch to the new plans/)
  assert.match(send, /This is our last reminder\. After \{deadline\} the offer to switch is closed\./)
  assert.match(send, /We will remind you again before the offer ends on \{deadline\}\./)
  // What it means for this customer is said in the notice's own words, as they stand on the day of the follow-up.
  assert.match(send, /const choice = planNoticeChoice\(lang, m\)/)
  // The button and the link go to the switch page.
  assert.match(send, /mailButton\(m\.switchUrl, button\)/)
  // Staff see how many customers the follow-ups are for, and can list who is due one today without sending.
  const page = read('app/pages/admin/subscriptions/switch.vue')
  assert.match(page, /board\.followUps\.waiting/)
  assert.match(page, /query: \{ followUps: 1 \}/)
  const get = read('server/api/admin/subscriptions/switch.get.ts')
  assert.match(get, /followUps: query\.followUps === '1' \? await runSwitchReminders\(\{ dryRun: true \}\) : null/)
  assert.ok(get.indexOf("requireStaff(event, 'subscriptions.manage')") < get.indexOf('runSwitchReminders({ dryRun: true })'))
})

console.log('\nAll plan switch tests passed.')
