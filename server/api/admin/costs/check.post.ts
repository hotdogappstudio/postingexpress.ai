import { runUsageDaily } from '../../../services/admin/costs'

// Runs the daily cost check now instead of waiting for tonight: adds up finished days, reads the providers' bills,
// and raises (and emails) any new alert.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'costs.view')
  rateLimit(event, 'admin-cost-check', 6, 10 * 60_000)
  const result = await runUsageDaily()
  await logAdmin(event, staff, 'costs.check', null, { bills: result.bills, newAlerts: result.newAlerts })
  return result
})
