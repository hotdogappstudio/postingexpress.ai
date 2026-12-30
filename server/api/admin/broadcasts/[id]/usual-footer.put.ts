import { saveBroadcastFooter } from '../../../../services/admin/broadcasts'

// "Save as the usual footer": the footers of this broadcast are kept, and every new broadcast starts with them.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  return saveBroadcastFooter(event, staff, adminRouteId(event))
})
