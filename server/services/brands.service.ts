import type { H3Event } from 'h3'
import { filledParts } from '../../shared/utils/brandBrain'
import { getAccount } from './account.service'

/**
 * The brands of an account's workspace (supabase/migrations/20270219000100_brands.sql). Callers check the member's
 * permission first. Every read and write names the workspace of the person who asks, so a brand id from another
 * account is simply "not found".
 */

const COLUMNS = 'id, name, website, description, archived_at, created_at'
/** The same with how far its Brand Brain is filled in. */
export const BRAND_COLUMNS = `${COLUMNS}, brand_profiles(audience, tones, voice_notes, samples), brand_facts(count), brand_rules(count), brand_markets(count)`
interface BrandProfileParts { audience: string; tones: string[]; voice_notes: string; samples: string[] }
export interface BrandRow {
  id: string; name: string; website: string | null; description: string; archived_at: string | null; created_at: string
  /** One row at most, or none yet. The database gives it in a list, because its key to `brands` has two columns. */
  brand_profiles?: BrandProfileParts[]
  brand_facts?: { count: number }[]
  brand_rules?: { count: number }[]
  brand_markets?: { count: number }[]
}
/** A row read without its Brand Brain (the answer to a change) says that no part is filled in: the page then loads the list again. */
export function toBrand(r: BrandRow): Brand {
  const profile = r.brand_profiles?.[0]
  return {
    id: r.id, name: r.name, website: r.website, description: r.description, archivedAt: r.archived_at, createdAt: r.created_at,
    parts: filledParts({
      audience: profile?.audience ?? '', tones: profile?.tones ?? [], voiceNotes: profile?.voice_notes ?? '', samples: profile?.samples ?? [],
      facts: r.brand_facts?.[0]?.count ?? 0, rules: r.brand_rules?.[0]?.count ?? 0, markets: r.brand_markets?.[0]?.count ?? 0
    })
  }
}

/** The account's one workspace. The database makes it together with the account. */
export async function workspaceId(event: H3Event, accountId: string): Promise<string> {
  const { data, error } = await useAdminSupabase(event).from('workspaces').select('id').eq('account_id', accountId).single()
  if (error) dbError(error, 'load workspace')
  return data!.id as string
}

/**
 * How many brands can be in use at once. For now it is the number of websites of the plan: PostingExpress has no
 * prices of its own yet, and when it does, this is the one place to change.
 */
async function brandPlan(event: H3Event, ws: Workspace): Promise<{ limit: number; name: string }> {
  const account = await getAccount(event, ws)
  return { limit: account.siteLimit, name: account.planName }
}

export const brandNotFound = () => createError({ statusCode: 404, message: 'Brand not found.' })
const sameName = (name: string) => sayError(409, 'You already have a brand called {name}.', { name })
const noRoom = (plan: { limit: number; name: string }) => plan.limit > 1
  ? sayError(403, 'Your {name} plan includes {limit} brands. Archive one or upgrade to add more.', { name: plan.name, limit: plan.limit })
  : sayError(403, 'Your {name} plan includes {limit} brand. Archive it or upgrade to add more.', { name: plan.name, limit: plan.limit })

/** Every brand of the account, the archived ones included, oldest first. Read as the customer, so the database checks the seat too. */
export async function listBrands(event: H3Event, ws: Workspace): Promise<BrandList> {
  const [id, plan] = await Promise.all([workspaceId(event, ws.accountId), brandPlan(event, ws)])
  const { data, error } = await useServerSupabase(event).from('brands').select(BRAND_COLUMNS).eq('workspace_id', id).order('created_at')
  if (error) dbError(error, 'list brands')
  return { brands: (data as unknown as BrandRow[]).map(toBrand), limit: plan.limit }
}

export async function addBrand(event: H3Event, ws: Workspace, input: BrandInput): Promise<Brand> {
  const [id, plan] = await Promise.all([workspaceId(event, ws.accountId), brandPlan(event, ws)])
  const { data, error } = await useAdminSupabase(event).rpc('add_brand', {
    p_workspace: id, p_name: input.name, p_website: input.website, p_description: input.description, p_by: ws.user.id, p_limit: plan.limit
  })
  if (error?.message === 'brand_limit') throw noRoom(plan)
  if (error?.code === '23505') throw sameName(input.name)
  if (error) dbError(error, 'add brand')
  return toBrand((data as BrandRow[])[0]!)
}

export async function updateBrand(event: H3Event, ws: Workspace, brandId: string, input: BrandInput): Promise<Brand> {
  const { data, error } = await useAdminSupabase(event).from('brands')
    .update({ name: input.name, website: input.website, description: input.description, updated_at: new Date().toISOString() })
    .eq('id', brandId).eq('workspace_id', await workspaceId(event, ws.accountId)).select(COLUMNS).maybeSingle()
  if (error?.code === '23505') throw sameName(input.name)
  if (error) dbError(error, 'update brand')
  if (!data) throw brandNotFound()
  return toBrand(data as BrandRow)
}

/** Puts a brand away. Nothing of it is deleted. Archiving it twice keeps the first date. */
export async function archiveBrand(event: H3Event, ws: Workspace, brandId: string): Promise<Brand> {
  const db = useAdminSupabase(event)
  const id = await workspaceId(event, ws.accountId)
  const now = new Date().toISOString()
  const { error } = await db.from('brands').update({ archived_at: now, updated_at: now }).eq('id', brandId).eq('workspace_id', id).is('archived_at', null)
  if (error) dbError(error, 'archive brand')
  const { data, error: readError } = await db.from('brands').select(COLUMNS).eq('id', brandId).eq('workspace_id', id).maybeSingle()
  if (readError) dbError(readError, 'load brand')
  if (!data) throw brandNotFound()
  return toBrand(data as BrandRow)
}

/** Brings an archived brand back, when the plan has room and no brand in use took its name. */
export async function restoreBrand(event: H3Event, ws: Workspace, brandId: string): Promise<Brand> {
  const [id, plan] = await Promise.all([workspaceId(event, ws.accountId), brandPlan(event, ws)])
  const db = useAdminSupabase(event)
  const { data, error } = await db.rpc('restore_brand', { p_workspace: id, p_id: brandId, p_limit: plan.limit })
  if (error?.message === 'brand_limit') throw noRoom(plan)
  if (error?.code === '23505') {
    const { data: brand } = await db.from('brands').select('name').eq('id', brandId).eq('workspace_id', id).maybeSingle()
    throw sameName((brand?.name as string | undefined) ?? '')
  }
  if (error) dbError(error, 'restore brand')
  const row = (data as BrandRow[])[0]
  if (!row) throw brandNotFound()
  return toBrand(row)
}
