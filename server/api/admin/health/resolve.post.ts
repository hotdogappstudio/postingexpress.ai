import { adminHealthResolveSchema, resolveHealthIssue } from '../../../services/admin/health'

// Marks one open issue as solved. It comes back by itself if the problem happens again.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'health.manage')
  return resolveHealthIssue(event, staff, await validateBody(event, adminHealthResolveSchema))
})
