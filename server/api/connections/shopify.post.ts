import { connectShopifySite } from '../../services/connections.service'

// Answers { connection } once connected, or { connection: null, blogs } when the store has several blogs to choose from.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  if (!blogPlatformReady('shopify')) throw createError({ statusCode: 404, message: 'Publishing to Shopify is not available yet.' })
  const input = await validateBody(event, shopifyConnectSchema)
  return connectShopifySite(event, ws, input)
})
