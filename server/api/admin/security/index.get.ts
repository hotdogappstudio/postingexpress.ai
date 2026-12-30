import { getSecurityReport } from '../../../services/admin/security'

// Security: open alerts and the summary cards for the last 24 hours.
export default defineEventHandler(async (event): Promise<AdminSecurityReport> => {
  await requireStaff(event, 'security.view')
  return getSecurityReport(event)
})
