// Ends every session of the logged-in person, on every device, including this one.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  await logActivity(event, ws, 'security.signout-all', 'Signed out of all devices')
  await useServerSupabase(event).auth.signOut({ scope: 'global' })
  event.context.user = null
  setResponseStatus(event, 204)
  return null
})
