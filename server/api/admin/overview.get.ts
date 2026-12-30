import { adminRangeQuery, getOverview } from '../../services/admin/reports'

export default defineEventHandler(async (event): Promise<AdminOverview> => {
  const staff = await requireStaff(event, 'overview.view')
  return getOverview(event, staff, validateQuery(event, adminRangeQuery))
})
