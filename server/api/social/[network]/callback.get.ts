import { timingSafeEqual } from 'node:crypto'
import { connectTrip, isSocialTrip, socialAllowed, socialApp, socialPublishAllowed, socialRedirectUri } from '../../../services/social/accounts.service'

// Where a network sends the person back after they approve (or refuse) our app.
// These addresses are on file with each network, so they must never change:
//   https://www.postingexpress.ai/api/social/<meta|threads|linkedin|x>/callback
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  try { await requirePlan(event, ws) } catch { return sendRedirect(event, '/app/billing') }
  const trip = getRouterParam(event, 'network')
  if (!isSocialTrip(trip)) throw createError({ statusCode: 404, message: 'No such network.' })
  const done = (code: string) => sendRedirect(event, `/app/social?connect=${trip}&result=${code}`)
  // Every way of not finishing gets a short code saying where it stopped. It is shown under the notice, so the
  // person can pass it on, and written to the server's log with what is known about it.
  const failed = (at: string, why = '') => {
    console.warn('[social] connect stopped at', trip, at, why)
    return sendRedirect(event, `/app/social?connect=${trip}&result=failed&at=${encodeURIComponent(at)}`)
  }

  let kept: { state?: string; trip?: string; domain?: string; verifier?: string } = {}
  try { kept = JSON.parse(getCookie(event, 'sx_social') ?? '{}') ?? {} } catch { /* treated as missing */ }
  deleteCookie(event, 'sx_social', { path: '/' })

  if (!(await socialAllowed(event, ws.accountId)) || !(await socialPublishAllowed(trip === 'meta' ? 'facebook' : trip, ws.accountId, event))) return done('not-available')
  if (!socialApp(trip, event)) return done('not-configured')
  const { code, state, error, error_description: said } = getQuery(event) as Record<string, string | undefined>
  if (error && /denied|cancel/i.test(String(error))) return done('denied')
  // The network turned the request down on its own screen, e.g. when our app has not been given a permission.
  if (error) return failed(`approve-${String(error).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 40) || 'error'}`, String(said ?? '').slice(0, 300))

  // The state we set before leaving must come back unchanged, so a stranger can't attach their account to this one.
  const expected = Buffer.from(typeof kept.state === 'string' ? kept.state : '')
  const given = Buffer.from(typeof state === 'string' ? state : '')
  // What we kept for the way back is gone: over ten minutes went by, or the trip did not start on this website.
  if (!expected.length || kept.trip !== trip || typeof kept.domain !== 'string') return failed('return-cookie')
  if (typeof code !== 'string' || !code) return failed('return-code')
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return failed('return-state')
  if (trip === 'x' && typeof kept.verifier !== 'string') return failed('return-cookie')

  try {
    return done(await connectTrip(event, ws, trip, { domain: kept.domain, code, redirectUri: socialRedirectUri(event, trip), verifier: kept.verifier }))
  } catch (err) {
    // connectTrip names the step the network stopped at.
    const at = (err as { data?: { at?: unknown } }).data?.at
    return failed(typeof at === 'string' ? at : 'save', (err as Error).message)
  }
})
