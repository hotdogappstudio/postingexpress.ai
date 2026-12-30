import type { H3Event } from 'h3'
import type { z } from 'zod'
import { renderSVG } from 'uqr'
import type { Staff } from '../../utils/staff'
import { sendStaffPasswordEmail, siteUrl } from '../email.service'

/**
 * Logging in to the staff area (/admin-login). Staff accounts are their own records with their own passwords: none
 * of this touches customer accounts or the customer login, also when a person uses the same email for both.
 *
 * Two steps: the password, then a 6-digit code from an authenticator app. The first step only leaves a 10-minute
 * note in this browser that the password was right; the staff login starts with the code. Someone without an app
 * yet gets a QR code at that point, and their first code turns it on. An emailed link can save a new password.
 * If two-step login is already on, that link is only the first step and the app code is still needed. If it is not
 * on yet, the link does not hand out the authenticator secret: the person logs in with the new password first.
 */

/** How long an emailed link works: an hour after "Forgot password?", three days for someone who was just added. */
const LINK_HOURS = { reset: 1, invite: 72 } as const
export type StaffLinkKind = keyof typeof LINK_HOURS

const COLUMNS = 'id, email, role, status, password_hash, inboxes, totp_secret, totp_enabled_at, totp_last_step'
interface AccountRow {
  id: string; email: string; role: string; status: string; password_hash: string | null; inboxes: string[] | null
  totp_secret: string | null; totp_enabled_at: string | null; totp_last_step: number | null
}

/** The note that the password was right. Encrypted, so it cannot be made or changed in the browser. */
const STEP_COOKIE = 'sx_staff_step'
const STEP_MINUTES = 10
const stepCookie = { path: '/api/admin/auth', httpOnly: true, sameSite: 'lax' as const, secure: !import.meta.dev }
const CODE_EXPIRED = 'Please log in again: the 10 minutes to enter the code have passed.'

const toStaff = (row: Pick<AccountRow, 'id' | 'email' | 'role' | 'inboxes'>): Staff | null => {
  const role = row.role
  if (!isStaffRole(role)) return null
  const permissions = staffPermissions(role, row.inboxes)
  return { id: row.id, email: row.email, role, inboxes: staffInboxes(role, row.inboxes), can: permission => permissions.includes(permission) }
}

/** A limit counted in the database, so it holds on every server. */
async function allowed(event: H3Event, key: string, limit: number, seconds: number): Promise<boolean> {
  const { data, error } = await useAdminSupabase(event).rpc('take_rate', { p_key: key, p_limit: limit, p_seconds: seconds })
  if (error) dbError(error, 'staff login limit')
  return data === true
}

/**
 * The limits are counted per network address (and per email or account from that address), never per email alone:
 * otherwise a stranger could keep a staff member out just by typing wrong passwords for their email. Guessing from
 * many addresses still ends at the app code.
 */
const ip = (event: H3Event) => getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
const TOO_MANY = 'Too many attempts. Please wait 15 minutes and try again.'

async function loadAccount(event: H3Event, column: 'id' | 'email', value: string): Promise<AccountRow | null> {
  const { data, error } = await useAdminSupabase(event).from('staff_accounts').select(COLUMNS).eq(column, value).maybeSingle()
  if (error) dbError(error, 'find staff account')
  return data as AccountRow | null
}

const openOrNull = (sealed: string | null) => {
  try {
    return sealed ? openSecret(sealed) : null
  } catch {
    return null
  }
}

/** The password was right: notes that in this browser for 10 minutes, and says what the person does next. */
async function secondStep(event: H3Event, row: AccountRow): Promise<AdminLoginStep> {
  setCookie(event, STEP_COOKIE, sealSecret(JSON.stringify({ id: row.id, exp: Date.now() + STEP_MINUTES * 60_000 })), { ...stepCookie, maxAge: STEP_MINUTES * 60 })
  if (row.totp_enabled_at) return { step: 'code' }
  // Not set up yet. The same QR code comes back until it is, so a page reload does not undo a scan.
  let secret = openOrNull(row.totp_secret)
  if (!secret) {
    secret = newTotpSecret()
    const { error } = await useAdminSupabase(event).from('staff_accounts').update({ totp_secret: sealSecret(secret) }).eq('id', row.id).is('totp_enabled_at', null)
    if (error) dbError(error, 'save two-step secret')
  }
  return { step: 'setup', secret, qr: renderSVG(totpLink(secret, row.email), { border: 1 }) }
}

