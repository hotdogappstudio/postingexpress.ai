import { cafe24Signed } from '../../../services/content/cafe24'
import { cafe24App } from '../../../services/connections.service'

// Our app's address at Cafe24 (App URL). Cafe24 opens it when a shop's owner installs our app from Cafe24, or clicks
// it in their Cafe24 admin. This address is on file at Cafe24 Developers, so it must never change:
//   https://www.postingexpress.ai/api/connections/cafe24/app
//
// Nothing is connected here: the person is taken to the Integrations page with their shop's ID filled in, where they
// pick the website and press Connect. (They may first be asked to log in: the page they wanted is kept.)
// Cafe24 signs the address with our app's secret. An address whose signature is wrong is still taken to the page, but
// without the shop ID, so a made-up link cannot put a stranger's shop into somebody's form.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const app = cafe24App(event)
  const mall = cleanCafe24Mall(String(getQuery(event).mall_id ?? ''))
  if (!app || !mall) return sendRedirect(event, '/app/apps')
  // The signature is over the address exactly as it arrived, so it is read before anything decodes it.
  const asked = event.path.indexOf('?')
  if (!cafe24Signed(asked < 0 ? '' : event.path.slice(asked + 1), app)) {
    console.warn('[cafe24] app address opened with a wrong signature', mall)
    return sendRedirect(event, '/app/apps')
  }
  return sendRedirect(event, `/app/apps?mall=${mall}`)
})
