// Makes a staff account for the admin area, changes its role, or removes it. Staff accounts are their own records:
// no customer account is needed, made or changed, also when the email is the same.
// This is how the first super admin is made; after that, staff are managed from /admin/staff.
//   npm run db:seed-staff -- you@example.com               (super admin)
//   npm run db:seed-staff -- sam@example.com sales         (super_admin | sales | marketing | accountant | support)
//   npm run db:seed-staff -- sam@example.com link          (a new link to choose a password, for when email fails)
//   npm run db:seed-staff -- sam@example.com remove
//   npm run db:seed-staff -- sam@example.com two-step      (lost phone: they set up the authenticator app again)
// The person chooses their password with "Forgot password?" on /admin-login, or with the link this prints.
import { createHash, randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const ROLES = ['super_admin', 'sales', 'marketing', 'accountant', 'support']
const LINK_MINUTES = 60
const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
const site = (process.env.NUXT_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '')
const email = process.argv[2]?.trim().toLowerCase()
const what = process.argv[3] ?? 'super_admin'

if (!url || !serviceKey || serviceKey.includes('paste-')) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}
if (!email || !email.includes('@') || ![...ROLES, 'link', 'remove', 'two-step'].includes(what)) {
  console.error(`Usage: npm run db:seed-staff -- <email> [${ROLES.join(' | ')} | link | remove | two-step]`)
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const check = (error) => {
  if (!error) return
  throw new Error(['PGRST205', '42P01'].includes(error.code) ? 'The staff tables are not in the database yet. Run: npm run db:migrate' : error.message)
}

/** A one-time link to choose a password. Only its hash is stored, exactly like the links the site emails. */
async function printLink(account) {
  const token = randomBytes(32).toString('base64url')
  check((await admin.from('staff_password_links').delete().eq('staff_id', account.id)).error)
  check((await admin.from('staff_password_links').insert({
    token_hash: createHash('sha256').update(token).digest('hex'),
    staff_id: account.id,
    expires_at: new Date(Date.now() + LINK_MINUTES * 60_000).toISOString()
  })).error)
  console.log(`\nLink to choose a password (works once, for ${LINK_MINUTES} minutes). Treat it like a password:`)
  console.log(`${site}/admin-login/reset?token=${token}\n`)
}

try {
  const { data: existing, error: findError } = await admin.from('staff_accounts').select('id, email, role, status, password_set_at').eq('email', email).maybeSingle()
  check(findError)

  if (what === 'remove') {
    if (!existing) throw new Error(`${email} is not on the staff list.`)
    check((await admin.from('staff_accounts').delete().eq('id', existing.id)).error)
    await admin.from('admin_audit_log').insert({ actor_email: 'seed-staff script', action: 'staff.remove', target_user_id: existing.id, detail: { email, role: existing.role } })
    console.log(`✓ ${email} no longer has a staff account`)
  } else if (what === 'two-step') {
    if (!existing) throw new Error(`${email} is not on the staff list.`)
    check((await admin.from('staff_accounts').update({ totp_secret: null, totp_enabled_at: null, totp_last_step: null }).eq('id', existing.id)).error)
    check((await admin.from('staff_sessions').delete().eq('staff_id', existing.id)).error)
    await admin.from('admin_audit_log').insert({ actor_email: 'seed-staff script', action: 'staff.two_step_reset', target_user_id: existing.id, detail: { email } })
    console.log(`✓ Two-step login reset for ${email}. At their next login on ${site}/admin-login they scan a new QR code.`)
  } else if (what === 'link') {
    if (!existing) throw new Error(`${email} is not on the staff list. Add them first: npm run db:seed-staff -- ${email} <role>`)
    if (existing.status !== 'active') throw new Error(`Access is turned off for ${email}. Turn it on in Staff & roles first.`)
    await printLink(existing)
  } else {
    const { data: account, error } = await admin.from('staff_accounts')
      .upsert({ email, role: what, status: 'active', updated_at: new Date().toISOString() }, { onConflict: 'email' })
      .select('id, email, password_set_at').single()
    check(error)
    await admin.from('admin_audit_log').insert({ actor_email: 'seed-staff script', action: existing ? 'staff.update' : 'staff.add', target_user_id: account.id, detail: { email, role: what } })
    console.log(`✓ ${email} is now ${what.replace('_', ' ')}. They log in at ${site}/admin-login`)
    if (account.password_set_at) console.log('  They already have a staff password.')
    else {
      console.log('  They have no staff password yet: "Forgot password?" on that page emails them a link, or use this one.')
      await printLink(account)
    }
  }
} catch (err) {
  console.error(`Failed: ${err.message}`)
  process.exitCode = 1
}
