import { getBrain } from '../../../services/brandBrain.service'

export default defineEventHandler(async (event): Promise<BrandBrain> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getBrain(event, ws, brandParam(event))
})
