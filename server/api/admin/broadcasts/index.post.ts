import { createBroadcast } from '../../../services/admin/broadcasts'

// "New broadcast": an empty draft. Nothing is sent until someone presses Send on it.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  rateLimit(event, 'broadcast-create', 30, 60 * 60_000)
  return createBroadcast(event, staff)
})