import type { H3Event } from 'h3'
import type { DataRemovalLevel } from '../../shared/utils/dataRemoval'
import type { UiLanguageCode } from '../../shared/utils/uiLanguages'
import { COMPANY, emailLogoHtml } from '../../shared/utils/company'
import { pickTrialLines } from '../../shared/utils/moduleFeatures'
import { modulePartName, pickParts, type ModulePick } from '../../shared/utils/modules'
import { fillPhrase } from '../../shared/utils/phrases'
import { ONBOARDING_PLANS } from '../../shared/utils/plans'
import { UI_LANGUAGE_DEFAULT, isBuiltUiLanguage, uiLanguageTag } from '../../shared/utils/uiLanguages'
import { listInWords } from '../../shared/utils/wordList'
import { XMAS_CODE, XMAS_PERCENT } from '../../shared/utils/xmas'

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// ---------- The language an email is written in ----------
//
// Emails to customers are written in the customer's language: every sentence goes through stIn(language, '…') (see
// server/utils/phrases.ts), so it has a translation in i18n/phrases/. A sentence that is not translated yet is sent
// in English. Emails to staff (the support inboxes, the owner's copy of a receipt, staff passwords) stay English.
//
// A translated sentence is escaped before it goes into the HTML, the same way as anything a customer typed.

/** The language to write an email in. Left empty, the email is English. */
export type EmailLanguage = UiLanguageCode | null | undefined

/**
 * escapeHtml for a sentence that has an apostrophe in its English ("If this wasn't you"). Between two tags an
 * apostrophe is plain text, and the English emails have always been sent with it as typed, so it is put back.
 * Everything else is escaped as usual.
 */
export const escapeSentence = (s: string) => escapeHtml(s).replace(/&#39;/g, '\'')

/** How dates and times are written in an email: British English as before, or the reader's own language. */
const dateTag = (language: EmailLanguage) => (language && language !== UI_LANGUAGE_DEFAULT ? uiLanguageTag(language) : 'en-GB')

// ---------- The plans an account holds ----------
//
// SEO & GEO Scan and AI Content are sold as separate plans, each in its own size (shared/utils/modules.ts). An email
// to an account that holds them is handed what it holds (`pick`): it then names each plan the account holds ("SEO &
// GEO Scan Growth and AI Content Explore") and speaks only of what those plans include. An account on one of the
// plans sold before (Explore, Growth, Accelerate as one plan) comes without a `pick`, and every sentence written to
// it is the one it always was.

/** The plans of a pick, each by its name and size: "SEO & GEO Scan Growth", "AI Content Explore". */
const planNames = (pick: ModulePick): string[] => pickParts(pick).map(p => modulePartName(p.module, p.size))
/** A list of names in the reader's words: "SEO & GEO Scan Growth and AI Content Explore". The names are not translated. */
const inWords = (lang: EmailLanguage, names: readonly string[]): string => listInWords(names, (english, values) => stIn(lang, english, values))

/**
 * The language saved on the login that uses this email address. Null when nobody logs in with it, or that person has
 * not picked a language yet. Looking it up never stops an email: when it fails, the email is written as if none were saved.
 */
export async function savedLanguageOfEmail(event: H3Event | undefined, email: string): Promise<UiLanguageCode | null> {
  try {
    const db = useAdminSupabase(event)
    const { data: seat } = await db.from('account_members').select('user_id').ilike('email', email.trim().replace(/[\\%_]/g, '\\$&')).maybeSingle()
    if (!seat?.user_id) return null
    const { data } = await db.from('profiles').select('ui_language').eq('id', seat.user_id).maybeSingle()
    return normalizeUiLanguage(data?.ui_language)
  } catch (err) {
    console.warn('[email] language', (err as Error).message)
    return null
  }
}

/** Public address used in email links. Uses NUXT_SITE_URL; in dev it falls back to the address you are browsing. */
export function siteUrl(event: H3Event): string {
  const configured = useRuntimeConfig(event).siteUrl.trim().replace(/\/+$/, '')
  if (configured) return configured
  if (import.meta.dev) return getRequestURL(event).origin
  // Never build links from the request Host header in production: it can be forged to hijack reset links.
  throw createError({ statusCode: 503, message: 'Email is not available yet: NUXT_SITE_URL is missing.' })
}

/** The public address for links in emails sent by background jobs, where there is no request to fall back on. */
export function jobSiteUrl(): string | null {
  const configured = useRuntimeConfig().siteUrl.trim().replace(/\/+$/, '')
  return configured || (import.meta.dev ? 'http://localhost:3000' : null)
}

/** `from` and `replyTo` are optional: without them the mail goes out from NUXT_RESEND_FROM. */
interface Email {
  to: string; subject: string; html: string; text: string; from?: string; replyTo?: string
  /** Extra mail headers, for example In-Reply-To so an answer shows in the same thread in the reader's mail app. */
  headers?: Record<string, string>
  /** Files to attach. `content` is the file as base64. */
  attachments?: { filename: string; content: string }[]
}

/** Sends one email through Resend. Throws when Resend is not set up or refuses the message. `event` is empty in background jobs. */
export async function sendEmail(event: H3Event | undefined, mail: Email): Promise<void> {
  const { resend } = useRuntimeConfig(event)
  if (!resend.apiKey) {
    throw createError({ statusCode: 503, message: 'Email is not available yet: the Resend key is missing in .env.' })
  }
  try {
    debugLog('resend', `POST https://api.resend.com/emails (to ${mail.to}, "${mail.subject}")`)
    await $fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resend.apiKey}` },
      body: {
        from: mail.from ?? resend.from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text,
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
        ...(mail.headers && Object.keys(mail.headers).length ? { headers: mail.headers } : {}),
        ...(mail.attachments?.length ? { attachments: mail.attachments } : {})
      }
    })
    debugLog('resend', 'sent OK')
  } catch (err) {
    const data = (err as { data?: { message?: string } }).data
    console.error('[email] Resend failed:', data?.message ?? (err as Error).message)
    debugError('resend', 'status', (err as { statusCode?: number }).statusCode, data ?? (err as Error).message)
    throw createError({ statusCode: 502, message: 'We could not send the email. Please try again in a moment.' })
  }
}

/**
 * Sent when someone signs up with an email and password. Opening the link confirms the address (see verify-email.post.ts).
 * Written in the language the person is reading the website in: a new account has no language saved yet.
 */
export async function sendVerifyEmail(event: H3Event, to: string, link: string, language?: EmailLanguage): Promise<void> {
  const lang = language ?? requestUiLanguage(event)
  const href = escapeHtml(link)
  await sendEmail(event, {
    to,
    subject: stIn(lang, 'Confirm your email for PostingExpress.ai'),
    text: `${stIn(lang, 'Welcome to PostingExpress.ai.')}\n\n${stIn(lang, 'Confirm your email address to finish creating your account (the link works for 1 hour):')}\n${link}\n\n${stIn(lang, 'If you did not sign up for PostingExpress.ai, you can ignore this email.')}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(stIn(lang, 'Confirm your email'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(stIn(lang, 'Welcome to PostingExpress.ai. Click the button to confirm your email address and finish creating your account. The link works for 1 hour.'))}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Confirm my email'))}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 8px">${escapeHtml(stIn(lang, 'Button not working? Copy this link into your browser:'))}<br><a href="${href}" style="color:#6c47ff;word-break:break-all">${href}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(stIn(lang, 'If you did not sign up for PostingExpress.ai, you can ignore this email.'))}</p>
</div>`
  })
}

/**
 * Sent instead of a confirmation link when someone signs up with an email that already has an account. The sign-up
 * form answers the same either way, so it never tells a stranger which emails have an account; the owner hears about
 * it here, with a way in. `resetLink` is a one-time link to choose a new password, for when they forgot theirs.
 */
export async function sendAccountExistsEmail(event: H3Event, to: string, loginUrl: string, resetLink: string | null): Promise<void> {
  const lang = await savedLanguageOfEmail(event, to) ?? requestUiLanguage(event)
  const login = escapeHtml(loginUrl)
  const reset = resetLink ? escapeHtml(resetLink) : null
  await sendEmail(event, {
    to,
    subject: stIn(lang, 'You already have a PostingExpress.ai account'),
    text: [
      stIn(lang, 'Someone tried to sign up for PostingExpress.ai with this email address, but it already has an account.'),
      `${stIn(lang, 'If that was you, log in here:')}\n${loginUrl}`,
      ...(resetLink ? [`${stIn(lang, 'Forgot your password? Choose a new one here (the link works for 1 hour):')}\n${resetLink}`] : []),
      stIn(lang, "If this wasn't you, you can ignore this email. Nothing has changed.")
    ].join('\n\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(stIn(lang, 'You already have an account'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(stIn(lang, 'Someone tried to sign up for PostingExpress.ai with this email address, but it already has an account.'))}</p>
  <p style="margin:0 0 24px"><a href="${login}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Log in'))}</a></p>
  ${reset ? `<p style="font-size:14px;line-height:1.6;margin:0 0 16px">${escapeHtml(stIn(lang, 'Forgot your password? Choose a new one here (the link works for 1 hour):'))}<br><a href="${reset}" style="color:#6c47ff;word-break:break-all">${escapeHtml(stIn(lang, 'Set a new password'))}</a></p>` : ''}
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeSentence(stIn(lang, "If this wasn't you, you can ignore this email. Nothing has changed."))}</p>
</div>`
  })
}

/**
 * The link to choose a new password. Written in the language saved on the login it is for; when none is saved, in
 * the language the person who asked is reading the website in.
 */
export async function sendPasswordResetEmail(event: H3Event, to: string, link: string, language?: EmailLanguage): Promise<void> {
  const lang = language ?? await savedLanguageOfEmail(event, to) ?? requestUiLanguage(event)
  const href = escapeHtml(link)
  await sendEmail(event, {
    to,
    subject: stIn(lang, 'Reset your PostingExpress.ai password'),
    text: `${stIn(lang, 'Someone asked to reset the password for your PostingExpress.ai account.')}\n\n${stIn(lang, 'Set a new password here (the link works for 1 hour):')}\n${link}\n\n${stIn(lang, "If this wasn't you, you can ignore this email. Your password will not change.")}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(stIn(lang, 'Reset your password'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(stIn(lang, 'Someone asked to reset the password for your PostingExpress.ai account. Click the button to set a new one. The link works for 1 hour.'))}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Set a new password'))}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 8px">${escapeHtml(stIn(lang, 'Button not working? Copy this link into your browser:'))}<br><a href="${href}" style="color:#6c47ff;word-break:break-all">${href}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeSentence(stIn(lang, "If this wasn't you, you can ignore this email. Your password will not change."))}</p>
</div>`
  })
}

