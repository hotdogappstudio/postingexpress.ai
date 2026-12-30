/**
 * How many unread Inbox questions the staff member has in their mailboxes: the number in the bubble next to "Inbox"
 * in the admin menu. Kept in one place so the Inbox page can update the bubble the moment a question is opened or
 * turned back to unread.
 */
export const useInboxUnread = () => {
  const unread = useState<number>('admin-inbox-unread', () => 0)
  const { can } = useStaff()

  /** Reads the number again. A failed read keeps the last number: the bubble must not blink away on a bad connection. */
  async function refresh() {
    if (!can('inbox.view')) {
      unread.value = 0
      return
    }
    try {
      unread.value = (await $fetch<AdminInboxUnread>('/api/admin/inbox/unread')).unread
    } catch {
      // Not worth an error on every page: the Inbox itself says so when it cannot load.
    }
  }

  return { unread, refresh }
}
