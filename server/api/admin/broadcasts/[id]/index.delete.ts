import { deleteBroadcast } from '../../../../services/admin/broadcasts'

// Deletes a draft. A broadcast that was sent is kept.
export default defineEventHandler(async (event): Promise<{ ok: true }> => {
  const staff = await requireStaff(event, 'broadcast.send')
  return deleteBroadcast(event, staff, adminRouteId(event))
})