// Creates (or resets) two confirmed test accounts using the Supabase Admin API:
//   TEST_TRIAL_EMAIL - always in the 7-day free trial (period end pushed 10 years out, so it never converts or expires)
//   TEST_PAID_EMAIL  - subscribed directly (active, monthly, no trial)
// The password is read from the environment so it never lands in the repo:
//   $env:TEST_PASSWORD="..."; npm run db:seed-test
// Optional: TEST_PLAN (starter | growth | agency, default starter)
import { createClient } from '@supabase/supabase-js'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
const password = process.env.TEST_PASSWORD
const trialEmail = (process.env.TEST_TRIAL_EMAIL || '12345@gmail.com').trim().toLowerCase()
const paidEmail = (process.env.TEST_PAID_EMAIL || '23456@gmail.com').trim().toLowerCase()
const plan = process.env.TEST_PLAN || 'starter'

if (!url || !serviceKey || serviceKey.includes('paste-')) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}
if (!password) {
  console.error('Set TEST_PASSWORD for this command.')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const must = ({ error }) => { if (error) throw error }
const DAY = 86400_000

async function findUserId(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const hit = data.users.find(u => u.email?.toLowerCase() === email)
    if (hit) return hit.id
    if (data.users.length < 200) return null
  }
}

async function upsertUser(email) {
  let userId = await findUserId(email)
  if (userId) {
    must(await admin.auth.admin.updateUserById(userId, { password, email_confirm: true }))
    console.log(`Updated existing user ${email}`)
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userId = data.user.id
    console.log(`Created user ${email}`)
  }
  must(await admin.from('profiles').upsert({ id: userId }))
  // Start from a clean billing history so re-running the script is idempotent.
  must(await admin.from('billing_events').delete().eq('user_id', userId))
  return userId
}

const card = { provider: 'simulated', card_brand: 'Visa', card_last4: '4242', sim_card_ok: true }

try {
  const now = Date.now()

  const trialId = await upsertUser(trialEmail)
  const trialEnd = new Date(now + 3650 * DAY).toISOString()
  must(await admin.from('subscriptions').upsert({
    user_id: trialId, plan, status: 'trialing', billing_cycle: 'monthly',
    trial_end: trialEnd, current_period_end: trialEnd, grace_until: null, cancel_at_period_end: false,
    ...card, updated_at: new Date(now).toISOString()
  }))
  must(await admin.from('billing_events').insert({ user_id: trialId, type: 'trial_started', plan, billing_cycle: 'monthly', amount_cents: 0, card_last4: card.card_last4 }))
  console.log(`✓ ${trialEmail} is in the free trial (${plan}), trial never ends`)

  const paidId = await upsertUser(paidEmail)
  const d = new Date(now); d.setMonth(d.getMonth() + 1)
  must(await admin.from('subscriptions').upsert({
    user_id: paidId, plan, status: 'active', billing_cycle: 'monthly',
    trial_end: null, current_period_end: d.toISOString(), grace_until: null, cancel_at_period_end: false,
    ...card, updated_at: new Date(now).toISOString()
  }))
  const cents = { starter: 4900, growth: 9900, agency: 24900 }[plan] ?? 4900
  must(await admin.from('billing_events').insert({ user_id: paidId, type: 'subscribed', plan, billing_cycle: 'monthly', amount_cents: cents, card_last4: card.card_last4 }))
  console.log(`✓ ${paidEmail} is a direct subscriber (${plan}, monthly, active until ${d.toISOString().slice(0, 10)})`)

  // Optional team member on the paid account: TEST_MEMBER_EMAIL, role from TEST_MEMBER_ROLE (viewer by default).
  // Needs a plan with 2 or more seats (growth or agency).
  const memberEmail = process.env.TEST_MEMBER_EMAIL?.trim().toLowerCase()
  if (memberEmail) {
    const role = process.env.TEST_MEMBER_ROLE || 'viewer'
    const presets = {
      admin: null, // every permission
      manager: ['billing.view', 'sites.add', 'sites.scan', 'integrations.connect', 'integrations.disconnect', 'content.publish', 'social.post', 'posts.approve', 'ads.launch', 'pr.send', 'local.reply', 'reports.export', 'reports.schedule', 'autopilot.toggle', 'activity.view'],
      editor: ['sites.scan', 'content.publish', 'social.post', 'local.reply', 'reports.export'],
      viewer: []
    }
    if (!(role in presets)) throw new Error(`TEST_MEMBER_ROLE must be one of: ${Object.keys(presets).join(', ')}`)
    let memberId = await findUserId(memberEmail)
    if (memberId) {
      must(await admin.auth.admin.updateUserById(memberId, { password, email_confirm: true }))
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: memberEmail, password, email_confirm: true, user_metadata: { invited_to: paidId }
      })
      if (error) throw error
      memberId = data.user.id
    }
    const all = ['billing.view', 'billing.payment', 'billing.plan', 'billing.cancel', 'sites.add', 'sites.remove', 'sites.scan', 'integrations.connect', 'integrations.disconnect', 'content.publish', 'social.post', 'posts.approve', 'ads.launch', 'pr.send', 'local.reply', 'reports.export', 'reports.schedule', 'settings.edit', 'autopilot.toggle', 'activity.view']
    must(await admin.from('profiles').upsert({ id: memberId }))
    must(await admin.from('account_members').delete().eq('user_id', memberId))
    must(await admin.from('account_members').delete().ilike('email', memberEmail))
    must(await admin.from('account_members').insert({
      account_id: paidId, user_id: memberId, email: memberEmail, role, status: 'active', permissions: presets[role] ?? all
    }))
    console.log(`✓ ${memberEmail} is a ${role} on ${paidEmail}'s account`)
  }
} catch (err) {
  console.error(`Seeding failed: ${err.message}`)
  process.exitCode = 1
}
