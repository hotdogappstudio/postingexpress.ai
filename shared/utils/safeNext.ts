/**
 * Where to send someone after login. Only our own pages are allowed, so a crafted link can never
 * bounce a person to another website. `/payment/success` is included so a Stripe return that lost
 * its session cookie can still reach the thank-you page (and its conversion events) after login.
 */
export function safeNext(raw: unknown, fallback = '/app'): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback
  try {
    const url = new URL(raw, 'http://local.invalid')
    if (url.origin !== 'http://local.invalid') return fallback
    const path = url.pathname
    if (path === '/payment/success' || /^\/(app|scan)(\/|$)/.test(path)) {
      return `${path}${url.search}`
    }
    return fallback
  } catch {
    return fallback
  }
}
