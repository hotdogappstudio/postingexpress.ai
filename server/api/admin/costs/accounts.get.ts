import { adminCostAccountsQuery, listCostAccounts } from '../../../services/admin/costs'

// The accounts of a month, the ones furthest over their budget first.
export default defineEventHandler(async (event): Promise<AdminPage<AdminBudgetRow>> => {
  await requireStaff(event, 'costs.view')
  return listCostAccounts(event, validateQuery(event, adminCostAccountsQuery))
})