/** Who passed the password step on this browser in the last 10 minutes, or null. */
function pendingId(event: H3Event): string | null {
  const note = openOrNull(getCookie(event, STEP_COOKIE) ?? null)
  if (!note) return null
  try {
    const { id, exp } = JSON.parse(note) as { id?: unknown; exp?: unknown }
    return typeof id === 'string' && typeof exp === 'number' && exp > Date.now() ? id : null
  } catch {
    return null
  }
}

export async function staffLogin(event: H3Event, input: z.output<typeof staffLoginSchema>): Promise<AdminLoginStep> {
  // In 15 minutes: ten tries per email from one address, thirty from one address in all. The same for every email,
  // staff or not.
  if (!await allowed(event, `staff-login-ip:${ip(event)}`, 30, 900) || !await allowed(event, `staff-login:${input.email}:${ip(event)}`, 10, 900)) {
    logSecurity(event, 'staff_login_blocked', { email: input.email, detail: { reason: 'rate_limit' } })
    throw createError({ statusCode: 429, message: TOO_MANY })
  }
  const row = await loadAccount(event, 'email', input.email)
  // The check takes the same time for an unknown email, so the answer does not give away who is staff.
  const matches = row?.password_hash ? await checkStaffPassword(input.password, row.password_hash) : await checkAgainstNothing(input.password)
  if (!row || !matches || row.status !== 'active' || !toStaff(row)) {
    logSecurity(event, 'staff_login_fail', {
      email: input.email,
      detail: { unknown: !row, inactive: !!row && row.status !== 'active' }
    })
    throw createError({ statusCode: 401, message: "That email and password don't match a staff account." })
  }
  return secondStep(event, row)
}

/** Where the person is in the login on this browser: for the login page after a reload or a password link. */
export async function staffLoginStep(event: H3Event): Promise<AdminLoginStep | null> {
  const id = pendingId(event)
  const row = id ? await loadAccount(event, 'id', id) : null
  return row?.status === 'active' ? secondStep(event, row) : null
}

/** The code from the app: the second step. The first code that works also turns two-step login on. */
export async function staffCode(event: H3Event, code: string): Promise<AdminMe> {
  const id = pendingId(event)
  if (!id) throw createError({ statusCode: 401, message: CODE_EXPIRED })
  // A million possible codes: five tries from one address and fifteen in all per account in 15 minutes leave no
  // real chance. Only someone who already knows the password gets this far.
  if (!await allowed(event, `staff-code:${id}:${ip(event)}`, 5, 900) || !await allowed(event, `staff-code:${id}`, 15, 900)) {
    const blocked = await loadAccount(event, 'id', id)
    logSecurity(event, 'staff_code_blocked', { email: blocked?.email, subject: blocked?.email ?? id, detail: { staffId: id } })
    throw createError({ statusCode: 429, message: 'Too many wrong codes. Please wait 15 minutes and try again.' })
  }
  const row = await loadAccount(event, 'id', id)
  const secret = openOrNull(row?.totp_secret ?? null)
  const staff = row?.status === 'active' && secret ? toStaff(row) : null
  if (!row || !staff || !secret) throw createError({ statusCode: 401, message: CODE_EXPIRED })

  const wrong = () => {
    logSecurity(event, 'staff_code_fail', { email: row.email, detail: { staffId: id } })
    return createError({ statusCode: 400, message: 'That code is not right. Use the newest code in the app, and check that the time on your phone is set automatically.' })
  }
  const step = checkTotp(secret, code, row.totp_last_step)
  if (step === null) throw wrong()
  // Saved only if no other login used this code or a newer one in the meantime.
  let used = useAdminSupabase(event).from('staff_accounts')
    .update({ totp_last_step: step, ...(row.totp_enabled_at ? {} : { totp_enabled_at: new Date().toISOString() }) })
    .eq('id', id).eq('totp_secret', row.totp_secret!)
  used = row.totp_last_step === null ? used.is('totp_last_step', null) : used.eq('totp_last_step', row.totp_last_step)
  const { data: saved, error } = await used.select('id')
  if (error) dbError(error, 'use two-step code')
  if (!saved?.length) throw wrong()

  deleteCookie(event, STEP_COOKIE, stepCookie)
  await endCustomerSession(event)
  await startStaffSession(event, staff.id)
  if (!row.totp_enabled_at) await logAdmin(event, staff, 'staff.two_step', staff.id, { email: staff.email })
  return toAdminMe(event, staff)
}

