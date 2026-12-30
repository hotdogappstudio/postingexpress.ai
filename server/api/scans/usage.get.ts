import { getScanUsage } from '../../services/scans.service'

export default defineEventHandler(async (event): Promise<ScanUsage> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getScanUsage(event, ws)
})
