/**
 * Accounting (/admin/accounting): what happened to the money after a card was charged. Stripe keeps a ledger of every
 * movement on our balance (a payment, its fee, a refund, a dispute, a payout to the bank). We copy that ledger and read
 * it here. Amounts are in the currency's smallest unit (cents for USD), in the currency Stripe pays out in, which may
 * not be the currency the customer was charged in.
 */

/** What one line of Stripe's ledger is, in the accountant's words. */
export const LEDGER_KINDS = ['payment', 'refund', 'dispute', 'fee', 'payout', 'other'] as const
export type LedgerKind = typeof LEDGER_KINDS[number]

// Stripe's own grouping (`reporting_category`) is the most reliable; the raw `type` is only the fallback.
const BY_CATEGORY: Record<string, LedgerKind> = {
  charge: 'payment',
  refund: 'refund', refund_failure: 'refund',
  dispute: 'dispute', dispute_reversal: 'dispute',
  fee: 'fee', network_cost: 'fee', tax: 'fee',
  payout: 'payout', payout_reversal: 'payout'
}
const BY_TYPE: Record<string, LedgerKind> = {
  charge: 'payment', payment: 'payment',
  refund: 'refund', payment_refund: 'refund', refund_failure: 'refund', payment_failure_refund: 'refund',
  stripe_fee: 'fee', stripe_fx_fee: 'fee', tax_fee: 'fee',
  payout: 'payout', payout_cancel: 'payout', payout_failure: 'payout'
}
// Only the names listed above count: a plain lookup would also find built-in properties such as "constructor".
const pick = (map: Record<string, LedgerKind>, key: string | null | undefined) => (key && Object.hasOwn(map, key) ? map[key] : undefined)
export const ledgerKind = (category: string | null | undefined, type: string | null | undefined): LedgerKind =>
  pick(BY_CATEGORY, category) ?? pick(BY_TYPE, type) ?? 'other'

type Ref = string | { id?: string } | null | undefined
const refId = (v: Ref) => (typeof v === 'string' ? v : v?.id ?? null)

export interface LedgerRefs {
  sourceId: string | null
  chargeId: string | null
  paymentIntentId: string | null
  customerId: string | null
}

/**
 * What a ledger line points at. `source` is the Stripe object behind the line (a charge, a refund, a dispute...), or
 * only its id. A refund and a dispute carry the charge they belong to, which is how they find their customer.
 */
export function ledgerRefs(source: unknown): LedgerRefs {
  const none = { sourceId: null, chargeId: null, paymentIntentId: null, customerId: null }
  if (!source) return none
  if (typeof source === 'string') return { ...none, sourceId: source, chargeId: /^(ch|py)_/.test(source) ? source : null }
  const s = source as { id?: string; object?: string; charge?: Ref; payment_intent?: Ref; customer?: Ref }
  const sourceId = s.id ?? null
  if (s.object === 'charge') return { sourceId, chargeId: sourceId, paymentIntentId: refId(s.payment_intent), customerId: refId(s.customer) }
  if (s.object === 'refund' || s.object === 'dispute') return { sourceId, chargeId: refId(s.charge), paymentIntentId: refId(s.payment_intent), customerId: null }
  return { ...none, sourceId }
}

export interface LedgerAmounts { kind: LedgerKind; amount: number; fee: number; net: number }
export interface LedgerTotals {
  /** Everything charged to customers' cards, before anything is taken off. */
  gross: number
  /** Money sent back to customers. Positive. */
  refunds: number
  /** Money taken back by customers' banks (chargebacks), minus what was won back. Positive. */
  disputes: number
  /** What Stripe kept: the fee on every payment, dispute fees, and its own separate charges. Positive. */
  fees: number
  /** Anything else Stripe added or took. Usually zero. */
  other: number
  /** What is left for us: gross - refunds - disputes - fees + other. */
  net: number
}

/** Adds ledger lines up. Payouts are left out: they move the money to the bank, they do not change how much it is. */
export function ledgerTotals(rows: readonly LedgerAmounts[]): LedgerTotals {
  const t: LedgerTotals = { gross: 0, refunds: 0, disputes: 0, fees: 0, other: 0, net: 0 }
  for (const r of rows) {
    if (r.kind === 'payout') continue
    t.fees += r.fee
    t.net += r.net
    if (r.kind === 'payment') t.gross += r.amount
    else if (r.kind === 'refund') t.refunds -= r.amount
    else if (r.kind === 'dispute') t.disputes -= r.amount
    else if (r.kind === 'fee') t.fees -= r.amount
    else t.other += r.amount
  }
  return t
}

// ---------- Money in any currency ----------

// Stripe's lists. Every other currency has two decimals.
const ZERO_DECIMAL = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'])
const THREE_DECIMAL = new Set(['bhd', 'jod', 'kwd', 'omr', 'tnd'])
export const currencyDecimals = (currency: string) => {
  const c = currency.toLowerCase()
  return ZERO_DECIMAL.has(c) ? 0 : THREE_DECIMAL.has(c) ? 3 : 2
}

/** An amount in the smallest unit as a plain number with decimals, for a spreadsheet: 12345 USD cents is "123.45". */
export const minorToDecimal = (amount: number, currency: string) => {
  const d = currencyDecimals(currency)
  return (amount / 10 ** d).toFixed(d)
}

/** An amount in the smallest unit, as people read it: $1,234.50, HK$1,234.50, ¥1,235. */
export function formatMoney(amount: number, currency: string): string {
  const d = currencyDecimals(currency)
  const value = amount / 10 ** d
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: d, maximumFractionDigits: d }).format(value)
  } catch {
    return `${value.toFixed(d)} ${currency.toUpperCase()}`
  }
}

// ---------- Payouts and disputes ----------

/** Payout statuses that mean the money did not (or will not) reach the bank. */
export const PAYOUT_FAILED = ['failed', 'canceled'] as const
/** Payout statuses that mean the money has left Stripe and is not at the bank yet. */
export const PAYOUT_ON_THE_WAY = ['pending', 'in_transit'] as const

/** Dispute statuses that wait for us: without an answer before the deadline the money is lost. */
export const DISPUTE_TO_ANSWER = ['needs_response', 'warning_needs_response', 'appeal_needs_response'] as const
export const disputeNeedsAnswer = (status: string) => (DISPUTE_TO_ANSWER as readonly string[]).includes(status)

/** The page of one payout, dispute or payment in Stripe's own dashboard. */
export const stripeDashboardUrl = (kind: 'payouts' | 'disputes' | 'payments', id: string, livemode: boolean) =>
  `https://dashboard.stripe.com/${livemode ? '' : 'test/'}${kind}/${encodeURIComponent(id)}`
