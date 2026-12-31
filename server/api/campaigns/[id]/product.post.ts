import { startProduct } from '../../../services/campaigns.service'

/** Has the AI look at the photos of the product. The answer comes at once; the page then asks how far it is. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaign-ai', 20, 10 * 60_000)
  const { title } = await startProduct(event, ws, campaignParam(event))
  await logActivity(event, ws, 'campaign.product', `"${title}"`)
  setResponseStatus(event, 202)
  return { started: true }
})
