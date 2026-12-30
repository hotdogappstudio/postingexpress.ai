export default defineEventHandler(async (event) => {
  if (await getCurrentUser(event)) await useServerSupabase(event).auth.signOut({ scope: 'local' })
  for (const name of Object.keys(parseCookies(event))) {
    if (name.startsWith('sb-') || name === SESSION_ONLY_COOKIE) deleteCookie(event, name, { path: '/' })
  }
  event.context.user = null
  return { ok: true }
})
