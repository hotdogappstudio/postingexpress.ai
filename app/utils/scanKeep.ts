/**
 * What the free check (/scan) found is kept in the visitor's own browser for 7 days, so a visitor who looks at other
 * pages and comes back, today or later in the week, sees the same result without the website being read again. Two
 * parts of that check cost money each time they run (the Google position and the sample AI article), so a result
 * that is kept is also one that is not paid for twice.
 *
 * Kept with the time it was saved (localStorage, which stays when the tab is closed). After 7 days it is thrown away
 * and the next visit checks the website again. A browser that keeps nothing (private mode) simply checks again.
 */
export const SCAN_KEEP_DAYS = 7
const KEEP_MS = SCAN_KEEP_DAYS * 24 * 60 * 60_000

/** The names under which the free check keeps things: the ones cleared away when they are too old. */
const OURS = /^sx_(quick|speed|rank|article)\d*:/

interface Kept<T> { at: number, value: T }

function read<T>(key: string): Kept<T> | null {
  const raw = localStorage.getItem(key)
  if (!raw) return null
  const saved = JSON.parse(raw) as Partial<Kept<T>> | null
  if (!saved || typeof saved.at !== 'number' || !('value' in saved)) return null
  return Date.now() - saved.at < KEEP_MS ? { at: saved.at, value: saved.value as T } : null
}

/** What was kept under this name and when, or null when there is nothing or it is older than 7 days. */
export function keptScan<T>(key: string): Kept<T> | null {
  if (!import.meta.client) return null
  try {
    return read<T>(key)
  } catch {
    return null
  }
}

/** Keeps a result for 7 days from now. Results of other websites that are too old are cleared away first. */
export function keepScan(key: string, value: unknown): void {
  if (!import.meta.client) return
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const name = localStorage.key(i)
      if (!name || name === key || !OURS.test(name)) continue
      let fresh = false
      try { fresh = !!read(name) } catch { /* not readable: cleared away */ }
      if (!fresh) localStorage.removeItem(name)
    }
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), value }))
  } catch { /* the browser keeps nothing, or is full: the next visit checks again */ }
}

/** Forgets one result. */
export function dropScan(key: string): void {
  if (!import.meta.client) return
  try { localStorage.removeItem(key) } catch { /* nothing was kept */ }
}
