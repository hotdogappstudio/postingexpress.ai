import { removeFact } from '../../../../services/brandBrain.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  const { name } = await removeFact(event, ws, id, brandParam(event, 'fact'))
  await logActivity(event, ws, 'brand.fact_remove', `Removed a product or fact of ${name}`)
  setResponseStatus(event, 204)
  return null
})
