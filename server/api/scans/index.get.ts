import { listScans } from '../../services/scans.service'

// The recent scans of one website. The dashboard shows one website at a time, so it never asks for them all.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  const { domain } = validateQuery(event, scanListQuerySchema)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listScans(event, ws.accountId, domain)
})
