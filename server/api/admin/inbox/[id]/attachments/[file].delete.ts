import { removeTicketAttachment } from '../../../../../services/admin/inbox'

// Takes a file off a reply that has not been sent yet. A file that already went out with a reply stays.
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'inbox.view')
  await removeTicketAttachment(event, staff, adminRouteId(event), adminRouteId(event, 'file'))
  return { ok: true }
})
