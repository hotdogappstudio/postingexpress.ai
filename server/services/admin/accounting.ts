import { z } from 'zod'
import type { H3Event } from 'h3'
import type Stripe from 'stripe'
import type { Staff } from '../../utils/staff'
import { fetchInvoicePdf, resendReceipt } from '../billing/fulfil'
import { csvCell, paymentRefundKey, refundedCentsByPayment, toPayment, type adminRangeQuery } from './reports'

/**
 * What the admin Accounting page reads: payouts to our bank, what Stripe kept in fees, what is left, and disputes.
 * The numbers come from our copy of Stripe's records (see server/services/billing/ledger.ts and the `accounting`
 * migration), added up by Postgres. Only the balance that is in Stripe right now is asked from Stripe directly.
 * Records made with a Stripe test key are kept apart from real ones: the page shows whichever the current key is.
 */

// ---------- Requests ----------

const page = z.coerce.number().int().min(1).max(10_000).default(1)
const pageSize = z.coerce.number().int().min(1).max(100).default(25)
export const adminPagingQuery = z.object({ page, pageSize })
export const adminLedgerFilter = z.object({
  kind: z.enum(['all', 'payments', 'refunds', 'other']).default('all'),
  q: z.string().trim().max(100).optional().transform(v => v || undefined),
  page,
  pageSize
})
export const adminAccountingExportQuery = z.object({ what: z.enum(['transactions', 'payouts']).default('transactions') })
export const adminResendSchema = z.object({
  /** Left out: the address the first receipt went to. */
  to: z.string().trim().toLowerCase().max(254).optional().transform(v => v || undefined)
    .pipe(z.email({ error: 'Please enter a valid email address.' }).optional())
})
export const adminPaymentId = z.coerce.number().int().positive()

type RangeQuery = z.output<typeof adminRangeQuery>
type Paging = z.output<typeof adminPagingQuery>

/** Payout lines are listed with the payouts, so "everything" on the Transactions list leaves them out. */
const LEDGER_FILTERS: Record<z.output<typeof adminLedgerFilter>['kind'], LedgerKind[]> = {
  all: ['payment', 'refund', 'dispute', 'fee', 'other'], payments: ['payment'], refunds: ['refund', 'dispute'], other: ['fee', 'other']
}

// ---------- Helpers ----------

type Row = Record<string, unknown>
const num = (v: unknown) => Number(v ?? 0) || 0
const str = (v: unknown) => (typeof v === 'string' ? v : null)

async function rpc<T>(event: H3Event, fn: string, args: Row): Promise<T> {
  const { data, error } = await useAdminSupabase(event).rpc(fn, args)
  if (error) dbError(error, fn)
  return data as T
}
const rangeArgs = (q: RangeQuery) => ({ p_from: q.from, p_to: q.to, p_tz: q.tz, p_live: stripeLivemode() })
const paging = (p: Paging) => ({ p_limit: p.pageSize, p_offset: (p.page - 1) * p.pageSize })

/** True when real cards are charged through Stripe. In the simulated test mode there are no payouts or fees at all. */
export const accountingConnected = (event: H3Event) => stripeEnabled() && !!useRuntimeConfig(event).stripe.secretKey

const totalsOf = (r: Row): LedgerTotals => ({
  gross: num(r.gross), refunds: num(r.refunds), disputes: num(r.disputes), fees: num(r.fees), other: num(r.other), net: num(r.net)
})

const toPayout = (r: Row): AdminPayout => ({
  id: String(r.id), amount: num(r.amount), currency: String(r.currency), status: String(r.status), automatic: r.automatic === true,
  createdAt: String(r.created_at), arrivalDate: String(r.arrival_date), bankName: str(r.bank_name), bankLast4: str(r.bank_last4),
  failureMessage: str(r.failure_message), livemode: stripeLivemode(),
  breakdown: num(r.lines) > 0 ? { ...totalsOf(r), lines: num(r.lines) } : null
})

