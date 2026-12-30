import { replyToTicket, ticketReplySchema } from '../../../../services/admin/inbox'

// Emails a reply to the customer and keeps it with the question. Needs the mailbox the question was sent to.
export default defineEventHandler(async (event): Promise<AdminTicketThread> => {
  const staff = await requireStaff(event, 'inbox.view')
  // Every reply is a real email to a customer: a stuck key or a script cannot send them by the hundred.
  rateLimit(event, 'admin-inbox-reply', 20, 60_000)
  const input = await validateBody(event, ticketReplySchema)
  return replyToTicket(event, staff, adminRouteId(event), input)
})
