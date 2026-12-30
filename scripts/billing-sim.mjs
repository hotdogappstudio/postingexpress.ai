// Test the simulated billing states without waiting days.
//   npm run billing -- <email> status
//   npm run billing -- <email> fail-card      next charge is declined
//   npm run billing -- <email> fix-card       next charge succeeds
//   npm run billing -- <email> due-now        plan is due now, then runs the renewal
//   npm run billing -- <email> grace-left 1h  time left before a past-due account expires (30m, 2h, 1d, 0)
//   npm run billing -- renew                  run the hourly renewal job once
import { createClient } from '@supabase/supabase-js'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: key } = process.env
if (!url || !key) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false } })

const [first, command = 'status', arg] = process.argv.slice(2)

async function renew() {
  const { data, error } = await db.rpc('process_billing_renewals')
  if (error) throw error
  console.log(`Renewal job: ${data} subscription(s) changed`)
}

async function findUser(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const user = data.users.find(u => u.email?.toLowerCase() === email.toLowerCase())
    if (user) return user
    if (data.users.length < 200) break
  }
  throw new Error(`No user with email ${email}`)
}

function duration(text) {
  const m = /^(\d+)\s*(m|h|d)?$/.exec(text ?? '')
  if (!m) throw new Error('Use a duration like 30m, 2h, 1d or 0')
  return Number(m[1]) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] ?? 'h']
}

async function status(userId) {
  const { data: sub } = await db.from('subscriptions')
    .select('plan, status, billing_cycle, current_period_end, trial_end, grace_until, cancel_at_period_end, card_brand, card_last4, sim_card_ok')
    .eq('user_id', userId).single()
  console.table(sub)
  const { data: events } = await db.from('billing_events').select('type, plan, amount_cents, card_last4, created_at')
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(8)
  if (events?.length) console.table(events.map(e => ({ ...e, amount: `$${(e.amount_cents / 100).toFixed(2)}` })))
}

const update = async (userId, patch) => {
  const { error } = await db.from('subscriptions').update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', userId)
  if (error) throw error
}

try {
  if (first === 'renew') {
    await renew()
  } else {
    if (!first?.includes('@')) throw new Error('Usage: npm run billing -- <email> <status|fail-card|fix-card|due-now|grace-left 1h>')
    const user = await findUser(first)
    if (command === 'fail-card') await update(user.id, { sim_card_ok: false })
    else if (command === 'fix-card') await update(user.id, { sim_card_ok: true })
    else if (command === 'due-now') {
      await update(user.id, { current_period_end: new Date(Date.now() - 60_000).toISOString() })
      await renew()
    } else if (command === 'grace-left') {
      await update(user.id, { grace_until: new Date(Date.now() + duration(arg)).toISOString() })
      if (duration(arg) === 0) await renew()
    } else if (command !== 'status') throw new Error(`Unknown command: ${command}`)
    await status(user.id)
  }
} catch (err) {
  console.error(err.message ?? err)
  process.exitCode = 1
}
