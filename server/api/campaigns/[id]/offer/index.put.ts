import { confirmOffer } from '../../../../services/campaigns.service'

/** A person who may approve posts confirms an offer: only then a promotional post can be written. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostApprover(event)
  rateLimit(event, 'campaign-edit', 240, 10 * 60_000)
  const offer = await validateBody(event, campaignOfferSchema)
  const { title } = await confirmOffer(event, ws, campaignParam(event), offer)
  await logActivity(event, ws, 'campaign.offer', `For "${title}": ${offer.text}${offer.ends ? ` (until ${offer.ends})` : ''}`)
  setResponseStatus(event, 204)
  return null
})
