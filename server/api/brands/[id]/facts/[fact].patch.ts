import { updateFact } from '../../../../services/brandBrain.service'

export default defineEventHandler(async (event): Promise<BrandFact> => {
  const { ws, id } = await requireBrandEditor(event)
  const { name, fact } = await updateFact(event, ws, id, brandParam(event, 'fact'), await validateBody(event, brandFactSchema))
  await logActivity(event, ws, 'brand.fact_update', `Changed a ${fact.kind} of ${name}`)
  return fact
})
