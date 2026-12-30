import { adminLedgerFilter, listLedger } from '../../../services/admin/accounting'
import { adminRangeQuery } from '../../../services/admin/reports'

// Every payment, refund, dispute and Stripe fee of a period, with the fee taken and the payout it went to the bank in.
export default defineEventHandler(async (event): Promise<AdminPage<AdminLedgerRow>> => {
  await requireStaff(event, 'accounting.view')
  return listLedger(event, validateQuery(event, adminRangeQuery), validateQuery(event, adminLedgerFilter))
})
