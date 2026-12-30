import { z } from 'zod'
import { updateMember } from '../../services/team.service'

export default defineEventHandler(async (event): Promise<TeamMember> => {
  const ws = await requireMember(event, 'owner')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Team member not found.' })
  const input = await validateBody(event, updateMemberSchema)
  const member = await updateMember(event, ws.accountId, id.data, input)

  if (input.status) await logActivity(event, ws, input.status === 'disabled' ? 'team.disable' : 'team.enable', `${input.status === 'disabled' ? 'Turned off' : 'Turned on'} ${member.email}`)
  if (input.use) await logActivity(event, ws, 'team.plans', `Changed the plans ${member.email} can use (${MODULE_IDS.filter(m => member.seats[m]).map(m => MODULES[m].name).join(', ') || 'none'})`)
  if (input.role || input.permissions) await logActivity(event, ws, 'team.permissions', `Changed what ${member.email} can do (${ROLES[member.role].label}, ${member.permissions.length} permissions)`)
  return member
})
