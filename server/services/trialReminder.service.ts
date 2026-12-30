import { entitlementsOf, isModuleAccount, type EntitlementRow } from '../../shared/utils/entitlements'
import { pickOf } from '../../shared/utils/modules'
import { switchDeadline, switchOfferState } from '../../shared/utils/planSwitch'
import { MODULE_COLUMNS, SWITCH_NOTICE_COLUMN } from '../utils/standing'
import { stripeEmailOf, trialMailFor } from './billing/fulfil'
import { modulesBuyable } from './billing/picks'
import { accountDiscount } from './discounts.service'
import { jobSiteUrl, sendTrialEndingEmail } from './email.service'

/**
 * The reminder 2 days before a free trial ends, which the Cancellation policy promises. Who is due is decided by
 * trialReminderDue (shared/utils/trialReminder.ts); this finds those accounts, marks each one and sends the email.
 */

const HOUR = 3600_000
/** Far more than the trials that end within two days. An account that did not fit is picked up an hour later. */
const PER_RUN = 300
const COLUMNS = `user_id, plan, status, billing_cycle, cancel_at_period_end, trial_end, trial_reminded_for, card_brand, card_last4, discount_code_id, discount_ends_at, provider, provider_customer_id${MODULE_COLUMNS}${SWITCH_NOTICE_COLUMN}` as const

interface Row extends TrialReminderRow, EntitlementRow {
  user_id: string; plan: string; billing_cycle: string | null; trial_end: string
  card_brand: string | null; card_last4: string | null; discount_code_id: string | null; discount_ends_at: string | null
  provider: string | null; provider_customer_id: string | null
  /** When the notice about the new plans went out to this account (see shared/utils/planSwitch.ts). */
  switch_notice_at?: string | null
}

/**
 * The switch offer, for a trial on one of the plans sold before the modules that was told about the new plans and
 * can still switch: the reminder then says so too, with the last day (as the notice email promised). Null otherwise.
 */
function switchOfferOf(row: Row, language: UiLanguageCode | null): { deadline: string; url: string } | null {
  const deadline = switchDeadline(row.switch_notice_at)
  const base = jobSiteUrl()
  if (!deadline || !base || switchOfferState(row, modulesBuyable()) !== 'open') return null
  return { deadline: new Date(deadline).toLocaleDateString(uiLanguageTag(language), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), url: `${base}/app/switch` }
}

export interface TrialRemindersResult {
  dryRun: boolean
  /** Accounts that were due. On a trial run nothing is sent and nothing is marked. */
  due: number
  sent: number
  failed: number
  /** Who it went to (or would go to), for the person who asked for the run. */
  emails: { to: string; plan: string; trialEnds: string; amount: string; language: string }[]
}

/**
 * Sends the reminder to every account that is due it. An account is marked with the trial end it is reminded for in
 * the same step that takes it, and only while nobody else has marked it, so two runs that overlap cannot both send.
 * If the email then cannot be sent the mark is put back as it was, and the next run, an hour later, tries again.
 */
export async function runTrialReminders(opts: { dryRun?: boolean } = {}): Promise<TrialRemindersResult> {
  const dryRun = opts.dryRun === true
  const result: TrialRemindersResult = { dryRun, due: 0, sent: 0, failed: 0, emails: [] }
  if (!jobSiteUrl()) {
    console.warn('[billing] trial reminders skipped: NUXT_SITE_URL is missing, so the email would have no link to cancel.')
    return result
  }
  const db = useAdminSupabase()
  const now = Date.now()
  let query = db.from('subscriptions').select(COLUMNS).eq('status', 'trialing').eq('cancel_at_period_end', false)
    .gt('trial_end', new Date(now + TRIAL_REMINDER_LATEST_HOURS * HOUR).toISOString())
    .lte('trial_end', new Date(now + TRIAL_REMINDER_HOURS * HOUR).toISOString())
  // With real payments on, only trials that Stripe will charge: the test accounts of the simulated provider that
  // share the database have nothing to be reminded of.
  if (stripeEnabled()) query = query.eq('provider', 'stripe')
  const { data, error } = await query.order('trial_end').limit(PER_RUN)
  if (error) throw new Error(`trial reminders: ${error.message}`)
  const due = ((data ?? []) as Row[]).filter(row => isPlanId(row.plan) && trialReminderDue(row, now))
  result.due = due.length

  for (const row of due) {
    const plan = row.plan as PlanId
    try {
      if (!dryRun && !await claim(row)) continue
      try {
        const discount = await accountDiscount(row.discount_code_id, row.discount_ends_at, row.trial_end)
        const { mail, language } = await trialMailFor(row.user_id, {
          plan, cycle: row.billing_cycle === 'yearly' ? 'yearly' : 'monthly', trialEnd: row.trial_end,
          cardBrand: row.card_brand, cardLast4: row.card_last4, discount,
          // An account that is sold in modules is reminded of its modules and their price, not of a plan.
          pick: isModuleAccount(row) ? pickOf(entitlementsOf(row)) : null
        }, await stripeEmailOf(row))
        mail.switchOffer = switchOfferOf(row, language)
        result.emails.push({ to: mail.to, plan: mail.planName, trialEnds: mail.trialEnds, amount: mail.amount, language: language ?? 'en' })
        if (dryRun) continue
        await sendTrialEndingEmail(undefined, mail, language)
        result.sent++
      } catch (err) {
        if (!dryRun) await unclaim(row)
        throw err
      }
    } catch (err) {
      result.failed++
      console.error('[billing] trial reminder', row.user_id, (err as Error).message)
    }
  }
  return result
}

/** Marks the account as reminded for this trial end. False when another run got there first, or the trial changed meanwhile. */
async function claim(row: Row): Promise<boolean> {
  const update = useAdminSupabase().from('subscriptions').update({ trial_reminded_for: row.trial_end })
    .eq('user_id', row.user_id).eq('status', 'trialing').eq('cancel_at_period_end', false).eq('trial_end', row.trial_end)
  const { data, error } = await (row.trial_reminded_for ? update.eq('trial_reminded_for', row.trial_reminded_for) : update.is('trial_reminded_for', null)).select('user_id')
  if (error) throw new Error(`claim trial reminder: ${error.message}`)
  return data.length > 0
}

/** Puts the mark back as it was, after an email that could not be sent. */
async function unclaim(row: Row): Promise<void> {
  const { error } = await useAdminSupabase().from('subscriptions').update({ trial_reminded_for: row.trial_reminded_for })
    .eq('user_id', row.user_id).eq('trial_reminded_for', row.trial_end)
  if (error) console.error('[billing] trial reminder mark', row.user_id, error.message)
}