/**
 * The link a staff member uses to choose the password of their staff account: sent when a super admin adds them
 * ('invite') and when they have forgotten it ('reset'). It has nothing to do with a customer account's password.
 */
export async function sendStaffPasswordEmail(event: H3Event, to: string, link: string, kind: 'invite' | 'reset', hours: number): Promise<void> {
  const href = escapeHtml(link)
  const works = hours >= 48 ? `${Math.round(hours / 24)} days` : hours === 1 ? '1 hour' : `${hours} hours`
  const invite = kind === 'invite'
  const title = invite ? 'You were added to the PostingExpress.ai staff area' : 'Reset your staff password'
  const intro = invite
    ? `You were given access to the PostingExpress.ai staff area with this email address (${to}). Choose a password to get started.`
    : 'Someone asked to reset the password of your PostingExpress.ai staff account.'
  const note = invite
    ? 'This is your staff account. It is separate from any customer account you may have with the same email, and it has its own password.'
    : 'This only changes your staff password. A customer account with the same email keeps its own password.'
  const ignore = invite ? 'If you did not expect this, you can ignore this email.' : "If this wasn't you, you can ignore this email. Your password will not change."
  await sendEmail(event, {
    to,
    subject: invite ? 'Set up your PostingExpress.ai staff login' : 'Reset your PostingExpress.ai staff password',
    text: `${intro}\n\nChoose your password here (the link works for ${works}, once):\n${link}\n\n${note}\n\n${ignore}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(intro)} The link works for ${works}, once.</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${invite ? 'Choose a password' : 'Set a new password'}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 8px">Button not working? Copy this link into your browser:<br><a href="${href}" style="color:#6c47ff;word-break:break-all">${href}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 8px">${escapeHtml(note)}</p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(ignore)}</p>
</div>`
  })
}

/**
 * Sent when a full scan that had to wait in line (see server/services/scan/queue.ts) has finished: its report is
 * ready, or it could not finish. The report page promised this email while the scan waited.
 */
export async function sendScanFinishedEmail(s: { to: string; domain: string; done: boolean; link: string }, language?: EmailLanguage): Promise<void> {
  const lang = language
  const href = escapeHtml(s.link)
  const title = s.done ? stIn(lang, 'Your report for {domain} is ready', { domain: s.domain }) : stIn(lang, 'Your scan of {domain} could not finish', { domain: s.domain })
  const body = s.done
    ? stIn(lang, 'Thanks for waiting. Your full scan of {domain} has finished and your report is ready.', { domain: s.domain })
    : stIn(lang, 'Sorry, your full scan of {domain} could not finish. You can see why and run it again from the report page.', { domain: s.domain })
  const button = s.done ? stIn(lang, 'Open my report') : stIn(lang, 'Open the report page')
  await sendEmail(undefined, {
    to: s.to,
    subject: title,
    text: `${body}\n\n${button}: ${s.link}\n\n— PostingExpress.ai`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(body)}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(button)}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(stIn(lang, 'Button not working? Copy this link into your browser:'))}<br><a href="${href}" style="color:#6c47ff;word-break:break-all">${href}</a></p>
</div>`
  })
}

/**
 * The one reminder for an account that was created but stopped before starting its free trial (see
 * server/services/signup.service.ts, which decides who is due and makes sure it goes out once). `domain` is the
 * website they checked before signing up, or '' when we do not know it. `link` leads back to where they stopped.
 */
export async function sendTrialReminderEmail(r: { to: string; domain: string; link: string }, language?: EmailLanguage): Promise<void> {
  const lang = language
  const href = escapeHtml(r.link)
  const title = r.domain ? stIn(lang, 'Your check of {domain} is waiting', { domain: r.domain }) : stIn(lang, 'Your 7-day free trial is waiting')
  const body = r.domain
    ? stIn(lang, 'You created a PostingExpress.ai account but have not started your free trial yet, so your SEO and GEO analysis of {domain} has not run.', { domain: r.domain })
    : stIn(lang, 'You created a PostingExpress.ai account but have not started your free trial yet, so your SEO and GEO analysis has not run.')
  const price = stIn(lang, 'The trial is free for 7 days and you pay $0 today. Cancel before it ends and you are not charged.')
  const button = stIn(lang, 'Start my free trial')
  const once = stIn(lang, 'This is the only reminder we send. If you are not interested, you can ignore this email.')
  await sendEmail(undefined, {
    to: r.to,
    subject: title,
    text: `${body}\n\n${price}\n\n${button}: ${r.link}\n\n${once}\n\n— PostingExpress.ai`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 12px">${escapeHtml(body)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(price)}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(button)}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 8px">${escapeHtml(stIn(lang, 'Button not working? Copy this link into your browser:'))}<br><a href="${href}" style="color:#6c47ff;word-break:break-all">${href}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(once)}</p>
</div>`
  })
}

/**
 * Email with the code after someone claims the free-check abandon offer: SCAN10 (10% off the first payment), or the
 * Christmas promotion's code (50% off the first month) for a claim made while that promotion was on.
 */
export async function sendScanLeadClaimEmail(
  r: { to: string; domain: string; code: string; expiresAt: string; link: string },
  language?: EmailLanguage
): Promise<void> {
  const lang = language
  const until = new Date(r.expiresAt).toLocaleString(dateTag(lang), { dateStyle: 'medium', timeStyle: 'short' })
  const xmas = r.code === XMAS_CODE
  const title = xmas
    ? stIn(lang, 'Your X\'mas Promotion code for {domain}: {percent}% off the first month', { domain: r.domain, percent: XMAS_PERCENT })
    : stIn(lang, 'Your 10% off code for {domain}', { domain: r.domain })
  const body = xmas
    ? stIn(lang, 'Thanks for checking {domain} with PostingExpress.ai. Here is your X\'mas Promotion code for {percent}% off the first month of your subscription after the free trial. It works until {until}.', { domain: r.domain, percent: XMAS_PERCENT, until })
    : stIn(lang, 'Thanks for checking {domain} with PostingExpress.ai. Here is your code for 10% off your first payment after the free trial. It works until {until}.', { domain: r.domain, until })
  const codeLine = stIn(lang, 'Your code: {code}', { code: r.code })
  const button = stIn(lang, 'Continue my free trial')
  const tip = stIn(lang, 'Start your 7-day free trial ($0 today), then enter this code at checkout before it expires.')
  const ignore = stIn(lang, 'If you did not ask for this, you can ignore this email.')
  const href = escapeHtml(r.link)
  await sendEmail(undefined, {
    to: r.to,
    subject: title,
    text: `${body}\n\n${codeLine}\n\n${tip}\n\n${button}: ${r.link}\n\n${ignore}\n\n— PostingExpress.ai`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 12px">${escapeHtml(body)}</p>
  <p style="font-size:20px;font-weight:bold;letter-spacing:0.04em;margin:0 0 12px">${escapeHtml(r.code)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(tip)}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(button)}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(ignore)}</p>
</div>`
  })
}

/** Mid-window reminder while the scan-lead offer is still valid. */
export async function sendScanLeadReminderEmail(
  r: { to: string; domain: string; code: string; expiresAt: string; link: string },
  language?: EmailLanguage
): Promise<void> {
  const lang = language
  const until = new Date(r.expiresAt).toLocaleString(dateTag(lang), { dateStyle: 'medium', timeStyle: 'short' })
  const xmas = r.code === XMAS_CODE
  const title = xmas
    ? stIn(lang, 'Your {percent}% off for {domain} ends soon', { domain: r.domain, percent: XMAS_PERCENT })
    : stIn(lang, 'Your 10% off for {domain} ends soon', { domain: r.domain })
  const body = xmas
    ? stIn(lang, 'Just a reminder: your X\'mas Promotion code {code} for {percent}% off the first month of your subscription after the free trial expires at {until}.', { code: r.code, percent: XMAS_PERCENT, until })
    : stIn(lang, 'Just a reminder: your code {code} for 10% off your first payment after the free trial expires at {until}.', { code: r.code, until })
  const button = stIn(lang, 'Continue my free trial')
  const once = stIn(lang, 'This is the only reminder for this offer. If you are not interested, you can ignore this email.')
  const href = escapeHtml(r.link)
  await sendEmail(undefined, {
    to: r.to,
    subject: title,
    text: `${body}\n\n${button}: ${r.link}\n\n${once}\n\n— PostingExpress.ai`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(body)}</p>
  <p style="margin:0 0 24px"><a href="${href}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(button)}</a></p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(once)}</p>
</div>`
  })
}

export interface ReceiptMail {
  to: string
  name: string | null
  /** What was paid for, for example "Growth plan (monthly)", "SEO & GEO Scan Growth + AI Content Explore (monthly)" or "3 full scans". */
  description: string
  /** Already formatted, for example "$99.00". */
  amount: string
  date: string
  invoiceNumber: string | null
  /** Stripe's own page for the invoice, used when the PDF could not be attached. */
  invoiceUrl: string | null
  billingUrl: string | null
  /** The invoice PDF. */
  pdf: Buffer | null
  /** Shown to the site owner's copy so they know who paid. */
  payer?: string
}

/**
 * "Thank you for your payment" email with the invoice PDF attached, in the customer's language. The site owner's
 * copy (the one with `payer`) is always English.
 */
