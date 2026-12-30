import { runReports, type ReportsResult } from '../../services/reports.service'

/**
 * The reports customers get by email (see server/services/reports.service.ts). It runs every 15 minutes, so 8:00
 * is on time in every time zone, also the ones that are half an hour or a quarter off.
 *
 * A trial run sends nothing, saves nothing and starts no scan. It answers with the emails that would have gone out:
 *   runTask('reports:send', { payload: { dryRun: true } })
 *   runTask('reports:send', { payload: { dryRun: true, now: '2027-02-01T00:05:00Z' } })   a morning that is not now
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/reports:send?dryRun=true
 *
 * On a developer's computer the timer does nothing: the local website and the live one share one database, and the
 * live one already sends the reports. There, only a run that is asked for by hand does something.
 */
export default defineTask<ReportsResult | { skipped: string }>({
  meta: { name: 'reports:send', description: 'Daily and weekly reports by email, and the monthly check-up with its email' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/reports:send?dryRun=true) the answer arrives as text.
    const asked = payload?.dryRun === true || payload?.dryRun === 'true' ? true : payload?.dryRun === false || payload?.dryRun === 'false' ? false : undefined
    if (import.meta.dev && asked === undefined) return { result: { skipped: 'On a developer\'s computer the reports only run when asked for: hand over dryRun true (or false to really send).' } }
    const at = typeof payload?.now === 'string' || typeof payload?.now === 'number' ? new Date(payload.now).getTime() : NaN
    const dryRun = asked === true
    // Another moment than now is only for looking: a real run always works with the real time.
    const result = await runReports({ dryRun, ...(dryRun && Number.isFinite(at) ? { now: at } : {}) })
    if (!dryRun && (result.wrapUps || result.checkups.length || result.checkupEmails || result.failed)) console.info('[reports]', JSON.stringify(result))
    return { result }
  }
})
