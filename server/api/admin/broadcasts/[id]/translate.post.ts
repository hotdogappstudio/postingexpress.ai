import { broadcastTranslateSchema, translateBroadcast } from '../../../../services/admin/broadcastTranslate'

// "Translate with AI": fills in the languages of a draft that have nothing written (or the ones named). It costs
// money, which is recorded on the Costs page, so there is a limit per month and a limit on how often it is pressed.
export default defineEventHandler(async (event): Promise<AdminBroadcastTranslated> => {
  const staff = await requireStaff(event, 'broadcast.send')
  rateLimit(event, 'broadcast-translate', 20, 60 * 60_000)
  return translateBroadcast(event, staff, adminRouteId(event), await validateBody(event, broadcastTranslateSchema))
})