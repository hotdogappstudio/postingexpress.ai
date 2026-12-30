import { runSignupReminders, type SignupRemindersResult } from '../../services/signup.service'

/**
 * The one reminder email for an account that was created but stopped before starting its free trial (see
 * server/services/signup.service.ts). It runs every hour; an account is due 48 hours after it signed up.
 *
 * A trial run sends nothing and marks nothing. It answers with the emails that would have gone out:
 *   runTask('signup:remind', { payload: { dryRun: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/signup:remind?dryRun=true
 *
 * On a developer's computer the timer does nothing: the local website and the live one share one database, and the
 * live one already sends the reminders. There, only a run that is asked for by hand does something.
 */
export default defineTask<SignupRemindersResult | { skipped: string }>({
  meta: { name: 'signup:remind', description: 'One reminder email for accounts that stopped before starting the free trial' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/signup:remind?dryRun=true) the answer arrives as text.
    const asked = payload?.dryRun === true || payload?.dryRun === 'true' ? true : payload?.dryRun === false || payload?.dryRun === 'false' ? false : undefined
    if (import.meta.dev && asked === undefined) return { result: { skipped: 'On a developer\'s computer the reminders only run when asked for: hand over dryRun true (or false to really send).' } }
    const result = await runSignupReminders({ dryRun: asked === true })
    if (!result.dryRun && (result.sent || result.failed)) console.info('[signup] reminders', JSON.stringify({ due: result.due, sent: result.sent, failed: result.failed }))
    return { result }
  }
})
