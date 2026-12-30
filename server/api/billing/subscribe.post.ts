import { formatUsd } from '../../../shared/utils/displayCurrency'
import { getAccount, getMe } from '../../services/account.service'
import { useBilling } from '../../services/billing'
import { siteUrl } from '../../services/email.service'
import { metaSubscribeNowEventId } from '../../../shared/utils/meta'

// Ends the free trial now and starts the paid plan with the card already on file.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  rateLimit(event, 'billing', 10, 10 * 60_000)
  // The amount the customer read and agreed to in the confirmation box (DashSubscribeDialog). Nothing is charged
  // without it, and nothing is charged when it is not what this payment comes to now: the plan or its discount
  // changed since the box was drawn (in another tab, by a team member), so the customer is asked again.
  const { amountCents } = await validateBody(event, subscribeNowSchema)
  const before = await getAccount(event, ws)
  if (before.status === 'trialing' && amountCents !== payNowCents(before)) {
    throw createError({ statusCode: 409, message: 'The amount has changed. Please check the new amount and confirm again.' })
  }
  await useBilling().subscribeNow(ws.accountId)
  await logActivity(event, ws, 'plan.subscribe', `Ended the free trial and started the paid plan (confirmed ${formatUsd(amountCents / 100, 'en', { cents: true })} in the payment box)`)
  const me = await getMe(event, ws.user)
  // Meta CAPI: same event_id as the browser Pixel (metaSubscribeNowEventId) so Meta keeps one Subscribe.
  const a = me.account
  // What was paid: for the modules the account holds, or for its plan.
  const value = chargeCentsWith(accountFullCents(a), a.billingCycle, a.discount, a.trialEnd) / 100
  const held = a.billingModel === 'modules' ? pickOf(a.modules) : null
  const subscriptionId = held
    ? pickParts(held).map(p => moduleLookupKey(p.module, p.size, a.billingCycle)).join('+')
    : `${a.plan}_${a.billingCycle}`
  await sendMetaConversion(event, {
    eventName: 'Subscribe',
    eventId: metaSubscribeNowEventId(ws.accountId),
    eventSourceUrl: `${siteUrl(event)}/app/billing`,
    email: ws.user.email,
    externalId: ws.accountId,
    customData: {
      value,
      currency: 'USD',
      predicted_ltv: value,
      subscription_id: subscriptionId,
      content_ids: [subscriptionId],
      content_type: 'product',
      content_name: `${held ? pickName(held) : a.planName} (${a.billingCycle})`
    }
  })
  return me
})
