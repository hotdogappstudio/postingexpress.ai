import { inviteMember } from '../../services/team.service'

// Saves a seat for an email and returns a one-time link the owner sends to that person.
export default defineEventHandler(async (event): Promise<InviteResult> => {
  const ws = await requireMember(event, 'owner')
  rateLimit(event, 'team', 20, 10 * 60_000)
  const input = await validateBody(event, inviteSchema)
  const result = await inviteMember(event, ws, input)
  await logActivity(event, ws, 'team.invite', `Invited ${input.email} as ${ROLES[input.role].label}`)
  setResponseStatus(event, 201)
  return result
})
