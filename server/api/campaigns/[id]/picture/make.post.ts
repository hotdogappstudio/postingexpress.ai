import { startPicture } from '../../../../services/campaigns.service'

/** Has the AI make a picture. The answer comes at once; the page then asks how far it is. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-ai', 20, 10 * 60_000)
  const { title } = await startPicture(event, ws, campaignParam(event), await validateBody(event, makePictureSchema))
  await logActivity(event, ws, 'campaign.picture_make', `For "${title}"`)
  setResponseStatus(event, 202)
  return { started: true }
})
