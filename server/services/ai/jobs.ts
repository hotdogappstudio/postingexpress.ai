import type { H3Event } from 'h3'
import { BRAND_AI_LIMITS, type BrandAiKind } from '../../../shared/utils/brandAi'
import { brandNotFound } from '../brands.service'
import { AiUnavailableError } from './openrouter'

/**
 * The jobs the AI does for a brand (`brand_ai_jobs`): each one is counted against the month's limit before it starts,
 * runs after the answer to the browser has been sent, and always ends as "done" or "failed".
 */

export interface AiJobRow {
  id: string; brand_id: string; workspace_id: string; kind: BrandAiKind; status: 'running' | 'done' | 'failed'; units: number
  result: Record<string, unknown>; error: string | null; created_at: string; finished_at: string | null
}
export const AI_JOB_COLUMNS = 'id, brand_id, workspace_id, kind, status, units, result, error, created_at, finished_at'

/** The AI cannot be asked until its key is filled in (NUXT_OPENROUTER_API_KEY). */
export const aiReady = (event?: H3Event) => !!useRuntimeConfig(event).openrouterApiKey
export const aiNotReady = () => createError({ statusCode: 503, message: 'The AI is not switched on yet. Please try again later.' })

export async function startAiJob(event: H3Event, brand: { id: string; workspace: string }, kind: BrandAiKind, about: Record<string, unknown> = {}, units = 1): Promise<AiJobRow> {
  if (!aiReady(event)) throw aiNotReady()
  const limit = BRAND_AI_LIMITS[kind]
  const { data, error } = await useAdminSupabase(event).rpc('start_brand_ai_job', { p_workspace: brand.workspace, p_brand: brand.id, p_kind: kind, p_units: units, p_limit: limit, p_about: about })
  if (error?.message === 'no_brand') throw brandNotFound()
  if (error?.message === 'ai_busy') throw createError({ statusCode: 409, message: 'The AI is still working on this. Please wait until it is done.' })
  if (error?.message === 'ai_limit') throw sayError(429, 'You have used this {limit} times this month. It opens again on the 1st.', { limit })
  if (error) dbError(error, 'start AI job')
  return (data as AiJobRow[])[0]!
}

/** How many units the account has used this month. */
export async function aiUsed(event: H3Event, workspace: string, kind: BrandAiKind): Promise<number> {
  const now = new Date()
  const { data, error } = await useAdminSupabase(event).from('brand_ai_jobs').select('units').eq('workspace_id', workspace).eq('kind', kind).neq('status', 'failed')
    .gte('created_at', new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString())
  if (error) dbError(error, 'count AI jobs')
  return data!.reduce((n, r) => n + (r.units as number), 0)
}

/** An error whose sentence may be shown to the customer as it is. */
export class SayToCustomer extends Error {}

/**
 * Runs the job without letting the browser wait for it. Whatever goes wrong, the job is closed with a sentence for
 * the customer, and the reason is in the log.
 */
export function runAiJob(event: H3Event, job: AiJobRow, owner: { accountId: string; feature: 'brand_reading' | 'post_product' | 'post_ideas' | 'posts' | 'post_picture' }, work: () => Promise<void>): void {
  const running = withUsage({ accountId: owner.accountId, feature: owner.feature, refKind: 'brand_job', refId: job.id }, work).catch(async (err: Error) => {
    console.error(`[brand-ai] ${job.kind} ${job.id}:`, err.message, err.cause ?? '')
    const said = err instanceof SayToCustomer ? err.message
      : err instanceof AiUnavailableError ? phrase('The AI is not available right now. Please try again later.')
        : phrase('Something went wrong while the AI was working. Please try again.')
    const { error } = await useAdminSupabase().from('brand_ai_jobs').update({ status: 'failed', finished_at: new Date().toISOString(), error: said }).eq('id', job.id).eq('status', 'running')
    if (error) console.error(`[brand-ai] ${job.id} could not be closed:`, error.message)
  })
  event.waitUntil?.(running)
}
