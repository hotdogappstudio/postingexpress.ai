import { setFixStatus } from '../../services/fixes.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'fixes.mark')
  const { domain, key, done } = await validateBody(event, fixStatusSchema)
  return setFixStatus(event, ws, domain, key, done)
})
