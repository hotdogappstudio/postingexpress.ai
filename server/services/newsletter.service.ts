import type { H3Event } from 'h3'
import { escapeHtml, escapeSentence, sendEmail, siteUrl } from './email.service'

/**
 * Starts a double opt-in signup. The answer is always the same ("check your inbox") whether the address is new, pending or
 * already subscribed, so nobody can use this form to find out who is on the list.
 */
export async function subscribe(event: H3Event, input: { email: string; source?: string }): Promise<void> {
  const admin = useAdminSupabase(event)

  const { data: existing, error: findError } = await admin.from('newsletter_subscribers')
    .select('id, token, status')
    .eq('email', input.email) // always stored lowercase (see newsletterSchema)
    .maybeSingle()
  if (findError) dbError(findError, 'find newsletter subscriber')

  // Already on the list: nothing to send.
  if (existing?.status === 'subscribed') return

  let token = existing?.token as string | undefined
  if (!existing) {
    const { data, error } = await admin.from('newsletter_subscribers')
      .insert({ email: input.email, source: input.source || null })
      .select('token')
      .single()
    if (error || !data) dbError(error, 'create newsletter subscriber')
    token = data.token as string
  } else if (existing.status === 'unsubscribed') {
    // Signing up again after leaving: start over, with a fresh confirmation.
    const { error } = await admin.from('newsletter_subscribers')
      .update({ status: 'pending', unsubscribed_at: null, source: input.source || null })
      .eq('id', existing.id)
    if (error) dbError(error, 'reopen newsletter subscriber')
  }

  // At most 3 confirmation emails to one address a day, whoever asks, so the form cannot flood a stranger's inbox.
  // Over the limit the answer stays the same; only the email is skipped.
  const { data: allowed, error: limitError } = await admin.rpc('take_rate', { p_key: `newsletter-confirm:${input.email}`, p_limit: 3, p_seconds: 86400 })
  if (limitError) console.error('[newsletter] limit', limitError.message)
  if (allowed === false) return
  await sendConfirmEmail(event, input.email, token!)
}

/** Confirms the address from the link in the email. Returns false when the link is not valid. */
export async function confirm(event: H3Event, token: string): Promise<boolean> {
  const admin = useAdminSupabase(event)
  const { data, error } = await admin.from('newsletter_subscribers')
    .update({ status: 'subscribed', confirmed_at: new Date().toISOString(), unsubscribed_at: null })
    .eq('token', token)
    .select('id')
    .maybeSingle()
  if (error) dbError(error, 'confirm newsletter subscriber')
  return !!data
}

/** Removes the address from the list. Returns false when the link is not valid. */
export async function unsubscribe(event: H3Event, token: string): Promise<boolean> {
  const admin = useAdminSupabase(event)
  const { data, error } = await admin.from('newsletter_subscribers')
    .update({ status: 'unsubscribed', unsubscribed_at: new Date().toISOString() })
    .eq('token', token)
    .select('id')
    .maybeSingle()
  if (error) dbError(error, 'unsubscribe newsletter subscriber')
  return !!data
}

/** The "confirm your email" note, in the language the person who signed up is reading the website in. */
async function sendConfirmEmail(event: H3Event, to: string, token: string) {
  const link = `${siteUrl(event)}/api/newsletter/confirm?token=${encodeURIComponent(token)}`
  const href = escapeHtml(link)
  await sendEmail(event, {
    to,
    subject: st(event, 'Confirm your PostingExpress.ai learning updates'),
    text: `${st(event, 'You asked to get SEO and GEO tips from PostingExpress.ai.')}\n\n${st(event, 'Confirm your email here:')}\n${link}\n\n${st(event, "If this wasn't you, ignore this email and you won't hear from us.")}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(st(event, 'One click to confirm'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(st(event, 'You asked to get SEO and GEO tips from PostingExpress.ai. Confirm your email to start receiving them.'))}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(st(event, 'Confirm my email'))}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeSentence(st(event, "If this wasn't you, ignore this email and you won't hear from us."))}</p>
</div>`
  })
}
