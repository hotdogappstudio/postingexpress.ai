import { adminRangeQuery } from '../../../services/admin/reports'
import { getSubscriptionAnalysis } from '../../../services/admin/subscriptions'

export default defineEventHandler(async (event): Promise<AdminSubscriptionAnalysis> => {
  const staff = await requireStaff(event, 'subscriptions.view')
  return getSubscriptionAnalysis(event, staff, validateQuery(event, adminRangeQuery))
})
