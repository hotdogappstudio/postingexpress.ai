import { actionUsage } from '../services/allowance.service'

// What the account has left of every button that spends AI money this month (see ACTION_LIMITS), for the
// "n left" shown next to each one. The account's own count: the same for every website and every team member.
export default defineEventHandler(async (event): Promise<ActionUsage> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return actionUsage(ws.accountId)
})
