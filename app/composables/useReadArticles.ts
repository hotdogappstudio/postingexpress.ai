// Remembers which Learn articles this visitor has opened. Stored only in their own browser (localStorage):
// no login, no database, no cost. It resets if they clear site data or use another device.
const STORAGE_KEY = 'learn-read'

export function useReadArticles() {
  // Shared across every card on the page. Empty during SSR and filled after mount, so server and client HTML match.
  const read = useState<string[]>('learn-read', () => [])

  function load() {
    if (!import.meta.client) return
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
      if (Array.isArray(raw)) read.value = raw.filter((p): p is string => typeof p === 'string')
    } catch {
      read.value = []
    }
  }

  function markRead(path: string) {
    if (!import.meta.client) return
    load()
    if (read.value.includes(path)) return
    read.value = [...read.value, path]
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(read.value))
    } catch {
      // Storage can be blocked (private mode); the badge just won't persist.
    }
  }

  const isRead = (path: string) => read.value.includes(path)

  return { read, isRead, markRead, load }
}
