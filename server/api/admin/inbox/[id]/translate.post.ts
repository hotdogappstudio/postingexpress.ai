import { inboxTranslateSchema, translateThread } from '../../../../services/admin/inboxTranslate'

// The customer's messages of one conversation, translated into the language the staff member reads in. Needs the
// mailbox the question was sent to. Translations already saved come back at no cost.
export default defineEventHandler(async (event): Promise<AdminInboxTranslated> => {
  const staff = await requireStaff(event, 'inbox.view')
  // Every press may pay an AI model: a stuck key or a script cannot press by the hundred.
  rateLimit(event, 'admin-inbox-translate', 30, 60_000)
  const input = await validateBody(event, inboxTranslateSchema)
  return translateThread(event, staff, adminRouteId(event), input)
})
