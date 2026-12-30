import type { H3Event } from 'h3'
import { getUiLanguage } from './account.service'
import { jobSiteUrl, sendTrialReminderEmail } from './email.service'

/**
 * The free check (/scan) and its sign-up box, seen from the server:
 *  - counting each step a visitor reaches, so the admin's Marketing page can show where people stop;
 *  - remembering which website a new account checked, and sending that account one reminder when it stopped before
 *    starting its free trial.
 * The tables and their rules are in the `signup_funnel` migration.
 */

/**
 * One more visitor reached this step. Only a count per hour, country and kind of device goes into the database,
 * never anything about the visitor. Steps on a developer's local copy are marked as tests and stay out of the live
 * numbers. It never fails or slows down the request.
 */
export function countSignupStep(event: H3Event, step: SignupStep) {
  try {
    const userAgent = getRequestHeader(event, 'user-agent')
    if (isRobotAgent(userAgent)) return
    const job = Promise.resolve(useAdminSupabase(event).rpc('count_signup_step', {
      p_step: step, p_country: cleanCountry(getRequestHeader(event, 'x-vercel-ip-country')) || '',
      p_test: import.meta.dev, p_device: deviceOf(userAgent)
    })).then(({ error }) => { if (error) console.warn('[signup] step', error.message) })
      .catch(err => console.warn('[signup] step', (err as Error).message))
    event.waitUntil?.(job)
  } catch (err) {
    console.warn('[signup] step', (err as Error).message)
  }
}

/**
 * Remembers the website a logged-in person was checking when they reached the plan step, so the reminder can lead
 * back to it. A reminder that already went out stays as it is. Never fails the request.
 */
export async function rememberSignupSite(event: H3Event, userId: string, domain: string): Promise<void> {
  try {
    const { error } = await useAdminSupabase(event).from('signup_reminders')
      .upsert({ account_id: userId, domain: domain.slice(0, 255) }, { onConflict: 'account_id' })
    if (error) console.warn('[signup] site', error.message)
  } catch (err) {
    console.warn('[signup] site', (err as Error).message)
  }
}

// ---------- The reminder ----------

/**
 * A reminder goes out when the account is 48 hours old: the job runs every hour, so within the hour after that mark.
 * The upper limit is only for an hour in which the job could not run. An account older than it is never reminded.
 */
const MIN_HOURS = 48
const MAX_HOURS = 60
const PER_RUN = 50

export interface SignupRemindersResult {
  dryRun: boolean
  /** Accounts that were due. On a trial run nothing is sent and nothing is marked. */
  due: number
  sent: number
  failed: number
  /** Who it went to (or would go to), for the person who asked for the run. */
  emails: { to: string; domain: string; language: string }[]
}

/**
 * Sends the one reminder to every account that is due it: signed up, confirmed its email, and stopped before
 * starting the free trial (see claim_signup_reminders in the migration for the exact rule). The database marks an
 * account as reminded in the same step that hands it out, so no account ever gets two, also when two runs overlap
 * or the mail service fails halfway (that account is then skipped, not asked again).
 */
export async function runSignupReminders(opts: { dryRun?: boolean } = {}): Promise<SignupRemindersResult> {
  const dryRun = opts.dryRun === true
  const result: SignupRemindersResult = { dryRun, due: 0, sent: 0, failed: 0, emails: [] }
  const base = jobSiteUrl()
  if (!base) {
    console.warn('[signup] reminders skipped: NUXT_SITE_URL is missing, so the email would have no link.')
    return result
  }
  const { data, error } = await useAdminSupabase().rpc('claim_signup_reminders', {
    p_min_hours: MIN_HOURS, p_max_hours: MAX_HOURS, p_limit: PER_RUN, p_dry: dryRun
  })
  if (error) throw new Error(`claim_signup_reminders: ${error.message}`)
  const due = (data ?? []) as { account_id: string; email: string; domain: string }[]
  result.due = due.length

  for (const account of due) {
    const domain = cleanDomain(account.domain)
    const language = await getUiLanguage(undefined, account.account_id).catch(() => null)
    // Back to the check of their website, at the plan step. `member` tells that page the reader already has an
    // account: someone who is not logged in is asked to log in, not to sign up again. Without a website on file,
    // logging in leads a free account to the free check by itself.
    const link = domain ? `${base}/scan?site=${encodeURIComponent(domain)}&member=1` : `${base}/login`
    result.emails.push({ to: account.email, domain, language: language ?? 'en' })
    if (dryRun) continue
    try {
      await sendTrialReminderEmail({ to: account.email, domain, link }, language)
      result.sent++
    } catch (err) {
      result.failed++
      console.error('[signup] reminder', account.account_id, (err as Error).message)
    }
  }
  return result
}
