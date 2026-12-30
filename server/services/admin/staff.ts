import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'
import { sendStaffPasswordLink } from './auth'

/**
 * Who works in the admin area, and with which role. Only super admins get here (see the routes).
 * Staff accounts are their own records (`staff_accounts`): adding someone here does not need, make or change a
 * customer account, also when the email is the same.
 */

const role = z.enum(STAFF_ROLE_IDS)
/** The mailboxes picked for one person. Each counts once; an empty list means "no mailbox at all". */
const inboxList = z.array(z.enum(STAFF_INBOX_IDS)).max(STAFF_INBOX_IDS.length).transform(v => [...new Set(v)])
export const addStaffSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: 'Please enter a valid email address.' })),
  role,
  /** Left out: the person gets their role's own mailbox. */
  inboxes: inboxList.optional()
})
/**
 * `inboxes: null` takes the mailboxes back to what the role gives. `resetTwoStep` is for a lost phone: the app is
 * forgotten, they are logged out, and their next login shows a new QR code.
 */
export const updateStaffSchema = z.object({ role: role.optional(), status: z.enum(['active', 'disabled']).optional(), inboxes: inboxList.nullable().optional(), resetTwoStep: z.literal(true).optional() })
  .refine(v => v.role !== undefined || v.status !== undefined || v.inboxes !== undefined || v.resetTwoStep, { error: 'Nothing to change.' })

const COLUMNS = 'id, email, role, status, created_at, password_set_at, last_login_at, inboxes, totp_enabled_at'
interface StaffRow { id: string; email: string; role: StaffRole; status: 'active' | 'disabled'; created_at: string; password_set_at: string | null; last_login_at: string | null; inboxes: string[] | null; totp_enabled_at: string | null }
const toMember = (r: StaffRow): AdminStaffMember => ({
  id: r.id, email: r.email, role: r.role, inboxes: staffInboxes(r.role, r.inboxes), inboxesCustom: r.inboxes !== null && r.role !== 'super_admin',
  status: r.status, createdAt: r.created_at, passwordSet: !!r.password_set_at, twoStep: !!r.totp_enabled_at, lastLoginAt: r.last_login_at
})

export async function listStaff(event: H3Event): Promise<AdminStaffMember[]> {
  const { data, error } = await useAdminSupabase(event).from('staff_accounts').select(COLUMNS).order('created_at')
  if (error) dbError(error, 'list staff')
  return (data as StaffRow[]).map(toMember)
}

/** Sends the link to choose a password. A failed email never undoes what was done: the link can be sent again. */
async function emailLink(event: H3Event, member: { id: string; email: string }, kind: 'invite' | 'reset'): Promise<boolean> {
  try {
    await sendStaffPasswordLink(event, member, kind)
    return true
  } catch (err) {
    console.error('[staff] password link', (err as Error).message)
    return false
  }
}

/**
 * Makes a staff account and emails the person a link to choose their password. There is no sign-up page for staff:
 * this is the only way in.
 */
export async function addStaff(event: H3Event, staff: Staff, input: z.output<typeof addStaffSchema>): Promise<AdminStaffAdded> {
  const { data, error } = await useAdminSupabase(event).from('staff_accounts')
    .insert({ email: input.email, role: input.role, added_by: staff.id, ...(input.inboxes ? { inboxes: input.inboxes } : {}) }).select(COLUMNS).single()
  if (error?.code === '23505') throw createError({ statusCode: 409, message: `${input.email} is already on the staff list.` })
  if (error) dbError(error, 'add staff')
  const member = toMember(data as StaffRow)
  await logAdmin(event, staff, 'staff.add', member.id, { email: member.email, role: input.role })
  logSecurity(event, 'staff_added', { email: member.email, detail: { role: input.role, by: staff.email } })
  return { ...member, emailed: await emailLink(event, member, 'invite') }
}

