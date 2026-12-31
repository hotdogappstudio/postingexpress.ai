import { planPosts } from '../../services/postPlan.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'post-plan', 240, 10 * 60_000)
  const { posts, at } = await validateBody(event, planPostsSchema)
  const answer = await planPosts(event, ws, posts, at)
  await logActivity(event, ws, 'post.plan', `${answer.planned === 1 ? '1 post' : `${answer.planned} posts`}${at ? ` for ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC` : ': no day'}`)
  return answer
})
