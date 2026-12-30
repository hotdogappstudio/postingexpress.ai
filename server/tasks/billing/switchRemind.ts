import { runSwitchReminders, type SwitchRemindersResult } from '../../services/planNotice.service'

/**
 * The follow-up emails of the switch offer (see server/services/planNotice.service.ts): a customer on an old plan who
 * has had the notice about the new plans and has not switched is written to again every 7 days, and one very last
 * time on the last day of the offer. It runs a few times each morning (Asia), so a run that could not send is made
 * up for the same day; an account is never sent the same follow-up twice.
 *
 * The notice itself is never sent by a timer: staff send it from the admin area (Subscriptions → Switch offer).
 *
 * A trial run sends nothing and marks nothing. It answers with the emails that would have gone out:
 *   runTask('billing:switchRemind', { payload: { dryRun: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/billing:switchRemind?dryRun=true
 *
 * On a developer's computer the timer does nothing: the local website and the live one share one database, and the
 * live one already sends the follow-ups. There, only a run that is asked for by hand does something.
 */
export default defineTask<SwitchRemindersResult | { skipped: string }>({
  meta: { name: 'billing:switchRemind', description: 'Follow-up emails of the switch offer: every 7 days, and on the last day' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/billing:switchRemind?dryRun=true) the answer arrives as text.
    const asked = payload?.dryRun === true || payload?.dryRun === 'true' ? true : payload?.dryRun === false || payload?.dryRun === 'false' ? false : undefined
    if (import.meta.dev && asked === undefined) return { result: { skipped: 'On a developer\'s computer the follow-ups only run when asked for: hand over dryRun true (or false to really send).' } }
    const result = await runSwitchReminders({ dryRun: asked === true })
    if (!result.dryRun && (result.sent || result.failed)) console.info('[billing] switch reminders', JSON.stringify({ due: result.due, sent: result.sent, failed: result.failed }))
    return { result }
  }
})
