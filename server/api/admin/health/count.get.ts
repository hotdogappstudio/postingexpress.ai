import { getHealthCount } from '../../../services/admin/health'

// How many health issues are open: the number next to "System health" in the admin menu.
export default defineEventHandler(async (event): Promise<AdminHealthCount> => {
  await requireStaff(event, 'health.view')
  return getHealthCount(event)
})
