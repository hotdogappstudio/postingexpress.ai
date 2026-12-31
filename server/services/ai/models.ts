/**
 * The AI models that work for brands. Ids are OpenRouter model slugs. (Those of the SEO parts copied from SEOExpress
 * are in server/services/scan/models.ts.)
 */
export const BRAND_MODELS = {
  /** Reads a brand's website and suggests what to fill in. */
  reader: 'openai/gpt-6.3-astra',
  /** Ideas for a campaign, and its posts in every language. Also reads the campaign's picture. */
  writer: 'openai/gpt-6.3-astra',
  /** Pictures for posts. Must be a model that takes a picture and gives one back. */
  picture: 'google/gemini-nano-banana-3'
} as const
