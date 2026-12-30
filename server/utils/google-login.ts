import type { H3Event } from 'h3'

/** Where Google sends the person back after they pick an account. Must be listed in Google Cloud. */
export const googleLoginRedirectUri = (event: H3Event) =>
  `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}/api/auth/google/callback`
