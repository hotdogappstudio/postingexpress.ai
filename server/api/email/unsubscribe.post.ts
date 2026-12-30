import { unsubscribeFromBroadcasts } from '../../services/broadcast.service'

// The "Unsubscribe" button that Gmail, Yahoo and other mail apps show next to the sender's name. They call this
// address themselves, with POST and without opening a page (the List-Unsubscribe-Post header of the email), so
// the answer is a plain yes or no. The secret in the address is what says who it is.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'email-unsubscribe', 30, 10 * 60_000)
  const token = String(getQuery(event).token ?? '')
  if (!isBroadcastToken(token) || !await unsubscribeFromBroadcasts(token)) {
    setResponseStatus(event, 404)
    return { unsubscribed: false }
  }
  return { unsubscribed: true }
})
