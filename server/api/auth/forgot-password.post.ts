import { sendPasswordResetEmail, siteUrl } from '../../services/email.service'

// Public: emails a one-time reset link. Always answers the same way, so nobody can use this
// form to find out which emails have an account.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'forgot-password', 5, 10 * 60_000)
  const { email } = await validateBody(event, forgotPasswordSchema)
  await ipLimit(event, 'forgot-password', 10, 60 * 60_000)
  // At most 3 reset emails to one address per hour, whoever asks, so nobody's inbox can be flooded. The same for
  // every email, with an account or not.
  await accountLimit(email, 'forgot-password', 3)
  const base = siteUrl(event)

  const { data, error } = await useAdminSupabase(event).auth.admin.generateLink({ type: 'recovery', email })
  const tokenHash = data?.properties?.hashed_token
  if (error || !tokenHash) {
    // No account for this email (or a lookup problem): stay silent to the visitor.
    if (error && error.code !== 'user_not_found') console.error('[forgot-password]', error.message)
    setResponseStatus(event, 204)
    return null
  }

  await sendPasswordResetEmail(event, email, `${base}/reset-password?token_hash=${encodeURIComponent(tokenHash)}`)
  setResponseStatus(event, 204)
  return null
})
