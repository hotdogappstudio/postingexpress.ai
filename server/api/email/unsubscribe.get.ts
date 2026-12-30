import { unsubscribeFromBroadcasts } from '../../services/broadcast.service'

// The unsubscribe link at the bottom of every broadcast email (a seasonal greeting, an announcement). It works
// with one click and without logging in, then shows a page that says so and offers "Undo".
export default defineEventHandler(async (event) => {
  rateLimit(event, 'email-unsubscribe', 30, 10 * 60_000)
  const token = String(getQuery(event).token ?? '')
  let done = false
  try {
    done = isBroadcastToken(token) && await unsubscribeFromBroadcasts(token)
  } catch (err) {
    console.error('[broadcast] unsubscribe:', (err as Error).message)
    return sendRedirect(event, '/unsubscribe?state=failed', 302)
  }
  return sendRedirect(event, done ? `/unsubscribe?state=done&token=${token}` : '/unsubscribe?state=invalid', 302)
})