/** Emails a link to choose a password. The newest link is the only one that works. */
export async function sendStaffPasswordLink(event: H3Event, account: { id: string; email: string }, kind: StaffLinkKind): Promise<void> {
  const db = useAdminSupabase(event)
  const base = siteUrl(event)
  const token = newStaffToken()
  const hours = LINK_HOURS[kind]
  const { error: clearError } = await db.from('staff_password_links').delete().eq('staff_id', account.id)
  if (clearError) dbError(clearError, 'clear password links')
  const { error } = await db.from('staff_password_links').insert({
    token_hash: hashStaffToken(token), staff_id: account.id, expires_at: new Date(Date.now() + hours * 3600_000).toISOString()
  })
  if (error) dbError(error, 'save password link')
  await sendStaffPasswordEmail(event, account.email, `${base}/admin-login/reset?token=${token}`, kind, hours)
}

/** "Forgot password?": sends a link when the email is an active staff account, and says nothing either way. */
export async function staffForgot(event: H3Event, email: string): Promise<void> {
  // Three per email from one address, and ten per email in an hour so nobody's inbox can be flooded.
  if (!await allowed(event, `staff-forgot:${email}:${ip(event)}`, 3, 900) || !await allowed(event, `staff-forgot:${email}`, 10, 3600)) return
  const { data, error } = await useAdminSupabase(event).from('staff_accounts').select('id, email, status').eq('email', email).maybeSingle()
  if (error) dbError(error, 'find staff account')
  if (!data || data.status !== 'active') return
  // Sent after the answer has gone out: the form answers just as fast for an email that is not staff, and a
  // problem with the email service does not show either.
  const job = sendStaffPasswordLink(event, data, 'reset').catch(err => console.error('[staff] forgot password', (err as Error).message))
  event.waitUntil?.(job)
}

/**
 * Swaps a valid emailed link plus a new password for a changed password. When two-step login is already on, the
 * link counts as the first step only: the app code is still needed, so someone who can read the inbox alone cannot
 * get in. When it is not on yet, the link must not show the authenticator secret. The person logs in with the new
 * password, and only then sets up the app.
 */
export async function staffReset(event: H3Event, input: z.output<typeof staffResetSchema>): Promise<AdminResetResult> {
  const { data: staffId, error } = await useAdminSupabase(event).rpc('staff_use_password_link', {
    p_token_hash: hashStaffToken(input.token), p_password_hash: await hashStaffPassword(input.password)
  })
  if (error) dbError(error, 'use password link')
  const row = typeof staffId === 'string' ? await loadAccount(event, 'id', staffId) : null
  const staff = row ? toStaff(row) : null
  if (!row || !staff) {
    throw createError({ statusCode: 400, message: 'This link has expired or was already used. Please ask for a new one.' })
  }
  await logAdmin(event, staff, 'staff.password', staff.id, { email: staff.email })
  logSecurity(event, 'staff_password_reset', { email: staff.email, detail: { staffId: staff.id } })
  if (!row.totp_enabled_at) {
    // A secret shown earlier, or one this link must not reveal, cannot be used to finish setup.
    const { error: clearError } = await useAdminSupabase(event).from('staff_accounts')
      .update({ totp_secret: null, totp_last_step: null }).eq('id', row.id).is('totp_enabled_at', null)
    if (clearError) dbError(clearError, 'clear unfinished two-step secret')
    deleteCookie(event, STEP_COOKIE, stepCookie)
    return { step: 'password' }
  }
  return secondStep(event, row)
}
