import { connectShoplineSite } from '../../services/connections.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  if (!blogPlatformReady('shopline')) throw createError({ statusCode: 404, message: 'Publishing to SHOPLINE is not available yet.' })
  const input = await validateBody(event, shoplineConnectSchema)
  return { connection: await connectShoplineSite(event, ws, input) }
})
