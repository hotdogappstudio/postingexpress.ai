import { addBrand } from '../../services/brands.service'

export default defineEventHandler(async (event): Promise<Brand> => {
  const ws = await requireMember(event, 'brands.edit')
  await requirePlan(event, ws)
  rateLimit(event, 'brands', 30, 10 * 60_000)
  const brand = await addBrand(event, ws, await validateBody(event, brandSchema))
  await logActivity(event, ws, 'brand.add', `Added the brand ${brand.name}`)
  setResponseStatus(event, 201)
  return brand
})
