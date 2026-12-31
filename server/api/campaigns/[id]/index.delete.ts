import { removeCampaign } from '../../../services/campaigns.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  const { title } = await removeCampaign(event, ws, campaignParam(event))
  await logActivity(event, ws, 'campaign.remove', `"${title}"`)
  setResponseStatus(event, 204)
  return null
})
