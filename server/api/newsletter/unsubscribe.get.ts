import { unsubscribe } from '../../services/newsletter.service'

// The unsubscribe link in every newsletter email. Works with one click, no login.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'newsletter-link', 30, 10 * 60_000)
  const token = String(getQuery(event).token ?? '')
  const ok = /^[a-f0-9]{64}$/.test(token) && await unsubscribe(event, token)
  return sendRedirect(event, `/newsletter?state=${ok ? 'unsubscribed' : 'invalid'}`, 302)
})
