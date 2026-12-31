import { removeCampaignPhoto } from '../../../../services/campaigns.service'

/** Takes a photo off the campaign. The picture stays with the brand. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  await removeCampaignPhoto(event, ws, campaignParam(event), campaignParam(event, 'picture'))
  setResponseStatus(event, 204)
  return null
})
