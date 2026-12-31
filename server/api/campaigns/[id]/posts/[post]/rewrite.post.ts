import { startRewrite } from '../../../../../services/campaigns.service'

/** Has the AI write one post again. The answer comes at once; the page then asks how far it is. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-rewrite', 40, 10 * 60_000)
  const { title } = await startRewrite(event, ws, campaignParam(event), campaignParam(event, 'post'), (await validateBody(event, postWishSchema)).wish)
  await logActivity(event, ws, 'campaign.rewrite', `"${title}"`)
  setResponseStatus(event, 202)
  return { started: true }
})
