import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReportKind, ReportReader, ReportSeat } from '../../shared/utils/progressReport'
import { escapeHtml, jobSiteUrl, sendEmail } from './email.service'

/**
 * What the three report emails share (see shared/utils/progressReport.ts): who an account's reports go to, the line
 * at the bottom of each email, how an email looks, and sending it. The daily and weekly report are written in
 * reports.service.ts, the monthly check-up in autopilot.service.ts.
 */

/** One email as a trial run shows it: who would get it and what it would say. */
export interface ReportPreview {
  kind: ReportKind
  accountId: string
  to: string
  /** The language it is written in. `en` when the reader has none saved. */
  language: string
  subject: string
  text: string
}

/**
 * One run of the `reports:send` task. In a trial run (`dryRun`) nothing is sent, nothing is saved and no scan is
 * started: the emails that would have gone out are kept in `emails` instead.
 */
export interface ReportRun {
  dryRun: boolean
  /** The moment the run looks at, in milliseconds. */
  now: number
  sent: number
  /** Emails Resend would not take. They are not sent again. */
  failed: number
  emails: ReportPreview[]
  /** The websites whose monthly check-up was started (in a trial run: would have been). */
  checkups: string[]
}

export const newReportRun = (dryRun: boolean, now: number): ReportRun => ({ dryRun, now, sent: 0, failed: 0, emails: [], checkups: [] })

interface ReportMail extends Omit<ReportPreview, 'language'> { language: string | null; html: string }

/** Sends one report, or only notes it in a trial run. A report that cannot be sent never stops the others. */
export async function deliverReport(run: ReportRun, mail: ReportMail): Promise<void> {
  if (run.dryRun) {
    run.emails.push({ kind: mail.kind, accountId: mail.accountId, to: mail.to, language: mail.language || UI_LANGUAGE_DEFAULT, subject: mail.subject, text: mail.text })
    return
  }
  try {
    await sendEmail(undefined, { to: mail.to, subject: mail.subject, html: mail.html, text: mail.text })
    run.sent++
  } catch (err) {
    run.failed++
    console.warn(`[reports] the ${mail.kind} report of account ${mail.accountId} could not be sent:`, (err as Error).message)
  }
}

/**
 * Everyone an account's reports go to, each with their own switches and language: the people with a login on the
 * account, then the addresses under "Send reports to" in Settings (see reportReaders).
 */
export async function loadReportReaders(db: SupabaseClient, accountId: string): Promise<ReportReader[]> {
  const [seats, settings, owner] = await Promise.all([
    db.from('account_members').select('user_id, email, role, reports').eq('account_id', accountId).eq('status', 'active'),
    db.from('account_settings').select('report_recipients').eq('account_id', accountId).maybeSingle(),
    // The owner's address as it is on their login today: the one on their seat is from the day they signed up.
    db.auth.admin.getUserById(accountId).then(r => r.data?.user?.email ?? null, () => null)
  ])
  if (seats.error) throw new Error(`readers of ${accountId}: ${seats.error.message}`)
  const rows = (seats.data ?? []).filter(s => !!s.user_id) as { user_id: string; email: string; role: string; reports: unknown }[]
  const languages = new Map<string, string | null>()
  if (rows.length) {
    const { data: profiles } = await db.from('profiles').select('id, ui_language').in('id', rows.map(r => r.user_id))
    for (const p of profiles ?? []) languages.set(p.id as string, normalizeUiLanguage(p.ui_language))
  }
  const people: ReportSeat[] = rows.map(r => ({
    email: (r.role === 'owner' && owner) || r.email || '',
    owner: r.role === 'owner',
    language: languages.get(r.user_id) ?? null,
    switches: cleanReportSwitches(r.reports)
  }))
  const base = jobSiteUrl()
  return reportReaders(people, (settings.data?.report_recipients as string[] | null) ?? [])
    .map(r => (r.addedBy && base ? { ...r, stopUrl: reportStopUrl(base, accountId, r.email) } : r))
}

/**
 * The link under a report sent to an address under "Send reports to": it takes that address off the list without a
 * login (see server/api/reports/stop.ts). Signed, so it only works for that address on that account.
 */
export const reportStopUrl = (base: string, accountId: string, email: string) =>
  `${base}/api/reports/stop?a=${encodeURIComponent(accountId)}&e=${encodeURIComponent(email.toLowerCase())}&t=${signValue(`report-stop:${accountId}:${email.toLowerCase()}`)}`

/** Where a person changes which reports they get: their own switches on the Settings page. */
const settingsLink = () => {
  const base = jobSiteUrl()
  return base ? `${base}/app/settings#reports` : null
}

/**
 * The line at the bottom of every report: how to get fewer of them. A person with a login is sent to their own
 * switches. An address under "Send reports to" has none, so it is told who added it.
 */
export function reportFooter(reader: ReportReader): { text: string; html: string } {
  const lang = reader.language
  if (reader.addedBy && reader.stopUrl) {
    const line = stIn(lang, 'You get these emails because {email} added your address to the reports of their PostingExpress.ai account.', { email: reader.addedBy })
    const stop = stIn(lang, 'Stop these emails')
    return { text: `${line} ${stop}: ${reader.stopUrl}`, html: `${escapeHtml(line)} <a href="${escapeHtml(reader.stopUrl)}" style="color:#6c47ff">${escapeHtml(stop)}</a>` }
  }
  if (reader.addedBy) {
    const line = stIn(lang, 'You get these emails because {email} added your address to the reports of their PostingExpress.ai account. To stop them, ask {email} to remove it.', { email: reader.addedBy })
    return { text: line, html: escapeHtml(line) }
  }
  const link = settingsLink()
  const page = stIn(lang, 'Settings page')
  // The sentence is escaped before the link goes in, so the link itself stays a link.
  const sentence = stIn(lang, 'Seeing too many of these emails? Choose which reports you get on the {link}.')
  return {
    text: fillPhrase(sentence, { link: link ? `${page} (${link})` : page }),
    html: fillPhrase(escapeHtml(sentence), { link: link ? `<a href="${escapeHtml(link)}" style="color:#6c47ff">${escapeHtml(page)}</a>` : escapeHtml(page) })
  }
}

/** A date as a report writes it ("3 January"), in the reader's language and the account's time zone. */
export function reportDate(at: string, language: string | null | undefined, timeZone: string): string {
  const code = normalizeUiLanguage(language)
  const tag = code && code !== UI_LANGUAGE_DEFAULT ? uiLanguageTag(code) : 'en-GB'
  return new Date(at).toLocaleDateString(tag, { day: 'numeric', month: 'long', timeZone: cleanTimeZone(timeZone) })
}

export const reportButton = (label: string, href: string) =>
  `<p style="margin:0 0 22px"><a href="${escapeHtml(href)}" style="display:inline-block;background:#6c47ff;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:999px">${escapeHtml(label)}</a></p>`

/** How every report looks: a title, one line under it, the report itself, and the line about getting fewer emails. */
export function reportHtml(p: { title: string; intro: string; body: string; footer: string }): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2430">
  <h1 style="font-size:20px;margin:0 0 6px">${escapeHtml(p.title)}</h1>
  <p style="font-size:14px;color:#6b7280;margin:0 0 18px">${escapeHtml(p.intro)}</p>
  ${p.body}
  <p style="font-size:12px;line-height:1.6;color:#6b7280;margin:0;padding-top:14px;border-top:1px solid #e5e7eb">${p.footer}</p>
</div>`
}
