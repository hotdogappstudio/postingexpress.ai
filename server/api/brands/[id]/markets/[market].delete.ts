import { removeMarket } from '../../../../services/brandMarkets.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  const { name } = await removeMarket(event, ws, id, brandParam(event, 'market'))
  await logActivity(event, ws, 'brand.market_remove', `Removed a market of ${name}`)
  setResponseStatus(event, 204)
  return null
})
