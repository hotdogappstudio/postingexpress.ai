/** Full scans left in the plan's own allowance. */
export const planFullLeft = (u: ScanUsage | null | undefined) => u?.main ? Math.max(0, u.main.limit - u.main.used) : 0

/** Extra full-scan credits that can be spent right now (none during a trial or on an ended plan). */
export const usableScanCredits = (u: ScanUsage | null | undefined) => u?.canSpendCredits ? u.credits.scan_full : 0

/** Full scans that can start now: what is left of the plan, plus extra credits. */
export const fullScansLeft = (u: ScanUsage | null | undefined) => planFullLeft(u) + usableScanCredits(u)

/** "US$23", "US$9", or "US$18.50". */
export const usd = (n: number) => formatUsd(n, uiTag())
