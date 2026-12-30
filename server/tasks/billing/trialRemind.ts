import { runTrialReminders, type TrialRemindersResult } from '../../services/trialReminder.service'

/**
 * The reminder email 2 days before a free trial ends, which the Cancellation policy promises (see
 * server/services/trialReminder.service.ts). It runs every hour; an account is due once its trial has 48 hours left.
 *
 * A trial run sends nothing and marks nothing. It answers with the emails that would have gone out:
 *   runTask('billing:trialRemind', { payload: { dryRun: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/billing:trialRemind?dryRun=true
 *
 * On a developer's computer the timer does nothing: the local website and the live one share one database, and the
 * live one already sends the reminders. There, only a run that is asked for by hand does something.
 */
export default defineTask<TrialRemindersResult | { skipped: string }>({
  meta: { name: 'billing:trialRemind', description: 'Reminder email 2 days before a free trial ends' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/billing:trialRemind?dryRun=true) the answer arrives as text.
    const asked = payload?.dryRun === true || payload?.dryRun === 'true' ? true : payload?.dryRun === false || payload?.dryRun === 'false' ? false : undefined
    if (import.meta.dev && asked === undefined) return { result: { skipped: 'On a developer\'s computer the reminders only run when asked for: hand over dryRun true (or false to really send).' } }
    const result = await runTrialReminders({ dryRun: asked === true })
    if (!result.dryRun && (result.sent || result.failed)) console.info('[billing] trial reminders', JSON.stringify({ due: result.due, sent: result.sent, failed: result.failed }))
    return { result }
  }
})
