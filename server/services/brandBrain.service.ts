import type { H3Event } from 'h3'
import { MAX_BRAND_FACTS, MAX_BRAND_RULES } from '../../shared/utils/brandBrain'
import { MARKET_COLUMNS, toMarket, type MarketRow } from './brandMarkets.service'
import { BRAND_COLUMNS, brandNotFound, toBrand, updateBrand, workspaceId, type BrandRow } from './brands.service'

/**
 * The Brand Brain of one brand (supabase/migrations/20270220000100_brand_brain.sql). Callers check the member's
 * permission first. Like the brands themselves, every read and write names the workspace of the person who asks, so
 * the brand, fact or rule of another account is simply "not found".
 */

interface ProfileRow { audience: string; difference: string; how_to_buy: string; tones: BrandTone[]; emoji: BrandEmoji; voice_notes: string; samples: string[] }
interface FactRow { id: string; kind: BrandFactKind; title: string; details: string; source_url: string | null; source_checked_on: string | null }
interface RuleRow { id: string; kind: BrandRuleKind; text: string }
const PROFILE_COLUMNS = 'audience, difference, how_to_buy, tones, emoji, voice_notes, samples'
const FACT_COLUMNS = 'id, kind, title, details, source_url, source_checked_on'
const RULE_COLUMNS = 'id, kind, text'

const toFact = (r: FactRow): BrandFact => ({ id: r.id, kind: r.kind, title: r.title, details: r.details, sourceUrl: r.source_url, sourceCheckedOn: r.source_checked_on })
const toRule = (r: RuleRow): BrandRule => ({ id: r.id, kind: r.kind, text: r.text })

/** The brand, for a change to it. An archived brand can be read but not changed. */
export async function brandInUse(event: H3Event, ws: Workspace, brandId: string): Promise<{ id: string; name: string; website: string | null; workspace: string }> {
  const workspace = await workspaceId(event, ws.accountId)
  const { data, error } = await useAdminSupabase(event).from('brands').select('id, name, website, archived_at').eq('id', brandId).eq('workspace_id', workspace).maybeSingle()
  if (error) dbError(error, 'load brand')
  if (!data) throw brandNotFound()
  if (data.archived_at) throw createError({ statusCode: 409, message: 'This brand is archived. Restore it before you change it.' })
  return { id: data.id as string, name: data.name as string, website: data.website as string | null, workspace }
}

/** Everything the brand's page shows. Read as the customer, so the database checks the seat too. */
export async function getBrain(event: H3Event, ws: Workspace, brandId: string): Promise<BrandBrain> {
  const db = useServerSupabase(event)
  const workspace = await workspaceId(event, ws.accountId)
  const of = (table: string, columns: string) => db.from(table).select(columns).eq('brand_id', brandId).eq('workspace_id', workspace)
  const [brand, profile, facts, rules, markets] = await Promise.all([
    db.from('brands').select(BRAND_COLUMNS).eq('id', brandId).eq('workspace_id', workspace).maybeSingle(),
    of('brand_profiles', PROFILE_COLUMNS).maybeSingle(),
    of('brand_facts', FACT_COLUMNS).order('created_at').order('id'),
    of('brand_rules', RULE_COLUMNS).order('created_at').order('id'),
    of('brand_markets', MARKET_COLUMNS).order('created_at').order('id')
  ])
  for (const answer of [brand, profile, facts, rules, markets]) if (answer.error) dbError(answer.error, 'load brand brain')
  if (!brand.data) throw brandNotFound()
  const p = profile.data as ProfileRow | null
  return {
    brand: toBrand(brand.data as unknown as BrandRow),
    audience: p?.audience ?? '', difference: p?.difference ?? '', howToBuy: p?.how_to_buy ?? '',
    tones: p?.tones ?? [], emoji: p?.emoji ?? 'few', voiceNotes: p?.voice_notes ?? '', samples: p?.samples ?? [],
    facts: (facts.data as unknown as FactRow[]).map(toFact),
    rules: (rules.data as unknown as RuleRow[]).map(toRule),
    markets: (markets.data as unknown as MarketRow[]).map(toMarket)
  }
}

/** Saves one half of the brand's profile and leaves the other half as it is. The row is made the first time. */
async function saveProfile(event: H3Event, brand: { id: string; workspace: string }, patch: Partial<ProfileRow>) {
  const { error } = await useAdminSupabase(event).from('brand_profiles')
    .upsert({ brand_id: brand.id, workspace_id: brand.workspace, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'brand_id' })
  if (error) dbError(error, 'save brand profile')
}

