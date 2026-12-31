import { getCampaign } from '../../../services/campaigns.service'

export default defineEventHandler(async (event): Promise<Campaign> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getCampaign(event, ws, campaignParam(event))
})
