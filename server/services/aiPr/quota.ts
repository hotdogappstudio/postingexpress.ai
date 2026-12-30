import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import { AI_PR_LIMITS, monthStartUtc, type AiPrLimits } from '../../../shared/utils/aiPr'
import { isPlanId, type PlanId } from '../../../shared/utils/plans'
import { siteByDomain } from '../sites.service'
import { aiPrDbError } from './db'

export async function planForAccount(accountId: string): Promise<{ plan: PlanId; unlimited: boolean }> {
  const { data, error } = await useAdminSupabase().from('subscriptions').select('plan').eq('user_id', accountId).maybeSingle()
  if (error) dbError(error, 'load AI PR plan')
  return { plan: isPlanId(data?.plan) ? data.plan : 'starter', unlimited: await isUnlimitedAccount(accountId) }
}

function quotaOf(used: number, limit: number | null): { used: number; limit: number | null; left: number | null } {
  if (limit == null) return { used, limit: null, left: null }
  return { used, limit, left: Math.max(0, limit - used) }
}

function limitsFor(plan: PlanId, unlimited: boolean): AiPrLimits {
  return unlimited ? { gaps: null, directoryKits: null, drafts: 10_000, tracked: 10_000 } : AI_PR_LIMITS[plan]
}

export async function aiPrUsage(accountId: string, siteId: string, plan: PlanId, unlimited: boolean) {
  const db = useAdminSupabase()
  const month = monthStartUtc()
  const limits = limitsFor(plan, unlimited)
  const { data: sites, error: siteError } = await db.from('sites').select('id').eq('user_id', accountId)
  if (siteError) dbError(siteError, 'list AI PR sites')
  const ids = (sites ?? []).map(s => s.id as string)
  const siteIds = ids.length ? ids : [siteId]
  const [{ count: gaps, error: gapError }, { data: uses, error: useError }, { count: tracked, error: trackError }] = await Promise.all([
    db.from('pr_opportunities').select('id', { count: 'exact', head: true }).in('site_id', siteIds).gte('created_at', month),
    db.from('ai_pr_quota_uses').select('id, kind').eq('account_id', accountId).gte('created_at', month),
    db.from('pr_opportunities').select('id', { count: 'exact', head: true }).in('site_id', siteIds).in('status', ['sent', 'listed'])
  ])
  if (gapError) aiPrDbError(gapError, 'count AI PR gaps')
  if (useError) aiPrDbError(useError, 'count AI PR drafts')
  if (trackError) aiPrDbError(trackError, 'count AI PR tracked pages')
  const rows = uses ?? []
  const kits = rows.filter(r => r.kind === 'directoryKits').length
  const pitches = rows.filter(r => r.kind === 'drafts').length
  return {
    plan,
    gaps: quotaOf(gaps ?? 0, limits.gaps),
    directoryKits: quotaOf(kits, limits.directoryKits),
    drafts: quotaOf(pitches, limits.drafts),
    tracked: quotaOf(tracked ?? 0, limits.tracked)
  }
}

function capMessage(kind: 'directoryKits' | 'drafts' | 'tracked' | 'gaps', cap: number) {
  if (kind === 'directoryKits') throw sayError(429, 'Your plan includes {cap} directory kits a month, and you have used them all.', { cap })
  if (kind === 'drafts') throw sayError(429, 'Your plan includes {cap} outreach drafts a month, and you have used them all.', { cap })
  if (kind === 'gaps') throw sayError(429, 'Your plan includes {cap} citation gaps a month, and you have used them all.', { cap })
  throw sayError(429, 'Your plan includes {cap} tracked URLs at a time, and you have used them all.', { cap })
}

/** Records one Prepare outreach / Prepare again. False when the monthly cap is already used. */
export async function takeDraftUse(accountId: string, opportunityId: string, kind: 'directoryKits' | 'drafts', plan: PlanId, unlimited: boolean) {
  const limits = limitsFor(plan, unlimited)
  const cap = unlimited ? null : kind === 'directoryKits' ? limits.directoryKits : limits.drafts
  const { data, error } = await useAdminSupabase().rpc('ai_pr_take_draft', {
    p_account: accountId,
    p_kind: kind,
    p_cap: cap,
    p_since: monthStartUtc(),
    p_opportunity: opportunityId
  })
  if (error) aiPrDbError(error, 'take AI PR draft quota')
  if (data !== true) capMessage(kind, cap ?? 0)
}

export async function claimTracked(accountId: string, opportunityId: string, plan: PlanId, unlimited: boolean) {
  const cap = unlimited ? null : AI_PR_LIMITS[plan].tracked
  const { data, error } = await useAdminSupabase().rpc('ai_pr_claim_tracked', {
    p_account: accountId,
    p_opportunity: opportunityId,
    p_cap: cap
  })
  if (error) aiPrDbError(error, 'take AI PR tracked quota')
  if (data !== true) capMessage('tracked', cap ?? 0)
}

export async function openGap(input: {
  accountId: string | null
  siteId: string
  sourceId: string
  score: number
  action: string
  plan: PlanId
  unlimited?: boolean
}): Promise<string | null> {
  const cap = input.unlimited || !input.accountId ? null : AI_PR_LIMITS[input.plan].gaps
  const { data, error } = await useAdminSupabase().rpc('ai_pr_open_gap', {
    p_account: input.accountId,
    p_site: input.siteId,
    p_source: input.sourceId,
    p_score: input.score,
    p_action: input.action,
    p_cap: cap,
    p_since: monthStartUtc()
  })
  if (error) throw error
  return (data as string | null) ?? null
}

export async function opportunityForAccount(event: H3Event, ws: Workspace, opportunityId: string) {
  const db = useAdminSupabase(event)
  const { data: opportunity, error } = await db.from('pr_opportunities')
    .select('id, site_id, source_id, priority_score, action_type, contact_name, contact_email, submission_url, status')
    .eq('id', opportunityId).maybeSingle()
  if (error) dbError(error, 'load opportunity')
  if (!opportunity) throw createError({ statusCode: 404, message: 'Opportunity not found.' })
  const { data: site, error: siteError } = await db.from('sites').select('id, domain, user_id').eq('id', opportunity.site_id).maybeSingle()
  if (siteError) dbError(siteError, 'load opportunity site')
  if (!site || site.user_id !== ws.accountId) throw createError({ statusCode: 404, message: 'Opportunity not found.' })
  const { data: source, error: sourceError } = await db.from('ai_citation_sources')
    .select('id, url, domain, source_type, language, ai_citation_count, engines_citing, competitors_found, brand_present, domain_rank, last_seen_at')
    .eq('id', opportunity.source_id).maybeSingle()
  if (sourceError) dbError(sourceError, 'load citation source')
  if (!source) throw createError({ statusCode: 404, message: 'Opportunity not found.' })
  return { site: { id: site.id as string, domain: site.domain as string }, opportunity, source }
}

export async function siteForAiPr(event: H3Event, ws: Workspace, domain: string) {
  return siteByDomain(event, ws.accountId, domain)
}
