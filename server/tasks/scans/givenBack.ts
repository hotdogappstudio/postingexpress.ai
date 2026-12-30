import { sendGivenBackEmail, type GivenBackMailResult } from '../../services/scan/givenBack'

/**
 * Emails a customer that we gave their full scan back (see server/services/scan/givenBack.ts). It is run by hand,
 * after scripts/give-scan-back.mjs, and has no timer. The email goes out once for a scan.
 *
 * Without `send` it is a trial run: nothing is sent, and the answer is the email that would go out.
 *   runTask('scans:givenBack', { payload: { scan: '<scan id>' } })
 *   runTask('scans:givenBack', { payload: { scan: '<scan id>', send: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/scans:givenBack?scan=<scan id>   (add &send=true to send)
 *
 * The local website and the live one share one database and one email account, so a run on a developer's computer
 * with send=true really emails the customer.
 */
export default defineTask<GivenBackMailResult>({
  meta: { name: 'scans:givenBack', description: 'Emails a customer that their full scan was given back' },
  async run({ payload }) {
    const scan = typeof payload?.scan === 'string' ? payload.scan.trim() : ''
    if (!/^[0-9a-f-]{36}$/i.test(scan)) return { result: { sent: false, skipped: 'Hand over the scan: scan=<scan id>. Add send=true to really send the email.' } }
    // Asked for through the dev server's address the answer to `send` arrives as text.
    const send = payload?.send === true || payload?.send === 'true'
    const result = await sendGivenBackEmail(scan, { dryRun: !send })
    if (result.sent) console.info('[scans] given-back email sent for scan', scan)
    return { result }
  }
})
