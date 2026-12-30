import { countUnread } from '../../../services/admin/inbox'

// How many unread questions the person has in their mailboxes: the number next to "Inbox" in the admin menu.
export default defineEventHandler(async (event): Promise<AdminInboxUnread> => {
  const staff = await requireStaff(event, 'inbox.view')
  return { unread: await countUnread(event, staff) }
})
