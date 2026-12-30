import { getTicketThread } from '../../../services/admin/inbox'

// One question with the replies sent so far. Needs the mailbox the question was sent to.
export default defineEventHandler(async (event): Promise<AdminTicketThread> => {
  const staff = await requireStaff(event, 'inbox.view')
  return getTicketThread(event, staff, adminRouteId(event))
})
