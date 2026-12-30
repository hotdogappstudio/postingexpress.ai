/**
 * How many Security alerts are unreviewed: the number in the red bubble next to "Security" in the admin menu.
 * Kept in one place so the security page can update the bubble the moment an alert is marked as reviewed.
 */
export const useSecurityCount = () => {
  const open = useState<number>('admin-security-open', () => 0)
  const { can } = useStaff()

  /** Reads the number again. A failed read keeps the last number: the bubble must not blink away on a bad connection. */
  async function refresh() {
    if (!can('security.view')) {
      open.value = 0
      return
    }
    try {
      open.value = (await $fetch<AdminSecurityCount>('/api/admin/security/count')).open
    } catch {
      // Not worth an error on every page: the security page itself says so when it cannot load.
    }
  }

  return { open, refresh }
}
