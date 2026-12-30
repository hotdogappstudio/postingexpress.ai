// DataForSEO: real search volumes, rankings and backlinks. Full scans, and one cheap lookup on the free homepage check.
// Docs: https://docs.dataforseo.com/v3/

interface DfsResponse<T> { status_code: number; status_message: string; cost?: number; tasks?: { status_code: number; status_message: string; result: T[] | null }[] }

class DfsError extends Error {}

/**
 * What a keyword request is recorded as. A scan's is SEO, "Keyword data". A content reading asks for the same data
 * for AI Content (server/services/content/reading.ts), so its own is recorded under Content, as its own step.
 */
export type KeywordUsage = { section: 'seo'; step: 'keywords' } | { section: 'content'; step: 'reading_keywords' }
const SCAN_KEYWORDS: KeywordUsage = { section: 'seo', step: 'keywords' }

/** One paid request. `step` says what it is for; the cost is recorded whether or not the answer could be used. */
async function call<T>(path: string, body: unknown, step: 'keywords' | 'backlinks' | 'quick_rank' | 'rival_gap' | 'reading_keywords' | 'ai_pr_rank', section: 'seo' | 'content' = 'seo'): Promise<{ result: T | null; cost: number }> {
  const { login, password } = useRuntimeConfig().dataforseo
  if (!login || !password) throw new DfsError('DataForSEO is not connected yet.')
  const started = Date.now()
  let cost = 0
  const record = (ok: boolean, error?: unknown) => recordUsage({
    section, step, provider: 'dataforseo', model: path, costUsd: cost,
    ok, error: error ? String((error as Error)?.message ?? error) : null, ms: Date.now() - started
  })
  try {
    const res = await loggedFetch('dataforseo', `https://api.dataforseo.com/v3/${path}`, {
      method: 'POST',
      headers: { authorization: `Basic ${Buffer.from(`${login}:${password}`).toString('base64')}`, 'content-type': 'application/json' },
      body: JSON.stringify([body]),
      signal: AbortSignal.timeout(60_000)
    })
    if (res.status === 401) throw new DfsError('DataForSEO rejected the login. Use the API login and password from app.dataforseo.com/api-access.')
    if (res.status === 402) throw new DfsError('The DataForSEO account has no credit left.')
    const json = await res.json() as DfsResponse<T>
    cost = json.cost ?? 0
    const task = json.tasks?.[0]
    if (json.status_code !== 20000) throw new DfsError(json.status_message)
    if (!task || task.status_code !== 20000) {
      // 40204: the plan doesn't include this API (Backlinks needs its own subscription).
      if (task?.status_code === 40204) throw new DfsError('This needs the DataForSEO Backlinks plan.')
      throw new DfsError(task?.status_message ?? 'No result')
    }
    await record(true)
    return { result: task.result?.[0] ?? null, cost }
  } catch (err) {
    await record(false, err)
    throw err
  }
}

const reason = (err: unknown) => err instanceof DfsError ? err.message : 'Keyword data is temporarily unavailable.'

interface KeywordItem {
  keyword?: string
  keyword_info?: { search_volume?: number | null }
  keyword_properties?: { keyword_difficulty?: number | null }
  search_intent_info?: { main_intent?: string | null }
  keyword_data?: KeywordItem
  ranked_serp_element?: { serp_item?: { rank_absolute?: number; url?: string } }
}

const toRow = (i: KeywordItem): KeywordRow => {
  const k = i.keyword_data ?? i
  return {
    keyword: k.keyword ?? '',
    volume: k.keyword_info?.search_volume ?? null,
    difficulty: k.keyword_properties?.keyword_difficulty ?? null,
    intent: k.search_intent_info?.main_intent ?? null,
    rank: i.ranked_serp_element?.serp_item?.rank_absolute ?? null,
    url: i.ranked_serp_element?.serp_item?.url ?? null
  }
}

/**
 * `market` is a country and language the provider covers (see scanMarket in shared/utils/keywordMarkets.ts).
 * `rankedLimit` is how many ranked keywords the plan gets (see KEYWORD_LIMITS): no more are asked for or kept.
 * `usage`: what the two requests are recorded as. Left out: a scan's keyword data.
 */
