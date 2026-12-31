import { listBrands } from '../../services/brands.service'

export default defineEventHandler(async (event): Promise<BrandList> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listBrands(event, ws)
})