const toLedger = (r: Row, refundedCents = 0): AdminLedgerRow => ({
  id: String(r.id), createdAt: String(r.created_at), kind: String(r.kind) as LedgerKind, type: String(r.type), description: str(r.description),
  amount: num(r.amount), fee: num(r.fee), net: num(r.net), currency: String(r.currency), availableOn: str(r.available_on),
  payoutId: str(r.payout_id), payoutArrival: str(r.payout_arrival), payoutStatus: str(r.payout_status),
  userId: str(r.user_id), email: str(r.email), name: str(r.full_name),
  payment: r.event_id === null || r.event_id === undefined ? null : toPayment({
    id: r.event_id, created_at: r.event_at, user_id: r.user_id, email: r.email, full_name: r.full_name, type: r.event_type, plan: r.event_plan,
    amount_cents: r.event_cents, detail: r.event_detail, card_last4: r.event_card_last4, invoice_number: r.invoice_number, stripe_invoice_id: r.invoice_id
  }, refundedCents)
})

const toDispute = (r: Row): AdminDispute => ({
  id: String(r.id), amount: num(r.amount), currency: String(r.currency), reason: String(r.reason), status: String(r.status),
  createdAt: String(r.created_at), evidenceDueAt: str(r.evidence_due_at), userId: str(r.user_id), email: str(r.email), name: str(r.full_name),
  invoiceNumber: str(r.invoice_number), livemode: stripeLivemode()
})

// ---------- The page ----------

/** What is in the Stripe account at this moment. Null when Stripe cannot be asked: the rest of the page still works. */
async function stripeBalance(): Promise<AdminStripeBalance[] | null> {
  try {
    const balance = await useStripe().balance.retrieve()
    const by = new Map<string, AdminStripeBalance>()
    const add = (list: { amount: number; currency: string }[], field: 'available' | 'pending') => {
      for (const b of list) {
        const row = by.get(b.currency) ?? { currency: b.currency, available: 0, pending: 0 }
        row[field] += b.amount
        by.set(b.currency, row)
      }
    }
    add(balance.available, 'available')
    add(balance.pending, 'pending')
    return [...by.values()]
  } catch (err) {
    console.error('[stripe] balance', (err as Error).message)
    return null
  }
}

export async function getAccounting(event: H3Event, q: RangeQuery): Promise<AdminAccounting> {
  const range = { from: q.from, to: q.to }
  const live = stripeLivemode()
  if (!accountingConnected(event)) {
    return { connected: false, livemode: live, range, syncedAt: null, catchingUp: false, totals: [], balance: null, inTransit: [], disputesToAnswer: 0 }
  }
  const db = useAdminSupabase(event)
  const [totals, state, moving, waiting, balance] = await Promise.all([
    rpc<Row[]>(event, 'admin_accounting_summary', rangeArgs(q)),
    db.from('stripe_sync_state').select('completed_through, updated_at').eq('key', `txns:${live ? 'live' : 'test'}`).maybeSingle(),
    db.from('stripe_payouts').select('amount, currency, arrival_date').eq('livemode', live).in('status', [...PAYOUT_ON_THE_WAY]),
    db.from('stripe_disputes').select('id', { count: 'exact', head: true }).eq('livemode', live).in('status', [...DISPUTE_TO_ANSWER]),
    stripeBalance()
  ])
  for (const res of [state, moving, waiting]) if (res.error) dbError(res.error, 'load accounting')

  const inTransit = new Map<string, AdminInTransit>()
  for (const p of (moving.data ?? []) as { amount: number; currency: string; arrival_date: string }[]) {
    const row = inTransit.get(p.currency) ?? { currency: p.currency, amount: 0, count: 0, nextArrival: null }
    row.amount += num(p.amount)
    row.count += 1
    if (!row.nextArrival || p.arrival_date < row.nextArrival) row.nextArrival = p.arrival_date
    inTransit.set(p.currency, row)
  }
  return {
    connected: true, livemode: live, range,
    syncedAt: state.data?.updated_at ?? null,
    catchingUp: !state.data?.completed_through,
    totals: totals.map(r => ({
      currency: String(r.currency), ...totalsOf(r), payments: num(r.payments), refundCount: num(r.refund_count),
      paidOut: num(r.paid_out), payouts: num(r.payouts), failedPayouts: num(r.failed_payouts)
    })),
    balance,
    inTransit: [...inTransit.values()],
    disputesToAnswer: waiting.count ?? 0
  }
}

export async function listPayouts(event: H3Event, q: RangeQuery, p: Paging): Promise<AdminPage<AdminPayout>> {
  if (!accountingConnected(event)) return { rows: [], total: 0, page: p.page, pageSize: p.pageSize }
  const rows = await rpc<Row[]>(event, 'admin_payouts', { ...rangeArgs(q), ...paging(p) })
  return { rows: rows.map(toPayout), total: num(rows[0]?.total), page: p.page, pageSize: p.pageSize }
}

