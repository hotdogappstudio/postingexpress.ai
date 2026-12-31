import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'

/**
 * Meta Conversions API (server-side events). Complements the browser Pixel so ad blockers and ITP
 * do not drop every conversion. When the same event_id is also sent from fbq(), Meta keeps one.
 * No access token or no Pixel configured: does nothing (local / until the owner adds NUXT_META_CAPI_ACCESS_TOKEN and
 * NUXT_PUBLIC_TRACKING_META_PIXEL_ID).
 */

const GRAPH_VERSION = 'v21.0'

export type MetaStandardEvent = 'StartTrial' | 'Subscribe' | 'Purchase'

export type MetaCustomData = {
  value?: number
  currency?: string
  predicted_ltv?: number
  content_name?: string
  content_ids?: string[]
  content_type?: string
  contents?: { id: string; quantity: number; item_price?: number }[]
  num_items?: number
  subscription_id?: string
}

function sha256 (value: string) {
  return createHash('sha256').update(value).digest('hex')
}

/** Meta wants emails lowercased and trimmed before hashing. */
function hashEmail (email: string | null | undefined): string[] | undefined {
  const normalized = email?.trim().toLowerCase()
  if (!normalized || !normalized.includes('@')) return undefined
  return [sha256(normalized)]
}

function browserHints (event: H3Event) {
  const fbp = getCookie(event, '_fbp') || undefined
  const fbc = getCookie(event, '_fbc') || undefined
  const client_ip_address = getRequestIP(event, { xForwardedFor: true }) || undefined
  const client_user_agent = getRequestHeader(event, 'user-agent') || undefined
  return { fbp, fbc, client_ip_address, client_user_agent }
}

export async function sendMetaConversion (
  event: H3Event,
  opts: {
    eventName: MetaStandardEvent
    eventId: string
    eventSourceUrl: string
    email?: string | null
    externalId?: string | null
    customData: MetaCustomData
  }
): Promise<void> {
  const config = useRuntimeConfig(event)
  const accessToken = String(config.metaCapi?.accessToken || '')
  if (!accessToken) return
  // Every event here is a payment. One made with Stripe's test key (a rehearsal) is not a sale: Meta is told nothing.
  if (stripeEnabled() && !stripeLivemode()) return

  const pixelId = String(config.metaCapi?.pixelId || config.public.tracking.metaPixelId || '')
  if (!pixelId) return
  const testCode = String(config.metaCapi?.testEventCode || '')
  const em = hashEmail(opts.email)
  const external_id = opts.externalId ? [sha256(opts.externalId)] : undefined
  const user_data = {
    ...browserHints(event),
    ...(em ? { em } : {}),
    ...(external_id ? { external_id } : {})
  }

  const body: Record<string, unknown> = {
    data: [{
      event_name: opts.eventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: opts.eventId,
      event_source_url: opts.eventSourceUrl,
      action_source: 'website',
      user_data,
      custom_data: opts.customData
    }]
  }
  if (testCode) body.test_event_code = testCode

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`
  try {
    const res = await loggedFetch('meta-capi', url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000)
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      console.error('[meta-capi]', res.status, text.slice(0, 400))
    }
  } catch (err) {
    console.error('[meta-capi]', (err as Error).message)
  }
}

/** Builds custom_data for a plan trial / subscribe from the thank-you summary fields. */
export function metaCustomDataForCheckout (summary: {
  trial?: boolean
  kind: 'plan' | 'credits'
  plan?: PlanId
  /** The modules that were started, when the plan is sold in modules (see CheckoutSummary). */
  pick?: ModulePick | null
  cycle?: BillingCycle
  amount: number
  discount?: AccountDiscount | null
  trialEnd?: string | null
  creditKind?: CreditKind
  qty?: number
}): { eventName: MetaStandardEvent; customData: MetaCustomData } {
  if (summary.trial) {
    const ltv = summary.plan && summary.cycle
      ? chargeCentsWith(boughtChargeAmount(summary.plan, summary.cycle, summary.pick) * 100, summary.cycle, summary.discount, summary.trialEnd ?? null) / 100
      : 0
    const subscriptionId = summary.plan && summary.cycle ? boughtId(summary.plan, summary.cycle, summary.pick) : undefined
    return {
      eventName: 'StartTrial',
      customData: {
        value: 0,
        currency: 'USD',
        predicted_ltv: ltv,
        ...(subscriptionId ? { subscription_id: subscriptionId, content_ids: [subscriptionId], content_type: 'product', content_name: `${boughtName(summary.plan!, summary.pick)} (${summary.cycle})` } : {})
      }
    }
  }
  if (summary.kind === 'plan' && summary.plan && summary.cycle) {
    const subscriptionId = boughtId(summary.plan, summary.cycle, summary.pick)
    return {
      eventName: 'Subscribe',
      customData: {
        value: summary.amount,
        currency: 'USD',
        predicted_ltv: summary.amount,
        subscription_id: subscriptionId,
        content_ids: [subscriptionId],
        content_type: 'product',
        content_name: `${boughtName(summary.plan, summary.pick)} (${summary.cycle})`
      }
    }
  }
  const contentId = `credits_${summary.creditKind}`
  return {
    eventName: 'Purchase',
    customData: {
      value: summary.amount,
      currency: 'USD',
      content_ids: [contentId],
      content_type: 'product',
      content_name: summary.qty && summary.creditKind
        ? `${summary.qty} ${CREDITS[summary.creditKind].plural}`
        : contentId,
      contents: [{ id: contentId, quantity: 1, item_price: summary.amount }],
      num_items: 1
    }
  }
}
