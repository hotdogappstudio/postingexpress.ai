// Checks the Accounting page's maths (Stripe's ledger added up), its money formats and who may use it.
// Run: node scripts/test-accounting.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'accounting-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/accounting.ts'; export * from './shared/utils/staff.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  LEDGER_KINDS, ledgerKind, ledgerRefs, ledgerTotals, currencyDecimals, minorToDecimal, formatMoney,
  PAYOUT_FAILED, PAYOUT_ON_THE_WAY, DISPUTE_TO_ANSWER, disputeNeedsAnswer, stripeDashboardUrl,
  STAFF_ROLE_IDS, STAFF_PERMISSIONS, staffCan
} = await import(pathToFileURL(out).href)

// ---------- What a line of Stripe's ledger is ----------
assert.equal(ledgerKind('charge', 'charge'), 'payment')
assert.equal(ledgerKind('charge', 'payment'), 'payment', 'a payment by bank debit or wallet')
assert.equal(ledgerKind('refund', 'refund'), 'refund')
assert.equal(ledgerKind('refund_failure', 'refund_failure'), 'refund', 'a refund that bounced comes back as a positive refund line')
assert.equal(ledgerKind('dispute', 'adjustment'), 'dispute', "Stripe's grouping wins over the raw type")
assert.equal(ledgerKind('dispute_reversal', 'adjustment'), 'dispute', 'a dispute we won comes back under disputes')
assert.equal(ledgerKind('fee', 'stripe_fee'), 'fee')
assert.equal(ledgerKind('network_cost', 'network_cost'), 'fee')
assert.equal(ledgerKind('payout', 'payout'), 'payout')
assert.equal(ledgerKind('payout_reversal', 'payout_failure'), 'payout')
assert.equal(ledgerKind(null, 'stripe_fee'), 'fee', 'without a grouping the raw type decides')
assert.equal(ledgerKind(undefined, 'payment_refund'), 'refund')
assert.equal(ledgerKind('other_adjustment', 'adjustment'), 'other')
assert.equal(ledgerKind('something_new', 'something_new'), 'other', 'a type Stripe adds later is never lost, only unnamed')
assert.equal(ledgerKind(null, null), 'other')
assert.equal(ledgerKind('__proto__', 'constructor'), 'other', 'names of built-in properties are not kinds')
for (const k of ['payment', 'refund', 'dispute', 'fee', 'payout', 'other']) assert.ok(LEDGER_KINDS.includes(k))
console.log('✓ ledger kinds')

// ---------- What a line points at ----------
const none = { sourceId: null, chargeId: null, paymentIntentId: null, customerId: null }
assert.deepEqual(ledgerRefs(null), none)
assert.deepEqual(ledgerRefs(undefined), none)
assert.deepEqual(ledgerRefs('ch_1'), { ...none, sourceId: 'ch_1', chargeId: 'ch_1' })
assert.deepEqual(ledgerRefs('py_1'), { ...none, sourceId: 'py_1', chargeId: 'py_1' })
assert.deepEqual(ledgerRefs('re_1'), { ...none, sourceId: 're_1' }, 'only the id of a refund: its charge is not known')
assert.deepEqual(ledgerRefs({ id: 'ch_1', object: 'charge', payment_intent: 'pi_1', customer: 'cus_1' }), { sourceId: 'ch_1', chargeId: 'ch_1', paymentIntentId: 'pi_1', customerId: 'cus_1' })
assert.deepEqual(ledgerRefs({ id: 'ch_1', object: 'charge', payment_intent: { id: 'pi_1' }, customer: { id: 'cus_1' } }), { sourceId: 'ch_1', chargeId: 'ch_1', paymentIntentId: 'pi_1', customerId: 'cus_1' }, 'expanded objects work like ids')
assert.deepEqual(ledgerRefs({ id: 'ch_1', object: 'charge', payment_intent: null, customer: null }), { ...none, sourceId: 'ch_1', chargeId: 'ch_1' })
assert.deepEqual(ledgerRefs({ id: 're_1', object: 'refund', charge: 'ch_1', payment_intent: 'pi_1' }), { sourceId: 're_1', chargeId: 'ch_1', paymentIntentId: 'pi_1', customerId: null })
assert.deepEqual(ledgerRefs({ id: 'dp_1', object: 'dispute', charge: { id: 'ch_1' }, payment_intent: null }), { sourceId: 'dp_1', chargeId: 'ch_1', paymentIntentId: null, customerId: null })
assert.deepEqual(ledgerRefs({ id: 'po_1', object: 'payout' }), { ...none, sourceId: 'po_1' })
console.log('✓ ledger references')

