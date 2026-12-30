import { createHmac, timingSafeEqual } from 'node:crypto'

/** How far the time on a webhook may be from ours, in seconds. An older one may be a recorded request sent again. */
const TOLERANCE_SECONDS = 5 * 60

interface SvixHeaders { id?: string | null; timestamp?: string | null; signature?: string | null }

/**
 * Checks that a webhook really comes from Resend (it signs them the Svix way): the signature is an HMAC-SHA256 of
 * "<id>.<timestamp>.<raw body>" made with the webhook's signing secret (whsec_...). The body must be the bytes that
 * were sent, not JSON that was parsed and written out again.
 */
export function verifySvix(secret: string, headers: SvixHeaders, rawBody: string, nowMs = Date.now()): boolean {
  const { id, timestamp, signature } = headers
  if (!secret || !id || !timestamp || !signature) return false
  const sentAt = Number(timestamp)
  if (!Number.isInteger(sentAt) || Math.abs(nowMs / 1000 - sentAt) > TOLERANCE_SECONDS) return false

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64')
  if (!key.length) return false
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest()
  // The header can hold several signatures ("v1,<base64> v1,<base64>") while a secret is being replaced.
  return signature.split(' ').some((part) => {
    const [version, value] = part.split(',')
    if (version !== 'v1' || !value) return false
    const given = Buffer.from(value, 'base64')
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
}
