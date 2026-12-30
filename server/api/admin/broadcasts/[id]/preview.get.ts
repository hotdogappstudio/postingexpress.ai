import { broadcastPreviewQuery, previewBroadcast } from '../../../../services/admin/broadcasts'

// The email as it will arrive in one language, for the preview frame. Nothing is sent.
export default defineEventHandler(async (event): Promise<AdminBroadcastPreview> => {
  await requireStaff(event, 'broadcast.send')
  const q = validateQuery(event, broadcastPreviewQuery)
  return previewBroadcast(event, adminRouteId(event), q.lang, q.name === 'yes')
})