export async function getKeywords(host: string, market: { country: string; language: string }, rankedLimit: number, usage: KeywordUsage = SCAN_KEYWORDS): Promise<{ data: KeywordData; cost: number }> {
  const target = host.replace(/^www\./, '')
  const base = { target, location_code: keywordLocationCode(market.country), language_code: market.language }
  const [ranked, ideas] = await Promise.allSettled([
    call<{ items?: KeywordItem[] }>('dataforseo_labs/google/ranked_keywords/live', { ...base, limit: rankedLimit, order_by: ['keyword_data.keyword_info.search_volume,desc'] }, usage.step, usage.section),
    call<{ items?: KeywordItem[] }>('dataforseo_labs/google/keywords_for_site/live', { ...base, limit: KEYWORD_IDEAS, include_subdomains: true }, usage.step, usage.section)
  ])
  if (ranked.status === 'rejected' && ideas.status === 'rejected') {
    return { data: { available: false, reason: reason(ranked.reason), ranked: [], ideas: [], rankedLimit }, cost: 0 }
  }
  const pick = (r: typeof ranked) => r.status === 'fulfilled' ? (r.value.result?.items ?? []).map(toRow).filter(k => k.keyword) : []
  const cost = [ranked, ideas].reduce((sum, r) => sum + (r.status === 'fulfilled' ? r.value.cost : 0), 0)
  return { data: { available: true, ranked: pick(ranked).slice(0, rankedLimit), ideas: pick(ideas).slice(0, KEYWORD_IDEAS), rankedLimit }, cost }
}

/**
 * How many of a website's ranked keywords the free homepage check reads. The most searched one alone was often a
 * piece of the business's name ("be a" for Beaba), so the check reads this many and shows the ones about what the
 * business sells (see quickRank in quick.ts).
 */
export const QUICK_RANK_ROWS = 100

/**
 * One Labs call for the free homepage check: the keywords the website ranks for on Google, most searched first.
 * Cost is tagged `quick_rank` so Marketing/Costs can separate it from full-scan keyword pulls. Never throws: an
 * empty list when nothing ranks or the provider is down.
 */
export async function getQuickRankedKeywords(host: string, market: { country: string; language: string }): Promise<{ rows: KeywordRow[]; cost: number }> {
  const target = host.replace(/^www\./, '')
  try {
    const res = await call<{ items?: KeywordItem[] }>(
      'dataforseo_labs/google/ranked_keywords/live',
      { target, location_code: keywordLocationCode(market.country), language_code: market.language, limit: QUICK_RANK_ROWS, order_by: ['keyword_data.keyword_info.search_volume,desc'] },
      'quick_rank'
    )
    return { rows: (res.result?.items ?? []).map(toRow).filter(k => k.keyword && k.rank != null && k.rank > 0), cost: res.cost }
  } catch (err) {
    console.warn('[quick-rank]', target, reason(err))
    return { rows: [], cost: 0 }
  }
}

interface GapItem {
  keyword_data?: KeywordItem
  /** The rival's result on Google for this keyword. */
  first_domain_serp_element?: { rank_absolute?: number; url?: string } | null
}

/**
 * Competitor gap: for each competitor given as a website address, the keywords it is found for on Google's first
 * two pages and `host` is not found for at all (see shared/utils/rivalGap.ts for the rules). One request per rival,
 * in the same market as the scan's keywords; about US$0.014 each with RIVAL_GAP_ROWS rows (measured on
 * 28 December 2026: US$0.012 a request and US$0.00012 a row). Nothing is asked when no website address was named.
 * Never throws: `available: false` when every lookup failed, with the provider's words in `reason`.
 */
