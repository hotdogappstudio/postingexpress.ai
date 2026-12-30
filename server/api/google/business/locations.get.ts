import { businessLocations } from '../../../services/business.service'

// The businesses the connected Google account manages, to choose which one belongs to a website.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  const { domain } = await validateQuery(event, trafficQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return businessLocations(event, ws.accountId, domain)
})
