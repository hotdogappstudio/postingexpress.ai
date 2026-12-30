import { adminSecurityReviewSchema, reviewSecurityEvents } from '../../../services/admin/security'

// Marks one security row (or every open row of a kind) as reviewed. It comes back by itself if it happens again.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'security.manage')
  return reviewSecurityEvents(event, staff, await validateBody(event, adminSecurityReviewSchema))
})
