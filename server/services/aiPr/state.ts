import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import type { AiPrOpportunity, AiPrState } from '../../../shared/types/aiPr'
import type { AiPrActionType, AiPrSendMethod, AiPrSourceType, AiPrStatus } from '../../../shared/utils/aiPr'
import { captureFromLastScan } from './capture'
import { aiPrDbError } from './db'
import { aiPrUsage, planForAccount, siteForAiPr } from './quota'

const ENGINE_NAMES: Record<string, string> = {
  chatgpt: 'ChatGPT', gemini: 'Gemini', deepseek: 'DeepSeek', perplexity: 'Perplexity',
  claude: 'Claude', meta: 'Meta AI', grok: 'Grok'
}

export async function getAiPrState(event: H3Event, ws: Workspace, domain: string): Promise<AiPrState> {
  const site = await siteForAiPr(event, ws, domain)
  const { plan, unlimited } = await planForAccount(ws.accountId)
  await captureFromLastScan(site.id, ws.accountId, site.domain, plan, unlimited)

  const db = useAdminSupabase(event)
  const [{ data: scans, error: scanError }, { data: sources, error: sourceError }, { data: opps, error: oppError }] = await Promise.all([
    db.from('scans').select('id, report, status').eq('site_id', site.id).eq('status', 'done').order('created_at', { ascending: false }).limit(8),
    db.from('ai_citation_sources').select('*').eq('site_id', site.id),
    db.from('pr_opportunities').select('*').eq('site_id', site.id).order('priority_score', { ascending: false })
  ])
  if (scanError) dbError(scanError, 'load AI PR scans')
  if (sourceError) aiPrDbError(sourceError, 'load citation sources')
  if (oppError) aiPrDbError(oppError, 'load opportunities')
  const scanned = (scans ?? []).length > 0
  const hasAiCheck = (scans ?? []).some(s => !!(s.report as { visibility?: unknown } | null)?.visibility)
  const sourceById = new Map((sources ?? []).map(s => [s.id as string, s]))
  // Asked for by website, through the opportunity each belongs to. A list of every opportunity's id in the address
  // grows with the website: past a few hundred gaps the address is too long to be accepted, and the tab fails.
  const [{ data: drafts, error: draftError }, { data: checks, error: checkError }] = (opps ?? []).length
    ? await Promise.all([
      db.from('pr_outreach_drafts').select('*, pr_opportunities!inner(site_id)').eq('pr_opportunities.site_id', site.id).order('created_at', { ascending: false }),
      db.from('mention_checks').select('*, pr_opportunities!inner(site_id)').eq('pr_opportunities.site_id', site.id).order('checked_at', { ascending: false })
    ])
    : [{ data: [], error: null }, { data: [], error: null }]
  if (draftError) aiPrDbError(draftError, 'load outreach drafts')
  if (checkError) aiPrDbError(checkError, 'load mention checks')

  const draftByOpp = new Map<string, NonNullable<typeof drafts>[number]>()
  for (const d of drafts ?? []) if (!draftByOpp.has(d.opportunity_id as string)) draftByOpp.set(d.opportunity_id as string, d)
  const checkByOpp = new Map<string, NonNullable<typeof checks>[number]>()
  for (const c of checks ?? []) if (!checkByOpp.has(c.opportunity_id as string)) checkByOpp.set(c.opportunity_id as string, c)

  const opportunities: AiPrOpportunity[] = (opps ?? []).map((o) => {
    const source = sourceById.get(o.source_id as string)
    const draft = draftByOpp.get(o.id as string)
    const check = checkByOpp.get(o.id as string)
    return {
      id: o.id as string,
      url: (source?.url as string) ?? '',
      domain: (source?.domain as string) ?? '',
      sourceType: (source?.source_type as AiPrSourceType) ?? 'editorial',
      language: (source?.language as string) ?? 'English',
      citationCount: Number(source?.ai_citation_count ?? 0),
      enginesCiting: ((source?.engines_citing as string[]) ?? []).map(id => ENGINE_NAMES[id] ?? id),
      competitorsFound: (source?.competitors_found as string[]) ?? [],
      brandPresent: !!source?.brand_present,
      domainRank: (source?.domain_rank as number | null) ?? null,
      lastSeenAt: (source?.last_seen_at as string) ?? o.updated_at as string,
      priorityScore: Number(o.priority_score ?? 0),
      actionType: o.action_type as AiPrActionType,
      contactName: (o.contact_name as string | null) ?? null,
      contactEmail: (o.contact_email as string | null) ?? null,
      submissionUrl: (o.submission_url as string | null) ?? null,
      status: o.status as AiPrStatus,
      draft: draft ? {
        id: draft.id as string,
        language: draft.language as string,
        subject: draft.subject as string,
        body: draft.body as string,
        sendMethod: draft.send_method as AiPrSendMethod,
        approvedByUser: !!draft.approved_by_user,
        sentAt: (draft.sent_at as string | null) ?? null,
        followUpAt: (draft.follow_up_at as string | null) ?? null
      } : null,
      lastCheck: check ? {
        checkedAt: check.checked_at as string,
        httpStatus: (check.http_status as number | null) ?? null,
        brandMentioned: !!check.brand_mentioned,
        hasBacklink: !!check.has_backlink,
        linkRel: (check.link_rel as string | null) ?? null,
        aiScoreBefore: (check.ai_score_before as number | null) ?? null,
        aiScoreAfter: (check.ai_score_after as number | null) ?? null
      } : null
    }
  })

  const live = opportunities.filter(o => o.status !== 'dismissed')
  return {
    scanned,
    hasAiCheck,
    summary: {
      gaps: live.filter(o => o.status === 'open' || o.status === 'drafted').length,
      draftsReady: live.filter(o => o.status === 'drafted' && o.draft).length,
      mentionsEarned: opportunities.filter(o => o.status === 'listed' || o.lastCheck?.brandMentioned).length,
      backlinksVerified: opportunities.filter(o => o.lastCheck?.hasBacklink).length
    },
    quotas: await aiPrUsage(ws.accountId, site.id, plan, unlimited),
    opportunities
  }
}
