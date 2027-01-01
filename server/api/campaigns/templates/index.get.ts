import { listTemplates } from '../../../services/campaignTemplates.service'

export default defineEventHandler(async (event): Promise<CampaignTemplate[]> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listTemplates(event, ws)
})
