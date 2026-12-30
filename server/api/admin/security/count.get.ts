import { getSecurityCount } from '../../../services/admin/security'

// How many security alerts are unreviewed: the number next to "Security" in the admin menu.
export default defineEventHandler(async (event): Promise<AdminSecurityCount> => {
  await requireStaff(event, 'security.view')
  return getSecurityCount(event)
})
