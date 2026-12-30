import { addBroadcastPicture, broadcastPictureSchema, type BroadcastPictureMade } from '../../../../services/admin/broadcasts'

// "Picture" in the text box of a draft, or a library picture's address pasted into it: the draft gets its own copy
// of that picture (a JPG or PNG every mail app can show), and the box shows it.
export default defineEventHandler(async (event): Promise<BroadcastPictureMade> => {
  await requireStaff(event, 'broadcast.send')
  rateLimit(event, 'broadcast-picture', 120, 60 * 60_000)
  return addBroadcastPicture(event, adminRouteId(event), await validateBody(event, broadcastPictureSchema))
})