/** Basics: the brand itself (name, website, what it sells) and who it is for. */
export async function saveBasics(event: H3Event, ws: Workspace, brandId: string, input: BrandBasicsInput): Promise<{ name: string }> {
  const brand = await brandInUse(event, ws, brandId)
  // The name first: it is the only part that can be refused (another brand has it), and then nothing is saved.
  await updateBrand(event, ws, brandId, input)
  await saveProfile(event, brand, { audience: input.audience, difference: input.difference, how_to_buy: input.howToBuy })
  return { name: input.name }
}

export async function saveVoice(event: H3Event, ws: Workspace, brandId: string, input: BrandVoiceInput): Promise<{ name: string }> {
  const brand = await brandInUse(event, ws, brandId)
  await saveProfile(event, brand, { tones: input.tones, emoji: input.emoji, voice_notes: input.voiceNotes, samples: input.samples })
  return { name: brand.name }
}

// ---------- Products and facts ----------

export async function addFact(event: H3Event, ws: Workspace, brandId: string, input: BrandFactInput): Promise<{ name: string; fact: BrandFact }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).rpc('add_brand_fact', {
    p_workspace: brand.workspace, p_brand: brand.id, p_kind: input.kind, p_title: input.title, p_details: input.details, p_source_url: input.sourceUrl, p_limit: MAX_BRAND_FACTS
  })
  if (error?.message === 'no_brand') throw brandNotFound()
  if (error?.message === 'brain_limit') throw sayError(409, 'A brand can hold {limit} products and facts. Remove one to add another.', { limit: MAX_BRAND_FACTS })
  if (error) dbError(error, 'add brand fact')
  return { name: brand.name, fact: toFact((data as FactRow[])[0]!) }
}

const factNotFound = () => createError({ statusCode: 404, message: 'This product or fact is no longer there. Please refresh the page.' })

export async function updateFact(event: H3Event, ws: Workspace, brandId: string, factId: string, input: BrandFactInput): Promise<{ name: string; fact: BrandFact }> {
  const brand = await brandInUse(event, ws, brandId)
  const now = new Date().toISOString()
  const { data, error } = await useAdminSupabase(event).from('brand_facts')
    // Saving it again means its owner looked at it today, so the day of the source is today's.
    .update({ kind: input.kind, title: input.title, details: input.details, source_url: input.sourceUrl, source_checked_on: input.sourceUrl ? now.slice(0, 10) : null, updated_at: now })
    .eq('id', factId).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).select(FACT_COLUMNS).maybeSingle()
  if (error) dbError(error, 'update brand fact')
  if (!data) throw factNotFound()
  return { name: brand.name, fact: toFact(data as FactRow) }
}

export async function removeFact(event: H3Event, ws: Workspace, brandId: string, factId: string): Promise<{ name: string }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).from('brand_facts').delete()
    .eq('id', factId).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).select('id').maybeSingle()
  if (error) dbError(error, 'remove brand fact')
  if (!data) throw factNotFound()
  return { name: brand.name }
}

// ---------- Rules ----------

export async function addRule(event: H3Event, ws: Workspace, brandId: string, input: BrandRuleInput): Promise<{ name: string; rule: BrandRule }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).rpc('add_brand_rule', {
    p_workspace: brand.workspace, p_brand: brand.id, p_kind: input.kind, p_text: input.text, p_limit: MAX_BRAND_RULES
  })
  if (error?.message === 'no_brand') throw brandNotFound()
  if (error?.message === 'brain_limit') throw sayError(409, 'A brand can hold {limit} rules. Remove one to add another.', { limit: MAX_BRAND_RULES })
  if (error?.code === '23505') throw sayError(409, '"{text}" is already in one of your rules.', { text: input.text })
  if (error) dbError(error, 'add brand rule')
  return { name: brand.name, rule: toRule((data as RuleRow[])[0]!) }
}

export async function removeRule(event: H3Event, ws: Workspace, brandId: string, ruleId: string): Promise<{ name: string }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).from('brand_rules').delete()
    .eq('id', ruleId).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).select('id').maybeSingle()
  if (error) dbError(error, 'remove brand rule')
  if (!data) throw createError({ statusCode: 404, message: 'This rule is no longer there. Please refresh the page.' })
  return { name: brand.name }
}
