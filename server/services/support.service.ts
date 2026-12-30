import type { H3Event } from 'h3'
import type { SupportTopicId } from '../../shared/utils/supportTopics'
import { getUiLanguage } from './account.service'
import { formatTicketNo, sendTicketReceivedEmail, sendTicketToSupportEmail } from './email.service'

interface NewTicket { name?: string; email: string; topic: SupportTopicId; message: string; page?: string }

/**
 * Saves a question, then emails it to the inbox that handles its topic and a "we got your question, ticket SX-1234" note to the
 * customer. The saved ticket is the record: if an email fails the ticket still exists, and `confirmed` tells the
 * caller whether the customer's confirmation went out.
 */
export async function createTicket(event: H3Event, input: NewTicket): Promise<{ ticketNo: string, confirmed: boolean }> {
  const user = await getCurrentUser(event)
  const admin = useAdminSupabase(event)
  // The inbox comes from our own list, never from the browser.
  const topic = getSupportTopic(input.topic)

  const { data, error } = await admin.from('support_tickets')
    .insert({
      user_id: user?.id ?? null,
      name: input.name || null,
      email: input.email,
      topic: topic.id,
      routed_to: topic.email,
      message: input.message,
      page: input.page || null
    })
    .select('id, ticket_no')
    .single()
  if (error || !data) dbError(error, 'create support ticket')

  const mail = { ticketNo: data.ticket_no as number, name: input.name || null, email: input.email, message: input.message, page: input.page || null, topic: topic.label, inbox: topic.email }

  // The question is in the admin Inbox from the moment it is saved. While our addresses are not received by the site
  // yet, it is also emailed to the team inbox for its topic. Once they are (the webhook is set up), that copy would
  // only come straight back to us, so it is not sent. A failure here must not hide the ticket from the customer.
  if (!useRuntimeConfig(event).resend.webhookSecret) {
    await sendTicketToSupportEmail(event, mail).catch(err => console.error(`[support] could not email ${formatTicketNo(mail.ticketNo)} to ${topic.email}:`, (err as Error).message))
  }

  let confirmed = false
  try {
    // Written in the language saved on their login. A visitor, or a login with no language saved yet, gets the
    // language they are reading the website in (the email works that out itself when it is handed none).
    const ownEmail = !!user?.email && user.email.toLowerCase() === input.email.trim().toLowerCase()
    await sendTicketReceivedEmail(event, mail, user ? await getUiLanguage(event, user.id) : null, ownEmail)
    confirmed = true
    await admin.from('support_tickets').update({ confirmed_at: new Date().toISOString() }).eq('id', data.id)
  } catch (err) {
    console.error(`[support] could not send the confirmation for ${formatTicketNo(mail.ticketNo)}:`, (err as Error).message)
  }

  return { ticketNo: formatTicketNo(mail.ticketNo), confirmed }
}
