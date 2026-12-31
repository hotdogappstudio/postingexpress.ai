import { addFact } from '../../../../services/brandBrain.service'

export default defineEventHandler(async (event): Promise<BrandFact> => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-brain', 120, 10 * 60_000)
  const { name, fact } = await addFact(event, ws, id, await validateBody(event, brandFactSchema))
  await logActivity(event, ws, 'brand.fact_add', `Added a ${fact.kind} to ${name}`)
  setResponseStatus(event, 201)
  return fact
})
