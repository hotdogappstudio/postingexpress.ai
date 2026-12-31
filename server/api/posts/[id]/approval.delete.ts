import { withdrawApproval } from '../../../services/postPlan.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostApprover(event)
  rateLimit(event, 'post-plan', 240, 10 * 60_000)
  const { title } = await withdrawApproval(event, ws, postParam(event))
  await logActivity(event, ws, 'post.withdraw', `In "${title}"`)
  setResponseStatus(event, 204)
  return null
})
