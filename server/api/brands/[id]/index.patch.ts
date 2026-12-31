import { saveBasics } from '../../../services/brandBrain.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  const { name } = await saveBasics(event, ws, id, await validateBody(event, brandBasicsSchema))
  await logActivity(event, ws, 'brand.update', `Changed the brand ${name}`)
  setResponseStatus(event, 204)
  return null
})
