import { phrase } from './phrases'

/**
 * The Brand Brain: what a brand is, what it sells, how it speaks and what it never says. Filled in by hand on
 * /app/brands/<id>, and read by everything that writes a post later (docs/ROADMAP.md, stage 1).
 * The forms' checks are in schemas.ts, the tables in supabase/migrations/20270220000100_brand_brain.sql.
 */

export const MAX_BRAND_FACTS = 200
export const MAX_BRAND_RULES = 100
export const MAX_BRAND_SAMPLES = 10
export const MAX_BRAND_TONES = 3

/** How a brand can sound. Up to MAX_BRAND_TONES of them, so the choice still says something. */
export const BRAND_TONES = [
  { id: 'friendly', label: phrase('Friendly') },
  { id: 'warm', label: phrase('Warm and caring') },
  { id: 'playful', label: phrase('Playful') },
  { id: 'calm', label: phrase('Calm') },
  { id: 'expert', label: phrase('Expert') },
  { id: 'elegant', label: phrase('Elegant') },
  { id: 'bold', label: phrase('Bold and confident') },
  { id: 'simple', label: phrase('Simple and direct') }
] as const
export type BrandTone = (typeof BRAND_TONES)[number]['id']
export const BRAND_TONE_IDS = BRAND_TONES.map(t => t.id) as [BrandTone, ...BrandTone[]]

export const BRAND_EMOJI = [
  { id: 'none', label: phrase('No emoji') },
  { id: 'few', label: phrase('A few emoji') },
  { id: 'many', label: phrase('Many emoji') }
] as const
export type BrandEmoji = (typeof BRAND_EMOJI)[number]['id']
export const BRAND_EMOJI_IDS = BRAND_EMOJI.map(e => e.id) as [BrandEmoji, ...BrandEmoji[]]

export const BRAND_FACT_KINDS = ['product', 'fact'] as const
export type BrandFactKind = (typeof BRAND_FACT_KINDS)[number]

/** The kinds of rules, in the order the page shows them. */
export const BRAND_RULES = [
  { id: 'never_word', label: phrase('Words we never use'), hint: phrase('e.g. cheap') },
  { id: 'never_claim', label: phrase('Things we never claim'), hint: phrase('e.g. cures acne') },
  { id: 'keep', label: phrase('Names we always write exactly like this'), hint: phrase('e.g. your product name, in every language') },
  { id: 'always', label: phrase('Things every post does'), hint: phrase('e.g. say that delivery is free in Hong Kong') }
] as const
export type BrandRuleKind = (typeof BRAND_RULES)[number]['id']
export const BRAND_RULE_KINDS = BRAND_RULES.map(r => r.id) as [BrandRuleKind, ...BrandRuleKind[]]

/** The parts of the Brand Brain, in the order they are filled in. */
export const BRAND_PARTS = [
  { id: 'basics', label: phrase('Basics') },
  { id: 'facts', label: phrase('Products and facts') },
  { id: 'voice', label: phrase('Voice') },
  { id: 'rules', label: phrase('Rules') },
  { id: 'markets', label: phrase('Markets') }
] as const
export type BrandPart = (typeof BRAND_PARTS)[number]['id']

/** Which parts have something in them. Basics counts once it says who the brand is for: the name alone is no profile. */
export const filledParts = (b: { audience: string; tones: readonly string[]; voiceNotes: string; samples: readonly string[]; facts: number; rules: number; markets: number }): BrandPart[] =>
  BRAND_PARTS.map(p => p.id).filter(id =>
    id === 'basics' ? !!b.audience
      : id === 'facts' ? b.facts > 0
        : id === 'voice' ? b.tones.length > 0 || !!b.voiceNotes || b.samples.length > 0
          : id === 'rules' ? b.rules > 0
            : b.markets > 0)

/** The part to fill in next, or null when every part has something in it. */
export const nextPart = (parts: readonly BrandPart[]) => BRAND_PARTS.find(p => !parts.includes(p.id)) ?? null

/** The first brand whose Brand Brain still has an empty part, or null. */
export const nextBrand = <T extends { parts: readonly BrandPart[] }>(brands: readonly T[]): T | null => brands.find(b => nextPart(b.parts)) ?? null
