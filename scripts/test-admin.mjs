// Checks the admin area's date ranges, money maths and role permissions. Run: node scripts/test-admin.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'admin-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/adminRange.ts'; export * from './shared/utils/staff.ts'; export { PLANS } from './shared/utils/plans.ts'; export { supportTopics } from './shared/utils/supportTopics.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  isDay, addDays, rangeDays, todayIn, isTimeZone, presetRange, previousRange, allowedBuckets, defaultBucket, trendBucket, ADMIN_PRESETS,
  netRevenueCents, monthlyValueCents, mrrCents, pctChange, PLANS,
  STAFF_ROLES, STAFF_ROLE_IDS, STAFF_PERMISSIONS, staffCan, isStaffRole,
  STAFF_INBOXES, defaultInboxes, staffInboxes, staffPermissions, supportTopics
} = await import(pathToFileURL(out).href)

// ---------- Days ----------
assert.equal(isDay('2026-12-08'), true)
assert.equal(isDay('2026-02-31'), false, 'a day that does not exist')
assert.equal(isDay('2026-2-3'), false)
assert.equal(isDay("2026-12-08'; drop table x"), false)
assert.equal(addDays('2026-12-31', 1), '2027-01-01')
assert.equal(addDays('2028-03-01', -1), '2028-02-29', 'leap year')
assert.equal(rangeDays({ from: '2026-12-01', to: '2026-12-01' }), 1, 'one day counts as one')
assert.equal(rangeDays({ from: '2026-12-01', to: '2026-12-31' }), 31)
// 20:00 UTC is already the next day in Hong Kong and still the same day in New York.
const evening = new Date('2026-12-07T20:00:00Z')
assert.equal(todayIn('Asia/Hong_Kong', evening), '2026-12-08')
assert.equal(todayIn('America/New_York', evening), '2026-12-07')
assert.equal(isTimeZone('Asia/Hong_Kong'), true)
assert.equal(isTimeZone('Mars/Olympus'), false)
assert.equal(isTimeZone("UTC'; drop table x"), false)
console.log('✓ days and time zones')

// ---------- Presets ----------
const today = '2026-12-08'
assert.deepEqual(presetRange('today', today), { from: today, to: today })
assert.deepEqual(presetRange('yesterday', today), { from: '2026-12-07', to: '2026-12-07' })
assert.deepEqual(presetRange('7d', today), { from: '2026-12-02', to: today }, '7 days including today')
assert.equal(rangeDays(presetRange('30d', today)), 30)
assert.equal(rangeDays(presetRange('90d', today)), 90)
assert.deepEqual(presetRange('month', today), { from: '2026-12-01', to: today })
assert.deepEqual(presetRange('last_month', today), { from: '2026-11-01', to: '2026-11-30' })
assert.deepEqual(presetRange('last_month', '2027-01-15'), { from: '2026-12-01', to: '2026-12-31' }, 'January looks back into last year')
assert.deepEqual(presetRange('last_month', '2028-03-31'), { from: '2028-02-01', to: '2028-02-29' }, 'February in a leap year')
assert.deepEqual(presetRange('year', today), { from: '2026-01-01', to: today })
assert.deepEqual(presetRange('12m', today), { from: '2026-01-01', to: today }, '12 calendar months, this one included')
assert.deepEqual(presetRange('12m', '2026-06-15'), { from: '2025-07-01', to: '2026-06-15' })
for (const p of ADMIN_PRESETS) {
  const r = presetRange(p.id, today)
  assert.ok(isDay(r.from) && isDay(r.to) && r.from <= r.to, `${p.id} gives a valid range`)
}
console.log('✓ presets')

// ---------- Compared with the period before ----------
assert.deepEqual(previousRange({ from: '2026-12-02', to: '2026-12-08' }), { from: '2026-11-25', to: '2026-12-01' }, 'same length, ending the day before')
assert.deepEqual(previousRange({ from: today, to: today }), { from: '2026-12-07', to: '2026-12-07' })
const nov = { from: '2026-11-01', to: '2026-11-30' }
assert.equal(rangeDays(previousRange(nov)), 30)
assert.equal(previousRange(nov).to, '2026-10-31')
console.log('✓ previous period')