export async function getRivalGap(host: string, market: { country: string; language: string }, competitors: readonly string[]): Promise<{ data: RivalGapData; cost: number }> {
  const target = host.replace(/^www\./, '')
  const { sites, named } = rivalSites(competitors, target)
  const measuredAt = new Date().toISOString()
  if (!sites.length) return { data: { available: true, rivals: [], skipped: named, rows: [], measuredAt }, cost: 0 }
  const asked = await Promise.allSettled(sites.map(rival => call<{ items?: GapItem[] | null }>(
    'dataforseo_labs/google/domain_intersection/live',
    {
      target1: rival, target2: target, location_code: keywordLocationCode(market.country), language_code: market.language,
      // false: what the first website is found for and the second is not.
      intersections: false, item_types: ['organic'], limit: RIVAL_GAP_ROWS,
      filters: [['first_domain_serp_element.rank_absolute', '<=', RIVAL_GAP_MAX_RANK]],
      order_by: ['keyword_data.keyword_info.search_volume,desc']
    },
    'rival_gap'
  )))
  const found: { rival: string; rows: RivalGapRow[] }[] = []
  const failed: string[] = []
  let cost = 0
  let why = ''
  asked.forEach((r, i) => {
    const rival = sites[i]!
    if (r.status === 'rejected') {
      failed.push(rival)
      why ||= reason(r.reason)
      console.warn('[rival-gap]', rival, reason(r.reason))
      return
    }
    cost += r.value.cost
    found.push({
      rival,
      rows: (r.value.result?.items ?? []).map((i): RivalGapRow => {
        const k = toRow(i)
        return { keyword: k.keyword, volume: k.volume, intent: k.intent, rival, rank: i.first_domain_serp_element?.rank_absolute ?? 0, url: i.first_domain_serp_element?.url ?? null }
      })
    })
  })
  const skipped = [...named, ...failed]
  if (!found.length) return { data: { available: false, reason: why, rivals: [], skipped, rows: [], measuredAt }, cost }
  return { data: { available: true, rivals: found.map(f => f.rival), skipped, rows: rivalGapRows(found), measuredAt }, cost }
}

export async function getBacklinks(host: string): Promise<{ data: BacklinkData; cost: number }> {
  const target = host.replace(/^www\./, '')
  const empty: BacklinkData = { available: false, backlinks: null, referringDomains: null, rank: null, brokenBacklinks: null, nofollowShare: null, anchors: [], topDomains: [] }
  try {
    const summary = await call<{ backlinks?: number; referring_domains?: number; rank?: number; broken_backlinks?: number; referring_links_attributes?: Record<string, number> }>(
      'backlinks/summary/live', { target, include_subdomains: true }, 'backlinks')
    const [anchors, domains] = await Promise.allSettled([
      call<{ items?: { anchor?: string; backlinks?: number }[] }>('backlinks/anchors/live', { target, limit: 10, order_by: ['backlinks,desc'] }, 'backlinks'),
      call<{ items?: { domain?: string; backlinks?: number; rank?: number }[] }>('backlinks/referring_domains/live', { target, limit: 10, order_by: ['rank,desc'] }, 'backlinks')
    ])
    const s = summary.result
    const total = s?.backlinks ?? 0
    return {
      cost: summary.cost + [anchors, domains].reduce((sum, r) => sum + (r.status === 'fulfilled' ? r.value.cost : 0), 0),
      data: {
        available: true,
        backlinks: s?.backlinks ?? 0,
        referringDomains: s?.referring_domains ?? 0,
        rank: s?.rank ?? null,
        brokenBacklinks: s?.broken_backlinks ?? null,
        nofollowShare: total ? Math.round((s?.referring_links_attributes?.nofollow ?? 0) / total * 100) : null,
        anchors: anchors.status === 'fulfilled' ? (anchors.value.result?.items ?? []).map(a => ({ anchor: a.anchor || '(no text)', backlinks: a.backlinks ?? 0 })) : [],
        topDomains: domains.status === 'fulfilled' ? (domains.value.result?.items ?? []).map(d => ({ domain: d.domain ?? '', backlinks: d.backlinks ?? 0, rank: d.rank ?? null })) : []
      }
    }
  } catch (err) {
    return { data: { ...empty, reason: err instanceof DfsError ? err.message : 'Backlink data is temporarily unavailable.' }, cost: 0 }
  }
}

/**
 * One domain's DataForSEO rank, for an AI PR citation source. Never throws: null when DataForSEO is not connected,
 * the Backlinks plan is missing, or the lookup fails. The citation is still kept.
 */
export async function getDomainRank(domain: string): Promise<number | null> {
  const target = domain.replace(/^www\./, '')
  if (!target) return null
  try {
    const summary = await call<{ rank?: number }>('backlinks/summary/live', { target, include_subdomains: true }, 'ai_pr_rank')
    return typeof summary.result?.rank === 'number' ? summary.result.rank : null
  } catch (err) {
    console.warn('[ai-pr] domain rank', target, (err as Error).message)
    return null
  }
}
