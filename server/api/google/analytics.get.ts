import { analyticsTraffic } from '../../services/analytics.service'

// Without a period in the address it is the usual 28 days, which is what every page but Traffic & Rivals asks for.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const query = await validateQuery(event, trafficPeriodQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return analyticsTraffic(event, ws.accountId, query.domain, periodOf(query))
})
