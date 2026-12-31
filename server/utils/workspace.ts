import type { User } from '@supabase/supabase-js'
import type { H3Event } from 'h3'

/**
 * Who is asking and for which account. `accountId` is the super admin's user id, and it is the
 * `user_id` of every row the account owns, so team members read and write the owner's data.
 */
export interface Workspace {
  user: User
  accountId: string
  role: RoleId
  isOwner: boolean
  permissions: Permission[]
  can: (permission: Permission) => boolean
}

declare module 'h3' {
  interface H3EventContext {
    workspace?: Workspace
  }
}

const OFF = phrase('Your access to this account has been turned off. Ask the account owner.')
const SUSPENDED = phrase('This account has been suspended. Please contact help@postingexpress.ai.')

/** The person's seat, checked against the database on every request so a turned-off seat stops working at once. */
export async function requireWorkspace(event: H3Event, user: User): Promise<Workspace> {
  if (event.context.workspace?.user.id === user.id) return event.context.workspace

  const { data, error } = await useAdminSupabase(event).from('account_members')
    .select('account_id, role, permissions, status').eq('user_id', user.id).maybeSingle()
  if (error) dbError(error, 'load seat')
  if (data?.status === 'disabled') throw createError({ statusCode: 403, message: OFF })
  if (data && data.status !== 'active') throw createError({ statusCode: 403, message: 'This invite has not been accepted yet.' })

  // No seat row means an account made before teams existed: it owns itself.
  const accountId: string = data?.account_id ?? user.id
  // Staff can suspend an account from the admin area. That locks out its owner and everyone on its team at once.
  const { data: suspended } = await useAdminSupabase(event).from('account_suspensions').select('account_id').eq('account_id', accountId).maybeSingle()
  if (suspended) throw createError({ statusCode: 403, message: SUSPENDED })

  const role = (data?.role ?? 'owner') as RoleId
  const isOwner = role === 'owner'
  const permissions = isOwner ? ALL_PERMISSIONS : (data!.permissions as string[]).filter(isPermission)
  const workspace: Workspace = {
    user, accountId, role, isOwner, permissions,
    can: permission => isOwner || permissions.includes(permission)
  }
  return (event.context.workspace = workspace)
}

/**
 * Requires a logged-in team member. Pass a permission to also require it, or `'owner'` for the
 * things only the super admin can do (team, seats).
 */
export async function requireMember(event: H3Event, need?: Permission | 'owner'): Promise<Workspace> {
  const ws = await requireWorkspace(event, await requireUser(event))
  if (need === 'owner' && !ws.isOwner) {
    throw createError({ statusCode: 403, message: 'Only the account owner can do this.' })
  }
  if (need && need !== 'owner' && !ws.can(need)) {
    throw createError({ statusCode: 403, message: 'You do not have permission to do this. Ask the account owner to allow it.' })
  }
  return ws
}

/**
 * Writes one row to the customer activity log (`audit_log`). Safe to call from background jobs that have no
 * request or Workspace (scans). Never throws: a failed insert is only logged to the console.
 */
export async function recordAccountActivity(
  accountId: string,
  opts: { action: string; detail?: string; actorId?: string | null; actorEmail?: string | null }
): Promise<void> {
  const { error } = await useAdminSupabase().from('audit_log').insert({
    account_id: accountId,
    actor_id: opts.actorId ?? null,
    actor_email: opts.actorEmail ?? null,
    action: opts.action,
    detail: opts.detail ?? ''
  })
  if (error) console.error('[activity]', error.message)
}

/** Records who did what, shown in Settings → Activity. Never blocks the action itself. */
export async function logActivity(event: H3Event, ws: Workspace, action: string, detail = ''): Promise<void> {
  await recordAccountActivity(ws.accountId, {
    action,
    detail,
    actorId: ws.user.id,
    actorEmail: ws.user.email ?? null
  })
}
