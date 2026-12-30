import { cancelBroadcast } from '../../../../services/admin/broadcasts'

// Stop: what has not been handed to the mail service yet stays unsent.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  return cancelBroadcast(event, staff, adminRouteId(event))
})