import { adminSecurityEventsQuery, getSecurityEvents } from '../../../services/admin/security'

// The security log, newest first.
export default defineEventHandler(async (event): Promise<AdminPage<AdminSecurityEvent>> => {
  await requireStaff(event, 'security.view')
  return getSecurityEvents(event, validateQuery(event, adminSecurityEventsQuery))
})
