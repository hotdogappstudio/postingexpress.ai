import { createHash, randomBytes } from 'node:crypto'
import type { User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { z } from 'zod'
import { MODULE_IDS, entitlementsOf } from '../../shared/utils/entitlements'
import { memberSeats, newSeatMarks, type PlanSeats } from '../../shared/utils/planCover'
import { loadCover, planRooms, seatPatch, type AccountCover } from './cover.service'
import { clearReviewFiles } from './reviews'

const INVITE_DAYS = 7
const MEMBER_COLUMNS = 'id, email, name, role, permissions, status, invite_expires_at, created_at'

interface MemberRow {
  id: string; email: string; name: string | null; role: string; permissions: string[]
  status: 'invited' | 'active' | 'disabled'; invite_expires_at: string | null; created_at: string
}

/** On a plan sold before the modules everyone uses every plan. */
const EVERY_SEAT: PlanSeats = { scan: true, content: true, social: true }

/** `seats`: the plans the person has a seat in (see seatsOf). Left out where nobody reads them (a person who was just removed). */
const toMember = (r: MemberRow, seats: PlanSeats = EVERY_SEAT): TeamMember => ({
  id: r.id, email: r.email, name: r.name, role: r.role as RoleId,
  permissions: r.role === 'owner' ? ALL_PERMISSIONS : r.permissions.filter(isPermission),
  status: r.status, inviteExpiresAt: r.status === 'invited' ? r.invite_expires_at : null, createdAt: r.created_at,
  seats
})

// ---------- Seats per plan ----------
// On an account sold in modules a plan has as many seats as its own size, the owner always has one in each, and
// the owner ticks who else uses it (the rules: shared/utils/planCover.ts). The account as a whole still has as many
// people as its largest size allows (seatLimitFor).

const teamCover = (event: H3Event, accountId: string) => loadCover(useAdminSupabase(event), accountId, { event, people: true })
/** The plans one person has a seat in. Everyone has every plan on an account sold before the modules. */
const seatsOf = (cover: AccountCover, id: string): PlanSeats =>
  (cover.account.modules ? memberSeats(cover.account, cover.members, cover.unlimited).get(id) : null) ?? EVERY_SEAT

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
const newToken = () => randomBytes(32).toString('base64url')
const inviteExpiry = () => new Date(Date.now() + INVITE_DAYS * 86400_000).toISOString()

/** Seats in use: people who are active plus invites waiting to be accepted. Turned-off seats are free. */
export async function countSeats(event: H3Event, accountId: string): Promise<number> {
  const { count, error } = await useAdminSupabase(event).from('account_members')
    .select('id', { count: 'exact', head: true }).eq('account_id', accountId).in('status', ['active', 'invited'])
  if (error) dbError(error, 'count seats')
  return count ?? 0
}

export async function seatLimitFor(event: H3Event, accountId: string): Promise<number> {
  const { data, error } = await useAdminSupabase(event).from('subscriptions').select('plan').eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load plan')
  if (await isUnlimitedAccount(accountId, event)) return UNLIMITED
  // How many people an account can have follows the largest size it holds.
  return PLANS[entitlementsOf(data).account].seatLimit
}

export async function getTeam(event: H3Event, accountId: string): Promise<TeamState> {
  const [{ data, error }, seatLimit, cover] = await Promise.all([
    useAdminSupabase(event).from('account_members').select(MEMBER_COLUMNS).eq('account_id', accountId).order('created_at'),
    seatLimitFor(event, accountId),
    teamCover(event, accountId)
  ])
  if (error) dbError(error, 'list team')
  const members = (data as MemberRow[]).map(r => toMember(r, seatsOf(cover, r.id)))
  // Each plan the account holds, with the people who use it against the seats its size has.
  const rooms = planRooms(cover).seats
  const plans = cover.account.modules
    ? MODULE_IDS.flatMap((module) => {
        const room = rooms[module]
        return room ? [{ module, used: room.used, limit: room.limit }] : []
      })
    : []
  return { seatLimit, seatsUsed: members.filter(m => m.status !== 'disabled').length, members, plans }
}

async function assertRoom(event: H3Event, accountId: string) {
  const [used, limit, { data: sub, error }] = await Promise.all([
    countSeats(event, accountId), seatLimitFor(event, accountId),
    useAdminSupabase(event).from('subscriptions').select('status, cancel_at_period_end, pending_plan, pending_from').eq('user_id', accountId).maybeSingle()
  ])
  if (error) dbError(error, 'load plan')
  if (used >= limit) {
    throw limit > 1
      ? sayError(403, 'All {limit} seats on your plan are in use. Upgrade your plan or turn off a team member to free a seat.', { limit })
      : sayError(403, 'All {limit} seat on your plan are in use. Upgrade your plan or turn off a team member to free a seat.', { limit })
  }
  // A smaller plan starts at the renewal (see planChangeWaits): the team must still fit inside it on that day.
  const coming = comingPlan(sub)
  if (coming && limit !== UNLIMITED && used >= PLANS[coming].seatLimit) {
    throw sayError(403, 'Your plan is set to change to {name}, which has no room for another team member. Keep your current plan on the Plan & billing page first.', { name: PLANS[coming].name })
  }
}

const inviteLink = (event: H3Event, token: string) =>
  `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}/join/${token}`

export async function inviteMember(event: H3Event, ws: Workspace, input: z.output<typeof inviteSchema>): Promise<InviteResult> {
  await assertRoom(event, ws.accountId)
  const db = useAdminSupabase(event)
  const token = newToken()
  const permissions = input.role === 'custom' || input.role === 'admin' ? input.permissions : ROLES[input.role].permissions
  // A plan with no seat left: the person is invited without it, and the inviter is told which plan they cannot
  // use yet (`noSeat`). Nothing is read or written about plans on an account sold before the modules.
  const cover = await teamCover(event, ws.accountId)
  const marks = cover.account.modules ? newSeatMarks(cover.account, cover.members, cover.unlimited) : null
  const { data, error } = await db.from('account_members').insert({
    account_id: ws.accountId, email: input.email, role: input.role, status: 'invited',
    permissions: input.role === 'admin' ? ALL_PERMISSIONS : permissions,
    invite_token_hash: hashToken(token), invite_expires_at: inviteExpiry(), invited_by: ws.user.id,
    ...(marks ? { use_scan: marks.use_scan, use_content: marks.use_content, use_social: marks.use_social } : {})
  }).select(MEMBER_COLUMNS).single()
  if (error?.code === '23505') {
    throw sayError(409, '{email} already has a seat or an account. Use a different email.', { email: input.email })
  }
  if (error) dbError(error, 'invite member')
  const seats: PlanSeats = marks
    ? { scan: cover.account.scan !== null && marks.use_scan, content: cover.account.content !== null && marks.use_content, social: cover.account.social !== null && marks.use_social }
    : EVERY_SEAT
  return { member: toMember(data as MemberRow, seats), link: inviteLink(event, token), noSeat: marks?.full ?? [] }
}

async function loadMember(event: H3Event, accountId: string, id: string): Promise<MemberRow> {
  const { data, error } = await useAdminSupabase(event).from('account_members')
    .select(MEMBER_COLUMNS).eq('id', id).eq('account_id', accountId).maybeSingle()
  if (error) dbError(error, 'load member')
  if (!data) throw createError({ statusCode: 404, message: 'Team member not found.' })
  return data as MemberRow
}

const notOwner = (m: MemberRow) => {
  if (m.role === 'owner') throw createError({ statusCode: 403, message: 'The super admin cannot be changed or removed.' })
}

/** A fresh one-time link for a waiting invite. The old link stops working. */
export async function renewInvite(event: H3Event, accountId: string, id: string): Promise<InviteResult> {
  const member = await loadMember(event, accountId, id)
  if (member.status !== 'invited') throw createError({ statusCode: 409, message: 'This person has already joined.' })
  const token = newToken()
  const { data, error } = await useAdminSupabase(event).from('account_members')
    .update({ invite_token_hash: hashToken(token), invite_expires_at: inviteExpiry() }).eq('id', id).select(MEMBER_COLUMNS).single()
  if (error) dbError(error, 'renew invite')
  return { member: toMember(data as MemberRow, seatsOf(await teamCover(event, accountId), id)), link: inviteLink(event, token), noSeat: [] }
}

export async function updateMember(event: H3Event, accountId: string, id: string, input: z.output<typeof updateMemberSchema>): Promise<TeamMember> {
  const member = await loadMember(event, accountId, id)
  notOwner(member)

  const patch: Record<string, unknown> = {}
  if (input.role) {
    patch.role = input.role
    // Presets bring their own permissions; Admin and Custom use the ticked boxes.
    patch.permissions = input.role === 'admin' ? ALL_PERMISSIONS
      : input.role === 'custom' ? (input.permissions ?? member.permissions)
        : ROLES[input.role].permissions
  } else if (input.permissions) {
    patch.permissions = input.permissions
    patch.role = roleFor(input.permissions)
  }
  const cover = await teamCover(event, accountId)
  if (input.status && input.status !== member.status) {
    if (member.status === 'invited') throw createError({ statusCode: 409, message: 'Remove the invite instead.' })
    if (input.status === 'active') {
      await assertRoom(event, accountId)
      // Turned on again: the person keeps the plans that still have a seat. A plan that filled up while they were
      // off is unticked, so nobody else loses their seat to them.
      if (cover.account.modules) {
        const marks = newSeatMarks(cover.account, cover.members, cover.unlimited, cover.members.find(m => m.id === id))
        for (const module of marks.full) patch[module === 'scan' ? 'use_scan' : module === 'content' ? 'use_content' : 'use_social'] = false
      }
    }
    patch.status = input.status
  }
  // The tick boxes of the team page: which plans the person has a seat in. Checked against the seats of each plan.
  // (On a plan sold before the modules everyone uses every plan: there is nothing to tick.)
  if (input.use && cover.account.modules) Object.assign(patch, seatPatch(cover, id, input.use))

  const db = useAdminSupabase(event)
  if (Object.keys(patch).length) {
    const { error } = await db.from('account_members').update(patch).eq('id', id).eq('account_id', accountId)
    if (error) dbError(error, 'update member')
  }
  return toMember(await loadMember(event, accountId, id), seatsOf(await teamCover(event, accountId), id))
}

/** Removes the seat, and the login too when the person had joined, so nothing is left behind. */
export async function removeMember(event: H3Event, accountId: string, id: string): Promise<TeamMember> {
  const { data: row, error: loadErr } = await useAdminSupabase(event).from('account_members')
    .select(`${MEMBER_COLUMNS}, user_id`).eq('id', id).eq('account_id', accountId).maybeSingle()
  if (loadErr) dbError(loadErr, 'load member')
  if (!row) throw createError({ statusCode: 404, message: 'Team member not found.' })
  const member = row as unknown as MemberRow & { user_id: string | null }
  notOwner(member)

  const db = useAdminSupabase(event)
  if (member.user_id) {
    // Deleting the login also deletes the seat (cascade) and ends any open session.
    const { error } = await db.auth.admin.deleteUser(member.user_id)
    if (error) dbError(error, 'delete member login')
    // Their review of us went with the login; the pictures and video it had are removed too.
    await clearReviewFiles(event, member.user_id)
  } else {
    const { error } = await db.from('account_members').delete().eq('id', id)
    if (error) dbError(error, 'remove invite')
  }
  return toMember(member)
}

// ---------- Accepting an invite ----------

async function findInvite(event: H3Event, token: string) {
  const { data, error } = await useAdminSupabase(event).from('account_members')
    .select('id, account_id, email, role, permissions, invite_expires_at')
    .eq('invite_token_hash', hashToken(token)).eq('status', 'invited').maybeSingle()
  if (error) dbError(error, 'find invite')
  if (!data || !data.invite_expires_at || new Date(data.invite_expires_at).getTime() < Date.now()) {
    throw createError({ statusCode: 404, message: 'This invite link is not valid any more. Ask the account owner for a new one.' })
  }
  return data
}

export async function inviteInfo(event: H3Event, token: string): Promise<InviteInfo> {
  const invite = await findInvite(event, token)
  const [{ data: settings }, { data: owner }] = await Promise.all([
    useAdminSupabase(event).from('account_settings').select('business_name').eq('account_id', invite.account_id).maybeSingle(),
    useAdminSupabase(event).from('account_members').select('email').eq('account_id', invite.account_id).eq('role', 'owner').maybeSingle()
  ])
  return {
    email: invite.email,
    accountName: settings?.business_name || owner?.email || 'your team',
    role: invite.role as MemberRoleId
  }
}

/** Creates the login for an invited person, joins them to the account and signs them in. */
export async function acceptInvite(event: H3Event, token: string, input: z.output<typeof joinSchema>): Promise<User> {
  const invite = await findInvite(event, token)
  const db = useAdminSupabase(event)

  const { data: created, error: createErr } = await db.auth.admin.createUser({
    email: invite.email, password: input.password, email_confirm: true,
    user_metadata: { full_name: input.name, invited_to: invite.account_id },
    app_metadata: { password_chosen: true }
  })
  if (createErr) {
    if (createErr.code === 'email_exists' || createErr.status === 422) {
      throw createError({ statusCode: 409, message: 'This email already has an account. Ask the account owner to invite a different email.' })
    }
    if (createErr.code === 'weak_password') throw createError({ statusCode: 422, message: 'Please choose a stronger password.' })
    console.error('[join]', createErr.message)
    throw createError({ statusCode: 500, message: 'We could not create your login. Please try again.' })
  }

  const { error } = await db.from('account_members').update({
    user_id: created.user.id, name: input.name, status: 'active', invite_token_hash: null, invite_expires_at: null
  }).eq('id', invite.id).eq('status', 'invited')
  if (error) {
    await db.auth.admin.deleteUser(created.user.id)
    dbError(error, 'accept invite')
  }

  const { data, error: signInErr } = await useServerSupabase(event).auth.signInWithPassword({ email: invite.email, password: input.password })
  if (signInErr || !data.user) throw createError({ statusCode: 500, message: 'You have joined. Please log in.' })
  return data.user
}

// ---------- Plan changes ----------

/** A plan can only be chosen if the account's websites and team already fit inside it. */
export async function assertFitsPlan(event: H3Event, accountId: string, plan: PlanId): Promise<void> {
  const target = PLANS[plan]
  const [{ count: sites, error }, seats] = await Promise.all([
    useAdminSupabase(event).from('sites').select('id', { count: 'exact', head: true }).eq('user_id', accountId),
    countSeats(event, accountId)
  ])
  if (error) dbError(error, 'count sites')
  if ((sites ?? 0) > target.siteLimit) {
    const fit = { name: target.name, limit: target.siteLimit, sites: sites ?? 0, extra: (sites ?? 0) - target.siteLimit }
    throw target.siteLimit > 1
      ? sayError(409, '{name} includes {limit} websites, and you have {sites}. Remove {extra} first.', fit)
      : sayError(409, '{name} includes {limit} website, and you have {sites}. Remove {extra} first.', fit)
  }
  if (seats > target.seatLimit) {
    const extra = seats - target.seatLimit
    const fit = { name: target.name, limit: target.seatLimit, seats, extra }
    // One sentence for each mix of "seat/seats" and "team member/team members", so every language gets a whole sentence.
    if (target.seatLimit > 1) {
      throw extra > 1
        ? sayError(409, '{name} includes {limit} seats, and {seats} are in use. Remove or turn off {extra} team members first.', fit)
        : sayError(409, '{name} includes {limit} seats, and {seats} are in use. Remove or turn off {extra} team member first.', fit)
    }
    throw extra > 1
      ? sayError(409, '{name} includes {limit} seat, and {seats} are in use. Remove or turn off {extra} team members first.', fit)
      : sayError(409, '{name} includes {limit} seat, and {seats} are in use. Remove or turn off {extra} team member first.', fit)
  }
}
