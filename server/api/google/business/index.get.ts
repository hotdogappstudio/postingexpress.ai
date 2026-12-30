import { localProfile } from '../../../services/business.service'

// The Local tab: the Google Business Profile linked to a website, or the reason there is nothing to show yet.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = await validateQuery(event, trafficQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return localProfile(event, ws.accountId, domain)
})
