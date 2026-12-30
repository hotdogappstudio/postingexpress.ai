import { runScanLeadReminders, type ScanLeadRemindersResult } from '../../services/scanLead.service'

/**
 * Mid-offer reminder for free-check leads who claimed SCAN10 but have not started a trial yet.
 * Runs hourly; a lead is due 12 hours after claim while the 24-hour window is still open.
 *
 * Dev: only when asked — http://localhost:3000/_nitro/tasks/scanLead:remind?dryRun=true
 */
export default defineTask<ScanLeadRemindersResult | { skipped: string }>({
  meta: { name: 'scanLead:remind', description: 'Reminder email for free-check 10% offer leads' },
  async run({ payload }) {
    const asked = payload?.dryRun === true || payload?.dryRun === 'true' ? true : payload?.dryRun === false || payload?.dryRun === 'false' ? false : undefined
    if (import.meta.dev && asked === undefined) {
      return { result: { skipped: 'On a developer\'s computer scan-lead reminders only run when asked for: hand over dryRun true (or false to really send).' } }
    }
    const result = await runScanLeadReminders({ dryRun: asked === true })
    if (!result.dryRun && (result.sent || result.failed)) console.info('[scan-lead] reminders', JSON.stringify(result))
    return { result }
  }
})
