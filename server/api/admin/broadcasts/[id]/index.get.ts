import { getBroadcast } from '../../../../services/admin/broadcasts'

// One broadcast: its cover and words in every language, and for one that was sent how far its emails are.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  return getBroadcast(event, staff, adminRouteId(event))
})