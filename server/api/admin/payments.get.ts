import { adminPaymentsQuery, listPayments } from '../../services/admin/reports'

// Every payment, refund or failed charge in a period, across all customers.
export default defineEventHandler(async (event): Promise<AdminPage<AdminPayment>> => {
  await requireStaff(event, 'revenue.view')
  return listPayments(event, validateQuery(event, adminPaymentsQuery))
})
