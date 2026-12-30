import { findBacklink, pageMentionsBrand } from '../../../shared/utils/aiPr'
import { loadSetup } from '../contentSetup.service'
import { fetchPublicPage } from './pages'

const CRON_BUDGET_MS = 45_000
const MANUAL_BUDGET_MS = 20_000
const VERIFY_CONCURRENCY = 5
const CRON_BATCH = 80

async function latestGeoScore(siteId: string): Promise<number | null> {
  const { data, error } = await useAdminSupabase().from('scans').select('scores').eq('site_id', siteId).eq('status', 'done')
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (error) dbError(error, 'load AI PR geo score')
  const scores = data?.scores as { geo?: number } | null
  return typeof scores?.geo === 'number' ? scores.geo : null
}

async function scoreWhenSent(opportunityId: string, siteId: string): Promise<number | null> {
  const { data, error } = await useAdminSupabase().from('mention_checks').select('ai_score_before').eq('opportunity_id', opportunityId)
    .order('checked_at', { ascending: true }).limit(1).maybeSingle()
  if (error) dbError(error, 'load first mention check')
  if (typeof data?.ai_score_before === 'number') return data.ai_score_before
  return latestGeoScore(siteId)
}

async function markChecked(opportunityId: string) {
  const { error } = await useAdminSupabase().from('pr_opportunities')
    .update({ last_checked_at: new Date().toISOString() }).eq('id', opportunityId)
  if (error) dbError(error, 'save last check time')
}

/** Re-fetch one opportunity marked as sent. Promotes it to listed when the brand is on the page. */
export async function verifyOpportunity(opportunityId: string, strict = false): Promise<{ listed: boolean }> {
  const db = useAdminSupabase()
  const { data: opportunity, error } = await db.from('pr_opportunities').select('id, site_id, source_id, status').eq('id', opportunityId).maybeSingle()
  if (error) {
    if (strict) dbError(error, 'load opportunity to verify')
    return { listed: false }
  }
  if (!opportunity || opportunity.status !== 'sent') return { listed: false }
  const { data: site, error: siteError } = await db.from('sites').select('id, domain').eq('id', opportunity.site_id).maybeSingle()
  const { data: source, error: sourceError } = await db.from('ai_citation_sources').select('url').eq('id', opportunity.source_id).maybeSingle()
  if (siteError || sourceError) {
    if (strict) dbError(siteError || sourceError, 'load page to verify')
    await markChecked(opportunity.id).catch(() => {})
    return { listed: false }
  }
  if (!site || !source) {
    await markChecked(opportunity.id).catch(() => {})
    return { listed: false }
  }
  const setup = await loadSetup(db, site.id).catch(() => null)
  const brand = setup?.brief?.coreProduct || setup?.profile?.suggestedCoreProduct || site.domain
  const page = await fetchPublicPage(source.url)
  const html = page?.html ?? ''
  const mentioned = html ? pageMentionsBrand(html, brand, site.domain) : false
  const link = html ? findBacklink(html, site.domain) : { hasBacklink: false, linkRel: null }
  const before = await scoreWhenSent(opportunity.id, site.id)
  const after = await latestGeoScore(site.id)
  const { error: checkError } = await db.from('mention_checks').insert({
    opportunity_id: opportunity.id,
    http_status: page?.status ?? null,
    brand_mentioned: mentioned,
    has_backlink: link.hasBacklink,
    link_rel: link.linkRel,
    ai_score_before: before,
    ai_score_after: after
  })
  if (checkError) {
    if (strict) dbError(checkError, 'save mention check')
    console.warn('[ai-pr] mention check', checkError.message)
  }
  await markChecked(opportunity.id)
  if (mentioned) {
    const { error: listedError } = await db.from('pr_opportunities').update({ status: 'listed', updated_at: new Date().toISOString() }).eq('id', opportunity.id)
    if (listedError && strict) dbError(listedError, 'mark opportunity listed')
    await db.from('ai_citation_sources').update({ brand_present: true }).eq('id', opportunity.source_id)
    return { listed: true }
  }
  return { listed: false }
}

async function runPool(ids: string[], deadline: number, strict: boolean): Promise<{ checked: number; listed: number }> {
  let listed = 0
  let checked = 0
  let next = 0
  const workers = Array.from({ length: Math.min(VERIFY_CONCURRENCY, ids.length) }, async () => {
    while (next < ids.length && Date.now() < deadline) {
      const id = ids[next++]!
      try {
        const result = await verifyOpportunity(id, strict)
        checked++
        if (result.listed) listed++
      } catch (err) {
        if (strict) throw err
        console.warn('[ai-pr] verify', id, (err as Error).message)
        checked++
      }
    }
  })
  await Promise.all(workers)
  return { checked, listed }
}

/** Weekly job: sent pages that have waited longest, in small parallel batches, inside a time budget. */
export async function verifySentOpportunities(): Promise<{ checked: number; listed: number }> {
  const db = useAdminSupabase()
  const { data, error } = await db.from('pr_opportunities').select('id').eq('status', 'sent')
    .order('last_checked_at', { ascending: true, nullsFirst: true }).limit(CRON_BATCH)
  if (error) {
    console.warn('[ai-pr] verify list', error.message)
    return { checked: 0, listed: 0 }
  }
  return runPool((data ?? []).map(row => row.id as string), Date.now() + CRON_BUDGET_MS, false)
}

export async function verifySiteSent(siteId: string): Promise<{ checked: number; listed: number }> {
  const { data, error } = await useAdminSupabase().from('pr_opportunities').select('id').eq('site_id', siteId).eq('status', 'sent')
    .order('last_checked_at', { ascending: true, nullsFirst: true })
  if (error) dbError(error, 'list sent pages to check')
  return runPool((data ?? []).map(row => row.id as string), Date.now() + MANUAL_BUDGET_MS, true)
}
