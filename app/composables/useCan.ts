/** What the logged-in person may do. The server checks every request too; this only hides buttons that would be refused. */
export const useCan = () => {
  const { me } = useAuth()
  const member = computed(() => me.value?.member ?? null)
  const isOwner = computed(() => !!member.value?.isOwner)
  const can = (permission: Permission) => !!member.value && (member.value.isOwner || member.value.permissions.includes(permission))
  return { can, isOwner, member }
}
