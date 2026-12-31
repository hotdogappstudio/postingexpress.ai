import { savePost } from '../../../../../services/campaigns.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  const { title } = await savePost(event, ws, campaignParam(event), campaignParam(event, 'post'), (await validateBody(event, postTextSchema)).text)
  await logActivity(event, ws, 'campaign.post_edit', `In "${title}"`)
  setResponseStatus(event, 204)
  return null
})
