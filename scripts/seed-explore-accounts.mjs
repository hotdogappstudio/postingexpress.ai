// Creates (or resets) a batch of confirmed test accounts on the Explore plan (plan id `starter`), each a direct
// subscriber: active, monthly, simulated card, exactly like TEST_PAID_EMAIL in seed-test-accounts.mjs.
// The password is read from the environment so it never lands in the repo:
//   $env:TEST_PASSWORD="..."; node --env-file=.env scripts/seed-explore-accounts.mjs
// Optional: EXPLORE_COUNT (default 50), EXPLORE_PREFIX (default explore), EXPLORE_DOMAIN (default postingexpress.ai)
// Add --remove to delete the accounts this script made instead.
import { createClient } from '@supabase/supabase-js'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
const password = process.env.TEST_PASSWORD
const count = Number(process.env.EXPLORE_COUNT || 50)
const prefix = (process.env.EXPLORE_PREFIX || 'explore').trim().toLowerCase()
const domain = (process.env.EXPLORE_DOMAIN || 'postingexpress.ai').trim().toLowerCase()
const remove = process.argv.includes('--remove')
const plan = 'starter'
// Marks the accounts this script made, so it never resets or deletes an account that someone else made.
const SEEDED = 'explore-test'

if (!url || !serviceKey || serviceKey.includes('paste-')) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}
if (!remove && !password) {
  console.error('Set TEST_PASSWORD for this command.')
  process.exit(1)
}
if (!Number.isInteger(count) || count < 1 || count > 500) {
  console.error('EXPLORE_COUNT must be a whole number from 1 to 500.')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const must = ({ error }) => { if (error) throw error }
const width = Math.max(2, String(count).length)
const emails = Array.from({ length: count }, (_, i) => `${prefix}${String(i + 1).padStart(width, '0')}@${domain}`)

async function allUsers() {
  const byEmail = new Map()
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    for (const u of data.users) if (u.email) byEmail.set(u.email.toLowerCase(), u)
    if (data.users.length < 200) return byEmail
  }
}

const card = { provider: 'simulated', card_brand: 'Visa', card_last4: '4242', sim_card_ok: true }
const done = []
const skipped = []
let failed = false

try {
  const existing = await allUsers()

  for (const email of emails) {
    const found = existing.get(email)
    if (found && found.user_metadata?.seeded !== SEEDED) {
      skipped.push(email)
      console.log(`- ${email} already belongs to an account this script did not make. Left alone.`)
      continue
    }

    if (remove) {
      if (!found) continue
      must(await admin.auth.admin.deleteUser(found.id))
      done.push(email)
      console.log(`✓ removed ${email}`)
      continue
    }

    let userId = found?.id
    if (userId) {
      must(await admin.auth.admin.updateUserById(userId, { password, email_confirm: true }))
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { seeded: SEEDED } })
      if (error) throw error
      userId = data.user.id
    }
    must(await admin.from('profiles').upsert({ id: userId }))
    // Start from a clean billing history so re-running the script is idempotent.
    must(await admin.from('billing_events').delete().eq('user_id', userId))

    const now = new Date()
    const periodEnd = new Date(now); periodEnd.setMonth(periodEnd.getMonth() + 1)
    must(await admin.from('subscriptions').upsert({
      user_id: userId, plan, status: 'active', billing_cycle: 'monthly',
      trial_end: null, current_period_end: periodEnd.toISOString(), grace_until: null, cancel_at_period_end: false,
      ...card, updated_at: now.toISOString()
    }))
    must(await admin.from('billing_events').insert({ user_id: userId, type: 'subscribed', plan, billing_cycle: 'monthly', amount_cents: 4900, card_last4: card.card_last4 }))
    done.push(email)
    console.log(`✓ ${email} ${found ? 'reset' : 'created'}: Explore, monthly, active until ${periodEnd.toISOString().slice(0, 10)}`)
  }
} catch (err) {
  failed = true
  console.error(`Seeding failed: ${err.message}`)
  process.exitCode = 1
}

console.log(`\n${remove ? 'Removed' : 'Ready'}: ${done.length} of ${emails.length}${skipped.length ? `, left alone: ${skipped.length}` : ''}${failed ? ' (stopped early, run again to finish)' : ''}`)
