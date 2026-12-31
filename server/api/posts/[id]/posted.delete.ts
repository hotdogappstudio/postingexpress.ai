import { unmarkPosted } from '../../../services/postPlan.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'post-plan', 240, 10 * 60_000)
  const { title } = await unmarkPosted(event, ws, postParam(event))
  await logActivity(event, ws, 'post.unposted', `In "${title}"`)
  setResponseStatus(event, 204)
  return null
})
