import type { EmailLanguage } from '../email.service'
import { escapeHtml, jobSiteUrl, sendEmail } from '../email.service'
import { reportButton, reportHtml } from '../reportMail'
import { STANDING_COLUMNS, standingOf } from '../../utils/standing'
import { scanUsage } from './quota'

/**
 * The email that tells a customer we gave their full scan back (scans.given_back_at, see scan/quota.ts): the same
 * words as the notice on their dashboard, for the customer who does not open the dashboard in time. It looks like
 * the daily and weekly report, goes to the account owner in their own language, and an answer to it lands in the
 * support inbox.
 */

interface GivenBackMail {
  name: string | null
  domain: string
  /** The account is in its free trial: the scan can be run again "during your free trial". */
  trial: boolean
  dashboardUrl: string
}

/** The email itself: its subject, and the same words as plain text and as a page. */
export function givenBackEmail(m: GivenBackMail, language?: EmailLanguage): { subject: string; text: string; html: string } {
  const lang = language
  const subject = stIn(lang, 'We have given back your full scan of {site}', { site: m.domain })
  const intro = stIn(lang, 'A message from the PostingExpress.ai team about your last report.')
  const hello = m.name ? stIn(lang, 'Hi {name},', { name: m.name }) : stIn(lang, 'Hi,')
  // The sentence of the dashboard notice (app/pages/app/index.vue).
  const sorry = m.trial
    ? stIn(lang, 'A problem on our side left part of your last report for {site} missing, and we are sorry. You can run the full scan again during your free trial.', { site: m.domain })
    : stIn(lang, 'A problem on our side left part of your last report for {site} missing, and we are sorry. You can run the full scan again at no extra cost.', { site: m.domain })
  const fixed = stIn(lang, 'We have fixed the problem. Open your dashboard and run the full scan again whenever you are ready.')
  const button = stIn(lang, 'Open my dashboard')
  const questions = stIn(lang, 'Questions? Reply to this email and we will help you.')
  const paragraph = (text: string) => `<p style="font-size:15px;line-height:1.6;margin:0 0 14px">${escapeHtml(text)}</p>`
  return {
    subject,
    text: [hello, '', sorry, '', fixed, '', `${button}: ${m.dashboardUrl}`, '', questions, '', '— PostingExpress.ai'].join('\n'),
    html: reportHtml({
      title: subject,
      intro,
      body: `${paragraph(hello)}
  ${paragraph(sorry)}
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(fixed)}</p>
  ${reportButton(button, m.dashboardUrl)}`,
      footer: escapeHtml(questions)
    })
  }
}

/** What one try said: the email (sent, or only shown in a trial run, then with its page too), or why there was none. */
export type GivenBackMailResult =
  | { sent: false; skipped: string }
  | { sent: boolean; dryRun: boolean; to: string; language: string; subject: string; text: string; html?: string }

/**
 * Emails the owner of a scan that was given back, once. Nothing is sent when the scan was not given back, when the
 * email already went out, when the account has no plan to run the scan with, or when the customer has run the scan
 * again already (the dashboard notice is gone then too). A trial run (`dryRun`) sends nothing and marks nothing.
 */
export async function sendGivenBackEmail(scanId: string, opts: { dryRun?: boolean } = {}): Promise<GivenBackMailResult> {
  const db = useAdminSupabase()
  const skipped = (why: string): GivenBackMailResult => ({ sent: false, skipped: why })
  const { data: scan, error } = await db.from('scans').select('id, user_id, domain, given_back_at, given_back_emailed_at').eq('id', scanId).maybeSingle()
  if (error) throw new Error(`read scan ${scanId}: ${error.message}`)
  if (!scan) return skipped('There is no such scan.')
  if (!scan.given_back_at) return skipped('This scan was not given back. Give it back first: scripts/give-scan-back.mjs.')
  if (scan.given_back_emailed_at) return skipped(`The customer was already emailed about this scan, on ${scan.given_back_emailed_at}.`)

  const [{ data: sub }, { data: profile }, owner] = await Promise.all([
    db.from('subscriptions').select(STANDING_COLUMNS).eq('user_id', scan.user_id).maybeSingle(),
    db.from('profiles').select('full_name, ui_language').eq('id', scan.user_id).maybeSingle(),
    db.auth.admin.getUserById(scan.user_id).then(r => r.data?.user?.email ?? null, () => null)
  ])
  if (!owner) return skipped('The account has no email address.')
  const standing = standingOf(sub)
  const usage = await scanUsage(db, scan.user_id, { access: standing.access, status: standing.status, modules: standing, billingModel: standing.billingModel })
  if (!usage.allowed) return skipped('The account has no running plan, so it could not run the scan again.')
  if (usage.givenBack !== scan.domain) return skipped('The customer has already run a newer full scan, so there is nothing left to tell.')
  const base = jobSiteUrl()
  if (!base) return skipped('NUXT_SITE_URL is missing, so the email would have no link.')

  const language = normalizeUiLanguage(profile?.ui_language)
  const mail = givenBackEmail({ name: (profile?.full_name as string | null)?.trim() || null, domain: scan.domain, trial: usage.prescan, dashboardUrl: `${base}/app` }, language)
  const told = { to: owner, language: language ?? UI_LANGUAGE_DEFAULT, subject: mail.subject, text: mail.text }
  if (opts.dryRun) return { sent: false, dryRun: true, ...told, html: mail.html }

  // Marked first, and only by the one run that finds it unmarked, so two runs at once cannot both send.
  const { data: mine, error: markError } = await db.from('scans').update({ given_back_emailed_at: new Date().toISOString() })
    .eq('id', scan.id).is('given_back_emailed_at', null).select('id')
  if (markError) throw new Error(`mark scan ${scanId}: ${markError.message}`)
  if (!mine?.length) return skipped('The customer was already emailed about this scan.')
  try {
    await sendEmail(undefined, { to: owner, replyTo: useRuntimeConfig().supportEmail, ...mail })
  } catch (err) {
    // Not sent after all: unmarked, so it can be tried again.
    await db.from('scans').update({ given_back_emailed_at: null }).eq('id', scan.id)
    throw err
  }
  return { sent: true, dryRun: false, ...told }
}
