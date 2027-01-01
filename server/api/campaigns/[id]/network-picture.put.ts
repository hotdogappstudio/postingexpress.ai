import { chooseNetworkPicture } from '../../../services/campaigns.service'

/** A picture of its own for one network, or (null) the campaign's picture again. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  const { network, pictureId } = await validateBody(event, networkPictureSchema)
  await chooseNetworkPicture(event, ws, campaignParam(event), network, pictureId)
  setResponseStatus(event, 204)
  return null
})
