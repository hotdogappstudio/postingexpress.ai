import { metaSubscribeNowEventId } from '../../shared/utils/meta'

/**
 * Meta Pixel helpers. The base Pixel (PageView) is loaded in app.vue; conversion events are fired from
 * the thank-you page and from one-click "Subscribe now" (which never visits /payment/success).
 * eventID must match the server Conversions API event_id so Meta keeps one event (see server/utils/meta-capi.ts).
 */

type FbqWindow = Window & { fbq?: (...args: unknown[]) => void }

function once(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return false
    localStorage.setItem(key, '1')
    return true
  } catch {
    return true
  }
}

function fbqTrack (eventName: string, params: Record<string, unknown>, eventID: string) {
  const w = window as FbqWindow
  w.fbq?.('track', eventName, params, { eventID })
}

/**
 * Paid plan started by ending a free trial with the card already on file (no Stripe Checkout page). What was paid is
 * worked out as the server does for the same event (server/api/billing/subscribe.post.ts): for the plans the account
 * holds when it is sold the separate plans, or for its one plan. A developer's computer never reports a sale.
 */
export function trackMetaSubscribeNow(account: Account) {
  if (import.meta.server || import.meta.dev || !once(`postingexpress:meta:subscribe-now:${account.id}`)) return
  const value = chargeCentsWith(accountFullCents(account), account.billingCycle, account.discount, account.trialEnd) / 100
  const held = account.billingModel === 'modules' ? pickOf(account.modules) : null
  const subscriptionId = held
    ? pickParts(held).map(p => moduleLookupKey(p.module, p.size, account.billingCycle)).join('+')
    : `${account.plan}_${account.billingCycle}`
  fbqTrack('Subscribe', {
    value,
    currency: 'USD',
    predicted_ltv: value,
    subscription_id: subscriptionId,
    content_name: `${held ? pickName(held) : account.planName} (${account.billingCycle})`,
    content_ids: [subscriptionId],
    content_type: 'product'
  }, metaSubscribeNowEventId(account.id))
}
