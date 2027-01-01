import type { H3Event } from 'h3'
import { campaignTitle, COPIED_POST, MAX_CAMPAIGN_TEMPLATES, type CampaignIdea, type PostNetwork } from '../../shared/utils/campaigns'
import { brandInUse } from './brandBrain.service'
import { withAddresses, type PictureRow } from './brandPictures.service'
import { workspaceId } from './brands.service'

/**
 * Campaigns kept as templates (supabase/migrations/20270228000100_campaign_templates.sql). The same rules as
 * campaigns.service.ts: callers check the permission, and every query names the workspace of the person who asks.
 */

interface TemplateRow { id: string; brand_id: string; title: string; created_at: string; content: { brief: string; link: string | null; picture: string | null; idea: CampaignIdea | null; posts: { network: PostNetwork }[] }; brands: { name: string } | { name: string }[] }
const templateGone = () => createError({ statusCode: 404, message: 'This template is no longer there. Please refresh the page.' })

/** Templates of archived brands are left out: nothing can be started from them. */
export async function listTemplates(event: H3Event, ws: Workspace): Promise<CampaignTemplate[]> {
  const workspace = await workspaceId(event, ws.accountId)
  const db = useServerSupabase(event)
  const { data, error } = await db.from('campaign_templates').select('id, brand_id, title, created_at, content, brands!inner(name, archived_at)').eq('workspace_id', workspace).is('brands.archived_at', null).order('created_at', { ascending: false }).limit(MAX_CAMPAIGN_TEMPLATES)
  if (error) dbError(error, 'load templates')
  const rows = data as unknown as TemplateRow[]
  const ids = [...new Set(rows.flatMap(r => r.content.picture ?? []))]
  const pictures = ids.length ? await db.from('brand_pictures').select('id, path, width, height, source').in('id', ids).eq('workspace_id', workspace) : null
  if (pictures?.error) dbError(pictures.error, 'load template pictures')
  const url = new Map((await withAddresses((pictures?.data ?? []) as PictureRow[])).map(p => [p.id, p.url]))
  return rows.map(r => ({
    id: r.id, title: r.title, brandId: r.brand_id, brandName: [r.brands].flat()[0]!.name, brief: r.content.brief, link: r.content.link, pictureUrl: url.get(r.content.picture ?? '') ?? null,
    networks: [...new Set(r.content.posts.map(p => p.network))], posts: r.content.posts.length, promotional: r.content.idea?.type === 'promotional', createdAt: r.created_at
  }))
}

export async function saveTemplate(event: H3Event, ws: Workspace, id: string, title: string): Promise<void> {
  const workspace = await workspaceId(event, ws.accountId)
  const { data, error } = await useAdminSupabase(event).from('campaigns').select('brand_id').eq('id', id).eq('workspace_id', workspace).maybeSingle()
  if (error) dbError(error, 'load campaign')
  if (!data) throw createError({ statusCode: 404, message: 'Campaign not found.' })
  const brand = await brandInUse(event, ws, data.brand_id as string)
  const { error: saveError } = await useAdminSupabase(event).rpc('save_campaign_template', { p_workspace: brand.workspace, p_campaign: id, p_title: title, p_limit: MAX_CAMPAIGN_TEMPLATES, p_by: ws.user.id })
  if (saveError?.message === 'templates_full') throw sayError(409, 'You can keep up to {limit} templates. Delete one to save another.', { limit: MAX_CAMPAIGN_TEMPLATES })
  if (saveError?.message === 'no_campaign') throw createError({ statusCode: 404, message: 'Campaign not found.' })
  if (saveError) dbError(saveError, 'save template')
}

async function templateInUse(event: H3Event, ws: Workspace, id: string) {
  const workspace = await workspaceId(event, ws.accountId)
  const { data, error } = await useAdminSupabase(event).from('campaign_templates').select('id, title, brand_id, content').eq('id', id).eq('workspace_id', workspace).maybeSingle()
  if (error) dbError(error, 'load template')
  if (!data) throw templateGone()
  return { workspace, template: data as Pick<TemplateRow, 'id' | 'title' | 'brand_id' | 'content'> }
}

/** A new campaign from a template. What it is about can be changed first; the rest is changed on its own page. */
export async function startFromTemplate(event: H3Event, ws: Workspace, id: string, input: { brief: string; link: string | null; posts: boolean }): Promise<{ id: string; title: string; name: string }> {
  const { template } = await templateInUse(event, ws, id)
  const brand = await brandInUse(event, ws, template.brand_id)
  const title = (input.brief !== template.content.brief && campaignTitle(input.brief)) || template.title
  const { data, error } = await useAdminSupabase(event).rpc('use_campaign_template', { p_workspace: brand.workspace, p_template: template.id, p_title: title, p_brief: input.brief, p_link: input.link, p_posts: input.posts, p_doubt: COPIED_POST, p_by: ws.user.id })
  if (error?.message === 'no_template') throw templateGone()
  if (error) dbError(error, 'use template')
  return { id: data as string, title, name: brand.name }
}

/** Campaigns that were started from it stay. */
export async function removeTemplate(event: H3Event, ws: Workspace, id: string): Promise<{ title: string }> {
  const { workspace, template } = await templateInUse(event, ws, id)
  const { error } = await useAdminSupabase(event).from('campaign_templates').delete().eq('id', template.id).eq('workspace_id', workspace)
  if (error) dbError(error, 'remove template')
  return { title: template.title }
}