async function ledger(event: H3Event, args: Row): Promise<{ rows: AdminLedgerRow[]; total: number }> {
  const rows = await rpc<Row[]>(event, 'admin_ledger', args)
  const paymentRows = rows
    .filter(r => r.event_id !== null && r.event_id !== undefined)
    .map(r => ({
      id: r.event_id, user_id: r.user_id, type: r.event_type, amount_cents: r.event_cents, stripe_invoice_id: r.invoice_id
    }))
  const refunded = await refundedCentsByPayment(event, paymentRows)
  return {
    rows: rows.map(r => {
      const key = r.event_id === null || r.event_id === undefined
        ? null
        : paymentRefundKey({ id: r.event_id, stripe_invoice_id: r.invoice_id })
      return toLedger(r, key ? (refunded.get(key) ?? 0) : 0)
    }),
    total: num(rows[0]?.total)
  }
}

/** One payout with the payments, refunds and fees inside it: what to hold against one line of the bank statement. */
export async function getPayout(event: H3Event, id: string, p: Paging): Promise<AdminPayoutDetail> {
  const [found, lines] = await Promise.all([
    rpc<Row[]>(event, 'admin_payouts', { p_live: stripeLivemode(), p_id: id, p_limit: 1 }),
    ledger(event, { p_live: stripeLivemode(), p_payout: id, p_kinds: LEDGER_FILTERS.all, ...paging(p) })
  ])
  if (!found[0]) throw createError({ statusCode: 404, message: 'Payout not found.' })
  return { payout: toPayout(found[0]), lines: { ...lines, page: p.page, pageSize: p.pageSize } }
}

export async function listLedger(event: H3Event, q: RangeQuery, f: z.output<typeof adminLedgerFilter>): Promise<AdminPage<AdminLedgerRow>> {
  if (!accountingConnected(event)) return { rows: [], total: 0, page: f.page, pageSize: f.pageSize }
  const res = await ledger(event, { ...rangeArgs(q), p_kinds: LEDGER_FILTERS[f.kind], p_search: f.q ?? null, ...paging(f) })
  return { ...res, page: f.page, pageSize: f.pageSize }
}

/** Every dispute, the ones that wait for our answer first. They are few, so they are not cut by the period. */
export async function listDisputes(event: H3Event): Promise<AdminDispute[]> {
  if (!accountingConnected(event)) return []
  return (await rpc<Row[]>(event, 'admin_disputes', { p_live: stripeLivemode(), p_limit: 200 })).map(toDispute)
}

// ---------- Exports ----------

const CSV_MAX_ROWS = 50_000
const utc = (isoTime: string) => isoTime.slice(0, 19).replace('T', ' ')
const KIND_NAMES: Record<LedgerKind, string> = { payment: 'Payment', refund: 'Refund', dispute: 'Dispute', fee: 'Stripe fee', payout: 'Payout', other: 'Adjustment' }
// The byte order mark makes Excel read the file as UTF-8, so names in Chinese, Japanese or Thai stay readable.
const csvFile = (lines: string[]) => `\uFEFF${lines.join('\r\n')}\r\n`

/** Every ledger line of a period with its fee, what was left, and the payout it went to the bank in. */
export async function exportLedgerCsv(event: H3Event, q: RangeQuery): Promise<string> {
  const lines = [['Date (UTC)', 'Type', 'Description', 'Customer', 'Email', 'Invoice', 'Currency', 'Gross', 'Stripe fee', 'Net', 'Payout ID', 'Payout arrival', 'Stripe ID', 'Customer ID'].join(',')]
  for (let offset = 0; offset < CSV_MAX_ROWS; offset += 1000) {
    const { rows } = await ledger(event, { ...rangeArgs(q), p_kinds: LEDGER_FILTERS.all, p_limit: 1000, p_offset: offset })
    for (const t of rows) {
      lines.push([
        utc(t.createdAt), KIND_NAMES[t.kind], t.payment?.detail ?? t.description, t.name, t.email, t.payment?.invoiceNumber ?? null, t.currency.toUpperCase(),
        minorToDecimal(t.amount, t.currency), minorToDecimal(t.fee, t.currency), minorToDecimal(t.net, t.currency),
        t.payoutId, t.payoutArrival, t.id, t.userId
      ].map(csvCell).join(','))
    }
    if (rows.length < 1000) break
  }
  return csvFile(lines)
}

