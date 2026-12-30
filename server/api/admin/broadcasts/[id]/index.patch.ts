import { broadcastSaveSchema, saveBroadcast } from '../../../../services/admin/broadcasts'

// Saves a draft: the cover, the words of any language, or both. A broadcast that was sent cannot be changed.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  return saveBroadcast(event, staff, adminRouteId(event), await validateBody(event, broadcastSaveSchema))
})