import { randomBytes } from 'node:crypto'

// Starts "Continue with Facebook / LINE / Naver / LinkedIn" (Google has its own route, google.get.ts). The person
// goes straight to the provider and comes back to /api/auth/<provider>/callback. It is a normal page
// visit (not a fetch), so any problem sends them back to /login with a message.
export default defineEventHandler((event) => {
  rateLimit(event, 'oauth', 20, 60_000)

  const id = getRouterParam(event, 'provider')
  if (!isSocialProvider(id)) return sendRedirect(event, '/login?error=unavailable')

  const { clientId, clientSecret } = socialCredentials(event, id)
  if (!clientId || !clientSecret) return sendRedirect(event, '/login?error=unavailable')

  // Social login always keeps the person logged in, like ticking "Keep me logged in".
  deleteCookie(event, SESSION_ONLY_COOKIE, { path: '/' })

  // `state` must come back unchanged, so a stranger can't push their own login onto someone else.
  const state = randomBytes(24).toString('base64url')
  const cookie = { httpOnly: true, sameSite: 'lax', secure: !import.meta.dev, path: '/', maxAge: 600 } as const
  setCookie(event, 'sx_oauth_state', state, cookie)
  setCookie(event, 'sx_oauth_next', safeNext(getQuery(event).next), cookie)

  const provider = getSocialProvider(id)
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: socialRedirectUri(event, id),
    response_type: 'code',
    ...(provider.scope ? { scope: provider.scope } : {}),
    state,
    ...provider.extra
  })
  return sendRedirect(event, `${provider.authorizeUrl}?${params}`)
})
