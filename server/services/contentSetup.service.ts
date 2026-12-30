import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { articleLanguageName, defaultArticleLanguage } from '../../shared/utils/articleLanguage'
import { entitlementsOf, sizeOr, type Entitlements } from '../../shared/utils/entitlements'
import { STANDING_COLUMNS } from '../utils/standing'
import type { Workspace } from '../utils/workspace'
import { giveBackAction, requirePlanFor, takeAction } from './allowance.service'
import { readBusinessProfile } from './content/profile'
import { readingPagesToUse } from './content/readingStore'
import { AiUnavailableError } from './scan/openrouter'
import { scanMayUseAi } from './scan/quota'

/**
 * What a customer is told when our AI account cannot be used at all: no key, a key that was refused, or no credit
 * left. Which of the three it was is ours to fix, not theirs, so it is only written to the server log and kept with
 * the failed call (admin, Health).
 */
export const AI_OFF_MESSAGE = phrase('Our AI is not available right now. Please try again later.')
import { siteByDomain } from './sites.service'

// The two things the AI planner combines: what the website sells (read by AI) and what the owner wants (the brief).
// Stored in `site_content_profiles`, which only the server reads.

const PROFILE_COOLDOWN_MS = 5 * 60_000

interface SetupRow { profile: BusinessProfile | null; profiled_at: string | null; brief: ContentBrief | null; brief_updated_at: string | null; business_info: Partial<BusinessInfo> | null }

/** The saved ticks that are still assistants a scan can ask, in the order of the tick list. */
const knownEngines = (ids: unknown): string[] => Array.isArray(ids) ? SCAN_ENGINE_IDS.filter(id => ids.includes(id)) : []

export async function loadSetup(db: SupabaseClient, siteId: string): Promise<ContentSetup> {
  const { data, error } = await db.from('site_content_profiles').select('profile, profiled_at, brief, brief_updated_at, business_info').eq('site_id', siteId).maybeSingle()
  if (error) dbError(error, 'load content setup')
  const r = data as SetupRow | null
  const b = r?.business_info
  const business: BusinessInfo | null = b ? { location: b.location ?? '', serviceArea: b.serviceArea ?? '', competitors: b.competitors ?? [], country: cleanCountry(b.country), city: b.city ?? '', engines: knownEngines(b.engines) } : null
  const profile = r?.profile ? { ...r.profile, language: articleLanguageName(r.profile.language) } : null
  return { profile, profiledAt: r?.profiled_at ?? null, brief: normalizeBrief(r?.brief ?? null), briefUpdatedAt: r?.brief_updated_at ?? null, business }
}

/**
 * Where the business is and where it serves customers, exactly as the owner set it when adding the website or
 * changing it later. Every scan of the website reads it from here. A blank service area means the same place as
 * the business itself. The competitors named in an earlier full scan, and the AI assistants ticked for it, are kept.
 */
export async function saveSiteLocation(db: SupabaseClient, accountId: string, siteId: string, input: { country: string; city: string; serviceArea: string }): Promise<BusinessInfo> {
  const old = (await loadSetup(db, siteId)).business
  const location = placeText(input.country, input.city)
  const info: BusinessInfo = { location, serviceArea: input.serviceArea || location, competitors: old?.competitors ?? [], country: input.country, city: input.city, engines: old?.engines ?? [] }
  const { error } = await db.from('site_content_profiles').upsert({ site_id: siteId, user_id: accountId, business_info: info, updated_at: new Date().toISOString() })
  if (error) dbError(error, 'save website location')
  return info
}

/**
 * Saves what the owner said before a scan (the competitors, the AI assistants to ask, and the place when the scan had
 * to ask for it or the owner changed it there), so the next scan and Brand DNA start from it.
 * A blank answer never wipes an older one. Failing to save never stops the scan.
 */
export async function saveBusinessInfo(db: SupabaseClient, accountId: string, siteId: string, input: { [K in keyof BusinessInfo]?: BusinessInfo[K] | undefined }) {
  try {
    const old = (await loadSetup(db, siteId)).business
    const info: BusinessInfo = {
      location: input.location?.trim() || old?.location || '',
      serviceArea: input.serviceArea?.trim() || old?.serviceArea || '',
      competitors: input.competitors?.length ? input.competitors : old?.competitors ?? [],
      country: cleanCountry(input.country) || old?.country || '',
      // A new country without a city clears the old city: it belonged to the old country.
      city: input.city !== undefined ? input.city.trim() : cleanCountry(input.country) && cleanCountry(input.country) !== old?.country ? '' : old?.city ?? '',
      engines: knownEngines(input.engines).length ? knownEngines(input.engines) : old?.engines ?? []
    }
    const { error } = await db.from('site_content_profiles').upsert({ site_id: siteId, user_id: accountId, business_info: info, updated_at: new Date().toISOString() })
    if (error) console.warn('[content] business info', error.message)
  } catch (err) {
    console.warn('[content] business info', (err as Error).message)
  }
}

