import { adminRangeQuery, getSales } from '../../services/admin/reports'

export default defineEventHandler(async (event): Promise<AdminSales> => {
  await requireStaff(event, 'revenue.view')
  return getSales(event, validateQuery(event, adminRangeQuery))
})
