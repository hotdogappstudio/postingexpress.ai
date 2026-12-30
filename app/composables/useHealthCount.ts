/**
 * How many System health issues are open: the number in the red bubble next to "System health" in the admin menu.
 * Kept in one place so the health page can update the bubble the moment an issue is marked as solved.
 */
export const useHealthCount = () => {
  const open = useState<number>('admin-health-open', () => 0)
  const { can } = useStaff()

  /** Reads the number again. A failed read keeps the last number: the bubble must not blink away on a bad connection. */
  async function refresh() {
    if (!can('health.view')) {
      open.value = 0
      return
    }
    try {
      open.value = (await $fetch<AdminHealthCount>('/api/admin/health/count')).open
    } catch {
      // Not worth an error on every page: the health page itself says so when it cannot load.
    }
  }

  return { open, refresh }
}
