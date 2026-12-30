import { runContentReadings, type ReadingRoundResult } from '../../services/content/reading'

/**
 * The content readings: what AI Content knows about a website that SEO & GEO Scan does not work on (see
 * server/services/content/reading.ts, and shared/utils/contentReading.ts for who gets one and when).
 * It runs every hour and starts the readings that are due: the first ones that are missing, then the monthly ones
 * (the AI part and Brand DNA again), then the weekly ones (the pages and the keyword numbers). No more than a few
 * per round; the rest wait for the next one.
 *
 * A trial run reads nothing, spends nothing and writes nothing. It answers with the readings that would have started:
 *   runTask('content:read', { payload: { dryRun: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/content:read?dryRun=true
 *
 * On a developer's computer the timer does nothing: the local website and the live one share one database and one
 * AI account, and the live one already does the readings. There, only a run that is asked for by hand does something.
 */
export default defineTask<ReadingRoundResult | { skipped: string }>({
  meta: { name: 'content:read', description: 'Reads the websites AI Content works on without a full scan' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/content:read?dryRun=true) the answer arrives as text.
    const asked = payload?.dryRun === true || payload?.dryRun === 'true' ? true : payload?.dryRun === false || payload?.dryRun === 'false' ? false : undefined
    if (import.meta.dev && asked === undefined) return { result: { skipped: 'On a developer\'s computer the content readings only run when asked for: hand over dryRun true (or false to really read, which spends AI credit).' } }
    const result = await runContentReadings({ dryRun: asked === true })
    if (!result.dryRun && result.started.length) console.info('[reading] round', JSON.stringify({ due: result.due, started: result.started.length, done: result.done, failed: result.failed, cost: result.cost }))
    return { result }
  }
})
