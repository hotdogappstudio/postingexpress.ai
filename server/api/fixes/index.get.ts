import { listFixStatus } from '../../services/fixes.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, fixStatusQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listFixStatus(event, ws.accountId, domain)
})
