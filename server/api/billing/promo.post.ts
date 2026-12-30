import { appliedDiscount, findUsableCode } from '../../services/discounts.service'

// "Apply" next to the promo code box: says what the code gives, or why it cannot be used. Nothing is saved here. The
// code is checked again when the plan is started, and only then counts as used.
export default defineEventHandler(async (event): Promise<AppliedDiscount> => {
  const ws = await requireMember(event, 'billing.plan')
  // Few tries, so codes cannot be guessed by trying them one after another: per network, and per account each hour.
  rateLimit(event, 'promo', 10, 10 * 60_000)
  await accountLimit(ws.accountId, 'promo', 20)
  const { code } = await validateBody(event, promoCheckSchema)
  return appliedDiscount(await findUsableCode(ws.accountId, code))
})
