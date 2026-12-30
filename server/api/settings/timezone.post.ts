import { fillAccountTimeZone } from '../../services/account.service'

// The dashboard hands over the time zone of the browser once, so the reports arrive at 8:00 where the owner is
// instead of 8:00 UTC. Only the owner's browser counts (a team member may sit somewhere else), and only while nobody
// has chosen a time zone: one picked in Settings is never changed by this.
export default defineEventHandler(async (event): Promise<{ saved: boolean }> => {
  const ws = await requireMember(event)
  const { timezone } = await validateBody(event, timezoneSchema)
  if (!ws.isOwner) return { saved: false }
  const outcome = await fillAccountTimeZone(event, ws.accountId, timezone)
  // Not saved because the database could not be reached: an error, so the dashboard asks again the next time it
  // opens instead of noting "done". No words with it: no customer ever sees this answer.
  if (outcome === 'failed') throw createError({ statusCode: 503 })
  return { saved: outcome === 'saved' }
})