/** Briefs saved before Brand DNA lack the newer fields. */
export function normalizeBrief(b: Partial<ContentBrief> | null): ContentBrief | null {
  if (!b) return null
  return {
    coreProduct: b.coreProduct ?? '', focus: b.focus ?? '', audience: b.audience ?? '', avoid: b.avoid ?? '',
    language: articleLanguageName(b.language), voice: b.voice ?? '', serviceArea: b.serviceArea ?? '', themes: b.themes ?? [], createImages: b.createImages ?? true
  }
}

/**
 * The setup as an account on `plan` may use it. The Target audience (who the customers are, read from the website or
 * typed by the owner) is part of the bigger plans only (see PLAN_EXTRAS): on the others it is blanked here, so it is
 * neither shown in Brand DNA nor given to the article writer. What is stored is left alone, so it is there again the
 * day the account moves up.
 */
export function setupForPlan(setup: ContentSetup, plan: PlanId): ContentSetup {
  if (planIncludes(plan, 'personas')) return setup
  return {
    ...setup,
    profile: setup.profile && { ...setup.profile, audience: '' },
    brief: setup.brief && { ...setup.brief, audience: '' }
  }
}

/**
 * The sizes the account holds right now (see shared/utils/entitlements.ts). The smallest of everything when they
 * cannot be read, like the scan's own rule. What belongs to AI Content (the Target audience) is read with
 * `contentSize`, and a scan report with `reportSize`.
 */
export async function accountSizes(db: SupabaseClient, accountId: string): Promise<Entitlements> {
  const { data } = await db.from('subscriptions').select(STANDING_COLUMNS).eq('user_id', accountId).maybeSingle()
  return entitlementsOf(data)
}
/** The size of AI Content, for what only its bigger sizes include. An account without the module gets the smallest. */
export const contentSize = (sizes: Entitlements): PlanId => sizeOr(sizes.content)

export async function getSetup(event: H3Event, ws: Workspace, domain: string): Promise<ContentSetup> {
  const site = await siteByDomain(event, ws.accountId, domain)
  return customerSetup(useAdminSupabase(event), ws.accountId, site.id)
}

async function customerSetup(db: SupabaseClient, accountId: string, siteId: string): Promise<ContentSetup> {
  const [setup, sizes, settings] = await Promise.all([
    loadSetup(db, siteId), accountSizes(db, accountId),
    db.from('account_settings').select('language, country').eq('account_id', accountId).maybeSingle()
  ])
  const defaultLanguage = defaultArticleLanguage({
    setting: settings.data?.language, country: setup.business?.country || settings.data?.country,
    profile: setup.profile?.language
  })
  return { ...setupForPlan(setup, contentSize(sizes)), defaultLanguage }
}

export async function saveBrief(event: H3Event, ws: Workspace, input: { domain: string } & ContentBrief): Promise<ContentSetup> {
  const site = await siteByDomain(event, ws.accountId, input.domain)
  const db = useAdminSupabase(event)
  const plan = contentSize(await accountSizes(db, ws.accountId))
  // On a plan without the Target audience the form has none to send, so the stored one is kept as it is.
  const audience = planIncludes(plan, 'personas') ? input.audience : (await loadSetup(db, site.id)).brief?.audience ?? ''
  const brief: ContentBrief = {
    coreProduct: input.coreProduct, focus: input.focus, audience, avoid: input.avoid,
    language: articleLanguageName(input.language), voice: input.voice, serviceArea: input.serviceArea, themes: [...new Set(input.themes)], createImages: input.createImages
  }
  const now = new Date().toISOString()
  const { error } = await db.from('site_content_profiles').upsert({ site_id: site.id, user_id: ws.accountId, brief, brief_updated_at: now, updated_at: now })
  if (error) dbError(error, 'save brief')
  await logActivity(event, ws, 'content.brief', `Updated the writing brief for ${site.domain}`)
  return setupForPlan(await loadSetup(db, site.id), plan)
}

