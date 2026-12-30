import type { AdminDataRemovalRun } from '../../../shared/types/admin'
import { runDataRemoval } from '../../services/dataRemoval.service'

/**
 * The removal of an ended account's data, 90 days after its plan or trial ended, as the Cancellation Policy promises
 * (see server/services/dataRemoval.service.ts; the rules are in shared/utils/dataRemoval.ts).
 *
 * IT RUNS NOWHERE. No timer names this job: it is neither in vercel.json nor in the list of
 * server/api/cron/[task].get.ts, on purpose. And a real run does nothing while DATA_REMOVAL_ON
 * (server/utils/standing.ts) is false. Both are for the owner to change, after reading the list in the admin area
 * (Subscriptions → Data removal).
 *
 * Nothing is removed before the owner of the account was emailed, 14 days ahead. A real run sends those warning
 * emails first, then removes. While the removal is switched off no warning goes out either.
 *
 * A trial run removes nothing, sends nothing and writes nothing. It answers with the accounts a real run would
 * email and the accounts it would take:
 *   runTask('account:dataRemove', { payload: { dryRun: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/account:dataRemove?dryRun=true
 *
 * On a developer's computer only a trial run is possible. The local website and the live one share one database,
 * and a removal cannot be undone: a real run there is refused outright, whatever is handed over.
 */
export default defineTask<AdminDataRemovalRun | { skipped: string }>({
  meta: { name: 'account:dataRemove', description: 'Removes the data of accounts whose plan ended 90 days ago (switched off)' },
  async run({ payload }) {
    // Asked for through the dev server's address (/_nitro/tasks/account:dataRemove?dryRun=true) the answer arrives as text.
    const dryRun = payload?.dryRun === true || payload?.dryRun === 'true'
    if (import.meta.dev && !dryRun) return { result: { skipped: 'On a developer\'s computer only a trial run is possible: hand over dryRun true. A real removal is never run here.' } }
    const result = await runDataRemoval({ dryRun })
    if (!result.dryRun && (result.removed || result.failed || result.warned || result.warnFailed)) console.info('[data removal]', JSON.stringify({ due: result.due, removed: result.removed, failed: result.failed, warnDue: result.warnDue, warned: result.warned, warnFailed: result.warnFailed }))
    return { result }
  }
})
