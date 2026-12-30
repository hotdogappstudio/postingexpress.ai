import { connectWixSite } from '../../services/connections.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  if (!blogPlatformReady('wix')) throw createError({ statusCode: 404, message: 'Publishing to Wix is not available yet.' })
  const input = await validateBody(event, wixConnectSchema)
  return { connection: await connectWixSite(event, ws, input) }
})
