// Creates (or updates) a confirmed user on the top plan, using the Supabase Admin API.
// The password is read from the environment so it never lands in the repo:
//   $env:OWNER_EMAIL="you@example.com"; $env:OWNER_PASSWORD="..."; npm run db:seed-owner
// Optional: OWNER_NAME, OWNER_SITE (domain), OWNER_PLAN (starter | growth | agency, default agency)
import { createClient } from '@supabase/supabase-js'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
const email = process.env.OWNER_EMAIL?.trim().toLowerCase()
const password = process.env.OWNER_PASSWORD
const name = process.env.OWNER_NAME || null
const site = process.env.OWNER_SITE?.trim().toLowerCase()
const plan = process.env.OWNER_PLAN || 'agency'

if (!url || !serviceKey || serviceKey.includes('paste-')) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}
if (!email || !password) {
  console.error('Set OWNER_EMAIL and OWNER_PASSWORD for this command.')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

async function findUserId() {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const hit = data.users.find(u => u.email?.toLowerCase() === email)
    if (hit) return hit.id
    if (data.users.length < 200) return null
  }
}

const must = ({ error }) => { if (error) throw error }

try {
  let userId = await findUserId()
  if (userId) {
    must(await admin.auth.admin.updateUserById(userId, { password, email_confirm: true, user_metadata: { full_name: name } }))
    console.log(`Updated existing user ${email}`)
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } })
    if (error) throw error
    userId = data.user.id
    console.log(`Created user ${email}`)
  }

  const periodEnd = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
  must(await admin.from('profiles').upsert({ id: userId, ...(name && { full_name: name }) }))
  must(await admin.from('subscriptions').upsert({
    user_id: userId, plan, status: 'active', billing_cycle: 'yearly', current_period_end: periodEnd, updated_at: new Date().toISOString()
  }))
  if (site) must(await admin.from('sites').upsert({ user_id: userId, domain: site }, { onConflict: 'user_id,domain', ignoreDuplicates: true }))

  console.log(`✓ ${email} is on the ${plan} plan (active until ${periodEnd.slice(0, 10)})${site ? `, site: ${site}` : ''}`)
} catch (err) {
  console.error(`Seeding failed: ${err.message}`)
  process.exitCode = 1
}
