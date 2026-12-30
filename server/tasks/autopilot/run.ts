import { runAutopilot } from '../../services/autopilot.service'
import { releaseStuckScans } from '../../services/credits.service'
import { startScanRoutines } from '../../services/scanRoutine.service'

/**
 * Autopilot's hourly run: the articles, and the scan routine of each website (the quick refreshes a customer asked
 * for twice a month, every 10 days or weekly, see server/services/scanRoutine.service.ts).
 *
 * A trial run only looks at the scan routines: it starts nothing, saves nothing, writes no article, and answers
 * with the websites whose quick refresh would have been started:
 *   runTask('autopilot:run', { payload: { dryRun: true } })
 *   runTask('autopilot:run', { payload: { dryRun: true, now: '2027-03-01T00:00:00Z' } })   a moment that is not now
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/autopilot:run?dryRun=true
 */
type RunResult = { dryRun: true; routineScans: string[] }
  | (Awaited<ReturnType<typeof runAutopilot>> & { releasedScans: number; routineScans: string[] })

export default defineTask<RunResult>({
  meta: { name: 'autopilot:run', description: 'Planning, writing and publishing articles, and the scan routines (the monthly check-up and the report emails are reports:send)' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/autopilot:run?dryRun=true) the answer arrives as text.
    if (payload?.dryRun === true || payload?.dryRun === 'true') {
      const at = typeof payload?.now === 'string' || typeof payload?.now === 'number' ? new Date(payload.now).getTime() : NaN
      const { started } = await startScanRoutines({ dryRun: true, ...(Number.isFinite(at) ? { now: at } : {}) })
      return { result: { dryRun: true, routineScans: started } }
    }
    // The quick refreshes are started first and run while the articles are written. The run waits for them before
    // it ends, also when the articles fail, so the server is not stopped in the middle of one.
    const routines = await startScanRoutines()
    const result = await runAutopilot().finally(() => Promise.all(routines.jobs))
    // Every scan that never finished, not only the ones paid for with a credit: each is stopped and put in the health log.
    const releasedScans = await releaseStuckScans()
    if (Object.values(result).some(Boolean) || releasedScans || routines.started.length) console.info('[autopilot]', JSON.stringify({ ...result, releasedScans, routineScans: routines.started }))
    return { result: { ...result, releasedScans, routineScans: routines.started } }
  }
})
