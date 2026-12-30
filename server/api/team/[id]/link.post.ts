import { z } from 'zod'
import { renewInvite } from '../../../services/team.service'

// A new one-time invite link for someone who has not joined yet. The old link stops working.
export default defineEventHandler(async (event): Promise<InviteResult> => {
  const ws = await requireMember(event, 'owner')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Team member not found.' })
  return renewInvite(event, ws.accountId, id.data)
})
