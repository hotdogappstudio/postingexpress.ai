import { z } from 'zod'
import { restoreBrand } from '../../../services/brands.service'

export default defineEventHandler(async (event): Promise<Brand> => {
  const ws = await requireMember(event, 'brands.edit')
  await requirePlan(event, ws)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Brand not found.' })
  const brand = await restoreBrand(event, ws, id.data)
  await logActivity(event, ws, 'brand.restore', `Restored the brand ${brand.name}`)
  return brand
})
