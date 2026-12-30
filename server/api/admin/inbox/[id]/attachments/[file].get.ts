import { ticketAttachmentUrl } from '../../../../../services/admin/inbox'

// Downloads one file that was sent with a reply. Needs the mailbox the question was sent to. The file is private:
// the browser is sent on to an address that works for one minute.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'inbox.view')
  rateLimit(event, 'admin-inbox-file', 120, 60_000)
  return sendRedirect(event, await ticketAttachmentUrl(event, staff, adminRouteId(event), adminRouteId(event, 'file')), 302)
})
