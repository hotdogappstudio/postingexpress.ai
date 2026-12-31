import { addCampaign } from '../../services/campaigns.service'

export default defineEventHandler(async (event): Promise<{ id: string }> => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaigns', 60, 10 * 60_000)
  const { id, title, name } = await addCampaign(event, ws, await validateBody(event, campaignSchema))
  await logActivity(event, ws, 'campaign.add', `"${title}" for ${name}`)
  setResponseStatus(event, 201)
  return { id }
})
