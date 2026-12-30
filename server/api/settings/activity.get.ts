import { listActivity } from '../../services/account.service'

export default defineEventHandler(async (event): Promise<ActivityItem[]> => {
  const ws = await requireMember(event, 'activity.view')
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return listActivity(event, ws)
})