// ---------- Adding the ledger up ----------
const line = (kind, amount, fee = 0) => ({ kind, amount, fee, net: amount - fee })
const month = [
  line('payment', 9900, 317), // $99.00, Stripe keeps $3.17
  line('payment', 4900, 172),
  line('refund', -2000), // the fee of a refunded payment is not given back
  line('dispute', -4900, 1500), // the bank takes the payment back and Stripe charges a dispute fee
  line('fee', -200), // a charge Stripe makes on its own line
  line('other', 50),
  line('payout', -9000) // moves money to the bank: not income, not a cost
]
const t = ledgerTotals(month)
assert.deepEqual(t, { gross: 14800, refunds: 2000, disputes: 4900, fees: 317 + 172 + 1500 + 200, other: 50, net: 14800 - 2000 - 4900 - 2189 + 50 })
assert.equal(t.net, t.gross - t.refunds - t.disputes - t.fees + t.other, 'net = gross - refunds - disputes - fees + other')
assert.equal(t.net, month.filter(r => r.kind !== 'payout').reduce((n, r) => n + r.net, 0), 'the same as adding up Stripe\'s own net column')
assert.deepEqual(ledgerTotals([]), { gross: 0, refunds: 0, disputes: 0, fees: 0, other: 0, net: 0 })
assert.deepEqual(ledgerTotals([line('payout', -5000)]), { gross: 0, refunds: 0, disputes: 0, fees: 0, other: 0, net: 0 }, 'a payout alone changes nothing')
// A dispute we won: the money and the fee come back, and the two lines cancel out.
const won = ledgerTotals([line('dispute', -4900, 1500), line('dispute', 4900, -1500)])
assert.deepEqual([won.disputes, won.fees, won.net], [0, 0, 0])
// A refund that failed comes back.
assert.equal(ledgerTotals([line('refund', -2000), line('refund', 2000)]).refunds, 0)
// The identity holds for any mix of lines.
let seed = 7
const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
for (let i = 0; i < 200; i++) {
  const rows = Array.from({ length: rand(12) }, () => line(LEDGER_KINDS[rand(LEDGER_KINDS.length)], rand(20000) - 10000, rand(600) - 100))
  const s = ledgerTotals(rows)
  assert.equal(s.net, s.gross - s.refunds - s.disputes - s.fees + s.other)
}
console.log('✓ totals: gross, refunds, disputes, fees, net')

// ---------- Money in any currency ----------
assert.equal(currencyDecimals('usd'), 2)
assert.equal(currencyDecimals('JPY'), 0, 'the currency code may be in capitals')
assert.equal(currencyDecimals('krw'), 0)
assert.equal(currencyDecimals('kwd'), 3)
assert.equal(minorToDecimal(12345, 'usd'), '123.45')
assert.equal(minorToDecimal(-5, 'usd'), '-0.05')
assert.equal(minorToDecimal(0, 'hkd'), '0.00')
assert.equal(minorToDecimal(12345, 'jpy'), '12345', 'yen have no cents')
assert.equal(minorToDecimal(12345, 'kwd'), '12.345')
assert.equal(formatMoney(123450, 'usd'), '$1,234.50')
assert.equal(formatMoney(-2000, 'usd'), '-$20.00')
assert.equal(formatMoney(0, 'usd'), '$0.00')
assert.equal(formatMoney(123450, 'hkd'), 'HK$1,234.50')
assert.equal(formatMoney(1235, 'jpy'), '¥1,235')
assert.equal(formatMoney(123450, 'EUR'), '€1,234.50')
assert.equal(formatMoney(500, 'not-a-currency'), '5.00 NOT-A-CURRENCY', 'an unknown code is shown, never an error')
console.log('✓ money formats')

// ---------- Payouts, disputes, links ----------
assert.deepEqual([...PAYOUT_FAILED], ['failed', 'canceled'])
assert.deepEqual([...PAYOUT_ON_THE_WAY], ['pending', 'in_transit'])
for (const s of DISPUTE_TO_ANSWER) assert.equal(disputeNeedsAnswer(s), true)
assert.equal(disputeNeedsAnswer('needs_response'), true)
assert.equal(disputeNeedsAnswer('warning_needs_response'), true)
for (const s of ['under_review', 'warning_under_review', 'won', 'lost', 'warning_closed', 'prevented', '']) assert.equal(disputeNeedsAnswer(s), false, s)
assert.equal(stripeDashboardUrl('payouts', 'po_1', true), 'https://dashboard.stripe.com/payouts/po_1')
assert.equal(stripeDashboardUrl('disputes', 'dp_1', false), 'https://dashboard.stripe.com/test/disputes/dp_1')
assert.equal(stripeDashboardUrl('payments', 'x/../y?z', true), 'https://dashboard.stripe.com/payments/x%2F..%2Fy%3Fz', 'an id can never change where the link goes')
console.log('✓ payout and dispute statuses, Stripe links')

// ---------- Who may do what ----------
const only = (permission, roles) => {
  assert.ok(STAFF_PERMISSIONS.includes(permission), `${permission} exists`)
  for (const role of STAFF_ROLE_IDS) assert.equal(staffCan(role, permission), roles.includes(role), `${role} / ${permission}`)
}
only('accounting.view', ['super_admin', 'accountant'])
only('invoices.resend', ['super_admin', 'accountant', 'support'])
// The accountant can do everything the Accounting page offers on a payment.
for (const p of ['accounting.view', 'revenue.export', 'billing.view', 'refunds.issue', 'credits.adjust', 'invoices.resend', 'customers.view']) {
  assert.equal(staffCan('accountant', p), true, `accountant / ${p}`)
}
// Support helps a customer who lost a receipt, but does not see the company's bank payouts.
assert.equal(staffCan('support', 'accounting.view'), false)
assert.equal(staffCan('support', 'billing.view'), true, 'support can open the Billing tab the receipt buttons are on')
console.log('✓ roles')

console.log('All accounting checks passed.')
