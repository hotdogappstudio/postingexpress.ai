import { BROADCAST_WEBHOOK_EVENTS, broadcastFeedback } from '../../services/broadcast.service'
import { receiveEmail } from '../../services/inbound.service'

// Resend calls this address when an email arrives at one of our mailboxes (hello@, support@, billing@, ...), and
// when an email we sent bounced or was marked as spam.
// Nobody is logged in here, so the request is trusted only when its signature matches NUXT_RESEND_WEBHOOK_SECRET.
// The raw body is needed for that check, so it is read untouched.
export default defineEventHandler(async (event) => {
  const { webhookSecret } = useRuntimeConfig(event).resend
  if (!webhookSecret) throw createError({ statusCode: 503, message: 'Receiving email is not set up.' })

  const raw = (await readRawBody(event, 'utf8')) ?? ''
  const signed = verifySvix(webhookSecret, {
    id: getRequestHeader(event, 'svix-id'), timestamp: getRequestHeader(event, 'svix-timestamp'), signature: getRequestHeader(event, 'svix-signature')
  }, raw)
  if (!signed) throw createError({ statusCode: 400, message: 'Invalid signature.' })

  let payload: { type?: unknown; data?: { email_id?: unknown } }
  try {
    payload = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, message: 'Invalid body.' })
  }
  // An email we sent bounced, or was marked as spam. Only the emails of a broadcast (admin Inbox → Broadcasts) are
  // looked at: that person counts as failed, or gets no later broadcast. The webhook in Resend must have
  // "email.bounced" and "email.complained" ticked for these to arrive.
  if (typeof payload?.type === 'string' && BROADCAST_WEBHOOK_EVENTS.includes(payload.type)) {
    try {
      return { received: true, result: await broadcastFeedback(payload.type, payload.data) }
    } catch (err) {
      // Answered with an error so Resend sends the event again later.
      console.error(`[broadcast] ${payload.type} failed:`, (err as Error).message)
      throw createError({ statusCode: 500, message: 'Could not process the email.' })
    }
  }
  // Other events (delivered, opened, ...) may be sent to the same address later. They are fine, and not ours to handle.
  if (payload?.type !== 'email.received') return { received: true, result: 'ignored' }
  const emailId = payload.data?.email_id
  if (typeof emailId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(emailId)) throw createError({ statusCode: 400, message: 'Invalid email id.' })

  try {
    // Resend sends an event again when we answer slowly or with an error. The email's id is stored with what it
    // became, so a second delivery changes nothing.
    return { received: true, result: await receiveEmail(event, emailId) }
  } catch (err) {
    console.error(`[inbound] email ${emailId} failed:`, (err as Error).message)
    throw createError({ statusCode: 500, message: 'Could not process the email.' })
  }
})
