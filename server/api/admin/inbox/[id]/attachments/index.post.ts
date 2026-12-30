import { startTicketAttachment, ticketAttachSchema } from '../../../../../services/admin/inbox'

// Step 1 of attaching a file to a reply: gives the browser a one-time address to send the file to. Needs the mailbox
// the question was sent to. Nothing is emailed until the reply itself is sent.
export default defineEventHandler(async (event): Promise<AdminAttachmentUpload> => {
  const staff = await requireStaff(event, 'inbox.view')
  // Every file takes room in storage: a stuck key or a script cannot fill it by the hundred.
  rateLimit(event, 'admin-inbox-attach', 40, 60_000)
  const input = await validateBody(event, ticketAttachSchema)
  return startTicketAttachment(event, staff, adminRouteId(event), input)
})
