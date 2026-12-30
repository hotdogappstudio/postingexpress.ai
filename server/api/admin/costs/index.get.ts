import { getCostReport } from '../../../services/admin/costs'
import { adminRangeQuery } from '../../../services/admin/reports'

// What every paid AI and data call cost in a period: by section, feature, AI assistant and model, and the bill check.
export default defineEventHandler(async (event): Promise<AdminCostReport> => {
  const staff = await requireStaff(event, 'costs.view')
  return getCostReport(event, staff, validateQuery(event, adminRangeQuery))
})
