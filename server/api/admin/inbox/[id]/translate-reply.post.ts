import { inboxTranslateReplySchema, translateReply } from '../../../../services/admin/inboxTranslate'

// A staff member's draft reply, translated into the customer's language. Nothing is sent and nothing is saved: the
// translation goes back into the reply box. Needs the mailbox the question was sent to.
export default defineEventHandler(async (event): Promise<AdminReplyTranslated> => {
  const staff = await requireStaff(event, 'inbox.view')
  // Every press pays an AI model: a stuck key or a script cannot press by the hundred.
  rateLimit(event, 'admin-inbox-translate', 30, 60_000)
  const input = await validateBody(event, inboxTranslateReplySchema)
  return translateReply(event, staff, adminRouteId(event), input)
})
