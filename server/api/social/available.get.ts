import { socialAllowed } from '../../services/social/accounts.service'

// Whether this account can use the Social tab yet (see SOCIAL_TAB_LIVE). The article page asks before it shows
// "Turn into social posts".
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  return { available: await socialAllowed(event, ws.accountId) }
})
