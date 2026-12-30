import { randomBytes } from 'node:crypto'
import { getMeOrReject } from '../../services/account.service'

// Public: swaps the one-time link from the "confirm your email" message, plus a password chosen now, for a confirmed
// address and a logged-in session. The password typed at sign-up is not trusted: anyone can sign up with someone
// else's email. Only the person who opens the mailbox chooses the password that can log in later.
// `next` is where the person carries on: the sign-up steps for their website, or the dashboard.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'verify-email', 10, 10 * 60_000)
  const { tokenHash, password, next } = await validateBody(event, verifyEmailSchema)
  await ipLimit(event, 'verify-email', 20, 60 * 60_000)
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })

  const supabase = useServerSupabase(event)
  const { data, error } = await supabase.auth.verifyOtp({ type: 'signup', token_hash: tokenHash })
  if (error || !data.user) {
    throw createError({ statusCode: 400, message: 'This confirmation link has expired or was already used. Please log in: if your email still needs confirming, you can get a new link there.' })
  }

  const { error: updateErr } = await supabase.auth.updateUser({ password })
  if (updateErr) {
    // The address is confirmed now. Do not leave a password from before the mailbox was opened.
    await useAdminSupabase(event).auth.admin.updateUserById(data.user.id, { password: randomBytes(32).toString('base64url') }).catch(() => null)
    await supabase.auth.signOut()
    if (updateErr.code === 'weak_password') throw createError({ statusCode: 422, message: 'Please choose a stronger password.' })
    if (updateErr.code === 'same_password') throw createError({ statusCode: 422, message: 'Please choose a password you have not used on this account.' })
    console.error('[verify-email]', updateErr.message)
    throw createError({ statusCode: 500, message: 'We could not save your password. Please use Forgot password to choose one.' })
  }

  await markPasswordChosen(data.user.id)
  // Anyone else who learned the password from before this email was confirmed is logged out.
  await supabase.auth.signOut({ scope: 'others' }).catch(() => null)

  await recordAccountActivity(data.user.id, {
    action: 'account.email_verified',
    detail: 'Confirmed their email',
    actorId: data.user.id,
    actorEmail: data.user.email ?? null
  })

  event.context.user = data.user
  return { me: await getMeOrReject(event, data.user), next: safeNext(next) }
})
