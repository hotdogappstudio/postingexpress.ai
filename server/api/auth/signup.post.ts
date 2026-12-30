import { sendAccountExistsEmail, sendVerifyEmail, siteUrl } from '../../services/email.service'

// Public: creates the account and emails a link that confirms the address. Nobody is logged in here. The account
// cannot be used until that link is opened and a password is chosen (see verify-email.post.ts). Sending the same
// email again sends a fresh link, which is how "Resend email" works. A later sign-up must not change the password:
// anyone can type someone else's email. An email that already has an account gets the same answer here, and its
// owner gets an email saying so, so the form never tells a stranger who has an account.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'signup', 5, 10 * 60_000)
  const { email, password, next } = await validateBody(event, signupSchema)
  await ipLimit(event, 'signup', 10, 60 * 60_000)
  const base = siteUrl(event)
  // At most 5 of these emails to one address per hour, whoever asks, so the form cannot be used to flood a stranger's inbox.
  await accountLimit(email, 'verify-email', 5)

  const admin = useAdminSupabase(event).auth.admin
  const refuse = (error: { code?: string, message: string } | null): never => {
    if (error?.code === 'weak_password') throw createError({ statusCode: 422, message: 'Please choose a stronger password.' })
    if (error?.code === 'email_exists') throw createError({ statusCode: 409, message: 'An account with this email already exists. Please log in instead.' })
    console.error('[signup]', error?.message ?? 'no confirmation code')
    throw createError({ statusCode: 500, message: 'We could not create your account. Please try again.' })
  }
  // Makes the account, not confirmed yet, or finds the one this email made before without ever confirming. An email
  // that is already confirmed is refused here. `signup_method` tells the billing emails apart: people who signed up
  // here get their receipt at this email, while people who used Google, Facebook, LINE... get it at the email they
  // paid with in Stripe.
  const newLink = () => admin.generateLink({ type: 'signup', email, password, options: { data: { signup_method: 'password' } } })
  const found = await newLink()
  if (found.error?.code === 'email_exists') {
    const recovery = await admin.generateLink({ type: 'recovery', email })
    const resetHash = recovery.data?.properties?.hashed_token
    if (recovery.error) console.error('[signup] reset link for an existing account', recovery.error.message)
    await sendAccountExistsEmail(event, email, `${base}/login`, resetHash ? `${base}/reset-password?token_hash=${encodeURIComponent(resetHash)}` : null)
    setResponseStatus(event, 204)
    return null
  }
  if (found.error || !found.data.user) return refuse(found.error)

  // Leave the password from the earlier unconfirmed sign-up alone. The person who opens the email chooses the
  // password that can log in, so a stranger who signed up with this address cannot keep a password of their own.
  const { data, error } = await newLink()
  const tokenHash = data?.properties?.hashed_token
  if (error || !tokenHash) return refuse(error)

  // Footprint only: first time this email made the account (not "Resend email").
  const createdAt = found.data.user.created_at ? new Date(found.data.user.created_at).getTime() : 0
  if (Date.now() - createdAt < 60_000) {
    await recordAccountActivity(found.data.user.id, {
      action: 'account.signup',
      detail: 'Signed up with email',
      actorId: found.data.user.id,
      actorEmail: email
    })
  }

  await sendVerifyEmail(event, email, `${base}/verify-email?token_hash=${encodeURIComponent(tokenHash)}&next=${encodeURIComponent(safeNext(next))}`)
  setResponseStatus(event, 204)
  return null
})
