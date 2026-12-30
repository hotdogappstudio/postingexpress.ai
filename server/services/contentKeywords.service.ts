import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import { siteByDomain } from './sites.service'
import { READING_WAIT_FOR_KEYWORDS } from '../../shared/utils/contentReading'
import { reportSize } from '../../shared/utils/entitlements'
import { accountSizes, contentSize } from './contentSetup.service'
import { openReading } from './content/reading'
import { readingToUse, type ReadingSource } from './content/readingStore'

/**
 * The keyword picker in the content section. It shows the same data as the keyword section of the dashboard: the keywords
 * the website already ranks for (measured by DataForSEO) and the AI keyword plan from the latest full scan. The owner
 * ticks which ones the next articles should be about, and can hide the ones that don't fit.
 * Both lists are as long as the account's plan allows (see KEYWORD_LIMITS), like everywhere else the report is read.
 * The owner can also type keywords of their own. Those are saved per website and carry no measurements.
 */

/** Keywords of their own an owner can save for one website. */
const MAX_CUSTOM = 100

const level = (difficulty: number | null): ContentKeyword['level'] => difficulty == null ? null : difficulty < 35 ? 'easy' : difficulty < 60 ? 'medium' : 'hard'
/** "konny 背帶" and "konny背帶" are the same search, so spacing is ignored when merging and matching. */
const key = (k: string) => k.toLowerCase().replace(/\s+/g, '')

export async function listContentKeywords(event: H3Event, ws: Workspace, domain: string): Promise<ContentKeywordList> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const [scans, setup, used, sizes] = await Promise.all([
    db.from('scans').select('report').eq('user_id', ws.accountId).eq('domain', domain).eq('status', 'done').not('report', 'is', null).order('created_at', { ascending: false }).limit(1),
    db.from('site_content_profiles').select('dismissed_keywords, custom_keywords').eq('site_id', site.id).maybeSingle(),
    db.from('articles').select('keyword, keywords').eq('site_id', site.id),
    accountSizes(db, ws.accountId)
  ])
  if (scans.error) dbError(scans.error, 'load keywords')
  if (setup.error) dbError(setup.error, 'load keyword choices')
  const stored = scans.data?.[0]?.report as ScanReport | undefined
  // A website AI Content works on without SEO & GEO Scan has a content reading instead (see content/reading.ts):
  // its keywords are shown when no full scan is newer, and the page is told where the reading stands. Opening the
  // picker is one of the moments its first reading is started. Every other website gets null twice, and the rest
  // of this function is as it was.
  const opened = await openReading(event, ws.accountId, site.id)
  const reading = opened.state
  let read: ReadingSource | null = null
  if (opened.reading?.head?.ai_at) {
    const full = await db.from('scans').select('created_at').eq('user_id', ws.accountId).eq('domain', domain).eq('status', 'done')
      .not('report->analysis->>seo', 'is', null).order('created_at', { ascending: false }).limit(1)
    if (full.error) dbError(full.error, 'load keyword plan')
    read = await readingToUse(db, opened.reading, full.data?.[0]?.created_at as string | undefined, contentSize(sizes))
  }
  if (!stored && !read) return { available: false, keywords: [], dismissed: [], reading }
  // A scan report is read at the size of SEO & GEO Scan, here as everywhere else.
  const plan = reportSize(sizes)
  const report = read ? null : reportForPlan(stored!, plan)
  const ranked = read ? read.keywords.ranked : report!.keywords?.ranked ?? []
  // The ranked keywords are the newest scan's. The keyword plan is only written by a full scan: after a quick scan
  // (Autopilot's monthly check-up, the "Quick refresh" button) it is read from the newest scan that has one, so the
  // picker does not lose its plan keywords until the next full scan.
  let planned = read ? read.analysis.seo?.keywords ?? [] : report!.analysis?.seo?.keywords ?? []
  if (!read && !stored!.analysis?.seo) {
    // `->>` (as text), not `->`: a scan without a plan stores `seo: null`, and the database only counts that as
    // missing in its text form.
    const earlier = await db.from('scans').select('report').eq('user_id', ws.accountId).eq('domain', domain).eq('status', 'done')
      .not('report->analysis->>seo', 'is', null).order('created_at', { ascending: false }).limit(1)
    if (earlier.error) dbError(earlier.error, 'load keyword plan')
    const withPlan = earlier.data?.[0]?.report as ScanReport | undefined
    if (withPlan?.analysis?.seo) planned = reportForPlan(withPlan, plan).analysis?.seo?.keywords ?? []
  }

  const taken = new Set<string>()
  for (const r of (used.data ?? []) as { keyword: string | null; keywords: string[] | null }[]) {
    for (const k of [...(r.keywords ?? []), ...(r.keyword ? [r.keyword] : [])]) taken.add(key(k))
  }

  const merged = new Map<string, ContentKeyword>()
  for (const k of ranked) {
    merged.set(key(k.keyword), {
      keyword: k.keyword, volume: k.volume, difficulty: k.difficulty, level: level(k.difficulty), intent: k.intent, rank: k.rank,
      language: null, landingPage: k.url, source: 'ranked', used: taken.has(key(k.keyword))
    })
  }
  for (const k of planned) {
    const have = merged.get(key(k.keyword))
    if (have) {
      have.language = have.language ?? k.language
      have.intent = have.intent ?? k.intent
      have.volume = have.volume ?? k.volume
      continue
    }
    merged.set(key(k.keyword), {
      keyword: k.keyword, volume: k.volume, difficulty: null, level: null, intent: k.intent, rank: null,
      language: k.language, landingPage: k.landingPage, source: 'plan', used: taken.has(key(k.keyword))
    })
  }
  // The owner's own keywords come first, the newest on top. One the scan also found stays the scan's row, with its numbers.
  const own: ContentKeyword[] = []
  for (const k of [...((setup.data?.custom_keywords ?? []) as string[])].reverse()) {
    if (merged.has(key(k)) || own.some(o => key(o.keyword) === key(k))) continue
    own.push({ keyword: k, volume: null, difficulty: null, level: null, intent: null, rank: null, language: null, landingPage: null, source: 'custom', used: taken.has(key(k)) })
  }
  const keywords = [...own, ...[...merged.values()].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1))]
  return { available: true, keywords, dismissed: setup.data?.dismissed_keywords ?? [], reading }
}

