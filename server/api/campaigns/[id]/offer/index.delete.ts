import { removeOffer } from '../../../../services/campaigns.service'

/** There is no offer after all. Promotional posts that are not out yet cannot be approved any more. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostApprover(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  const { title } = await removeOffer(event, ws, campaignParam(event))
  await logActivity(event, ws, 'campaign.offer_remove', `For "${title}"`)
  setResponseStatus(event, 204)
  return null
})
