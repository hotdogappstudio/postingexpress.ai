import { cafe24Allowed, cafe24App, getConnection } from '../../services/connections.service'
import { siteByDomain } from '../../services/sites.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, connectionQuerySchema)
  const site = await siteByDomain(event, ws.accountId, domain)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  // `cafe24`: whether this account can connect a Cafe24 shop. While Cafe24 is switched off for customers, the
  // testing accounts still can (see cafe24Allowed), so the page cannot work it out by itself.
  const [connection, allowed] = await Promise.all([getConnection(site.id), cafe24Allowed(event, ws.accountId)])
  return { connection, cafe24: allowed && !!cafe24App(event) }
})