/**
 * Saves a keyword the owner typed into the picker, or takes it out again. Returns the fresh list, and the keyword as the
 * list spells it: typing one the scan already found (spacing and capitals ignored) adds no second row, it only un-hides it.
 */
export async function setCustomKeyword(event: H3Event, ws: Workspace, domain: string, typed: string, remove: boolean): Promise<{ list: ContentKeywordList; keyword: string }> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const keyword = typed.replace(/\s+/g, ' ')
  const list = await listContentKeywords(event, ws, domain)
  // A website that is waiting for its content reading is told so, not to run a scan it has no plan for.
  if (!list.available) throw createError({ statusCode: 409, message: list.reading ? READING_WAIT_FOR_KEYWORDS : 'Run a full scan of this website first. Then you can add your own keywords.' })
  const { data, error } = await db.from('site_content_profiles').select('dismissed_keywords, custom_keywords').eq('site_id', site.id).maybeSingle()
  if (error) dbError(error, 'load own keywords')
  const custom = (data?.custom_keywords ?? []) as string[]
  const dismissed = (data?.dismissed_keywords ?? []) as string[]
  const same = (k: string) => key(k) === key(keyword)

  let patch: { custom_keywords?: string[]; dismissed_keywords?: string[] }
  let spelled = keyword
  if (remove) {
    patch = { custom_keywords: custom.filter(k => !same(k)) }
  } else {
    const have = list.keywords.find(k => same(k.keyword))
    spelled = have?.keyword ?? keyword
    // A keyword that was hidden comes back when the owner asks for it by name.
    patch = dismissed.some(same) ? { dismissed_keywords: dismissed.filter(k => !same(k)) } : {}
    if (!have) {
      if (custom.length >= MAX_CUSTOM) throw sayError(409, 'You can save up to {max} keywords of your own for one website. Remove one you no longer need first.', { max: MAX_CUSTOM })
      patch.custom_keywords = [...custom, keyword]
    }
  }
  if (!Object.keys(patch).length) return { list, keyword: spelled }
  const { error: saveError } = await db.from('site_content_profiles').upsert({ site_id: site.id, user_id: ws.accountId, ...patch, updated_at: new Date().toISOString() })
  if (saveError) dbError(saveError, 'save own keywords')
  return { list: await listContentKeywords(event, ws, domain), keyword: spelled }
}

export async function setKeywordDismissed(event: H3Event, ws: Workspace, domain: string, keyword: string, dismissed: boolean): Promise<string[]> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('site_content_profiles').select('dismissed_keywords').eq('site_id', site.id).maybeSingle()
  if (error) dbError(error, 'load dismissed keywords')
  const current = new Set<string>(data?.dismissed_keywords ?? [])
  if (dismissed) current.add(keyword)
  else current.delete(keyword)
  const list = [...current].slice(-500)
  const { error: saveError } = await db.from('site_content_profiles').upsert({ site_id: site.id, user_id: ws.accountId, dismissed_keywords: list, updated_at: new Date().toISOString() })
  if (saveError) dbError(saveError, 'save dismissed keywords')
  return list
}
