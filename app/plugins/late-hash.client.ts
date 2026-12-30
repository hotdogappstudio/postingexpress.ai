/**
 * A link to a box of a dashboard page ("/app/traffic#keywords", "/app/seo#rankings") should end at that box.
 *
 * Most boxes of the dashboard are only put on the page once their numbers have arrived, a moment after the page
 * opens. The browser looks for the box when the page opens, finds nothing and stays where it is: "See the full list"
 * on the Google Search tab opened Traffic & Rivals 2,700 pixels above the list (December 2026).
 *
 * So when a dashboard page opens with a box in its address that is not there yet, this waits for the box (ten
 * seconds at most) and goes to it. Boxes above it can still arrive and push it down, so it is held in place for a
 * few seconds more. Everything stops the moment the reader scrolls, taps, clicks or presses a key: the page is
 * never pulled away from someone who is already using it.
 */
const WAIT_MS = 10_000
/** How long the box is held in place after it first showed. */
const SETTLE_MS = 4000
const READER_ACTS = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const

export default defineNuxtPlugin((nuxtApp) => {
  let stop = () => {}
  nuxtApp.hook('page:finish', () => {
    stop()
    if (!location.pathname.startsWith('/app')) return
    let id = location.hash.slice(1)
    try { id = decodeURIComponent(id) } catch { /* Not valid escaping: looked for as it is written. */ }
    if (!id || document.getElementById(id)) return

    let frame = 0
    let settle: ReturnType<typeof setTimeout> | undefined
    const place = () => {
      frame = 0
      const box = document.getElementById(id)
      if (!box) return
      // The boxes keep clear of the bar at the top of the page themselves (`scroll-mt-24` in DashCard).
      box.scrollIntoView({ block: 'start' })
      settle ??= setTimeout(() => stop(), SETTLE_MS)
    }
    // At most once a frame, however much of the page changes at once.
    const watcher = new MutationObserver(() => { frame ||= requestAnimationFrame(place) })
    const giveUp = setTimeout(() => stop(), WAIT_MS)
    const leave = () => stop()
    stop = () => {
      stop = () => {}
      watcher.disconnect()
      cancelAnimationFrame(frame)
      clearTimeout(giveUp)
      clearTimeout(settle)
      for (const act of READER_ACTS) window.removeEventListener(act, leave)
    }
    for (const act of READER_ACTS) window.addEventListener(act, leave, { passive: true })
    watcher.observe(document.body, { childList: true, subtree: true })
  })
})
