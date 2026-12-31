import { removeCampaignPicture } from '../../../../services/campaigns.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  await removeCampaignPicture(event, ws, campaignParam(event), campaignParam(event, 'picture'))
  setResponseStatus(event, 204)
  return null
})
