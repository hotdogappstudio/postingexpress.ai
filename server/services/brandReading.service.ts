import type { H3Event } from 'h3'
import { BRAND_AI_LIMITS, type BrandSuggestionKind } from '../../shared/utils/brandAi'
import { MAX_BRAND_FACTS } from '../../shared/utils/brandBrain'
import { findInWebsite } from './ai/brandReader'
import { AI_JOB_COLUMNS, aiReady, aiUsed, runAiJob, SayToCustomer, startAiJob, type AiJobRow } from './ai/jobs'
import { readWebsite, WebsiteUnreadable } from './ai/websiteText'
import { brandInUse } from './brandBrain.service'
import { brandNotFound, workspaceId } from './brands.service'

/**
 * Filling in the Brand Brain from the brand's website. The AI only suggests: nothing it found is used anywhere until
 * the owner has said yes to it. The same rules about who may reach what as brandBrain.service.ts.
 */

interface SuggestionRow { id: string; kind: BrandSuggestionKind; title: string; details: string; source_url: string | null; quote: string; read_on: string }

/** A reading that takes longer than this was cut off (the database closes it for good at the next start). */
const STUCK_MS = 20 * 60_000

export async function getReading(event: H3Event, ws: Workspace, brandId: string): Promise<BrandReading> {
  const db = useServerSupabase(event)
  const workspace = await workspaceId(event, ws.accountId)
  // The job is read before what it found: the other way round, one that ends in between is "done" without its result.
  const job = await db.from('brand_ai_jobs').select(AI_JOB_COLUMNS).eq('brand_id', brandId).eq('workspace_id', workspace).eq('kind', 'website').order('created_at', { ascending: false }).limit(1).maybeSingle()
  const [brand, found, used] = await Promise.all([
    db.from('brands').select('id').eq('id', brandId).eq('workspace_id', workspace).maybeSingle(),
    db.from('brand_suggestions').select('id, kind, title, details, source_url, quote, read_on').eq('brand_id', brandId).eq('workspace_id', workspace).order('position'),
    aiUsed(event, workspace, 'website')
  ])
  for (const answer of [brand, job, found]) if (answer.error) dbError(answer.error, 'load website reading')
  if (!brand.data) throw brandNotFound()
  const last = job.data as AiJobRow | null
  const stuck = last?.status === 'running' && Date.now() - Date.parse(last.created_at) > STUCK_MS
  return {
    ready: aiReady(event), left: Math.max(0, BRAND_AI_LIMITS.website - used), limit: BRAND_AI_LIMITS.website,
    last: last && {
      status: stuck ? 'failed' : last.status, at: last.finished_at ?? last.created_at, website: String(last.result.website ?? ''), pages: Array.isArray(last.result.pages) ? last.result.pages.length : 0,
      error: stuck ? phrase('This took too long and was stopped. Please try again.') : last.error
    },
    suggestions: (found.data as SuggestionRow[]).map(s => ({ id: s.id, kind: s.kind, title: s.title, details: s.details, sourceUrl: s.source_url, quote: s.quote, readOn: s.read_on }))
  }
}

export async function startReading(event: H3Event, ws: Workspace, brandId: string): Promise<{ name: string; website: string }> {
  const brand = await brandInUse(event, ws, brandId)
  if (!brand.website) throw createError({ statusCode: 409, message: 'Add the website of this brand in Basics first.' })
  const website = brand.website
  const language = uiLanguage(requestUiLanguage(event))?.name ?? 'English'
  const job = await startAiJob(event, brand, 'website', { website })
  runAiJob(event, job, { accountId: ws.accountId, feature: 'brand_reading' }, async () => {
    const db = useAdminSupabase()
    const pages = await readWebsite(website).catch((err: Error) => { throw err instanceof WebsiteUnreadable ? new SayToCustomer(err.message, { cause: err.cause }) : err })
    const { data: known, error } = await db.from('brand_facts').select('title').eq('brand_id', brand.id)
    if (error) throw new Error(error.message)
    const found = await findInWebsite(brand.name, language, pages, known.map(f => f.title as string))
    if (!found.length) throw new SayToCustomer(phrase('We read your website but found nothing we could be sure about. You can fill in the parts by hand.'))
    const { error: saveError } = await db.rpc('finish_brand_reading', { p_job: job.id, p_found: found, p_result: { pages: pages.map(p => p.url) } })
    if (saveError) throw new Error(saveError.message)
  })
  return { name: brand.name, website }
}

/** The owner says yes: the suggestions become part of the Brand Brain. */
export async function acceptSuggestions(event: H3Event, ws: Workspace, brandId: string, ids: string[]): Promise<{ name: string; count: number }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).rpc('accept_brand_suggestions', { p_workspace: brand.workspace, p_brand: brand.id, p_ids: ids, p_limit: MAX_BRAND_FACTS })
  if (error?.message === 'no_brand') throw brandNotFound()
  if (error?.message === 'brain_limit') throw sayError(409, 'A brand can hold {limit} products and facts. Remove one to add another.', { limit: MAX_BRAND_FACTS })
  if (error) dbError(error, 'accept suggestions')
  if (!data) throw createError({ statusCode: 404, message: 'These suggestions are no longer there. Please refresh the page.' })
  return { name: brand.name, count: data as number }
}

/** The owner says no: they are gone, and nothing else changes. */
export async function dismissSuggestions(event: H3Event, ws: Workspace, brandId: string, ids: string[]): Promise<{ name: string; count: number }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).from('brand_suggestions').delete().in('id', ids).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).select('id')
  if (error) dbError(error, 'dismiss suggestions')
  return { name: brand.name, count: data!.length }
}
