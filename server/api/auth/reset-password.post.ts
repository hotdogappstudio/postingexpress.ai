import { getMeOrReject } from '../../services/account.service'

// Public: swaps a valid emailed reset link plus a new password for a changed password and a logged-in session.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'reset-password', 10, 10 * 60_000)
  const { tokenHash, password } = await validateBody(event, resetPasswordSchema)
  await ipLimit(event, 'reset-password', 20, 60 * 60_000)
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })

  const supabase = useServerSupabase(event)
  const { data, error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })
  if (error || !data.user) {
    throw createError({ statusCode: 400, message: 'This reset link has expired or was already used. Please request a new one.' })
  }

  const { error: updateErr } = await supabase.auth.updateUser({ password })
  if (updateErr) {
    await supabase.auth.signOut()
    if (updateErr.code === 'weak_password') throw createError({ statusCode: 422, message: 'Please choose a stronger password.' })
    if (updateErr.code === 'same_password') throw createError({ statusCode: 422, message: 'Please choose a password you have not used on this account.' })
    console.error('[reset-password]', updateErr.message)
    throw createError({ statusCode: 500, message: 'We could not change your password. Please try again.' })
  }

  // Anyone else signed in with the old password is logged out.
  await supabase.auth.signOut({ scope: 'others' })
  await markPasswordChosen(data.user.id)

  event.context.user = data.user
  return getMeOrReject(event, data.user)
})
