/** Meta Pixel / Conversions API dataset for SEOExpress.ai ads. */
export const META_PIXEL_ID = '2239591770267634'

/** Stable id for one-click "Subscribe now" (browser Pixel and server CAPI must match for dedupe). */
export const metaSubscribeNowEventId = (accountId: string) => `subscribe_now_${accountId}`
