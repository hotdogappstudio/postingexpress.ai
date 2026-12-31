import type { H3Event } from 'h3'

/** A logged-in PostingExpress.ai employee and what their role allows in the admin area. */
export interface Staff {
  /** The staff account. It is not a customer account, also when the email is the same. */
  id: string
  email: string
  role: StaffRole
  /** The mailboxes they read in the Inbox: what a super admin picked for them, or their role's own. */
  inboxes: StaffInboxId[]
  can: (permission: StaffPermission) => boolean
}

declare module 'h3' {
  interface H3EventContext {
    staff?: Staff | null
  }
}

/** The cookie that holds a staff login. Customers log in with different cookies, so the two never mix. */
export const STAFF_COOKIE = 'sx_staff'
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: !import.meta.dev }

/**
 * The staff member logged in on this browser, or null. Looked up in the database on every request, so removing
 * someone, turning their access off or changing their role takes effect at once. A customer login never counts.
 */
export async function getStaff(event: H3Event): Promise<Staff | null> {
  if (event.context.staff !== undefined) return event.context.staff
  const token = getCookie(event, STAFF_COOKIE)
  if (!isStaffToken(token)) return (event.context.staff = null)
  const { data, error } = await useAdminSupabase(event).rpc('staff_session', { p_token_hash: hashStaffToken(token) })
  if (error) dbError(error, 'load staff session')
  const row = (data as { id: string; email: string; role: string; inboxes: string[] | null }[] | null)?.[0]
  if (!row || !isStaffRole(row.role)) return (event.context.staff = null)
  const role = row.role
  const permissions = staffPermissions(role, row.inboxes)
  return (event.context.staff = { id: row.id, email: row.email, role, inboxes: staffInboxes(role, row.inboxes), can: permission => permissions.includes(permission) })
}

/** Requires a logged-in, active staff member, and optionally one permission. */
export async function requireStaff(event: H3Event, need?: StaffPermission): Promise<Staff> {
  // Admin answers hold other people's data: no browser or proxy may keep a copy.
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const staff = await getStaff(event)
  if (!staff) {
    logSecurity(event, 'admin_access_denied', { detail: { reason: 'no_session', need: need ?? null } })
    throw createError({ statusCode: 401, message: 'Please log in on the staff login page.' })
  }
  if (need && !staff.can(need)) {
    logSecurity(event, 'admin_access_denied', {
      email: staff.email,
      detail: { reason: 'forbidden', need, role: staff.role }
    })
    throw createError({ statusCode: 403, message: 'Your role does not allow this. Ask a super admin.' })
  }
  return staff
}

/** Logs a staff member in on this browser: a new session in the database and its token in the cookie. */
export async function startStaffSession(event: H3Event, staffId: string): Promise<void> {
  const token = newStaffToken()
  const { error } = await useAdminSupabase(event).rpc('staff_open_session', { p_staff: staffId, p_token_hash: hashStaffToken(token) })
  if (error) dbError(error, 'start staff session')
  // The cookie may outlive the session; the database decides when the session has ended.
  setCookie(event, STAFF_COOKIE, token, { ...cookieOptions, maxAge: 7 * 86400 })
  event.context.staff = undefined
}

/** Ends the staff login on this browser. */
export async function endStaffSession(event: H3Event): Promise<void> {
  const token = getCookie(event, STAFF_COOKIE)
  if (isStaffToken(token)) {
    const { error } = await useAdminSupabase(event).from('staff_sessions').delete().eq('token_hash', hashStaffToken(token))
    if (error) console.error('[staff] end session', error.message)
  }
  deleteCookie(event, STAFF_COOKIE, cookieOptions)
  event.context.staff = null
}

/**
 * Ends the customer login on this browser, if there is one. A browser is either in the staff area or in a customer
 * account, never both: logging in as staff leaves the customer account.
 */
export async function endCustomerSession(event: H3Event): Promise<void> {
  try {
    if (await getCurrentUser(event)) await useServerSupabase(event).auth.signOut({ scope: 'local' })
  } catch (err) {
    console.warn('[staff] end customer session', (err as Error).message)
  }
  for (const name of Object.keys(parseCookies(event))) {
    if (name.startsWith('sb-') || name === SESSION_ONLY_COOKIE) deleteCookie(event, name, { path: '/' })
  }
  event.context.user = null
  event.context.me = null
}

/** What the admin pages need to know about the person looking at them. */
export const toAdminMe = (event: H3Event, staff: Staff): AdminMe => ({
  id: staff.id,
  email: staff.email,
  role: staff.role,
  // Not the role's list as it is written: the mailboxes a super admin picked for this person count.
  permissions: staffPermissions(staff.role, staff.inboxes),
  billingProvider: useRuntimeConfig(event).billingProvider === 'stripe' ? 'stripe' : 'simulated'
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The id in an admin address such as /api/admin/customers/:id. Anything that is not an id is simply "not found". */
export function adminRouteId(event: H3Event, name = 'id'): string {
  const id = getRouterParam(event, name) ?? ''
  if (!UUID.test(id)) throw createError({ statusCode: 404, message: 'Not found.' })
  return id
}

/**
 * Records what a staff member did, and to which account. Shown on the customer's page and in Staff & roles.
 * It never blocks the action itself: by the time this runs the change has already been made.
 */
export async function logAdmin(event: H3Event, staff: Staff, action: string, targetUserId: string | null, detail: Record<string, unknown> = {}): Promise<void> {
  const { error } = await useAdminSupabase(event).from('admin_audit_log').insert({
    actor_id: staff.id, actor_email: staff.email, actor_role: staff.role, action, target_user_id: targetUserId, detail
  })
  if (error) console.error('[admin] audit log', action, error.message)
}