// ---------- Day, week or month ----------
assert.equal(defaultBucket({ from: today, to: today }), 'day')
assert.equal(defaultBucket(presetRange('30d', today)), 'day')
assert.equal(defaultBucket(presetRange('90d', today)), 'week')
assert.equal(defaultBucket({ from: '2026-01-01', to: '2026-12-31' }), 'month')
assert.deepEqual(allowedBuckets({ from: today, to: today }), ['day'])
assert.deepEqual(allowedBuckets(presetRange('30d', today)), ['day', 'week'])
assert.deepEqual(allowedBuckets(presetRange('90d', today)), ['day', 'week', 'month'])
assert.deepEqual(allowedBuckets({ from: '2026-01-01', to: '2026-12-31' }), ['week', 'month'], 'a year is never shown day by day')
assert.deepEqual(allowedBuckets({ from: '2022-01-01', to: '2026-12-31' }), ['month'], 'five years only by month')
// The trend chart: a day or two is drawn hour by hour, anything longer the way the reports are grouped.
assert.equal(trendBucket({ from: today, to: today }, 'day'), 'hour')
assert.equal(trendBucket({ from: '2026-12-07', to: today }, 'day'), 'hour')
assert.equal(trendBucket({ from: '2026-12-06', to: today }, 'day'), 'day')
assert.equal(trendBucket(presetRange('90d', today), 'week'), 'week')
console.log('✓ grouping')

// ---------- Money ----------
assert.equal(netRevenueCents({ subscriptionCents: 14800, creditsCents: 4000, refundsCents: 2000 }), 16800, 'refunds are stored positive and subtracted')
assert.equal(netRevenueCents({ subscriptionCents: 0, creditsCents: 0, refundsCents: 5000 }), -5000, 'a period with only refunds is negative')
assert.equal(monthlyValueCents('growth', 'monthly'), PLANS.growth.monthly * 100)
assert.equal(monthlyValueCents('growth', 'yearly'), PLANS.growth.yearly * 100, 'a yearly plan counts as a twelfth of the year per month')
assert.equal(monthlyValueCents('growth', 'yearly') * 12, PLANS.growth.yearly * 12 * 100, 'which adds up to exactly what is charged per year')
const row = (plan, billingCycle, status, n, canceling = false) => ({ plan, billingCycle, status, n, canceling })
const subs = [
  row('starter', 'monthly', 'active', 2),            // 2 x 49
  row('growth', 'yearly', 'active', 1),              // 79
  row('agency', 'monthly', 'active', 1, true),       // 249, set to cancel
  row('growth', 'monthly', 'past_due', 1),           // 99, payment failed
  row('agency', 'yearly', 'trialing', 5),            // not paying yet
  row('starter', 'monthly', 'canceled', 9),
  row('starter', 'monthly', 'free', 100),
  row('gold', 'monthly', 'active', 3)                // an unknown plan is ignored, not a crash
]
assert.deepEqual(mrrCents(subs), { mrr: (98 + 79 + 249 + 99) * 100, atRisk: (249 + 99) * 100 })
assert.deepEqual(mrrCents([]), { mrr: 0, atRisk: 0 })
assert.equal(pctChange(150, 100), 50)
assert.equal(pctChange(50, 100), -50)
assert.equal(pctChange(0, 0), 0)
assert.equal(pctChange(100, 0), null, 'growth from nothing has no percentage')
assert.equal(pctChange(-50, -100), 50, 'a smaller loss is an improvement')
console.log('✓ net revenue, MRR and changes')

