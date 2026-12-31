import { postSummary } from '../../services/postPlan.service'

export default defineEventHandler(async (event): Promise<PostSummary> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return postSummary(event, ws)
})
