import { syncLedger } from '../../../services/billing/ledger'

// Copies what is new in Stripe now instead of waiting for the hourly run. It only reads from Stripe: no money moves.
export default defineEventHandler(async (event): Promise<AdminLedgerSync> => {
  const staff = await requireStaff(event, 'accounting.view')
  rateLimit(event, 'admin-accounting-sync', 20, 10 * 60_000)
  let result: AdminLedgerSync
  try {
    result = await syncLedger(20_000)
  } catch (err) {
    const e = err as { statusCode?: number; type?: string; message?: string }
    if (e.statusCode && !e.type) throw err // Already one of our own errors.
    // Stripe's own words are fine for staff to read, and say exactly what went wrong (a key without access, say).
    console.error('[admin] ledger sync', e.type, e.message)
    throw createError({ statusCode: 502, message: `Stripe could not be read: ${e.message ?? 'unknown error'}` })
  }
  if (result.ran) await logAdmin(event, staff, 'accounting.sync', null, { payouts: result.payouts, transactions: result.transactions, disputes: result.disputes })
  return result
})
