import { createHash, randomBytes } from 'node:crypto'
import { linkedinApproveUrl } from '../../../services/social/linkedin'
import { metaApproveUrl } from '../../../services/social/meta'
import { threadsApproveUrl } from '../../../services/social/threads'
import { xApproveUrl } from '../../../services/social/x'
import { isSocialTrip, socialAllowed, socialApp, socialPublishAllowed, socialRedirectUri } from '../../../services/social/accounts.service'
import { siteByDomain } from '../../../services/sites.service'

// Starts "Connect" for Facebook and Instagram (`meta`), Threads, LinkedIn or X: sends the person to the network's
// own screen, where they approve our app. The network then sends them back to callback.get.ts. A browser trip, not a
// request from a page, so every way out is a redirect to the Social tab with a short code it puts into words
// (?connect=<network>&result=…).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  try { await requirePlan(event, ws) } catch { return sendRedirect(event, '/app/billing') }
  const trip = getRouterParam(event, 'network')
  if (!isSocialTrip(trip)) throw createError({ statusCode: 404, message: 'No such network.' })
  const back = (code: string) => sendRedirect(event, `/app/social?connect=${trip}&result=${code}`)
  if (!(await socialAllowed(event, ws.accountId))) return back('not-available')
  // Facebook stands for the pair: Instagram comes with the Page.
  if (!(await socialPublishAllowed(trip === 'meta' ? 'facebook' : trip, ws.accountId, event))) return back('not-available')
  const app = socialApp(trip, event)
  if (!app) return back('not-configured')

  let domain: string
  try {
    domain = validateQuery(event, socialDomainSchema).domain
    // Only a website of this account can be connected.
    await siteByDomain(event, ws.accountId, domain)
  } catch {
    return back('failed')
  }

  // What we need again when the person comes back. X also wants proof that the one who comes back is the one who
  // left (PKCE): a secret we keep here, and its fingerprint sent along with the request.
  const state = randomBytes(24).toString('base64url')
  const verifier = trip === 'x' ? randomBytes(48).toString('base64url') : undefined
  setCookie(event, 'sx_social', JSON.stringify({ state, trip, domain, ...(verifier ? { verifier } : {}) }), {
    httpOnly: true, sameSite: 'lax', secure: !import.meta.dev, path: '/', maxAge: 600
  })
  const redirectUri = socialRedirectUri(event, trip)
  const url = trip === 'meta' ? metaApproveUrl(app, redirectUri, state)
    : trip === 'threads' ? threadsApproveUrl(app, redirectUri, state)
      : trip === 'linkedin' ? linkedinApproveUrl(app, redirectUri, state)
        : xApproveUrl(app, redirectUri, state, createHash('sha256').update(verifier!).digest('base64url'))
  return sendRedirect(event, url)
})
