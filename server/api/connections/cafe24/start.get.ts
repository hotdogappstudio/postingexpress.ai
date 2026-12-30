import { randomBytes } from 'node:crypto'
import { cafe24ApproveUrl } from '../../../services/content/cafe24'
import { cafe24Allowed, cafe24App, cafe24MallOf, cafe24RedirectUri } from '../../../services/connections.service'
import { siteByDomain } from '../../../services/sites.service'

// Starts "Connect Cafe24": sends the person to Cafe24's own screen, where they approve our app for their shop.
// Cafe24 then sends them back to callback.get.ts. A browser trip, not a request from a page, so every way out is a
// redirect to the Integrations page with a short code it puts into words (?cafe24=…).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  try { await requirePlan(event, ws) } catch { return sendRedirect(event, '/app/billing') }
  const back = (code: string) => sendRedirect(event, `/app/apps?cafe24=${code}`)
  if (!(await cafe24Allowed(event, ws.accountId))) return back('not-available')
  const app = cafe24App(event)
  if (!app) return back('not-configured')

  let domain: string
  let mall: string
  try {
    const input = validateQuery(event, cafe24StartQuerySchema)
    // Only a website of this account can be connected.
    const site = await siteByDomain(event, ws.accountId, input.domain)
    domain = input.domain
    // "Connect again" sends no shop ID: the one this website is connected to is used.
    mall = input.mall ?? await cafe24MallOf(site.id)
  } catch {
    return back('shop-id')
  }
  if (!mall) return back('shop-id')

  // What we need again when the person comes back. The shop ID is kept here, never read from the address Cafe24
  // sends them back to: the keys are only ever asked from the shop that was approved.
  const state = randomBytes(24).toString('base64url')
  setCookie(event, 'sx_cafe24', JSON.stringify({ state, mall, domain }), {
    httpOnly: true, sameSite: 'lax', secure: !import.meta.dev, path: '/', maxAge: 600
  })
  return sendRedirect(event, cafe24ApproveUrl(mall, app, cafe24RedirectUri(event), state))
})
