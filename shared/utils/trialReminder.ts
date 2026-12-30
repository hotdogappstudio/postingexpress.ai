/**
 * The reminder before a free trial ends. The Cancellation policy promises it: "We will email you 2 days before your
 * trial ends as a reminder". The job that sends it (server/services/trialReminder.service.ts) runs every hour, so an
 * account is reminded within the hour after its trial has 48 hours left.
 *
 * Plain rules with nothing else in them, so they can be tested on their own (scripts/test-plan-emails.mjs).
 */

/** A reminder goes out once the trial has this many hours left. */
export const TRIAL_REMINDER_HOURS = 48
/**
 * And not when it has fewer than this many left: an email that arrives as the card is charged helps nobody. The gap
 * between the two is for a trial that started shorter than 2 days, and for hours in which the job could not run.
 */
export const TRIAL_REMINDER_LATEST_HOURS = 3

/** What the rule reads of an account's `subscriptions` row. */
export interface TrialReminderRow {
  status: string | null
  cancel_at_period_end: boolean | null
  trial_end: string | null
  /** The end of the trial the last reminder was sent for. Empty when none was sent. */
  trial_reminded_for: string | null
}

const moment = (v: string | null | undefined) => (v ? new Date(v).getTime() : Number.NaN)

/**
 * Whether this account gets the reminder now:
 * - it is on a free trial, and has not set it to end (someone who cancelled is not charged, so has nothing to be
 *   reminded of);
 * - the trial ends in 48 hours or less, and not in the next 3;
 * - it was not reminded for this trial end yet. A trial that staff made longer has a new end, so it is reminded once
 *   more before that one.
 */
export function trialReminderDue(row: TrialReminderRow, now: number = Date.now()): boolean {
  if (row.status !== 'trialing' || row.cancel_at_period_end) return false
  const end = moment(row.trial_end)
  if (!Number.isFinite(end)) return false
  const hoursLeft = (end - now) / 3600_000
  if (hoursLeft > TRIAL_REMINDER_HOURS || hoursLeft <= TRIAL_REMINDER_LATEST_HOURS) return false
  return moment(row.trial_reminded_for) !== end
}
