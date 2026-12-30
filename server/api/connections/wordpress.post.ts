import { connectWordPressSite } from '../../services/connections.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  const input = await validateBody(event, wordpressConnectSchema)
  return { connection: await connectWordPressSite(event, ws, input) }
})
