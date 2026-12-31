import { markPosted } from '../../../services/postPlan.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'post-plan', 240, 10 * 60_000)
  const { title, network } = await markPosted(event, ws, postParam(event), (await validateBody(event, postedSchema)).link)
  await logActivity(event, ws, 'post.posted', `On ${postNetworkName(network)}, in "${title}"`)
  setResponseStatus(event, 204)
  return null
})
