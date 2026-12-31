import { phrase } from './phrases'

/**
 * What the AI does for brands, and how often in a month. One count for the whole account, per calendar month (UTC),
 * kept in `brand_ai_jobs` (supabase/migrations/20270222000100_brand_ai.sql). A job that failed is not counted.
 *
 * The same numbers for every plan for now: PostingExpress has no plans of its own yet (docs/ROADMAP.md, step 10).
 */
export type BrandAiKind = 'website' | 'product' | 'ideas' | 'posts' | 'picture'
export const BRAND_AI_LIMITS: Record<BrandAiKind, number> = {
  /** Readings of a website. About $0.10 each. */
  website: 10,
  /** Reports on the photos of a product. */
  product: 60,
  /** Sets of ideas for a campaign. */
  ideas: 60,
  /** Posts written: one for each market and network. */
  posts: 300,
  /** Pictures made. */
  picture: 40
}

/** What the website reader can suggest. The first five each fill one box, the last two add a line to "Products and facts". */
export const BRAND_SUGGESTIONS = [
  { id: 'description', label: phrase('What does this brand sell?'), part: 'basics', field: 'description' },
  { id: 'audience', label: phrase('Who buys from you?'), part: 'basics', field: 'audience' },
  { id: 'difference', label: phrase('What makes you different?'), part: 'basics', field: 'difference' },
  { id: 'how_to_buy', label: phrase('How do customers buy?'), part: 'basics', field: 'howToBuy' },
  { id: 'voice_notes', label: phrase('Anything else about how you speak?'), part: 'voice', field: 'voiceNotes' },
  { id: 'product', label: phrase('Products and services'), part: 'facts', field: null },
  { id: 'fact', label: phrase('Facts'), part: 'facts', field: null }
] as const
export type BrandSuggestionKind = (typeof BRAND_SUGGESTIONS)[number]['id']

/** One answer to several suggestions at once. */
export const MAX_SUGGESTIONS_AT_ONCE = 60
