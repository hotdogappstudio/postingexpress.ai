import { searchChances } from '../../services/google.service'

// Google Search: the "Your best chances on Google" card.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = await validateQuery(event, trafficQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return searchChances(event, ws.accountId, domain)
})
