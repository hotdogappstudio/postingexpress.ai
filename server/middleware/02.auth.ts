import { getMeOrSignOut } from '../services/account.service'
import { countVisit, rememberFirstVisit, touchAccount, touchDue } from '../services/insights.service'

const isAsset = (path: string) => /^\/(_nuxt|__nuxt|_ipx)\//.test(path) || /\.[a-z0-9]{2,5}(\?|$)/i.test(path)

// A browser is either in the staff area or in a customer account, never both. While a staff login is running, the
// customer login page and the customer dashboard send the person back to the admin area, where "Log out" is.
// (Staff log in on their own page, /admin-login, with their own cookie: see server/utils/staff.ts.)
const CUSTOMER_ONLY = /^\/(login|app)(\/|\?|$)/
async function staffLoggedIn(event: Parameters<typeof getStaff>[0]): Promise<boolean> {
  if (!getCookie(event, STAFF_COOKIE)) return false
  try {
    return !!await getStaff(event)
  } catch {
    return false // never let a hiccup here break a customer's page
  }
}

// Verifies (and refreshes) the session once per request on the outer response, so rotated
// tokens are always written back as cookies. Page requests also get the account preloaded
// for SSR, which `app/plugins/auth.server.ts` hands to the client.
// For the admin's reports it also notes how a new visitor found us (first page only) and, once a day per browser, that
// the account was active, and it counts visits to the website (see insights.service.ts). None of these can fail or
// slow down the request.
export default defineEventHandler(async (event) => {
  if (isAsset(event.path)) return
  const page = !event.path.startsWith('/api/')
  if (page && event.method === 'GET' && CUSTOMER_ONLY.test(event.path) && await staffLoggedIn(event)) {
    return sendRedirect(event, '/admin?from=customer', 302)
  }
  if (page) rememberFirstVisit(event)
  countVisit(event, page)
  const user = await getCurrentUser(event)
  if (!user) return
  if (page) {
    const me = await getMeOrSignOut(event, user)
    event.context.me = me
    if (me) touchAccount(event, user, { accountId: me.account.id, isOwner: me.member.isOwner })
  } else if (touchDue(event, user)) {
    // Someone who logged in or signed up without loading a new page since (the app does not reload after a log in):
    // their first request today is noted here instead. A turned-off seat is left for the route itself to refuse.
    try {
      touchAccount(event, user, await requireWorkspace(event, user))
    } catch { /* not ours to report */ }
  }
})
