import { z } from 'zod'
import { resubscribeToBroadcasts } from '../../services/broadcast.service'

const schema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) })

// "Undo" on the page the unsubscribe link opens: the person gets our emails again. The secret from their own
// email is what says who it is, so nobody can do this for someone else.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'email-resubscribe', 20, 10 * 60_000)
  const { token } = await validateBody(event, schema)
  if (!await resubscribeToBroadcasts(token)) {
    setResponseStatus(event, 404)
    return { subscribed: false }
  }
  return { subscribed: true }
})
