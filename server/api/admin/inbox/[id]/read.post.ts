import { setTicketRead, ticketReadSchema } from '../../../../services/admin/inbox'

// Marks a question as read (it was opened) or turns it back to unread. Needs the mailbox the question was sent to.
export default defineEventHandler(async (event): Promise<AdminTicket> => {
  const staff = await requireStaff(event, 'inbox.view')
  const input = await validateBody(event, ticketReadSchema)
  return setTicketRead(event, staff, adminRouteId(event), input.read)
})
