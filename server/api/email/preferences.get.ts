import { z } from 'zod'
import { emailPreferences } from '../../services/broadcast.service'

const schema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) })

// What the email preferences page shows: whether the person a link belongs to gets our greetings and news emails.
// The secret from their own email says who it is, so there is no login.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'email-preferences', 60, 10 * 60_000)
  const { token } = await validateQuery(event, schema)
  return emailPreferences(token)
})
