import { timingSafeEqual } from 'node:crypto'
import { cafe24Allowed, cafe24App, cafe24RedirectUri, connectCafe24Site } from '../../../services/connections.service'

// Where Cafe24 sends the person back after they approve (or refuse) our app for their shop.
// This address is on file at Cafe24 Developers (Redirect URI), so it must never change:
//   https://www.postingexpress.ai/api/connections/cafe24/callback
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  try { await requirePlan(event, ws) } catch { return sendRedirect(event, '/app/billing') }
  const done = (code: string) => sendRedirect(event, `/app/apps?cafe24=${code}`)
  // Every way of not finishing gets a short code saying where it stopped. It is shown under the notice, so the
  // person can pass it on, and written to the server's log with what is known about it.
  const failed = (at: string, why = '') => {
    console.warn('[cafe24] connect stopped at', at, why)
    return sendRedirect(event, `/app/apps?cafe24=failed&at=${encodeURIComponent(at)}`)
  }

  let kept: { state?: string; mall?: string; domain?: string } = {}
  try { kept = JSON.parse(getCookie(event, 'sx_cafe24') ?? '{}') ?? {} } catch { /* treated as missing */ }
  deleteCookie(event, 'sx_cafe24', { path: '/' })

  if (!(await cafe24Allowed(event, ws.accountId))) return done('not-available')
  if (!cafe24App(event)) return done('not-configured')
  const { code, state, error, error_description: said } = getQuery(event) as Record<string, string | undefined>
  if (error === 'access_denied') return done('denied')
  // Cafe24 turned the request down on its own screen, e.g. "invalid_scope" when our app has not been given a permission.
  if (error) return failed(`approve-${String(error).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 40) || 'error'}`, String(said ?? '').slice(0, 300))

  // The state we set before leaving must come back unchanged, so a stranger can't attach their shop to this account.
  const expected = Buffer.from(typeof kept.state === 'string' ? kept.state : '')
  const given = Buffer.from(typeof state === 'string' ? state : '')
  const mall = cleanCafe24Mall(typeof kept.mall === 'string' ? kept.mall : '')
  // What we kept for the way back is gone: over ten minutes went by, or the trip did not start on this website.
  if (!expected.length || !mall || typeof kept.domain !== 'string') return failed('return-cookie')
  if (typeof code !== 'string' || !code) return failed('return-code')
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return failed('return-state')

  try {
    const connection = await connectCafe24Site(event, ws, { domain: kept.domain, mall, code, redirectUri: cafe24RedirectUri(event) })
    return done(connection.needs === 'board' ? 'board' : 'connected')
  } catch (err) {
    // connectCafe24Site names the step Cafe24 stopped at. Without one, Cafe24 was fine and saving is what failed.
    const at = (err as { data?: { at?: unknown } }).data?.at
    return failed(typeof at === 'string' ? at : 'save', (err as Error).message)
  }
})
