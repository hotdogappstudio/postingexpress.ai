import { forwardTicket, ticketForwardSchema } from '../../../../services/admin/inbox'

// Emails the conversation to a teammate or to someone outside. Needs the mailbox the question was sent to.
export default defineEventHandler(async (event): Promise<AdminTicketThread> => {
  const staff = await requireStaff(event, 'inbox.view')
  // Every forward is a real email carrying a customer's words: a stuck key or a script cannot send them by the hundred.
  rateLimit(event, 'admin-inbox-forward', 10, 60_000)
  const input = await validateBody(event, ticketForwardSchema)
  return forwardTicket(event, staff, adminRouteId(event), input)
})
