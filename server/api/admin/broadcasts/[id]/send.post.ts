import { sendBroadcast } from '../../../../services/admin/broadcasts'

// Send: lists everyone who gets the broadcast. The emails leave with the timed job, within a minute.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  rateLimit(event, 'broadcast-send', 10, 60 * 60_000)
  return sendBroadcast(event, staff, adminRouteId(event))
})