import { updateAccount } from '../../services/account.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event)
  return updateAccount(event, ws, await validateBody(event, updateAccountSchema))
})
