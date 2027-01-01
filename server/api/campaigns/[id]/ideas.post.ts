import { startIdeas } from '../../../services/campaigns.service'

/** Has the AI suggest ideas. The answer comes at once; the page then asks how far it is. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-ai', 20, 10 * 60_000)
  const { title } = await startIdeas(event, ws, campaignParam(event), (await validateBody(event, campaignIdeasSchema)).type)
  await logActivity(event, ws, 'campaign.ideas', `"${title}"`)
  setResponseStatus(event, 202)
  return { started: true }
})
