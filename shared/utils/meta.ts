/** Stable id for one-click "Subscribe now" (browser Pixel and server CAPI must match for dedupe). */
export const metaSubscribeNowEventId = (accountId: string) => `subscribe_now_${accountId}`
