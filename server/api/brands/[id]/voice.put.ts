import { saveVoice } from '../../../services/brandBrain.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  const { name } = await saveVoice(event, ws, id, await validateBody(event, brandVoiceSchema))
  await logActivity(event, ws, 'brand.voice', `Changed the voice of ${name}`)
  setResponseStatus(event, 204)
  return null
})
