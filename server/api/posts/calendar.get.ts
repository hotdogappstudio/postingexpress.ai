import { calendarPosts } from '../../services/postPlan.service'

export default defineEventHandler(async (event): Promise<PostCalendar> => {
  const ws = await requireMember(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { from, to } = validateQuery(event, calendarSchema)
  return calendarPosts(event, ws, from, to)
})
