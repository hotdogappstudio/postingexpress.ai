import { broadcastAudience } from '../../../../services/admin/broadcasts'

// How many people the broadcast would go to if Send were pressed now, by the language version they get.
export default defineEventHandler(async (event): Promise<AdminBroadcastAudience> => {
  await requireStaff(event, 'broadcast.send')
  return broadcastAudience(event, adminRouteId(event))
})