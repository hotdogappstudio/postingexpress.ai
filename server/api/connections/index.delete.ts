import { disconnectBlog } from '../../services/connections.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.disconnect')
  const { domain } = validateQuery(event, connectionQuerySchema)
  await disconnectBlog(event, ws, domain)
  setResponseStatus(event, 204)
  return null
})
