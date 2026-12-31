import { startPosts } from '../../../../services/campaigns.service'

/** Has the AI write the posts that are not there yet. The answer comes at once; the page then asks how far it is. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-ai', 20, 10 * 60_000)
  const { title, count } = await startPosts(event, ws, campaignParam(event), await validateBody(event, writePostsSchema))
  await logActivity(event, ws, 'campaign.write', `${count} for "${title}"`)
  setResponseStatus(event, 202)
  return { started: true }
})
