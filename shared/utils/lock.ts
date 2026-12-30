/**
 * A free-trial report shows about 50% of every section clearly and blurs the other 50%.
 * The server swaps the hidden part for filler text before it leaves (server/services/scan/lock.ts),
 * and the report page blurs the same items, so both sides use this one rule.
 */
export const LOCK_VISIBLE_SHARE = 0.5

/** How many of `total` items stay readable: 5 fixes show 3, 8 checks show 4, 20 questions show 10. */
export const visibleCount = (total: number) =>
  total <= 0 ? 0 : Math.max(1, Math.ceil(total * LOCK_VISIBLE_SHARE - 1e-9))
