import { getTeam } from '../../services/team.service'

export default defineEventHandler(async (event): Promise<TeamState> => {
  const ws = await requireMember(event, 'owner')
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return getTeam(event, ws.accountId)
})
