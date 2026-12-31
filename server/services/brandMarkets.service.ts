import type { H3Event } from 'h3'
import { MAX_BRAND_MARKETS, mayBeCantonese } from '../../shared/utils/brandMarkets'
import { brandInUse } from './brandBrain.service'
import { brandNotFound } from './brands.service'

/** The markets of a brand (supabase/migrations/20270221000100_brand_markets.sql). The same rules as brandBrain.service.ts. */

export interface MarketRow {
  id: string; country: MarketCountry; language: MarketLanguage; cantonese: boolean; formality: MarketFormality
  audience: string; words: string; call_to_action: string; hashtags: string; avoid: string
}
export const MARKET_COLUMNS = 'id, country, language, cantonese, formality, audience, words, call_to_action, hashtags, avoid'
export const toMarket = (r: MarketRow): BrandMarket => ({
  id: r.id, country: r.country, language: r.language, cantonese: r.cantonese, formality: r.formality,
  audience: r.audience, words: r.words, callToAction: r.call_to_action, hashtags: r.hashtags, avoid: r.avoid
})

const marketNotFound = () => createError({ statusCode: 404, message: 'This market is no longer there. Please refresh the page.' })

export async function addMarket(event: H3Event, ws: Workspace, brandId: string, input: BrandMarketInput): Promise<{ name: string; market: BrandMarket }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).rpc('add_brand_market', {
    p_workspace: brand.workspace, p_brand: brand.id, p_country: input.country, p_language: input.language, p_limit: MAX_BRAND_MARKETS
  })
  if (error?.message === 'no_brand') throw brandNotFound()
  if (error?.message === 'brain_limit') throw sayError(409, 'A brand can have {limit} markets. Remove one to add another.', { limit: MAX_BRAND_MARKETS })
  if (error?.code === '23505') throw createError({ statusCode: 409, message: 'This brand already has this country in this language.' })
  if (error) dbError(error, 'add brand market')
  return { name: brand.name, market: toMarket((data as MarketRow[])[0]!) }
}

export async function updateMarket(event: H3Event, ws: Workspace, brandId: string, marketId: string, input: BrandMarketStyleInput): Promise<{ name: string; market: BrandMarket }> {
  const brand = await brandInUse(event, ws, brandId)
  const db = useAdminSupabase(event)
  const { data: saved, error: readError } = await db.from('brand_markets').select('country, language')
    .eq('id', marketId).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).maybeSingle()
  if (readError) dbError(readError, 'load brand market')
  if (!saved) throw marketNotFound()
  const { data, error } = await db.from('brand_markets')
    .update({
      formality: input.formality, audience: input.audience, words: input.words, call_to_action: input.callToAction, hashtags: input.hashtags, avoid: input.avoid,
      cantonese: input.cantonese && mayBeCantonese(saved.country, saved.language), updated_at: new Date().toISOString()
    })
    .eq('id', marketId).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).select(MARKET_COLUMNS).maybeSingle()
  if (error) dbError(error, 'update brand market')
  if (!data) throw marketNotFound()
  return { name: brand.name, market: toMarket(data as MarketRow) }
}

export async function removeMarket(event: H3Event, ws: Workspace, brandId: string, marketId: string): Promise<{ name: string }> {
  const brand = await brandInUse(event, ws, brandId)
  const { data, error } = await useAdminSupabase(event).from('brand_markets').delete()
    .eq('id', marketId).eq('brand_id', brand.id).eq('workspace_id', brand.workspace).select('id').maybeSingle()
  if (error) dbError(error, 'remove brand market')
  if (!data) throw marketNotFound()
  return { name: brand.name }
}
