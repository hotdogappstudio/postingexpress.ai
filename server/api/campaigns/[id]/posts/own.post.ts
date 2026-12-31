import { addOwnPost } from '../../../../services/campaigns.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  const { title } = await addOwnPost(event, ws, campaignParam(event), await validateBody(event, ownPostSchema))
  await logActivity(event, ws, 'campaign.post_add', `In "${title}"`)
  setResponseStatus(event, 201)
  return { added: true }
})
