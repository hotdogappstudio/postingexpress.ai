/**
 * The logos of the AI assistants a full scan can ask. Keys match SCAN_ENGINES ids in shared/utils/scanSurvey.ts.
 * An assistant added before its logo is here is shown by its name, or left out (see AiBrandsStrip and the home page).
 *
 * Each is a picture of the brand's own logo with its name in it (public/images/ai-logo-<id>.webp), cut out of the
 * files the owner supplied and resized for on-screen use. They are made to sit on white: their see-through edges were
 * worked out against a light backdrop, so on a dark or coloured background they would look wrong.
 *
 * Grok's is the mark alone, because that is the file the owner supplied (26 December 2026; made by
 * research/benchmarks-2026/learn-work/_logo-grok.mjs). Its name is written beside it by <AiLogo>, in the website's
 * own lettering, not Grok's: swap in a picture with the name in it, and take `mark` off, when there is one.
 */
export interface AiBrandLogo {
  /** The file, and its size in pixels. */
  src: string
  width: number
  height: number
  /** How tall it is shown beside the others (1 is the usual height), so the names look the same size. */
  scale: number
  /** The picture is the brand's mark without its name, so the name is written beside it (see AiLogo.vue). */
  mark?: boolean
}

export const AI_BRAND_LOGOS: Record<string, AiBrandLogo> = {
  chatgpt: { src: '/images/ai-logo-chatgpt.webp', width: 322, height: 96, scale: 1.2 },
  gemini: { src: '/images/ai-logo-gemini.webp', width: 330, height: 76, scale: 0.95 },
  deepseek: { src: '/images/ai-logo-deepseek.webp', width: 272, height: 62, scale: 1 },
  perplexity: { src: '/images/ai-logo-perplexity.webp', width: 278, height: 71, scale: 1.1 },
  claude: { src: '/images/ai-logo-claude.webp', width: 202, height: 48, scale: 0.95 },
  meta: { src: '/images/ai-logo-meta.webp', width: 318, height: 88, scale: 1.1 },
  grok: { src: '/images/ai-logo-grok.webp', width: 100, height: 96, scale: 1, mark: true }
}
