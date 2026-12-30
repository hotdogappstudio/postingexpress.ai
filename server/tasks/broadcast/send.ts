import { runBroadcastSend, type BroadcastSendResult } from '../../services/broadcast.service'

/**
 * Hands the emails of a broadcast that staff sent (admin Inbox → Broadcasts) to the mail service, a hundred at a
 * time (see server/services/broadcast.service.ts). It runs every minute. Most minutes no broadcast is going out,
 * and the run ends after one small question to the database.
 *
 * On a developer's computer the timer does nothing: the local website and the live one share one database, and the
 * live one already sends the emails. There, only a run that is asked for by hand does something, and it sends real
 * emails to real people:
 *   http://localhost:3000/_nitro/tasks/broadcast:send?run=true
 */
export default defineTask<BroadcastSendResult | { skipped: string }>({
  meta: { name: 'broadcast:send', description: 'Sends the emails of a broadcast that is going out, a hundred at a time' },
  async run({ payload }) {
    // Asked for through the dev server's address the answer arrives as text.
    const asked = payload?.run === true || payload?.run === 'true'
    if (import.meta.dev && !asked) return { result: { skipped: 'On a developer\'s computer broadcasts are only sent when asked for: hand over run true. It sends real emails.' } }
    const result = await runBroadcastSend()
    if (result.claimed || result.heldUp) console.info('[broadcast] send', JSON.stringify(result))
    return { result }
  }
})
