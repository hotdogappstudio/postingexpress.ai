import { addMarket } from '../../../../services/brandMarkets.service'

export default defineEventHandler(async (event): Promise<BrandMarket> => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-brain', 120, 10 * 60_000)
  const { name, market } = await addMarket(event, ws, id, await validateBody(event, brandMarketSchema))
  await logActivity(event, ws, 'brand.market_add', `Added the market ${market.country} (${market.language}) to ${name}`)
  setResponseStatus(event, 201)
  return market
})
