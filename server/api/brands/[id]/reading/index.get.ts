import { getReading } from '../../../../services/brandReading.service'

export default defineEventHandler(async (event): Promise<BrandReading> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getReading(event, ws, brandParam(event))
})
