import { isSecurityProbe } from '../../shared/utils/security'

/**
 * Answers known hack-probe paths with 404 and records them in the security log. Real pages are left alone.
 * Runs early so scanners never reach a heavier handler.
 */
export default defineEventHandler((event) => {
  const path = event.path || '/'
  // Only the path (Nuxt may include the query on event.path in some setups).
  const bare = path.split('?')[0] || '/'
  if (!isSecurityProbe(bare)) return
  logSecurity(event, 'probe', { detail: { path: bare.slice(0, 200) } })
  // No English message: scanners get a bare 404, and the i18n checker does not need a translation.
  throw createError({ statusCode: 404 })
})
