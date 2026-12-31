import { waitingPosts } from '../../services/postPlan.service'

export default defineEventHandler(async (event): Promise<PlannedPost[]> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return waitingPosts(event, ws)
})
