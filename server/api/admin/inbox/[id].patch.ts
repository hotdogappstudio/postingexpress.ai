import { setTicketStatus, ticketStatusSchema } from '../../../services/admin/inbox'

// Marks a question open, waiting or closed. Needs the mailbox the question was sent to.
export default defineEventHandler(async (event): Promise<AdminTicket> => {
  const staff = await requireStaff(event, 'inbox.view')
  const input = await validateBody(event, ticketStatusSchema)
  return setTicketStatus(event, staff, adminRouteId(event), input.status)
})