/**
 * Reads the website again and saves a fresh profile. Throws a plain Error when the website can't be read.
 * The AI call is recorded as "Website profile": inside another job (an article being written) it keeps that job's
 * customer and payment, on its own it is the customer's plan, or their trial when nothing has been paid yet.
 * `deadline`: a moment (as Date.now()) after which the caller has no use for the profile. Left out: no limit.
 */
export async function buildProfile(db: SupabaseClient, accountId: string, siteId: string, domain: string, deadline?: number): Promise<BusinessProfile> {
  const paidWith = currentUsage()?.paidWith ?? (await scanMayUseAi(accountId) ? 'plan' : 'trial')
  return withUsage({ accountId, siteId, feature: 'profile', paidWith }, () => readAndSaveProfile(db, accountId, siteId, domain, deadline))
}

async function readAndSaveProfile(db: SupabaseClient, accountId: string, siteId: string, domain: string, deadline?: number): Promise<BusinessProfile> {
  const { data: scans } = await db.from('scans').select('id, created_at, report->facts->market').eq('user_id', accountId).eq('domain', domain).eq('status', 'done')
    .order('created_at', { ascending: false }).limit(1)
  const scan = scans?.[0] as { id: string; created_at: string; market: { country: string; language: string } | null } | undefined
  let pages: { url: string; title: string | null; metaDescription: string | null; headings: { level: number; text: string }[]; text: string }[] = []
  let market = scan?.market ?? null
  // A website AI Content works on without SEO & GEO Scan has a content reading instead of scans: its pages are
  // used when they were read more recently than the newest scan's (see content/readingStore.ts). Every other
  // website gets none here, and reads the scan's pages as before.
  const read = await readingPagesToUse(db, accountId, siteId, scan?.created_at)
  if (read) {
    pages = read.pages.map(p => ({ url: p.url, title: p.title, metaDescription: p.description, headings: p.headings, text: p.text }))
    market = read.market ?? market
  } else if (scan) {
    const { data } = await db.from('scan_pages').select('url, status_code, data').eq('scan_id', scan.id).order('id').limit(60)
    pages = ((data ?? []) as { url: string; status_code: number | null; data: { title: string | null; metaDescription: string | null; headings?: { level: number; text: string }[]; text?: string } }[])
      .filter(p => (p.status_code ?? 200) < 400)
      .map(p => ({ url: p.url, title: p.data.title, metaDescription: p.data.metaDescription, headings: p.data.headings ?? [], text: p.data.text ?? '' }))
  }
  const { profile, cost } = await readBusinessProfile(domain, pages, market, deadline)
  const now = new Date().toISOString()
  const { error } = await db.from('site_content_profiles').upsert({ site_id: siteId, user_id: accountId, profile, profiled_at: now, updated_at: now })
  if (error) dbError(error, 'save profile')
  console.info(`[content] profile for ${domain}: ${profile.offerings.length} offerings, ${profile.source.products} products, $${cost.toFixed(4)}`)
  return profile
}

/**
 * "Read my website again" in Brand DNA. It needs a running trial or a paid plan, and each reading is one of the
 * month's `website_read` uses (see ACTION_LIMITS), given back when the website could not be read. The first reading
 * of a website is not counted: it is part of setting the website up, and the page starts it by itself.
 */
export async function rereadWebsite(event: H3Event, ws: Workspace, domain: string): Promise<ContentSetup> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const current = await loadSetup(db, site.id)
  if (current.profiledAt && Date.now() - new Date(current.profiledAt).getTime() < PROFILE_COOLDOWN_MS) {
    throw createError({ statusCode: 429, message: 'We just read your website. Please wait a few minutes before reading it again.' })
  }
  let period: string | null = null
  if (current.profile) period = (await takeAction(ws.accountId, 'website_read', event)).period
  else await requirePlanFor(ws.accountId, 'website_read', event)
  try {
    await buildProfile(db, ws.accountId, site.id, site.domain)
  } catch (err) {
    await giveBackAction(ws.accountId, 'website_read', period)
    console.warn('[content] profile', (err as Error).message)
    if (err instanceof AiUnavailableError) throw createError({ statusCode: 503, message: AI_OFF_MESSAGE })
    throw createError({ statusCode: 502, message: 'We could not read your website just now. Please check it is online and try again.' })
  }
  return customerSetup(db, ws.accountId, site.id)
}
