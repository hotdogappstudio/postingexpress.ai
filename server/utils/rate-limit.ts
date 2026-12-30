import type { H3Event } from 'h3'

// In-memory, per server instance. Swap for a shared store (e.g. Redis) when running several instances.
const buckets = new Map<string, { count: number; resetAt: number }>()

export function rateLimit(event: H3Event, name: string, limit: number, windowMs: number) {
  const now = Date.now()
  const key = `${name}:${getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'}`
  const bucket = buckets.get(key)

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k)
    return
  }
  if (++bucket.count > limit) {
    setResponseHeader(event, 'Retry-After', Math.ceil((bucket.resetAt - now) / 1000))
    throw createError({ statusCode: 429, message: 'Too many attempts. Please wait a minute and try again.' })
  }
}

/**
 * A limit per customer account, counted in the database so it holds on every server and whatever network the person
 * is on. Used in front of everything that spends AI money. If the count cannot be read the request is refused: nothing
 * that costs money runs unchecked.
 */
export async function accountLimit(accountId: string, name: string, limit: number, windowMs = 60 * 60_000) {
  const { data, error } = await useAdminSupabase().rpc('take_rate', { p_key: `${name}:${accountId}`, p_limit: limit, p_seconds: Math.round(windowMs / 1000) })
  if (error) {
    console.error('[limit]', name, error.message)
    throw createError({ statusCode: 503, message: 'Please try again in a minute.' })
  }
  if (data !== true) {
    logSecurity(undefined, 'rate_limited', { subject: accountId, detail: { name, scope: 'account' } })
    throw createError({ statusCode: 429, message: 'You have done this a lot in the last hour. Please wait a while and try again.' })
  }
}

/** The visitor's network: the address itself, or for IPv6 its /64 block, which one home or phone usually has whole. */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip
  const [head = '', tail = ''] = ip.toLowerCase().split('%')[0]!.split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const groups = ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h
  return `${groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':')}::/64`
}

/**
 * A limit per visitor network, counted in the database so it holds on every server (the in-memory `rateLimit` starts
 * again on each new server). For the public forms. `extra` narrows it, e.g. to one email from that network. If the
 * count cannot be read the request goes ahead: `rateLimit` still applies, and a database hiccup must not close the login.
 */
export async function ipLimit(event: H3Event, name: string, limit: number, windowMs: number, extra?: string) {
  const net = networkOf(getRequestIP(event, { xForwardedFor: true }) ?? 'unknown')
  const { data, error } = await useAdminSupabase().rpc('take_rate', { p_key: `ip:${name}:${net}${extra ? `:${extra}` : ''}`, p_limit: limit, p_seconds: Math.round(windowMs / 1000) })
  if (error) {
    console.error('[limit]', name, error.message)
    return
  }
  if (data !== true) {
    setResponseHeader(event, 'Retry-After', Math.round(windowMs / 1000))
    logSecurity(event, 'rate_limited', { subject: extra || net, email: extra?.includes('@') ? extra : undefined, detail: { name, scope: 'ip', network: net } })
    throw createError({ statusCode: 429, message: 'You have done this a lot in the last hour. Please wait a while and try again.' })
  }
}