async function loadStaff(event: H3Event, id: string): Promise<StaffRow> {
  const { data, error } = await useAdminSupabase(event).from('staff_accounts').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load staff member')
  if (!data) throw createError({ statusCode: 404, message: 'Staff member not found.' })
  return data as StaffRow
}

/** Emails the link again: for someone who never chose a password, or who cannot get in. */
export async function resendStaffLink(event: H3Event, staff: Staff, id: string): Promise<void> {
  const target = await loadStaff(event, id)
  if (target.status !== 'active') throw createError({ statusCode: 409, message: 'Turn their access back on first.' })
  if (!await emailLink(event, target, target.password_set_at ? 'reset' : 'invite')) {
    throw createError({ statusCode: 502, message: 'We could not send the email. Please try again in a moment.' })
  }
  await logAdmin(event, staff, 'staff.link', id, { email: target.email })
}

/** There must always be someone left who can manage staff, and nobody can lock themselves out by accident. */
async function guardLastSuperAdmin(event: H3Event, staff: Staff, target: StaffRow) {
  if (target.id === staff.id) {
    throw createError({ statusCode: 409, message: 'You cannot change or remove your own access. Ask another super admin.' })
  }
  if (target.role !== 'super_admin' || target.status !== 'active') return
  const { count, error } = await useAdminSupabase(event).from('staff_accounts')
    .select('id', { count: 'exact', head: true }).eq('role', 'super_admin').eq('status', 'active')
  if (error) dbError(error, 'count super admins')
  if ((count ?? 0) <= 1) throw createError({ statusCode: 409, message: 'This is the last super admin. Make someone else a super admin first.' })
}

export async function updateStaff(event: H3Event, staff: Staff, id: string, input: z.output<typeof updateStaffSchema>): Promise<AdminStaffMember> {
  const db = useAdminSupabase(event)
  const target = await loadStaff(event, id)
  const demoting = (input.role && input.role !== 'super_admin') || input.status === 'disabled'
  if (demoting || target.id === staff.id) await guardLastSuperAdmin(event, staff, target)
  const { resetTwoStep, ...change } = input
  const { data, error } = await db.from('staff_accounts')
    .update({
      ...(change.role ? { role: change.role } : {}), ...(change.status ? { status: change.status } : {}), ...(change.inboxes !== undefined ? { inboxes: change.inboxes } : {}),
      ...(resetTwoStep ? { totp_secret: null, totp_enabled_at: null, totp_last_step: null } : {}),
      updated_at: new Date().toISOString()
    })
    .eq('id', id).select(COLUMNS).single()
  if (error) dbError(error, 'update staff')
  // Turned off or app reset: they are logged out everywhere. Turned off: a link still in their inbox stops working too.
  if (change.status === 'disabled' || resetTwoStep) await db.from('staff_sessions').delete().eq('staff_id', id)
  if (change.status === 'disabled') await db.from('staff_password_links').delete().eq('staff_id', id)
  if (resetTwoStep) {
    await logAdmin(event, staff, 'staff.two_step_reset', id, { email: target.email })
    logSecurity(event, 'staff_two_step_reset', { email: target.email, detail: { staffId: id, by: staff.email } })
  }
  if (Object.keys(change).length) {
    await logAdmin(event, staff, 'staff.update', id, { email: target.email, from: { role: target.role, status: target.status }, to: change })
    if (change.role || change.status) {
      logSecurity(event, 'staff_role_changed', {
        email: target.email,
        detail: { staffId: id, by: staff.email, from: { role: target.role, status: target.status }, to: change }
      })
    }
  }
  return toMember(data as StaffRow)
}

export async function removeStaff(event: H3Event, staff: Staff, id: string): Promise<void> {
  const target = await loadStaff(event, id)
  await guardLastSuperAdmin(event, staff, target)
  // Their login sessions and password links go with the account.
  const { error } = await useAdminSupabase(event).from('staff_accounts').delete().eq('id', id)
  if (error) dbError(error, 'remove staff')
  await logAdmin(event, staff, 'staff.remove', id, { email: target.email, role: target.role })
}
