// Gives one scan back to its customer, for when a fault of ours spoiled its report. From then on the scan no longer
// uses up the account's scan allowance, the same website may be scanned again at once, and the dashboard says sorry
// and offers the scan again until the customer runs it (see server/services/scan/quota.ts). The report itself is
// left as it is. Nothing is paid out and no AI is called: the scan the customer runs afterwards costs what any scan costs.
// Give a scan back only once the fault is fixed and live: the notice and the email both say it is.
// The email to the customer is a second step, sent by the website (server/tasks/scans/givenBack.ts): --go prints how.
//
//   node --env-file=.env scripts/give-scan-back.mjs <scan id>          shows the scan and what would change
//   node --env-file=.env scripts/give-scan-back.mjs <scan id> --go     gives it back
//   node --env-file=.env scripts/give-scan-back.mjs <scan id> --undo   takes that back (the scan counts again)
import { createClient } from '@supabase/supabase-js'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
const [scanId, ...flags] = process.argv.slice(2)
const go = flags.includes('--go')
const undo = flags.includes('--undo')

if (!url || !serviceKey) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}
if (!/^[0-9a-f-]{36}$/i.test(scanId ?? '') || (go && undo)) {
  console.error('Usage: node --env-file=.env scripts/give-scan-back.mjs <scan id> [--go | --undo]')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const { data: scan, error } = await admin.from('scans')
  .select('id, user_id, domain, level, status, paid_with, cost_usd, created_at, given_back_at, given_back_emailed_at').eq('id', scanId).maybeSingle()
if (error) throw new Error(error.message)
if (!scan) {
  console.error(`There is no scan ${scanId}.`)
  process.exit(1)
}

const { data: owner } = await admin.auth.admin.getUserById(scan.user_id)
const { data: plan } = await admin.from('subscriptions').select('plan, status').eq('user_id', scan.user_id).maybeSingle()
console.log(`Scan      ${scan.id}`)
console.log(`Website   ${scan.domain}`)
console.log(`Account   ${owner?.user?.email ?? scan.user_id} (${plan ? `${plan.plan}, ${plan.status}` : 'no plan'})`)
console.log(`Made      ${new Date(scan.created_at).toLocaleString('en-GB')} · ${scan.level} · ${scan.status} · paid with ${scan.paid_with} · cost $${Number(scan.cost_usd ?? 0).toFixed(2)}`)
console.log(`Given back ${scan.given_back_at ? `on ${new Date(scan.given_back_at).toLocaleString('en-GB')}` : 'no'}`)
console.log(`Emailed   ${scan.given_back_emailed_at ? `on ${new Date(scan.given_back_emailed_at).toLocaleString('en-GB')}` : 'no'}`)

// Only a scan that used up an allowance can be given back. A scan paid with an extra credit is refunded through
// the wallet instead (refund_credit), and a check-up we paid for ourselves never counted.
if (!undo && !['trial', 'plan'].includes(scan.paid_with)) {
  console.error(`\nNot given back: this scan was paid with "${scan.paid_with}", so it never used up the plan's allowance.`)
  process.exit(1)
}
if (!undo && !['full', 'lite'].includes(scan.level)) {
  console.error(`\nNot given back: a "${scan.level}" scan is not counted against an allowance.`)
  process.exit(1)
}
if (undo ? !scan.given_back_at : !!scan.given_back_at) {
  console.log(undo ? '\nNothing to undo: this scan was not given back.' : '\nAlready given back. Nothing changed.')
  process.exit(0)
}
if (!go && !undo) {
  console.log('\nNothing changed yet. Add --go to give this scan back.')
  process.exit(0)
}

// Given back anew, the customer may be emailed about it anew.
const { error: failed } = await admin.from('scans').update(undo ? { given_back_at: null } : { given_back_at: new Date().toISOString(), given_back_emailed_at: null }).eq('id', scan.id)
if (failed) throw new Error(failed.message)
console.log(undo
  ? '\nTaken back: the scan counts against the allowance again and the dashboard notice is gone.'
  : `\nGiven back: the account can run this scan again, and its dashboard says so until it does.
To email the customer about it as well (once), with the website running on this computer:
  http://localhost:3000/_nitro/tasks/scans:givenBack?scan=${scan.id}              shows the email
  http://localhost:3000/_nitro/tasks/scans:givenBack?scan=${scan.id}&send=true    sends it`)
