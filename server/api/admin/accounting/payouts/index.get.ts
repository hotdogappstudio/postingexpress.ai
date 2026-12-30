import { adminPagingQuery, listPayouts } from '../../../../services/admin/accounting'
import { adminRangeQuery } from '../../../../services/admin/reports'

// The payouts Stripe sent to our bank in a period, each with what it is made of.
export default defineEventHandler(async (event): Promise<AdminPage<AdminPayout>> => {
  await requireStaff(event, 'accounting.view')
  return listPayouts(event, validateQuery(event, adminRangeQuery), validateQuery(event, adminPagingQuery))
})
