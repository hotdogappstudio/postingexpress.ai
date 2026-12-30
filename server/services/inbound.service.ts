import type { H3Event } from 'h3'
import type { SupportTopicId } from '../../shared/utils/supportTopics'
import { readInbound, type ReceivedMail } from '../../shared/utils/inboundMail'
import { formatTicketNo } from './email.service'

/**
 * Email that arrives at one of our addresses. Resend receives the domain's mail and tells us about each message
 * (server/api/resend/webhook.post.ts); here the message is fetched, read (shared/utils/inboundMail.ts) and put in
 * the admin Inbox:
 *   - an answer to a question we already have joins that conversation, and the question is open again;
 *   - anything else is a new question in the mailbox it was written to.
 * Nothing is ever emailed back from here, so two machines can never end up answering each other.
 */

/** What a question is "about" when it came by email: the mailbox it was written to says it. */
const TOPIC_OF: Record<StaffInboxId, SupportTopicId> = { hello: 'sales', support: 'other', billing: 'billing', partners: 'partnership', careers: 'careers' }

export type InboundResult = 'answer' | 'question' | 'duplicate' | 'not kept'

/** Postgres: this row already exists. Here it means the same email was delivered to us twice. */
const isDuplicate = (error: { code?: string } | null) => error?.code === '23505'

export async function receiveEmail(event: H3Event, emailId: string): Promise<InboundResult> {
  const { resend } = useRuntimeConfig(event)
  // The webhook only says an email arrived. Its text and headers are fetched from Resend.
  const mail = await $fetch<ReceivedMail>(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
    headers: { Authorization: `Bearer ${resend.apiKey}` }
  })
  const read = readInbound(mail)
  if (!read.keep) {
    console.log(`[inbound] email ${emailId} not kept: ${read.why}`)
    return 'not kept'
  }
  const db = useAdminSupabase(event)

  // An answer: the subject carries one of our ticket numbers and it comes from the address that asked the question.
  // A sender whose address may be forged never gets into someone else's conversation: theirs becomes a new question.
  if (read.ticketNo !== null && !read.unverified) {
    const { data: ticket, error } = await db.from('support_tickets').select('id, email').eq('ticket_no', read.ticketNo).maybeSingle()
    if (error) dbError(error, 'find ticket for email')
    if (ticket && String(ticket.email).toLowerCase() === read.fromEmail) {
      // The customer wrote again: the question needs someone, whatever it was marked as, and it is unread again
      // (a new question is unread from the start: the column's default). This comes before the
      // message is stored: if storing fails, Resend sends the email again and both steps are done again. The other
      // way round, a second try would find the message already there and leave the question closed.
      const { error: openError } = await db.from('support_tickets').update({ status: 'open', unread: true, last_customer_at: new Date().toISOString() }).eq('id', ticket.id)
      if (openError) dbError(openError, 'reopen ticket')
      const { error: saveError } = await db.from('support_ticket_replies').insert({
        ticket_id: ticket.id, body: read.answer, sent_from: read.fromEmail, from_customer: true, email_id: emailId, message_id: read.messageId
      })
      if (isDuplicate(saveError)) return 'duplicate'
      if (saveError) dbError(saveError, 'save customer answer')
      console.log(`[inbound] email ${emailId}: answer on ${formatTicketNo(read.ticketNo)}`)
      return 'answer'
    }
  }

  const { data: created, error } = await db.from('support_tickets').insert({
    name: read.fromName, email: read.fromEmail, topic: TOPIC_OF[read.mailbox.id], routed_to: read.mailbox.email, message: read.message,
    source: 'email', subject: read.subject || null, email_id: emailId, message_id: read.messageId, sender_unverified: read.unverified
  }).select('ticket_no').single()
  if (isDuplicate(error)) return 'duplicate'
  if (error || !created) dbError(error, 'save emailed question')
  console.log(`[inbound] email ${emailId}: new question ${formatTicketNo(created.ticket_no as number)} in ${read.mailbox.email}`)
  return 'question'
}
