import { timingSafeEqual } from 'node:crypto'
import { connectGoogle, googleConfigured, googleStatus } from '../../services/google.service'

// Where Google sends the person back after they allow (or refuse) access.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  try { await requirePlan(event, ws) } catch { return sendRedirect(event, '/app/billing') }
  const cookies = parseCookies(event)
  const next = cookies.sx_google_next?.startsWith('/app') ? cookies.sx_google_next : '/app/apps'
  deleteCookie(event, 'sx_google_state', { path: '/' })
  deleteCookie(event, 'sx_google_next', { path: '/' })
  const done = (code: string) => sendRedirect(event, `${next}${next.includes('?') ? '&' : '?'}google=${code}`)

  const { code, state, error } = getQuery(event) as Record<string, string | undefined>
  if (!googleConfigured(event)) return done('not-configured')
  if (error) return done(error === 'access_denied' ? 'denied' : 'failed')

  // The state we set before leaving must come back unchanged, so a stranger can't attach their Google account to ours.
  const expected = Buffer.from(cookies.sx_google_state ?? '')
  const given = Buffer.from(state ?? '')
  if (!code || !expected.length || expected.length !== given.length || !timingSafeEqual(expected, given)) return done('failed')

  try {
    const result = await connectGoogle(event, ws.accountId, code)
    if (result === 'connected') {
      const now = await googleStatus(event, ws.accountId)
      const allowed = [now.searchConsole && 'Search Console', now.analytics && 'Analytics', now.business && 'Business Profile'].filter(Boolean)
      await logActivity(event, ws, 'integration.connect', `Connected Google (${allowed.join(', ')})`)
    }
    return done(result)
  } catch {
    return done('failed')
  }
})
