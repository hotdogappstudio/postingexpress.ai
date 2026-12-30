import { randomBytes } from 'node:crypto'
import { googleAuthUrl, googleConfigured } from '../../services/google.service'

// Starts "Connect Google": sends the person to Google's consent screen. By default it asks for Search Console and
// Analytics (read-only). With ?service=business (the Local tab) it asks for Google Business Profile instead.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  // A browser trip, not a request from a page: an account without a plan is taken to Plan & billing instead.
  try { await requirePlan(event, ws) } catch { return sendRedirect(event, '/app/billing') }
  const back = (code: string) => sendRedirect(event, `/app/apps?google=${code}`)
  if (!googleConfigured(event)) return back('not-configured')

  // Only our own dashboard pages are allowed as the place to return to.
  const next = String(getQuery(event).next ?? '')
  const cookie = { httpOnly: true, sameSite: 'lax', secure: !import.meta.dev, path: '/', maxAge: 600 } as const
  const state = randomBytes(24).toString('base64url')
  setCookie(event, 'sx_google_state', state, cookie)
  setCookie(event, 'sx_google_next', /^\/app(\/[a-z0-9-]*)*$/.test(next) ? next : '/app/apps', cookie)
  // The Business Profile permission is only asked for once that feature is switched on (BUSINESS_PROFILE_LIVE), and
  // before that from an account the owner tries new tabs on (server/utils/earlyTabs.ts).
  const business = getQuery(event).service === 'business' && (BUSINESS_PROFILE_LIVE || await isEarlyTabsAccount(ws.accountId, event))
  return sendRedirect(event, googleAuthUrl(event, state, business ? 'business' : 'data'))
})
