import { listCampaigns } from '../../services/campaigns.service'

export default defineEventHandler(async (event): Promise<CampaignSummary[]> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listCampaigns(event, ws)
})
