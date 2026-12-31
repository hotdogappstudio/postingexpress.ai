import { getMeOrReject } from '../../services/account.service'
export default defineEventHandler(async (event) => {
  rateLimit(event, 'login', 5, 60_000)
  const { email, password, remember } = await validateBody(event, loginSchema)
  // In 15 minutes: 30 tries from one network, 10 of them for one email. Counted per network, not per email alone,
  // so nobody can lock a customer out by typing wrong passwords for their email.
  try {
    await ipLimit(event, 'login', 30, 15 * 60_000)
    await ipLimit(event, 'login', 10, 15 * 60_000, email)
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode === 429) {
      logSecurity(event, 'customer_login_blocked', { email, detail: { reason: 'rate_limit' } })
    }
    throw err
  }

  event.context.sessionOnly = !remember
  if (remember) deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })
  else setCookie(event, SESSION_ONLY_COOKIE, '1', { path: '/', httpOnly: true, sameSite: 'lax', secure: !import.meta.dev })

  const { data, error } = await useServerSupabase(event).auth.signInWithPassword({ email, password })
  if (error?.code === 'email_not_confirmed') {
    throw createError({ statusCode: 403, message: 'Please confirm your email first. Check your inbox for the link.', data: { code: EMAIL_NOT_CONFIRMED } })
  }
  // The login service itself did not answer (busy, blocked or down): that says nothing about the password.
  if (error && (!error.status || error.status === 429 || error.status >= 500)) {
    logSecurity(event, 'customer_login_fail', { email, detail: { reason: 'service_unavailable' } })
    throw createError({ statusCode: 503, message: st(event, 'We could not log you in right now. Please try again in a few minutes.') })
  }
  if (error || !data.user) {
    logSecurity(event, 'customer_login_fail', { email })
    throw createError({ statusCode: 401, message: "That email and password don't match. Please try again." })
  }

  event.context.user = data.user
  return getMeOrReject(event, data.user)
})
