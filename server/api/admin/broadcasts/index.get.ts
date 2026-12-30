import { broadcastListQuery, listBroadcasts } from '../../../services/admin/broadcasts'

// Inbox → Broadcasts: every broadcast email, the newest first, with how far its emails are.
export default defineEventHandler(async (event): Promise<AdminPage<AdminBroadcastRow>> => {
  await requireStaff(event, 'broadcast.send')
  return listBroadcasts(event, validateQuery(event, broadcastListQuery))
})