export async function sendPaymentReceiptEmail(event: H3Event | undefined, r: ReceiptMail, language?: EmailLanguage): Promise<void> {
  const lang = r.payer ? UI_LANGUAGE_DEFAULT : language
  const hello = r.name ? stIn(lang, 'Hi {name},', { name: r.name }) : stIn(lang, 'Hi,')
  const subject = r.invoiceNumber
    ? stIn(lang, 'Payment successful: your PostingExpress.ai receipt (invoice {number})', { number: r.invoiceNumber })
    : stIn(lang, 'Payment successful: your PostingExpress.ai receipt')
  const attached = !!r.pdf
  const fallbackLink = !attached && r.invoiceUrl ? r.invoiceUrl : null
  const filename = `Invoice-${(r.invoiceNumber ?? 'PostingExpress').replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`
  const { billingEmail } = useRuntimeConfig(event)
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#6b7280;font-size:14px">${escapeHtml(label)}</td><td style="padding:6px 0;text-align:right;font-size:14px;font-weight:bold">${escapeHtml(value)}</td></tr>`
  await sendEmail(event, {
    from: `PostingExpress.ai Billing <${billingEmail}>`,
    replyTo: billingEmail,
    to: r.to,
    subject: r.payer ? `Payment received: ${r.amount} from ${r.payer}` : subject,
    text: [
      r.payer ? `A customer paid: ${r.payer}` : `${hello}\n\n${stIn(lang, 'Thank you for your payment. It was successful.')}`,
      '',
      stIn(lang, 'What: {what}', { what: r.description }),
      stIn(lang, 'Amount: {amount}', { amount: r.amount }),
      stIn(lang, 'Date: {date}', { date: r.date }),
      ...(r.invoiceNumber ? [stIn(lang, 'Invoice: {number}', { number: r.invoiceNumber })] : []),
      '',
      attached ? stIn(lang, 'Your invoice is attached to this email as a PDF.') : fallbackLink ? stIn(lang, 'View your invoice: {link}', { link: fallbackLink }) : '',
      ...(r.billingUrl ? [stIn(lang, 'You can download every past invoice from Plan & billing: {link}', { link: r.billingUrl })] : []),
      '',
      '— PostingExpress.ai'
    ].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${r.payer ? 'Payment received' : escapeHtml(stIn(lang, 'Thank you for your payment'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${r.payer ? `${escapeHtml(r.payer)} paid for PostingExpress.ai.` : `${escapeHtml(hello)}<br>${escapeHtml(stIn(lang, 'Your payment was successful.'))}`}</p>
  <table style="width:100%;border-collapse:collapse;margin:0 0 20px;padding:14px 18px;background:#f3efff;border-radius:14px">
    ${row(stIn(lang, 'What'), r.description)}${row(stIn(lang, 'Amount'), r.amount)}${row(stIn(lang, 'Date'), r.date)}${r.invoiceNumber ? row(stIn(lang, 'Invoice'), r.invoiceNumber) : ''}
  </table>
  <p style="font-size:14px;line-height:1.6;margin:0 0 16px">${attached ? escapeHtml(stIn(lang, 'Your invoice is attached to this email as a PDF.')) : fallbackLink ? `<a href="${escapeHtml(fallbackLink)}" style="color:#6c47ff">${escapeHtml(stIn(lang, 'View your invoice'))}</a>` : ''}</p>
  ${r.billingUrl ? `<p style="margin:0 0 20px"><a href="${escapeHtml(r.billingUrl)}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Open Plan & billing'))}</a></p>` : ''}
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(stIn(lang, 'You can download every past invoice from Plan & billing at any time.'))}</p>
</div>`,
    ...(attached ? { attachments: [{ filename, content: r.pdf!.toString('base64') }] } : {})
  })
}

export interface TrialStartedMail {
  to: string
  name: string | null
  /** The plan they picked, for example "Growth". With a `pick`: every plan of it, "SEO & GEO Scan Growth + AI Content Explore". */
  planName: string
  /**
   * What the account holds, for an account that is sold SEO & GEO Scan and AI Content as separate plans: the email
   * then names each of them in its sentences, and says only what those plans include. Left out on one of the plans
   * sold before them.
   */
  pick?: ModulePick | null
  cycle: 'monthly' | 'yearly'
  /** The first payment, already formatted, for example "$99.00". */
  amount: string
  /** The day the trial ends and the first payment is taken, already formatted, for example "Dec 16, 2026". */
  trialEnds: string
  /** The card that will be charged, for example "Visa ending 4242". */
  card: string | null
  dashboardUrl: string | null
  billingUrl: string | null
  /**
   * Only in the reminder before a trial ends, for a customer on one of the plans sold before the modules who was
   * told about the new plans: the last day they can still switch (already formatted) and the page to do it on.
   */
  switchOffer?: { deadline: string; url: string } | null
}

/**
 * What is charged when a free trial ends, and how often after that. One whole sentence for each case (a card we can
 * name or not, charged every year or every month), so every language can put the words in its own order.
 */
function trialChargeSentence(lang: EmailLanguage, t: TrialStartedMail): string {
  const charged = { date: t.trialEnds, card: t.card ?? '', amount: t.amount, plan: t.planName }
  // The separate plans are named one by one, so the sentence has no "the … plan" around them.
  if (t.pick) {
    const held = { date: t.trialEnds, card: t.card ?? '', amount: t.amount, plans: inWords(lang, planNames(t.pick)) }
    if (t.card) {
      return t.cycle === 'yearly'
        ? stIn(lang, 'When your trial ends on {date}, your card ({card}) is charged {amount} automatically for {plans}, and then every year until you cancel.', held)
        : stIn(lang, 'When your trial ends on {date}, your card ({card}) is charged {amount} automatically for {plans}, and then every month until you cancel.', held)
    }
    return t.cycle === 'yearly'
      ? stIn(lang, 'When your trial ends on {date}, your card is charged {amount} automatically for {plans}, and then every year until you cancel.', held)
      : stIn(lang, 'When your trial ends on {date}, your card is charged {amount} automatically for {plans}, and then every month until you cancel.', held)
  }
  if (t.card) {
    return t.cycle === 'yearly'
      ? stIn(lang, 'When your trial ends on {date}, your card ({card}) is charged {amount} automatically for the {plan} plan, and then every year until you cancel.', charged)
      : stIn(lang, 'When your trial ends on {date}, your card ({card}) is charged {amount} automatically for the {plan} plan, and then every month until you cancel.', charged)
  }
  return t.cycle === 'yearly'
    ? stIn(lang, 'When your trial ends on {date}, your card is charged {amount} automatically for the {plan} plan, and then every year until you cancel.', charged)
    : stIn(lang, 'When your trial ends on {date}, your card is charged {amount} automatically for the {plan} plan, and then every month until you cancel.', charged)
}

/**
 * "Your 7-day free trial has started": sent once when a trial is confirmed. It says which plan was picked, that nothing
 * was charged, and that the card is charged automatically for that plan when the trial ends unless they cancel first.
 * To an account that is sold the separate plans it names each plan picked, and lists what the trial of those plans
 * includes (a trial of AI Content alone has no scan, and a trial of SEO & GEO Scan alone no articles).
 */
export async function sendTrialStartedEmail(event: H3Event | undefined, t: TrialStartedMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const yearly = t.cycle === 'yearly'
  const hello = t.name ? stIn(lang, 'Hi {name},', { name: t.name }) : stIn(lang, 'Hi,')
  const plan = yearly ? stIn(lang, '{plan} (yearly)', { plan: t.planName }) : stIn(lang, '{plan} (monthly)', { plan: t.planName })
  const { billingEmail } = useRuntimeConfig(event)
  const names = t.pick ? planNames(t.pick) : []
  const several = names.length > 1
  const intro = t.pick
    ? stIn(lang, 'You have successfully signed up for the 7-day free trial of {plans} at PostingExpress.ai. Nothing was charged today.', { plans: inWords(lang, names) })
    : stIn(lang, 'You have successfully signed up for the 7-day free trial of the PostingExpress.ai {plan} plan. Nothing was charged today.', { plan: t.planName })
  // What the trial of the plans picked includes: one line for each plan, from the numbers the server counts the trial with.
  const included = t.pick ? pickTrialLines(t.pick, (english, values) => stIn(lang, english, values)) : []
  const includedTitle = stIn(lang, 'What your 7-day free trial includes')
  const billing = trialChargeSentence(lang, t)
  const cancel = stIn(lang, 'Changed your mind? Cancel before {date} from Plan & billing and you will not be charged.', { date: t.trialEnds })
  const firstPayment = stIn(lang, '{amount} on {date}', { amount: t.amount, date: t.trialEnds })
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#6b7280;font-size:14px">${escapeHtml(label)}</td><td style="padding:6px 0;text-align:right;font-size:14px;font-weight:bold">${escapeHtml(value)}</td></tr>`
  await sendEmail(event, {
    from: `PostingExpress.ai Billing <${billingEmail}>`,
    replyTo: billingEmail,
    to: t.to,
    subject: stIn(lang, 'Your 7-day free trial has started'),
    text: [
      hello,
      '',
      intro,
      '',
      several ? stIn(lang, 'Plans: {plan}', { plan }) : stIn(lang, 'Plan: {plan}', { plan }),
      stIn(lang, 'Trial ends: {date}', { date: t.trialEnds }),
      stIn(lang, 'First payment: {amount} on {date}', { amount: t.amount, date: t.trialEnds }),
      ...(t.card ? [stIn(lang, 'Card: {card}', { card: t.card })] : []),
      '',
      billing,
      '',
      cancel,
      ...(included.length ? ['', includedTitle, ...included.map(line => `- ${line.name}\n  ${line.text}`)] : []),
      ...(t.dashboardUrl ? ['', stIn(lang, 'Open your dashboard: {link}', { link: t.dashboardUrl })] : []),
      ...(t.billingUrl ? [stIn(lang, 'Plan & billing: {link}', { link: t.billingUrl })] : []),
      '',
      '— PostingExpress.ai'
    ].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(stIn(lang, 'Your 7-day free trial has started'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(hello)}<br>${escapeHtml(intro)}</p>
  <table style="width:100%;border-collapse:collapse;margin:0 0 20px;padding:14px 18px;background:#f3efff;border-radius:14px">
    ${row(several ? stIn(lang, 'Plans') : stIn(lang, 'Plan'), plan)}${row(stIn(lang, 'Trial ends'), t.trialEnds)}${row(stIn(lang, 'First payment'), firstPayment)}${t.card ? row(stIn(lang, 'Card'), t.card) : ''}
  </table>
  <p style="font-size:14px;line-height:1.6;margin:0 0 12px"><b>${escapeHtml(billing)}</b></p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">${escapeHtml(cancel)}</p>${included.length ? `
  <p style="font-size:14px;line-height:1.6;margin:0 0 6px"><b>${escapeHtml(includedTitle)}</b></p>
  <ul style="font-size:14px;line-height:1.6;margin:0 0 20px;padding-left:20px">${included.map(line => `<li style="margin:0 0 6px"><b>${escapeHtml(line.name)}</b><br>${escapeHtml(line.text)}</li>`).join('')}</ul>` : ''}
  ${t.dashboardUrl ? `<p style="margin:0 0 20px"><a href="${escapeHtml(t.dashboardUrl)}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Open my dashboard'))}</a></p>` : ''}
  ${t.billingUrl ? `<p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${fillPhrase(escapeHtml(several ? stIn(lang, 'You can change or cancel your plans at any time from {link}.') : stIn(lang, 'You can change or cancel your plan at any time from {link}.')), { link: `<a href="${escapeHtml(t.billingUrl)}" style="color:#6c47ff">${escapeHtml(stIn(lang, 'Plan & billing'))}</a>` })}</p>` : ''}
</div>`
  })
}

/**
 * "Your free trial ends on …": the reminder the Cancellation policy promises, sent 2 days before a trial ends to an
 * account that has not cancelled (server/services/trialReminder.service.ts decides who is due, and sends it once). It
 * names the plan, the day, the amount that is then charged and to which card, and how to cancel.
 */
export async function sendTrialEndingEmail(event: H3Event | undefined, t: TrialStartedMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = t.name ? stIn(lang, 'Hi {name},', { name: t.name }) : stIn(lang, 'Hi,')
  const plan = t.cycle === 'yearly' ? stIn(lang, '{plan} (yearly)', { plan: t.planName }) : stIn(lang, '{plan} (monthly)', { plan: t.planName })
  const { billingEmail } = useRuntimeConfig(event)
  const title = stIn(lang, 'Your free trial ends on {date}', { date: t.trialEnds })
  // An account that is sold the separate plans is reminded of each plan it holds, by name.
  const names = t.pick ? planNames(t.pick) : []
  const several = names.length > 1
  const intro = t.pick
    ? stIn(lang, 'This is a reminder that your free trial of {plans} at PostingExpress.ai ends on {date}.', { plans: inWords(lang, names), date: t.trialEnds })
    : stIn(lang, 'This is a reminder that your free trial of the PostingExpress.ai {plan} plan ends on {date}.', { plan: t.planName, date: t.trialEnds })
  const billing = trialChargeSentence(lang, t)
  const keep = several ? stIn(lang, 'Want to keep your plans? You do not need to do anything.') : stIn(lang, 'Want to keep your plan? You do not need to do anything.')
  const cancel = stIn(lang, 'Changed your mind? Cancel before {date} from Plan & billing and you will not be charged.', { date: t.trialEnds })
  const firstPayment = stIn(lang, '{amount} on {date}', { amount: t.amount, date: t.trialEnds })
  // The switch offer, as the notice email put it: switch before the trial ends and the old plan is never charged,
  // or afterwards until the last day, with the unused part of that payment refunded.
  const switchNote = t.switchOffer
    ? stIn(lang, 'Would you rather take one of our new plans? Switch before your trial ends and your first payment is for the new plans you pick: your {plan} plan is never charged. If you do nothing, your card is charged as written above, and you can still switch until {deadline} and get the unused part of that payment back.', { plan: t.planName, deadline: t.switchOffer.deadline })
    : null
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#6b7280;font-size:14px">${escapeHtml(label)}</td><td style="padding:6px 0;text-align:right;font-size:14px;font-weight:bold">${escapeHtml(value)}</td></tr>`
  await sendEmail(event, {
    from: `PostingExpress.ai Billing <${billingEmail}>`,
    replyTo: billingEmail,
    to: t.to,
    subject: title,
    text: [
      hello,
      '',
      intro,
      '',
      several ? stIn(lang, 'Plans: {plan}', { plan }) : stIn(lang, 'Plan: {plan}', { plan }),
      stIn(lang, 'Trial ends: {date}', { date: t.trialEnds }),
      stIn(lang, 'First payment: {amount} on {date}', { amount: t.amount, date: t.trialEnds }),
      ...(t.card ? [stIn(lang, 'Card: {card}', { card: t.card })] : []),
      '',
      billing,
      '',
      keep,
      cancel,
      ...(switchNote && t.switchOffer ? ['', switchNote, t.switchOffer.url] : []),
      ...(t.billingUrl ? ['', stIn(lang, 'Plan & billing: {link}', { link: t.billingUrl })] : []),
      '',
      '— PostingExpress.ai'
    ].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(hello)}<br>${escapeHtml(intro)}</p>
  <table style="width:100%;border-collapse:collapse;margin:0 0 20px;padding:14px 18px;background:#f3efff;border-radius:14px">
    ${row(several ? stIn(lang, 'Plans') : stIn(lang, 'Plan'), plan)}${row(stIn(lang, 'Trial ends'), t.trialEnds)}${row(stIn(lang, 'First payment'), firstPayment)}${t.card ? row(stIn(lang, 'Card'), t.card) : ''}
  </table>
  <p style="font-size:14px;line-height:1.6;margin:0 0 12px"><b>${escapeHtml(billing)}</b></p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">${escapeHtml(keep)}<br>${escapeHtml(cancel)}</p>
  ${switchNote && t.switchOffer ? `<p style="font-size:14px;line-height:1.6;margin:0 0 20px;padding:14px 18px;background:#fff7e6;border-radius:14px">${escapeSentence(switchNote)} <a href="${escapeHtml(t.switchOffer.url)}" style="color:#6c47ff;font-weight:bold">${escapeHtml(stIn(lang, 'See the new plans'))}</a></p>` : ''}
  ${t.billingUrl ? `<p style="margin:0"><a href="${escapeHtml(t.billingUrl)}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Open Plan & billing'))}</a></p>` : ''}
</div>`
  })
}

// ---------- The switch offer ----------
//
// Customers on one of the plans sold before the modules may move to the modules (shared/utils/planSwitch.ts).
// The notice tells them so, once; the confirmation follows a switch.

const mailButton = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(label)}</a>`

/**
 * Our logo, for the top left corner of an email that goes to many people at once: the emails about the new plans
 * here, and every broadcast (renderBroadcastEmail in shared/utils/broadcast.ts). Set by the owner on 30 December
 * 2026: "all our EDM boardcast shall have our logo". Left out when the website's public address is not known: a mail
 * app could not find the picture.
 */
const mailLogo = () => {
  const site = jobSiteUrl()
  return site ? `<div style="margin:0 0 24px">${emailLogoHtml(site)}</div>` : ''
}

export interface PlanNoticeMail {
  to: string
  name: string | null
  /** The plan the customer is on, for example "Growth". */
  planName: string
  /**
   * Which paragraph fits this customer: paying, in a free trial, or either of the two with the plan set to end.
   * Each customer only reads their own.
   */
  kind: 'paying' | 'trial' | 'paying-ending' | 'trial-ending'
  /**
   * The day the new plans start (MODULE_RELEASE_DAY), already formatted. In a follow-up: the day the notice went out,
   * which is the same day for everybody who had it at the release.
   */
  startDate: string
  /** The last day to switch, already formatted. */
  deadline: string
  /** The day the trial ends, or the day a plan that is set to end ends, already formatted. */
  endDate: string
  /** What the card is charged for the old plan when the trial ends, already formatted. */
  amount: string
  /** "from US$12 a month" of each module, already formatted. */
  scanPrice: string
  contentPrice: string
  /** The switch page. */
  switchUrl: string
  /** The plans on sale with the price of each size, for the table "The new plans and their prices". */
  priceList: PlanPriceList
  /** The account had the early announcement: the notice then opens with "Following up on our earlier announcement". */
  announced: boolean
}

/** The plans on sale, each with its sizes and what a size costs per month, already formatted for the reader. */
export type PlanPriceList = { name: string; tagline: string; sizes: { name: string; monthly: string; yearly: string }[] }[]

/** A paragraph of the emails about the new plans. */
const planParagraph = (text: string, style = 'margin:0 0 16px') => `<p style="font-size:15px;line-height:1.6;${style}">${escapeSentence(text)}</p>`

/**
 * "The new plans and their prices": one small table for each plan on sale, a row for each size, the price per month
 * and the price per month when billed yearly. The names of the plans and of the sizes are not translated. Prices
 * never carry a "Beta" or a "New" (beta-before-new.mdc).
 */
function planPriceTable(lang: EmailLanguage, list: PlanPriceList): { text: string[]; html: string } {
  const title = stIn(lang, 'The new plans and their prices')
  const monthly = stIn(lang, 'Price per month')
  const yearly = stIn(lang, 'Price per month, billed yearly')
  const cell = 'padding:8px 10px;border-bottom:1px solid #e7e3f5'
  const text = [title]
  let html = `<p style="font-size:15px;line-height:1.6;margin:0 0 8px"><b>${escapeSentence(title)}</b></p>`
  for (const plan of list) {
    const tagline = stIn(lang, plan.tagline)
    text.push('', `${plan.name}: ${tagline}`, ...plan.sizes.map(s => `- ${s.name}: ${monthly} ${s.monthly} · ${yearly} ${s.yearly}`))
    html += `
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse;margin:0 0 6px;font-size:14px;line-height:1.4">
    <tr style="background:#f3efff">
      <th align="left" width="38%" style="padding:8px 10px;font-size:15px">${escapeHtml(plan.name)}</th>
      <th align="right" width="24%" style="padding:8px 10px;font-weight:normal;font-size:12px;color:#5b6170">${escapeSentence(monthly)}</th>
      <th align="right" width="38%" style="padding:8px 10px;font-weight:normal;font-size:12px;color:#5b6170">${escapeSentence(yearly)}</th>
    </tr>${plan.sizes.map(s => `
    <tr>
      <td style="${cell}">${escapeHtml(s.name)}</td>
      <td align="right" style="${cell};font-weight:bold">${escapeHtml(s.monthly)}</td>
      <td align="right" style="${cell};font-weight:bold">${escapeHtml(s.yearly)}</td>
    </tr>`).join('')}
  </table>
  <p style="font-size:13px;line-height:1.5;margin:0 0 18px;color:#5b6170">${escapeSentence(tagline)}</p>`
  }
  return { text, html }
}

// ---------- The early announcement ----------
//
// Decided by the owner on 30 December 2026: before the new plans start, everybody is told once what happens on that
// day. A customer on an old plan reads what it means for them and that a link follows on the day; everybody else
// with a login reads the news and the prices. On the day itself the customers get the notice with the link (further
// down), everybody else a short email with a button to the price cards. Who gets which, and when, is decided in
// server/services/planNotice.service.ts.

/** The paragraph "What this means for you" of the announcement: one whole sentence set for each kind of customer. */
function planAnnouncementChoice(lang: EmailLanguage, m: PlanNoticeMail): string {
  const v = { plan: m.planName, date: m.startDate, end: m.endDate, amount: m.amount }
  if (m.kind === 'trial') return stIn(lang, 'You are in your 7-day free trial of the {plan} plan. Nothing changes for you on {date}: your trial continues as it is, and when it ends on {end} your {plan} plan starts and your card is charged {amount}, as agreed when you signed up. From {date} you can switch to the new plans. If you switch before your trial ends, your first payment is for the new plans. If you switch after it, we refund the unused part of that payment to your card.', v)
  if (m.kind === 'trial-ending') return stIn(lang, 'You are in your free trial of the {plan} plan, and it is set to end on {end}. Nothing changes: it still ends on that day and nothing is charged. If one of the new plans suits you better, you can switch from {date}, before your trial ends.', v)
  if (m.kind === 'paying-ending') return stIn(lang, 'You are on the {plan} plan, and it is set to end on {end}. Nothing changes: it still ends on that day and you are not charged again. If one of the new plans suits you better, you can switch from {date}, and your account keeps running on the new plans.', v)
  return stIn(lang, 'You are on the {plan} plan. Nothing changes for you on {date}: your plan and its price stay as they are, and you do not need to do anything. If the new plans suit you better, you can switch from that day: the new plans start on the day you switch, and we refund the unused part of your last payment to your card.', v)
}

/**
 * "Coming on …: SEO & GEO Scan and AI Content as separate plans, at lower prices": tells a customer on one of the old
 * plans, before the new plans are live, what happens on the day they start. It asks nothing of them and carries no
 * button and no link (the switch page is closed until that day): the notice with the link follows on the day.
 */
export async function sendPlanAnnouncementEmail(event: H3Event | undefined, m: PlanNoticeMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const subject = stIn(lang, 'Coming on {date}: SEO & GEO Scan and AI Content as separate plans, at lower prices', { date: m.startDate })
  const listened = stIn(lang, 'You asked, we listened.')
  const news = stIn(lang, 'Many of you told us you want to choose SEO & GEO Scan and the AI Content writer separately. From {date} they are two separate plans, each with its own size: Explore, Growth or Accelerate. You can take Growth for SEO & GEO Scan only, Explore for AI Content only, or both.', { date: m.startDate })
  const prices = stIn(lang, 'The prices are lower too. Services that are still "coming soon" are no longer part of the price, so you pay only for what you use today: SEO & GEO Scan from {scan} a month, AI Content from {content} a month.', { scan: m.scanPrice, content: m.contentPrice })
  const table = planPriceTable(lang, m.priceList)
  const forYou = stIn(lang, 'What this means for you')
  const choice = planAnnouncementChoice(lang, m)
  const next = stIn(lang, 'What happens next')
  const link = stIn(lang, 'On {date} we will email you a link to the page where you can compare the new plans, read the terms and switch. You then have 30 days to decide. Until then there is nothing you need to do.', { date: m.startDate })
  const questions = stIn(lang, 'Questions? Write to {email}.', { email: COMPANY.supportEmail })
  const closing = stIn(lang, 'At PostingExpress.ai we always strive to give you the best service, so you get the most out of it.')
  const team = stIn(lang, 'The PostingExpress.ai team')
  const p = planParagraph
  await sendEmail(event, {
    from: `PostingExpress.ai <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject,
    text: [hello, '', listened, '', news, '', prices, '', ...table.text, '', forYou, choice, '', next, link, '', questions, '', closing, '', team].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  ${mailLogo()}
  ${p(hello)}
  <h1 style="font-size:22px;margin:0 0 12px">${escapeSentence(listened)}</h1>
  ${p(news)}
  ${p(prices)}
  ${table.html}
  <div style="margin:0 0 20px;padding:16px 18px;background:#f3efff;border-radius:14px">
    <p style="font-size:15px;line-height:1.6;margin:0 0 6px"><b>${escapeSentence(forYou)}</b></p>
    ${p(choice, 'margin:0')}
  </div>
  <p style="font-size:15px;line-height:1.6;margin:0 0 6px"><b>${escapeSentence(next)}</b></p>
  ${p(link, 'margin:0 0 24px')}
  ${p(questions)}
  ${p(closing)}
  ${p(team, 'margin:0;font-weight:bold')}
</div>`
  })
}

/** What the two emails to someone with a login and no plan are written from. */
export interface PlanNewsMail {
  to: string
  name: string | null
  /** The day the new plans start (MODULE_RELEASE_DAY), already formatted. */
  startDate: string
  /** "from US$12 a month" of each module, already formatted. */
  scanPrice: string
  contentPrice: string
  priceList: PlanPriceList
  /** The Pricing page, in the reader's language. */
  pricingUrl: string
  /**
   * The reader's own unsubscribe link (the one of the broadcasts: server/services/broadcast.service.ts). Null for a
   * login that never had a broadcast, and so has no link of its own yet: the email then only says why it came.
   */
  unsubscribeUrl: string | null
}

/**
 * The last line of an email that is news to people who are not customers, as a broadcast has it: why they get it,
 * and their unsubscribe link. With a link the email also carries the headers mail apps make their own
 * "Unsubscribe" button from.
 */
function planNewsFooter(lang: EmailLanguage, unsubscribeUrl: string | null): { text: string[]; html: string; headers?: Record<string, string> } {
  const why = stIn(lang, 'You are getting this email because you have a PostingExpress.ai account.')
  const style = 'font-size:12px;line-height:1.5;margin:0;padding-top:14px;border-top:1px solid #e7e3f5;color:#5b6170'
  if (!unsubscribeUrl) return { text: [why], html: `<p style="${style}">${escapeSentence(why)}</p>` }
  const unsubscribe = stIn(lang, 'Unsubscribe from these emails')
  return {
    text: [why, `${unsubscribe}: ${unsubscribeUrl}`],
    html: `<p style="${style}">${escapeSentence(why)} <a href="${escapeHtml(unsubscribeUrl)}" style="color:#5b6170">${escapeSentence(unsubscribe)}</a></p>`,
    headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
  }
}

/**
 * The early announcement for someone who has a login but no plan and no free trial (never took one, or it ended):
 * the announcement a customer gets, without "What this means for you" and "What happens next". It has no button:
 * until the new plans start, the Pricing page shows the old plans. One sentence says the link follows on that day
 * (sendPlanNewsLiveEmail).
 */
export async function sendPlanNewsEmail(event: H3Event | undefined, m: PlanNewsMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const subject = stIn(lang, 'Coming on {date}: SEO & GEO Scan and AI Content as separate plans, at lower prices', { date: m.startDate })
  const listened = stIn(lang, 'You asked, we listened.')
  const news = stIn(lang, 'Many of you told us you want to choose SEO & GEO Scan and the AI Content writer separately. From {date} they are two separate plans, each with its own size: Explore, Growth or Accelerate. You can take Growth for SEO & GEO Scan only, Explore for AI Content only, or both.', { date: m.startDate })
  const prices = stIn(lang, 'The prices are lower too. Services that are still "coming soon" are no longer part of the price, so you pay only for what you use today: SEO & GEO Scan from {scan} a month, AI Content from {content} a month.', { scan: m.scanPrice, content: m.contentPrice })
  const table = planPriceTable(lang, m.priceList)
  const next = stIn(lang, 'The new plans go on sale on {date}. We will email you that day with a link to the new price cards.', { date: m.startDate })
  const questions = stIn(lang, 'Questions? Write to {email}.', { email: COMPANY.supportEmail })
  const closing = stIn(lang, 'At PostingExpress.ai we always strive to give you the best service, so you get the most out of it.')
  const team = stIn(lang, 'The PostingExpress.ai team')
  const footer = planNewsFooter(lang, m.unsubscribeUrl)
  const p = planParagraph
  await sendEmail(event, {
    from: `PostingExpress.ai <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject,
    headers: footer.headers,
    text: [hello, '', listened, '', news, '', prices, '', ...table.text, '', next, '', questions, '', closing, '', team, '', ...footer.text].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  ${mailLogo()}
  ${p(hello)}
  <h1 style="font-size:22px;margin:0 0 12px">${escapeSentence(listened)}</h1>
  ${p(news)}
  ${p(prices)}
  ${table.html}
  ${p(next, 'margin:6px 0 24px;font-weight:bold')}
  ${p(questions)}
  ${p(closing)}
  ${p(team, 'margin:0 0 24px;font-weight:bold')}
  ${footer.html}
</div>`
  })
}

/**
 * The short email that follows sendPlanNewsEmail on the day the new plans start: they are on sale, and one button
 * opens the price cards of the Pricing page. Nothing is asked of the reader.
 */
export async function sendPlanNewsLiveEmail(event: H3Event | undefined, m: PlanNewsMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const subject = stIn(lang, 'The new plans start today: SEO & GEO Scan and AI Content as separate plans, at lower prices')
  const title = stIn(lang, 'The new plans start today')
  const news = stIn(lang, 'Following up on our earlier announcement: the new plans and prices take effect today, {date}. SEO & GEO Scan and AI Content are now two separate plans, each with its own size: Explore, Growth or Accelerate. You can take one plan or both.', { date: m.startDate })
  const from = stIn(lang, 'SEO & GEO Scan starts at {scan} a month and AI Content at {content} a month. The price cards show every size and what it includes.', { scan: m.scanPrice, content: m.contentPrice })
  const button = stIn(lang, 'Let me see the price cards')
  const questions = stIn(lang, 'Questions? Write to {email}.', { email: COMPANY.supportEmail })
  const team = stIn(lang, 'The PostingExpress.ai team')
  const footer = planNewsFooter(lang, m.unsubscribeUrl)
  const p = planParagraph
  await sendEmail(event, {
    from: `PostingExpress.ai <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject,
    headers: footer.headers,
    text: [hello, '', title, '', news, '', from, '', `${button}: ${m.pricingUrl}`, '', questions, '', team, '', ...footer.text].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  ${mailLogo()}
  ${p(hello)}
  <h1 style="font-size:22px;margin:0 0 12px">${escapeSentence(title)}</h1>
  ${p(news)}
  ${p(from)}
  <p style="margin:6px 0 24px">${mailButton(m.pricingUrl, button)}</p>
  ${p(questions)}
  ${p(team, 'margin:0 0 24px;font-weight:bold')}
  ${footer.html}
</div>`
  })
}

// ---------- The notice with the link ----------

/** The paragraph "What this means for you" of the notice: one whole sentence set for each kind of customer. */
function planNoticeChoice(lang: EmailLanguage, m: PlanNoticeMail): string {
  const v = { plan: m.planName, date: m.endDate, amount: m.amount, deadline: m.deadline }
  if (m.kind === 'trial') return stIn(lang, 'You are in your 7-day free trial of the {plan} plan. You can switch to the new plans before your trial ends on {date}. Your trial runs on to the same day, and your first payment is then for the new plans you picked. Your old plan is never charged. If you do nothing, your trial continues as it is: when it ends, your {plan} plan starts and your card is charged {amount}, as agreed when you signed up. You can still switch until {deadline} and get the unused part of that payment back.', v)
  if (m.kind === 'trial-ending') return stIn(lang, 'You are in your free trial of the {plan} plan, and it is set to end on {date}. If you do nothing, it ends on that day and nothing is charged. If one of the new plans suits you better, you can switch before that day: your trial runs on to the same day, and your first payment is then for the new plans you picked.', v)
  if (m.kind === 'paying-ending') return stIn(lang, 'You are on the {plan} plan, and it is set to end on {date}. If you do nothing, it ends on that day and you are not charged again. If one of the new plans suits you better, you can switch: the new plans start on the day you switch, and we refund the unused part of your last payment to your card. Once you switch, you cannot go back to the old plan.', v)
  return stIn(lang, 'You are on the {plan} plan. You have two choices. Stay on your plan: nothing changes, and you do not need to do anything. Or switch to the new plans: they start on the day you switch, and we refund the unused part of your last payment to your card. Once you switch, you cannot go back to the old plan.', v)
}

/**
 * "[Action required] Important notice: new module plans start on …": tells a customer on one of the old plans that
 * SEO & GEO Scan and AI Content are now sold separately, what that means for them, and until when they can switch.
 * Sent once per account, when the new plans are live (server/services/planNotice.service.ts decides who gets it).
 * It follows up on the early announcement (the owner, 30 December 2026): the new plans and prices take effect, here
 * they are, then "What this means for you" and the way to the switch page as before. An account that never had the
 * announcement reads the same without "Following up on our earlier announcement".
 */
export async function sendPlanNoticeEmail(event: H3Event | undefined, m: PlanNoticeMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const subject = stIn(lang, '[Action required] Important notice: new module plans start on {date}', { date: m.startDate })
  const title = stIn(lang, 'The new plans start today')
  const news = m.announced
    ? stIn(lang, 'Following up on our earlier announcement: the new plans and prices take effect today, {date}. SEO & GEO Scan and AI Content are now two separate plans, each with its own size: Explore, Growth or Accelerate. You can take one plan or both.', { date: m.startDate })
    : stIn(lang, 'The new plans and prices take effect today, {date}. SEO & GEO Scan and AI Content are now two separate plans, each with its own size: Explore, Growth or Accelerate. You can take one plan or both.', { date: m.startDate })
  const table = planPriceTable(lang, m.priceList)
  const forYou = stIn(lang, 'What this means for you')
  const choice = planNoticeChoice(lang, m)
  const how = stIn(lang, 'To switch, open the page below, read the terms and confirm by {deadline}.', { deadline: m.deadline })
  const button = stIn(lang, 'Choose my plan')
  const questions = stIn(lang, 'Questions? Write to {email}.', { email: COMPANY.supportEmail })
  const closing = stIn(lang, 'At PostingExpress.ai we always strive to give you the best service, so you get the most out of it.')
  const team = stIn(lang, 'The PostingExpress.ai team')
  const p = planParagraph
  await sendEmail(event, {
    from: `PostingExpress.ai <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject,
    text: [hello, '', title, '', news, '', ...table.text, '', forYou, choice, '', how, m.switchUrl, '', questions, '', closing, '', team].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  ${mailLogo()}
  ${p(hello)}
  <h1 style="font-size:22px;margin:0 0 12px">${escapeSentence(title)}</h1>
  ${p(news)}
  ${table.html}
  <div style="margin:0 0 20px;padding:16px 18px;background:#f3efff;border-radius:14px">
    <p style="font-size:15px;line-height:1.6;margin:0 0 6px"><b>${escapeSentence(forYou)}</b></p>
    ${p(choice, 'margin:0')}
  </div>
  ${p(how, 'margin:0 0 14px')}
  <p style="margin:0 0 24px">${mailButton(m.switchUrl, button)}</p>
  ${p(questions)}
  ${p(closing)}
  ${p(team, 'margin:0;font-weight:bold')}
</div>`
  })
}

/** A follow-up to the notice. `startDate` is the day the notice went out. */
export interface PlanReminderMail extends PlanNoticeMail {
  /** The very last one, sent on the last day of the offer. */
  last: boolean
}

/**
 * The follow-up to the notice, for a customer who has not switched: every 7 days, and one very last time on the last
 * day (server/services/planNotice.service.ts decides who is due which). It says the same as the notice in fewer
 * words: the paragraph that fits the customer is the notice's own, as they stand on the day of the follow-up.
 */
export async function sendPlanReminderEmail(event: H3Event | undefined, m: PlanReminderMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const subject = m.last
    ? stIn(lang, '[Action required] Last reminder: {deadline} is the last day to switch to the new plans', { deadline: m.deadline })
    : stIn(lang, '[Action required] Reminder: you can switch to the new plans until {deadline}', { deadline: m.deadline })
  const title = m.last
    ? stIn(lang, 'The offer to switch ends on {deadline}', { deadline: m.deadline })
    : stIn(lang, 'You can still switch to the new plans')
  const news = stIn(lang, 'On {date} we wrote to you that SEO & GEO Scan and AI Content are now two separate plans, each with its own size, at lower prices: SEO & GEO Scan from {scan} a month, AI Content from {content} a month. You are still on your old plan.', { date: m.startDate, scan: m.scanPrice, content: m.contentPrice })
  const forYou = stIn(lang, 'What this means for you')
  const choice = planNoticeChoice(lang, m)
  const how = stIn(lang, 'To switch, open the page below, read the terms and confirm by {deadline}.', { deadline: m.deadline })
  const button = stIn(lang, 'Choose my plan')
  const after = m.last
    ? stIn(lang, 'This is our last reminder. After {deadline} the offer to switch is closed.', { deadline: m.deadline })
    : stIn(lang, 'We will remind you again before the offer ends on {deadline}.', { deadline: m.deadline })
  const questions = stIn(lang, 'Questions? Write to {email}.', { email: COMPANY.supportEmail })
  const team = stIn(lang, 'The PostingExpress.ai team')
  const p = (text: string, style = 'margin:0 0 16px') => `<p style="font-size:15px;line-height:1.6;${style}">${escapeSentence(text)}</p>`
  await sendEmail(event, {
    from: `PostingExpress.ai <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject,
    text: [hello, '', title, '', news, '', forYou, choice, '', how, m.switchUrl, '', after, '', questions, '', team].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  ${mailLogo()}
  ${p(hello)}
  <h1 style="font-size:22px;margin:0 0 12px">${escapeSentence(title)}</h1>
  ${p(news)}
  <div style="margin:0 0 20px;padding:16px 18px;background:#f3efff;border-radius:14px">
    <p style="font-size:15px;line-height:1.6;margin:0 0 6px"><b>${escapeSentence(forYou)}</b></p>
    ${p(choice, 'margin:0')}
  </div>
  ${p(how, 'margin:0 0 14px')}
  <p style="margin:0 0 24px">${mailButton(m.switchUrl, button)}</p>
  ${p(after)}
  ${p(questions)}
  ${p(team, 'margin:0;font-weight:bold')}
</div>`
  })
}

export interface PlanSwitchedMail {
  to: string
  name: string | null
  /** The plan the customer was on, for example "Growth". */
  fromPlan: string
  /** What they hold now, for example "SEO & GEO Scan Growth + AI Content Explore". */
  modules: string
  cycle: 'monthly' | 'yearly'
  /** Switched during the free trial: nothing was charged and nothing refunded. */
  trial: boolean
  /** Charged today, already formatted. */
  paid: string
  /** The unused part of the old payment that goes back to the card, already formatted. Null when there is none. */
  refund: string | null
  /** The next payment (in a trial: the first one), already formatted. */
  nextAmount: string
  nextDate: string
  billingUrl: string | null
}

/**
 * "You have switched to the new plans": what the customer holds now, what was charged today, what is refunded and
 * when the next payment is. Sent right after a switch (server/services/billing/switch.ts). The receipt of today's
 * payment, with its invoice, is a separate email.
 */
export async function sendPlanSwitchedEmail(event: H3Event | undefined, m: PlanSwitchedMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const { billingEmail } = useRuntimeConfig(event)
  const title = stIn(lang, 'You have switched to the new plans')
  const plans = m.cycle === 'yearly' ? stIn(lang, '{plan} (yearly)', { plan: m.modules }) : stIn(lang, '{plan} (monthly)', { plan: m.modules })
  const intro = m.trial
    ? stIn(lang, 'You have switched from the {plan} plan to {modules}. Your free trial runs on until {date}, and nothing was charged today.', { plan: m.fromPlan, modules: m.modules, date: m.nextDate })
    : stIn(lang, 'You have switched from the {plan} plan to {modules}. Your new plans started today.', { plan: m.fromPlan, modules: m.modules })
  const next = stIn(lang, '{amount} on {date}', { amount: m.nextAmount, date: m.nextDate })
  const lines = [
    ...(m.refund ? [stIn(lang, 'We are refunding {amount}, the unused part of your last payment, to the card you paid with. It usually arrives within 5 to 10 business days.', { amount: m.refund })] : []),
    m.trial
      ? stIn(lang, 'When your trial ends on {date}, your card is charged {amount} for your new plans, and then at every renewal until you cancel.', { date: m.nextDate, amount: m.nextAmount })
      : stIn(lang, 'Your receipt for today\'s payment comes in a separate email. Your plans renew on {date} until you cancel.', { date: m.nextDate }),
    stIn(lang, 'Your old plan has ended, and this switch cannot be undone. Extra credits you already bought stay usable.')
  ]
  const rows: [string, string][] = [
    [stIn(lang, 'New plans'), plans],
    ...(m.trial ? [] : [[stIn(lang, 'Paid today'), m.paid] as [string, string]]),
    ...(m.refund ? [[stIn(lang, 'Refund'), m.refund] as [string, string]] : []),
    [m.trial ? stIn(lang, 'First payment') : stIn(lang, 'Next payment'), next]
  ]
  await sendEmail(event, {
    from: `PostingExpress.ai Billing <${billingEmail}>`,
    replyTo: billingEmail,
    to: m.to,
    subject: title,
    text: [hello, '', intro, '', ...rows.map(([label, value]) => `${label}: ${value}`), '', ...lines, ...(m.billingUrl ? ['', stIn(lang, 'Plan & billing: {link}', { link: m.billingUrl })] : []), '', '— PostingExpress.ai'].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(hello)}<br>${escapeSentence(intro)}</p>
  <table style="width:100%;border-collapse:collapse;margin:0 0 20px;padding:14px 18px;background:#f3efff;border-radius:14px">
    ${rows.map(([label, value]) => `<tr><td style="padding:6px 0;color:#6b7280;font-size:14px">${escapeHtml(label)}</td><td style="padding:6px 0;text-align:right;font-size:14px;font-weight:bold">${escapeHtml(value)}</td></tr>`).join('')}
  </table>
  ${lines.map(line => `<p style="font-size:14px;line-height:1.6;margin:0 0 12px">${escapeSentence(line)}</p>`).join('')}
  ${m.billingUrl ? `<p style="margin:8px 0 0">${mailButton(m.billingUrl, stIn(lang, 'Open Plan & billing'))}</p>` : ''}
</div>`
  })
}

// ---------- Before an ended account's data is removed ----------
//
// The Cancellation Policy keeps the data of an account for 90 days after its plan ended, then it is deleted
// (shared/utils/dataRemoval.ts). Nothing is deleted before its owner was written to, 14 days ahead.

export interface DataRemovalWarningMail {
  to: string
  name: string | null
  /** How much goes (DATA_REMOVAL_LEVEL in shared/utils/dataRemoval.ts): the email names what is deleted and what stays at that level. */
  level: DataRemovalLevel
  /** The moment the plan or trial ended. */
  endedAt: string
  /** The first date on which the data is deleted (a date in UTC, 'YYYY-MM-DD'). */
  removeOn: string
  /** How many days the Cancellation Policy keeps the data after a plan ended. */
  keptDays: number
  /** Plan & billing: the one page an account whose plan has ended can still open, and where a plan is started again. */
  billingUrl: string
}

/**
 * "Your PostingExpress.ai data will be deleted on …": sent 14 days before the data of an account whose plan ended is
 * removed (server/services/dataRemoval.service.ts decides who is due it, and writes down that it went out). It says
 * when the plan ended, on which day the data is deleted and that this cannot be undone, what is deleted and what
 * stays at the level in force, and how to keep everything: start a plan before that day.
 * The days are counted by dates in UTC, so both dates are written as dates in UTC.
 */
export async function sendDataRemovalWarningEmail(event: H3Event | undefined, m: DataRemovalWarningMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  // A date that cannot be read must never reach a customer as "Invalid Date".
  if (![m.endedAt, m.removeOn].every(at => Number.isFinite(Date.parse(at)))) throw new Error('data removal warning: a date of the email cannot be read')
  const day = (at: string) => new Date(at).toLocaleDateString(dateTag(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const date = day(m.removeOn)
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  const title = stIn(lang, 'Your PostingExpress.ai data will be deleted on {date}', { date })
  const ended = stIn(lang, 'Your PostingExpress.ai plan ended on {ended}. Under our Cancellation Policy, we keep your account data for {days} days after a plan ends, in case you come back.', { ended: day(m.endedAt), days: m.keptDays })
  const when = stIn(lang, 'On {date} we will delete this data. This cannot be undone.', { date })
  // What goes and what stays, one whole sentence set for each level. The list names what a customer would look for
  // and ends with "everything else you made in your dashboard" (Brand DNA, keywords, content readings and the rest
  // go too), so nothing that is deleted is left unsaid (decided by the owner on 30 December 2026).
  const what = m.level === 'all'
    ? stIn(lang, 'What will be deleted: your websites, your scan reports, your articles and their pictures, your social posts, your connections to Google, to your blog and to social networks, your team, everything else you made in your dashboard, and also your name, your email address and your login.')
    : stIn(lang, 'What will be deleted: your websites, your scan reports, your articles and their pictures, your social posts, your connections to Google, to your blog and to social networks, your team, and everything else you made in your dashboard.')
  const stays = m.level === 'all'
    ? stIn(lang, 'After that you can no longer log in to this account. Your invoices and payment history are kept, as the law requires.')
    : stIn(lang, 'Your login and your billing history stay, so you can still log in and start again.')
  const keep = stIn(lang, 'To keep your data, start a plan before {date}.', { date })
  const button = stIn(lang, 'Choose my plan')
  const questions = stIn(lang, 'Questions? Write to {email}.', { email: COMPANY.supportEmail })
  const team = stIn(lang, 'The PostingExpress.ai team')
  const p = (text: string, style = 'margin:0 0 16px') => `<p style="font-size:15px;line-height:1.6;${style}">${escapeSentence(text)}</p>`
  await sendEmail(event, {
    from: `PostingExpress.ai <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject: title,
    text: [hello, '', title, '', ended, '', when, '', what, stays, '', keep, m.billingUrl, '', questions, '', team].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  ${p(hello)}
  <h1 style="font-size:22px;margin:0 0 12px">${escapeSentence(title)}</h1>
  ${p(ended)}
  ${p(when, 'margin:0 0 16px;font-weight:bold')}
  <div style="margin:0 0 20px;padding:16px 18px;background:#f3efff;border-radius:14px">
    ${p(what, 'margin:0 0 8px')}
    ${p(stays, 'margin:0')}
  </div>
  ${p(keep, 'margin:0 0 14px')}
  <p style="margin:0 0 24px">${mailButton(m.billingUrl, button)}</p>
  ${p(questions)}
  ${p(team, 'margin:0;font-weight:bold')}
</div>`
  })
}

/**
 * The name the onboarding emails are signed with. It is a name the owner chose for the onboarding desk, not a
 * person: the answers arrive in the support inbox, and whoever replies there signs with it.
 */
export const ONBOARDING_SPECIALIST = 'Tom Brenner'

export interface OnboardingMail {
  to: string
  name: string | null
  /** The plan that comes with the onboarding specialist, for example "Accelerate". */
  planName: string
  /**
   * What the account holds, for an account that is sold SEO & GEO Scan and AI Content as separate plans. The email
   * then names the plans that come with the specialist (the ones at the Accelerate size), and offers help only with
   * what the account holds: no scan to an account without SEO & GEO Scan, no articles or blog to one without AI
   * Content. Left out on one of the plans sold before them.
   */
  pick?: ModulePick | null
  dashboardUrl: string | null
}

/**
 * The onboarding specialist introduces himself to a new customer of the plan that includes one, and offers help with
 * connecting, with using the dashboard, and with any question. Sent once per account, the moment the plan starts
 * (emailOnboardingIfDue in server/services/billing/fulfil.ts). It comes from the support address, so a reply lands in
 * the support inbox.
 */
export async function sendOnboardingSpecialistEmail(event: H3Event | undefined, m: OnboardingMail, language?: EmailLanguage): Promise<void> {
  const lang = language
  const specialist = ONBOARDING_SPECIALIST
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  // With the separate plans, the specialist comes with every plan held at a size that includes one. (Should none of
  // them be at such a size, every plan held is named: the email is only sent to an account that has the specialist.)
  const parts = m.pick ? pickParts(m.pick) : []
  const withSpecialist = parts.filter(p => ONBOARDING_PLANS.includes(p.size))
  const intro = m.pick
    ? stIn(lang, 'My name is {specialist} and I am your onboarding specialist at PostingExpress.ai. Personal help with getting started comes with {plans}, so I am here to make sure everything works for you.', { specialist, plans: inWords(lang, (withSpecialist.length ? withSpecialist : parts).map(p => modulePartName(p.module, p.size))) })
    : stIn(lang, 'My name is {specialist} and I am your onboarding specialist at PostingExpress.ai. Personal help with getting started is part of your {plan} plan, so I am here to make sure everything works for you.', { specialist, plan: m.planName })
  const listTitle = stIn(lang, 'I can help you with:')
  // Scans and reports belong to SEO & GEO Scan; articles, Autopilot's writing and the blog connection to AI Content.
  const scan = !m.pick || !!m.pick.scan
  const content = !m.pick || !!m.pick.content
  const items = [
    content
      ? stIn(lang, 'Connecting your website, Google Search Console, Google Analytics and your blog')
      : stIn(lang, 'Connecting your website, Google Search Console and Google Analytics'),
    ...(scan ? [stIn(lang, 'Running your first scan and reading your report')] : []),
    ...(content ? [stIn(lang, 'Setting up your articles and Autopilot')] : []),
    stIn(lang, 'Any question about how something in your dashboard works')
  ]
  const ask = stIn(lang, 'Just reply to this email with your question, or tell me what you would like to set up first.')
  const regards = stIn(lang, 'Best regards,')
  const role = stIn(lang, 'Onboarding specialist, PostingExpress.ai')
  await sendEmail(event, {
    from: `${specialist} <${COMPANY.supportEmail}>`,
    replyTo: COMPANY.supportEmail,
    to: m.to,
    subject: stIn(lang, 'I am {specialist}, your onboarding specialist at PostingExpress.ai', { specialist }),
    text: [
      hello,
      '',
      intro,
      '',
      listTitle,
      ...items.map(item => `- ${item}`),
      '',
      ask,
      ...(m.dashboardUrl ? ['', stIn(lang, 'Open your dashboard: {link}', { link: m.dashboardUrl })] : []),
      '',
      regards,
      specialist,
      role
    ].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <p style="font-size:15px;line-height:1.6;margin:0 0 16px">${escapeHtml(hello)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 16px">${escapeHtml(intro)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 6px">${escapeHtml(listTitle)}</p>
  <ul style="font-size:15px;line-height:1.6;margin:0 0 16px;padding-left:20px">${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(ask)}</p>
  ${m.dashboardUrl ? `<p style="margin:0 0 24px"><a href="${escapeHtml(m.dashboardUrl)}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(stIn(lang, 'Open my dashboard'))}</a></p>` : ''}
  <p style="font-size:15px;line-height:1.6;margin:0">${escapeHtml(regards)}<br><b>${escapeHtml(specialist)}</b><br><span style="color:#6b7280;font-size:13px">${escapeHtml(role)}</span></p>
</div>`
  })
}

/** The ticket number shown to customers, for example PX-1001. */
export const formatTicketNo = (n: number) => `PX-${n}`

/** "PostingExpress.ai Support <help@postingexpress.ai>": the sender of every support email. */
function supportFrom(supportEmail: string) {
  return `PostingExpress.ai Support <${supportEmail}>`
}

/** `inbox` is the address that handles this topic (see supportTopics): it receives the question and gets the customer's replies. */
interface SupportMail { ticketNo: number; name: string | null; email: string; message: string; page: string | null; topic: string; inbox: string }

/**
 * Tells the customer we have their question, with the ticket number to quote if they write back. Written in the
 * language the caller hands over; left out, in the language the person who asked is reading the website in.
 * `echo` repeats their name and question back. Only for a logged-in person writing from their own email: anyone else
 * could type a stranger's address and have us deliver their words to it from our support address.
 */
export async function sendTicketReceivedEmail(event: H3Event, t: SupportMail, language?: EmailLanguage, echo = false): Promise<void> {
  const lang = language ?? requestUiLanguage(event)
  const { supportEmail } = useRuntimeConfig(event)
  const ref = formatTicketNo(t.ticketNo)
  const hello = echo && t.name ? stIn(lang, 'Hi {name},', { name: t.name }) : stIn(lang, 'Hi,')
  // What the question is about, as the help bubble showed it (the names are in shared/utils/supportTopics.ts).
  const topic = stIn(lang, t.topic)
  await sendEmail(event, {
    from: supportFrom(supportEmail),
    replyTo: t.inbox,
    to: t.email,
    subject: stIn(lang, 'We got your question (ticket {ticket})', { ticket: ref }),
    text: `${hello}\n\n${stIn(lang, 'Thanks for writing to PostingExpress.ai. We received your question about "{topic}" and the right person on our team will get in touch with you soon.', { topic })}\n\n${stIn(lang, 'Your ticket number: {ticket}', { ticket: ref })}\n\n${stIn(lang, 'You can reply to this email to add more details. Please keep the ticket number in the subject.')}${echo ? `\n\n${stIn(lang, 'Your question:')}\n${t.message}` : ''}\n\n— PostingExpress.ai Support`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(stIn(lang, 'We got your question'))}</h1>
  <p style="font-size:15px;line-height:1.6;margin:0 0 16px">${escapeHtml(hello)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${fillPhrase(escapeHtml(stIn(lang, 'Thanks for writing to PostingExpress.ai. We received your question about {topic} and the right person on our team will get in touch with you soon.')), { topic: `<b>${escapeHtml(topic)}</b>` })}</p>
  <p style="margin:0 0 20px;padding:14px 18px;background:#f3efff;border-radius:14px;font-size:14px;color:#4b3aa8">${escapeHtml(stIn(lang, 'Your ticket number'))}<br><b style="font-size:20px;letter-spacing:.5px">${escapeHtml(ref)}</b></p>
  ${echo ? `<p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 6px">${escapeHtml(stIn(lang, 'Your question:'))}</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px;padding:12px 16px;border-left:3px solid #6c47ff;background:#fafafa;white-space:pre-wrap">${escapeHtml(t.message)}</p>` : ''}
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(stIn(lang, 'You can reply to this email to add more details. Please keep the ticket number in the subject.'))}</p>
</div>`
  })
}

/** Sends the question to the inbox that handles its topic. Replying to it goes straight to the customer. */
export async function sendTicketToSupportEmail(event: H3Event, t: SupportMail): Promise<void> {
  const { supportEmail } = useRuntimeConfig(event)
  const ref = formatTicketNo(t.ticketNo)
  const who = t.name ? `${t.name} <${t.email}>` : t.email
  await sendEmail(event, {
    from: supportFrom(supportEmail),
    replyTo: t.email,
    to: t.inbox,
    subject: `[${ref}] ${t.topic}: new question from ${t.name || t.email}`,
    text: `Ticket ${ref}\nTopic: ${t.topic}\nFrom: ${who}\nPage: ${t.page || 'unknown'}\n\n${t.message}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:20px;margin:0 0 12px">New question · ${escapeHtml(ref)}</h1>
  <p style="font-size:14px;line-height:1.6;margin:0 0 4px"><b>Topic:</b> ${escapeHtml(t.topic)}</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 4px"><b>From:</b> ${escapeHtml(who)}</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 16px"><b>Page:</b> ${escapeHtml(t.page || 'unknown')}</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 16px;padding:12px 16px;border-left:3px solid #6c47ff;background:#fafafa;white-space:pre-wrap">${escapeHtml(t.message)}</p>
  <p style="font-size:12px;color:#6b7280;margin:0">Reply to this email to answer the customer directly. Keep ${escapeHtml(ref)} in the subject.</p>
</div>`
  })
}

interface TicketReplyMail {
  ticketNo: number; name: string | null; email: string
  /** What the customer asked, quoted under the answer, and when they asked it. */
  question: string; askedAt: string
  reply: string
  /** The mailbox the question was sent to: the reply comes from it, and the customer's answer goes back to it. */
  inbox: string
  /** The sender name the customer sees, for example "PostingExpress.ai Billing". The staff member's own email is never shown. */
  team: string
  /** The subject of the customer's own email, when the question came by email. */
  subject?: string | null
  /** The Message-ID of the customer's last email, so our answer shows under it in their mail app. */
  inReplyTo?: string | null
  /** Files the staff member attached to the answer, already checked (see `filesToSend` in services/admin/inbox.ts). */
  files?: { filename: string; content: Buffer }[]
}

/**
 * A staff member's answer to a customer's question, written in the admin Inbox. The subject always carries the ticket
 * number: when the customer answers, that number is how their email finds its conversation again.
 *
 * The answer itself is sent as the staff member wrote it. The words around it (the greeting, "Your question from…")
 * are in the language saved on the login that uses the customer's email address; English when there is none. The
 * staff member's own language never counts: the admin area is English.
 */
export async function sendTicketReplyEmail(event: H3Event, t: TicketReplyMail, language?: EmailLanguage): Promise<void> {
  const lang = language ?? await savedLanguageOfEmail(event, t.email)
  const ref = formatTicketNo(t.ticketNo)
  const hello = t.name ? stIn(lang, 'Hi {name},', { name: t.name }) : stIn(lang, 'Hi,')
  const asked = new Date(t.askedAt).toLocaleDateString(dateTag(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  await sendEmail(event, {
    from: `${t.team} <${t.inbox}>`,
    replyTo: t.inbox,
    to: t.email,
    subject: replySubject(t.subject, ref, sayIn(lang)),
    ...(t.inReplyTo ? { headers: { 'In-Reply-To': t.inReplyTo, 'References': t.inReplyTo } } : {}),
    text: `${hello}\n\n${t.reply}\n\n— ${t.team}\n\n${stIn(lang, 'Ticket number: {ticket}. You can reply to this email. Please keep the ticket number in the subject.', { ticket: ref })}\n\n${stIn(lang, 'Your question from {date}:', { date: asked })}\n${t.question.split('\n').map(l => `> ${l}`).join('\n')}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  <p style="font-size:15px;line-height:1.6;margin:0 0 16px">${escapeHtml(hello)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px;white-space:pre-wrap">${escapeHtml(t.reply)}</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 24px">— ${escapeHtml(t.team)}</p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 6px">${escapeHtml(stIn(lang, 'Your question from {date} (ticket {ticket}):', { date: asked, ticket: ref }))}</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px;padding:12px 16px;border-left:3px solid #6c47ff;background:#fafafa;white-space:pre-wrap">${escapeHtml(t.question)}</p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(stIn(lang, 'You can reply to this email. Please keep the ticket number in the subject.'))}</p>
</div>`,
    ...(t.files?.length ? { attachments: t.files.map(f => ({ filename: f.filename, content: f.content.toString('base64') })) } : {})
  })
}

interface TicketForwardMail {
  ticketNo: number
  /** Who it is forwarded to: a teammate or someone outside. */
  to: string
  /** What the staff member wrote above the conversation. May be empty. */
  note: string
  /** The mailbox the question was sent to: the forward comes from it, and an answer to it goes back to it. */
  inbox: string
  /** The sender name the reader sees, for example "PostingExpress.ai Billing". The staff member's own email is never shown. */
  team: string
  /** The subject of the customer's own email, when the question came by email. */
  subject: string | null
  customerName: string | null; customerEmail: string
  question: string; askedAt: string
  /** What followed the question, oldest first: our replies and the customer's answers. */
  messages: { fromCustomer: boolean; body: string; at: string }[]
}

/** A conversation from the admin Inbox, sent on to a teammate or to someone outside: the note, then every message. */
export async function sendTicketForwardEmail(event: H3Event, t: TicketForwardMail): Promise<void> {
  const ref = formatTicketNo(t.ticketNo)
  const when = (at: string) => `${new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })} UTC`
  const customer = t.customerName ? `${t.customerName} <${t.customerEmail}>` : t.customerEmail
  const intro = `${t.team} forwarded this conversation to you.`
  const closing = `You can reply to this email: your answer goes to ${t.inbox}.`
  // The question first, then what followed, each with who wrote it and when.
  const parts = [
    { who: `${customer} wrote to ${t.inbox}`, at: t.askedAt, body: t.question, ours: false },
    ...t.messages.map(m => ({ who: m.fromCustomer ? `${t.customerName || t.customerEmail} answered` : `${t.team} replied`, at: m.at, body: m.body, ours: !m.fromCustomer }))
  ]
  await sendEmail(event, {
    from: `${t.team} <${t.inbox}>`,
    replyTo: t.inbox,
    to: t.to,
    subject: forwardSubject(t.subject, ref),
    text: [
      intro,
      ...(t.note ? ['', t.note] : []),
      '',
      `— ${t.team}`,
      '',
      `---------- Forwarded conversation: ticket ${ref}${t.subject ? `, "${t.subject}"` : ''} ----------`,
      ...parts.flatMap(p => ['', `${p.who} (${when(p.at)}):`, p.body]),
      '',
      '----------',
      closing
    ].join('\n'),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1f2430">
  <p style="font-size:15px;line-height:1.6;margin:0 0 16px">${escapeHtml(intro)}</p>
  ${t.note ? `<p style="font-size:15px;line-height:1.6;margin:0 0 20px;white-space:pre-wrap">${escapeHtml(t.note)}</p>` : ''}
  <p style="font-size:15px;line-height:1.6;margin:0 0 24px">— ${escapeHtml(t.team)}</p>
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 12px;padding-top:16px;border-top:1px solid #e5e7eb">Forwarded conversation: ticket <b>${escapeHtml(ref)}</b>${t.subject ? `, “${escapeHtml(t.subject)}”` : ''}</p>
  ${parts.map(p => `<p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0 0 6px"><b style="color:#1f2430">${escapeHtml(p.who)}</b> · ${escapeHtml(when(p.at))}</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 18px;padding:12px 16px;border-left:3px solid ${p.ours ? '#6c47ff' : '#d1d5db'};background:#fafafa;white-space:pre-wrap">${escapeHtml(p.body)}</p>`).join('\n  ')}
  <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0">${escapeHtml(closing)}</p>
</div>`
  })
}
