import { adminInboxQuery, listInbox } from '../../../services/admin/inbox'

// The questions in one mailbox. The mailbox must be one the staff member has: the check is in listInbox.
export default defineEventHandler(async (event): Promise<AdminInboxPage> => {
  const staff = await requireStaff(event, 'inbox.view')
  return listInbox(event, staff, validateQuery(event, adminInboxQuery))
})
