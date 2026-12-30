import { confirm } from '../../services/newsletter.service'

// The link in the confirmation email. Sends the reader to a friendly page either way.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'newsletter-link', 30, 10 * 60_000)
  const token = String(getQuery(event).token ?? '')
  const ok = /^[a-f0-9]{64}$/.test(token) && await confirm(event, token)
  return sendRedirect(event, `/newsletter?state=${ok ? 'confirmed' : 'invalid'}`, 302)
})
