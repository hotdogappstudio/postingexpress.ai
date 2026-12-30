import { searchImpact } from '../../services/google.service'

// Traffic & Rivals: the "Since your first article" card.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = await validateQuery(event, trafficQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return searchImpact(event, ws.accountId, domain)
})
