import { blogLinkedFromHome } from '../../services/connections.service'
import { siteByDomain } from '../../services/sites.service'

/**
 * Whether the website's home page links to its connected blog: `linked` is null when we cannot tell.
 * `blogUrl` is the blog's own page, when known.
 */
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, connectionQuerySchema)
  const site = await siteByDomain(event, ws.accountId, domain)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return blogLinkedFromHome(site.id)
})
