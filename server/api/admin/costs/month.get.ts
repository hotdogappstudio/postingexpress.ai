import { adminCostMonthQuery, getCostMonth } from '../../../services/admin/costs'

// One calendar month against the cost rule (COST_SHARE): each plan's budget, real cost and "if every allowance were used".
export default defineEventHandler(async (event): Promise<AdminCostMonth> => {
  await requireStaff(event, 'costs.view')
  return getCostMonth(event, validateQuery(event, adminCostMonthQuery).month)
})
