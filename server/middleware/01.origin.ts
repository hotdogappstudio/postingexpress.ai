// CSRF guard: state-changing API calls must come from our own pages.
export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/') || ['GET', 'HEAD', 'OPTIONS'].includes(event.method)) return
  const origin = getRequestHeader(event, 'origin')
  if (!origin) return
  const host = getRequestHost(event, { xForwardedHost: true })
  if (new URL(origin).host !== host) {
    logSecurity(event, 'csrf_blocked', { detail: { origin, host, method: event.method } })
    throw createError({ statusCode: 403, message: 'Cross-site request blocked.' })
  }
})
