import { z } from 'zod'
import { removeMember } from '../../services/team.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'owner')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Team member not found.' })
  const member = await removeMember(event, ws.accountId, id.data)
  await logActivity(event, ws, 'team.remove', `Removed ${member.email}`)
  setResponseStatus(event, 204)
  return null
})
