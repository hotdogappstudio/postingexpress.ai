import { z } from 'zod'
import { setEmailPreferences } from '../../services/broadcast.service'

const schema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), news: z.boolean() })

// The switch on the email preferences page: greetings and news emails on or off. The secret from the person's own
// email says who it is, so nobody can change this for someone else.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'email-preferences-save', 30, 10 * 60_000)
  const { token, news } = await validateBody(event, schema)
  const now = await setEmailPreferences(token, news)
  if (!now.found) setResponseStatus(event, 404)
  return now
})