/** Every payout sent in a period: what was charged, what came off, and what reached the bank. */
export async function exportPayoutsCsv(event: H3Event, q: RangeQuery): Promise<string> {
  const lines = [['Sent (UTC)', 'Arrival date', 'Status', 'Bank', 'Currency', 'Gross', 'Refunds', 'Disputes', 'Stripe fees', 'Other', 'Net to bank', 'Transactions', 'Payout ID'].join(',')]
  for (let offset = 0; offset < CSV_MAX_ROWS; offset += 1000) {
    const rows = (await rpc<Row[]>(event, 'admin_payouts', { ...rangeArgs(q), p_limit: 1000, p_offset: offset })).map(toPayout)
    for (const p of rows) {
      const b = p.breakdown
      const part = (amount: number | undefined) => (amount === undefined ? null : minorToDecimal(amount, p.currency))
      lines.push([
        utc(p.createdAt), p.arrivalDate, p.status, [p.bankName, p.bankLast4 ? `**** ${p.bankLast4}` : null].filter(Boolean).join(' ') || null, p.currency.toUpperCase(),
        part(b?.gross), part(b?.refunds), part(b?.disputes), part(b?.fees), part(b?.other), minorToDecimal(p.amount, p.currency), b?.lines ?? null, p.id
      ].map(csvCell).join(','))
    }
    if (rows.length < 1000) break
  }
  return csvFile(lines)
}

// ---------- Invoices ----------

/** The Stripe invoice behind one line of the billing history. Only real card payments have one. */
async function paidInvoice(event: H3Event, paymentId: number): Promise<{ row: { id: number; user_id: string; plan: string | null; invoice_number: string | null }; invoice: Stripe.Invoice }> {
  const { data: row, error } = await useAdminSupabase(event).from('billing_events')
    .select('id, user_id, plan, stripe_invoice_id, invoice_number').eq('id', paymentId).maybeSingle()
  if (error) dbError(error, 'load payment')
  if (!row?.stripe_invoice_id?.startsWith('in_')) throw createError({ statusCode: 404, message: 'There is no invoice for this payment.' })
  try {
    return { row, invoice: await useStripe().invoices.retrieve(row.stripe_invoice_id) }
  } catch (err) {
    const e = err as { statusCode?: number; type?: string; message?: string }
    if (e.statusCode && !e.type) throw err // Already one of our own errors.
    console.error('[admin] stripe invoice', e.type, e.message)
    throw createError({ statusCode: 502, message: `Stripe could not find this invoice: ${e.message ?? 'unknown error'}` })
  }
}

/** The invoice PDF of a payment, for staff to download. */
export async function adminInvoicePdf(event: H3Event, paymentId: number): Promise<{ pdf: Buffer; filename: string }> {
  const { row, invoice } = await paidInvoice(event, paymentId)
  const pdf = await fetchInvoicePdf(invoice).catch((err) => {
    console.error('[admin] invoice download', (err as Error).message)
    throw createError({ statusCode: 502, message: 'We could not download this invoice from Stripe. Please try again.' })
  })
  if (!pdf) throw createError({ statusCode: 404, message: 'Stripe has no PDF for this invoice yet. Please try again in a minute.' })
  return { pdf, filename: `Invoice-${(row.invoice_number ?? invoice.id ?? String(row.id)).replace(/[^A-Za-z0-9._-]/g, '_')}.pdf` }
}

/** Emails the receipt of a past payment again, with the invoice PDF. Returns the address it went to. */
export async function adminResendReceipt(event: H3Event, staff: Staff, paymentId: number, input: z.output<typeof adminResendSchema>): Promise<string> {
  const { row, invoice } = await paidInvoice(event, paymentId)
  const to = await resendReceipt(row.user_id, row.plan, invoice, input.to).catch((err) => {
    if ((err as { statusCode?: number }).statusCode) throw err // Already says what went wrong (no address, email not set up...).
    console.error('[admin] resend receipt', (err as Error).message)
    throw createError({ statusCode: 502, message: 'We could not send the receipt. Please try again.' })
  })
  await logAdmin(event, staff, 'invoice.resend', row.user_id, { payment: row.id, invoice: row.invoice_number, to })
  return to
}
