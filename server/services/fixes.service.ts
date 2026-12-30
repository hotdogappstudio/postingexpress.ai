import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'

// `accountId` is the account owner's id (see server/utils/workspace.ts). Callers check the member's permission first.

async function requireOwnSite(event: H3Event, accountId: string, domain: string): Promise<void> {
  const { data, error } = await useServerSupabase(event)
    .from('sites').select('id').eq('user_id', accountId).eq('domain', domain).maybeSingle()
  if (error) dbError(error, 'load site')
  if (!data) throw createError({ statusCode: 404, message: 'Website not found.' })
}

/**
 * Whether this person has agreed to the warning above the code fixes of this website, in the wording shown today.
 * A warning that was reworded since is asked again.
 */
export async function hasCodeConsent(event: H3Event, ws: Workspace, domain: string): Promise<CodeConsent> {
  const { data, error } = await useServerSupabase(event)
    .from('site_code_consent').select('agreed_at, wording')
    .eq('user_id', ws.accountId).eq('domain', domain).eq('agreed_by', ws.user.id).maybeSingle()
  if (error) dbError(error, 'load code consent')
  const agreed = data?.wording === CODE_WARNING_VERSION
  return { agreed, agreedAt: agreed ? data!.agreed_at : null }
}

/** Records that this person read the warning and typed the word. `language`: the one they read it in. */
export async function saveCodeConsent(event: H3Event, ws: Workspace, domain: string, language: string): Promise<CodeConsent> {
  await requireOwnSite(event, ws.accountId, domain)
  const { data, error } = await useAdminSupabase(event).from('site_code_consent')
    .upsert({ user_id: ws.accountId, domain, agreed_by: ws.user.id, agreed_at: new Date().toISOString(), wording: CODE_WARNING_VERSION, language })
    .select('agreed_at').single()
  if (error) dbError(error, 'save code consent')
  return { agreed: true, agreedAt: data.agreed_at }
}

export async function listFixStatus(event: H3Event, accountId: string, domain: string): Promise<FixStatus[]> {
  const { data, error } = await useServerSupabase(event)
    .from('site_fix_status').select('fix_key, done_at').eq('user_id', accountId).eq('domain', domain)
  if (error) dbError(error, 'list fix status')
  return data.map(r => ({ key: r.fix_key, doneAt: r.done_at }))
}

export async function setFixStatus(event: H3Event, ws: Workspace, domain: string, key: string, done: boolean): Promise<FixStatus | null> {
  await requireOwnSite(event, ws.accountId, domain)
  const db = useAdminSupabase(event).from('site_fix_status')
  if (!done) {
    const { error } = await db.delete().eq('user_id', ws.accountId).eq('domain', domain).eq('fix_key', key)
    if (error) dbError(error, 'clear fix status')
    return null
  }
  const { data, error } = await db
    .upsert({ user_id: ws.accountId, domain, fix_key: key, done_by: ws.user.id, done_at: new Date().toISOString() })
    .select('fix_key, done_at').single()
  if (error) dbError(error, 'save fix status')
  return { key: data.fix_key, doneAt: data.done_at }
}
