import { forgetBroadcastFooter } from '../../../../services/admin/broadcasts'

// "Forget it": new broadcasts start with an empty footer again. Broadcasts that already have the footer keep it.
export default defineEventHandler(async (event): Promise<AdminBroadcast> => {
  const staff = await requireStaff(event, 'broadcast.send')
  return forgetBroadcastFooter(event, staff, adminRouteId(event))
})
