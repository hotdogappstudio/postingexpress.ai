import { addCampaignPhoto } from '../../../../services/campaigns.service'

/** One photo of the product, from the person's own computer or phone. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  const id = campaignParam(event)
  rateLimit(event, 'campaign-upload', 40, 10 * 60_000)
  const file = (await readMultipartFormData(event))?.find(p => p.name === 'file' && p.data?.length)
  if (!file) throw createError({ statusCode: 400, message: 'Choose a picture to upload.' })
  await addCampaignPhoto(event, ws, id, file.data)
  setResponseStatus(event, 204)
  return null
})
