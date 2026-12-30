import { broadcastTestSchema, sendBroadcastTest } from '../../../../services/admin/broadcasts'

// "Send a test": one email to the staff member's own address, and to nobody else.
export default defineEventHandler(async (event): Promise<{ to: string; lang: string }> => {
  const staff = await requireStaff(event, 'broadcast.send')
  rateLimit(event, 'broadcast-test', 20, 10 * 60_000)
  return sendBroadcastTest(event, staff, adminRouteId(event), await validateBody(event, broadcastTestSchema))
})