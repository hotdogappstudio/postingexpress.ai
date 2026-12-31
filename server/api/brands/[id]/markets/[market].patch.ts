import { updateMarket } from '../../../../services/brandMarkets.service'

export default defineEventHandler(async (event): Promise<BrandMarket> => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-brain', 120, 10 * 60_000)
  const { name, market } = await updateMarket(event, ws, id, brandParam(event, 'market'), await validateBody(event, brandMarketStyleSchema))
  await logActivity(event, ws, 'brand.market_update', `Changed the market ${market.country} (${market.language}) of ${name}`)
  return market
})
