import { createClient } from '@supabase/supabase-js'

// Changes the logged-in person's own password. Someone with a password of their own types the current one first, so a
// browser left logged in (or a stolen login) is not enough to take the account over.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  rateLimit(event, 'password', 5, 10 * 60_000)
  const { password, current } = await validateBody(event, changePasswordSchema)

  if (hasOwnPassword(ws.user)) {
    if (!current) throw createError({ statusCode: 400, message: 'Please enter your current password.' })
    // Five tries in 15 minutes, counted on the account, whichever browser or network they come from.
    await accountLimit(ws.user.id, 'password-check', 5, 15 * 60_000)
    if (!ws.user.email || !await passwordMatches(ws.user.email, current)) {
      logSecurity(event, 'customer_password_fail', { email: ws.user.email, detail: { accountId: ws.user.id } })
      throw createError({ statusCode: 403, message: 'Your current password is not right.' })
    }
  }

  const { error } = await useServerSupabase(event).auth.updateUser({ password })
  if (error) {
    if (error.code === 'weak_password') throw createError({ statusCode: 422, message: 'Please choose a stronger password.' })
    if (error.code === 'same_password') throw createError({ statusCode: 422, message: 'Please choose a password you have not used on this account.' })
    console.error('[password]', error.message)
    throw createError({ statusCode: 500, message: 'We could not change your password. Please try again.' })
  }
  await markPasswordChosen(ws.user.id)
  // Anyone else logged in to this account, with the old password or otherwise, is logged out.
  await useServerSupabase(event).auth.signOut({ scope: 'others' }).catch(() => null)
  await logActivity(event, ws, 'security.password', 'Changed their password')
  setResponseStatus(event, 204)
  return null
})

/** Checks a password with a client of its own, so the person's login in this browser is not touched. */
async function passwordMatches(email: string, password: string): Promise<boolean> {
  const { supabase } = useRuntimeConfig()
  const check = createClient(supabase.url, supabase.anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await check.auth.signInWithPassword({ email, password })
  if (error || !data.session) return false
  // The check made a login of its own: end it straight away.
  await check.auth.signOut({ scope: 'local' }).catch(() => null)
  return true
}
