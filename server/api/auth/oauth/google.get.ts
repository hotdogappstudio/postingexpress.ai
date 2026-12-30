import { randomBytes } from 'node:crypto'

// Starts "Continue with Google". The person goes straight to Google and Google sends them back to
// OUR site (/api/auth/google/callback), so the consent screen shows our own domain, not supabase.co.
// It is a normal page visit (not a fetch), so any problem sends them back to /login with a message.
export default defineEventHandler((event) => {
  rateLimit(event, 'oauth', 20, 60_000)

  const { clientId } = useRuntimeConfig(event).googleLogin
  if (!clientId) return sendRedirect(event, '/login?error=unavailable')

  // Social login always keeps the person logged in, like ticking "Keep me logged in".
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })

  // `state` must come back unchanged, so a stranger can't push their own Google login onto someone else.
  const state = randomBytes(24).toString('base64url')
  const cookie = { httpOnly: true, sameSite: 'lax', secure: !import.meta.dev, path: '/', maxAge: 600 } as const
  setCookie(event, 'sx_oauth_state', state, cookie)
  setCookie(event, 'sx_oauth_next', safeNext(getQuery(event).next), cookie)

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleLoginRedirectUri(event),
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state
  })
  return sendRedirect(event, `https://accounts.google.com/o/oauth2/v2/auth?${params}`)
})
