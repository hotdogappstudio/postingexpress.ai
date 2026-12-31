/**
 * The AI models that work for brands. Ids are OpenRouter model slugs. (Those of the SEO parts copied from SEOExpress
 * are in server/services/scan/models.ts.)
 */
export const BRAND_MODELS = {
  /** Reads a brand's website and suggests what to fill in. */
  reader: 'openai/gpt-6.3-astra'
} as const
