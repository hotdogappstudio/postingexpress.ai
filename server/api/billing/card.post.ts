import { getMe } from '../../services/account.service'
import { useBilling } from '../../services/billing'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.payment')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  const card = await validateBody(event, cardSchema)
  await useBilling().updateCard(ws.accountId, card)
  await logActivity(event, ws, 'billing.card', `Payment method changed to a card ending ${card.number.slice(-4)}`)
  return getMe(event, ws.user)
})
