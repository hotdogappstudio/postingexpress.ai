import { uploadCampaignPicture } from '../../../../services/campaigns.service'

/** A photo from the person's own computer or phone: for the campaign, or (?network=) for one network only. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  const id = campaignParam(event)
  rateLimit(event, 'campaign-upload', 40, 10 * 60_000)
  const { network } = validateQuery(event, uploadPictureSchema)
  const file = (await readMultipartFormData(event))?.find(p => p.name === 'file' && p.data?.length)
  if (!file) throw createError({ statusCode: 400, message: 'Choose a picture to upload.' })
  await uploadCampaignPicture(event, ws, id, file.data, network)
  setResponseStatus(event, 204)
  return null
})