// ---------- Roles ----------
for (const role of STAFF_ROLE_IDS) {
  assert.ok(isStaffRole(role))
  assert.ok(staffCan(role, 'overview.view'), `${role} can open the admin area`)
  for (const p of STAFF_ROLES[role].permissions) assert.ok(STAFF_PERMISSIONS.includes(p), `${role}: ${p} is a real permission`)
}
assert.equal(isStaffRole('owner'), false, "a customer's team role is not a staff role")
for (const p of STAFF_PERMISSIONS) assert.ok(staffCan('super_admin', p), `super admin can ${p}`)
const only = (permission, roles) => assert.deepEqual(STAFF_ROLE_IDS.filter(r => staffCan(r, permission)).sort(), [...roles].sort(), `who can ${permission}`)
only('staff.manage', ['super_admin'])
only('audit.view', ['super_admin'])
only('refunds.issue', ['super_admin', 'accountant'])
only('revenue.view', ['super_admin', 'sales', 'accountant'])
only('revenue.export', ['super_admin', 'sales', 'accountant'])
only('subscriptions.manage', ['super_admin', 'sales', 'support'])
only('discounts.manage', ['super_admin', 'sales', 'marketing'])
only('customers.suspend', ['super_admin', 'support'])
only('articles.view', ['super_admin', 'marketing', 'support'])
only('articles.manage', ['super_admin', 'support'])
only('editor.view', ['super_admin', 'marketing'])
only('editor.manage', ['super_admin', 'marketing'])
only('costs.view', ['super_admin', 'accountant'])
only('marketing.view', ['super_admin', 'marketing'])
only('marketing.manage', ['super_admin', 'marketing'])
only('health.view', ['super_admin', 'support'])
only('health.manage', ['super_admin', 'support'])
only('security.view', [...STAFF_ROLE_IDS])
only('security.manage', [...STAFF_ROLE_IDS])
only('website.view', ['super_admin', 'marketing'])
only('website.manage', ['super_admin', 'marketing'])
assert.equal(staffCan('marketing', 'revenue.view'), false, 'marketing sees the Marketing report without revenue')
assert.equal(staffCan('sales', 'refunds.issue'), false, 'sales cannot refund')
assert.equal(staffCan('accountant', 'articles.view'), false, 'the accountant cannot read article content')
assert.equal(staffCan('marketing', 'billing.view'), false, "marketing cannot see a customer's payments")
assert.equal(staffCan('support', 'revenue.view'), false, 'support cannot see company revenue')
console.log('✓ roles and permissions')

// ---------- Inboxes ----------
const everyone = [...STAFF_ROLE_IDS]
only('inbox.view', everyone)
only('inbox.hello', ['super_admin', 'sales'])
only('inbox.support', ['super_admin', 'support'])
only('inbox.billing', ['super_admin', 'accountant'])
only('inbox.partners', ['super_admin', 'marketing'])
only('inbox.careers', ['super_admin'])
// One email to every registered user (Inbox → Broadcasts) is not a mailbox: it has a permission of its own.
only('broadcast.send', ['super_admin', 'marketing'])
assert.ok(staffPermissions('marketing', []).includes('broadcast.send'), 'broadcasts do not depend on having a mailbox')
assert.ok(!staffPermissions('sales', ['hello', 'partners']).includes('broadcast.send'), 'reading a mailbox does not let anyone email every user')
// Every address a customer can pick on the help bubble has an inbox, so no question lands where nobody can read it.
for (const t of supportTopics) assert.ok(STAFF_INBOXES.some(i => i.email === t.email), `${t.email} has an inbox`)
// A role's own mailbox, when a super admin has not picked any.
assert.deepEqual(staffInboxes('sales'), ['hello'])
assert.deepEqual(staffInboxes('support'), ['support'])
assert.deepEqual(staffInboxes('accountant'), ['billing'])
assert.deepEqual(staffInboxes('marketing'), ['partners'])
assert.deepEqual(staffInboxes('super_admin'), ['hello', 'support', 'billing', 'partners', 'careers'])
assert.deepEqual(staffInboxes('super_admin', []), staffInboxes('super_admin'), 'a super admin always reads all five')
// Picked by hand: exactly that list, in the usual order, and nothing unknown gets through.
assert.deepEqual(staffInboxes('sales', ['billing', 'hello']), ['hello', 'billing'])
assert.deepEqual(staffInboxes('support', []), [], 'an empty pick means no inbox at all')
assert.deepEqual(staffInboxes('support', ['nonsense']), [])
assert.deepEqual(defaultInboxes('marketing'), ['partners'])
// What the person may then do follows the picked mailboxes, not the role's.
const picked = staffPermissions('sales', ['careers'])
assert.ok(picked.includes('inbox.view') && picked.includes('inbox.careers'))
assert.ok(!picked.includes('inbox.hello'), 'a picked list replaces the role default')
assert.ok(picked.includes('revenue.view'), 'the rest of the role is untouched')
assert.ok(!staffPermissions('sales', []).includes('inbox.view'), 'no mailbox, no Inbox page')
assert.deepEqual(staffPermissions('accountant').sort(), [...STAFF_ROLES.accountant.permissions].sort(), 'no pick: the role as written')
console.log('✓ inboxes')
console.log('admin ok')
