// Security headers for every answer. Other websites may not show our pages in a frame, so nobody can lay a decoy over
// the dashboard or the admin area and trick a logged-in person into clicking. /embed/ is left out: customers show those
// articles on their own websites.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  // Until launch no search engine may list any page (shared/utils/searchHidden.ts).
  if (SITE_HIDDEN_FROM_SEARCH) setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  // The admin route rules in nuxt.config.ts match the address as written, and pages also open as /Admin or with an
  // encoded slash. Here the same "never keep a copy, never list it" holds for every way of writing it.
  let path = event.path.split('?')[0]!
  try {
    path = decodeURIComponent(path)
  } catch { /* a broken address is matched as it is */ }
  if (/^\/admin(-login)?(\/|$)/i.test(path)) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  }
  if (event.path.startsWith('/embed/')) return
  setResponseHeader(event, 'X-Frame-Options', 'SAMEORIGIN')
  setResponseHeader(event, 'Content-Security-Policy', "frame-ancestors 'self'")
})
