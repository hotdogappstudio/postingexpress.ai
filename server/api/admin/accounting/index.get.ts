import { getAccounting } from '../../../services/admin/accounting'
import { adminRangeQuery } from '../../../services/admin/reports'

// The headline numbers of the Accounting page: charged, refunded, Stripe's fees, what is left, what went to the bank.
export default defineEventHandler(async (event): Promise<AdminAccounting> => {
  await requireStaff(event, 'accounting.view')
  return getAccounting(event, validateQuery(event, adminRangeQuery))
})
