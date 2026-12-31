import { approvePosts } from '../../services/postPlan.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostApprover(event)
  rateLimit(event, 'post-plan', 240, 10 * 60_000)
  const answer = await approvePosts(event, ws, (await validateBody(event, approvePostsSchema)).posts)
  await logActivity(event, ws, 'post.approve', answer.approved === 1 ? '1 post' : `${answer.approved} posts`)
  return answer
})
