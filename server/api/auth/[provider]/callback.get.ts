import { timingSafeEqual } from 'node:crypto'
import { getMeOrReject } from '../../../services/account.service'

// Where Facebook / LINE / Naver / LinkedIn send the person back (Google has its own, google/callback.get.ts).
// We swap the code for their profile, then sign them in. A brand-new person gets an account automatically.
export default defineEventHandler(async (event) => {
  const cookies = parseCookies(event)
  const next = safeNext(cookies.sx_oauth_next)
  deleteCookie(event, 'sx_oauth_state', { path: '/' })
  deleteCookie(event, 'sx_oauth_next', { path: '/' })
  const fail = (code: string) => sendRedirect(event, `/login?error=${code}`)

  const id = getRouterParam(event, 'provider')
  if (!isSocialProvider(id)) return fail('unavailable')

  const { code, state, error } = getQuery(event) as Record<string, string | undefined>
  if (error) return fail(error === 'access_denied' ? 'denied' : 'failed')

  const expected = Buffer.from(cookies.sx_oauth_state ?? '')
  const given = Buffer.from(state ?? '')
  if (!code || !expected.length || expected.length !== given.length || !timingSafeEqual(expected, given)) return fail('failed')

  const { clientId, clientSecret } = socialCredentials(event, id)
  if (!clientId || !clientSecret) return fail('unavailable')

  event.context.sessionOnly = false
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })

  try {
    const profile = await getSocialProvider(id).profile(code, clientId, clientSecret, socialRedirectUri(event, id), state ?? '')
    const user = await signInWithConfirmedEmail(event, profile)

    event.context.user = user
    try {
      await getMeOrReject(event, user)
    } catch (err) {
      // Their seat on a team was turned off. getMeOrReject has already ended the session.
      return fail((err as { statusCode?: number }).statusCode === 403 ? 'disabled' : 'failed')
    }
  } catch (err) {
    const message = (err as Error).message
    if (message === 'no_email') return fail('noemail')
    console.error(`[${id} login]`, message)
    return fail('failed')
  }

  return sendRedirect(event, next)
})
