/**
 * Whether the Christmas promotion (shared/utils/xmas.ts) is on, for pages and components: the red bar at the top, the
 * snow, the mascot's hat and scarf, and the pop-up of the free check all ask here.
 *
 * `now` is the clock they go by. It starts as the server's clock at the moment the page was made, so the browser
 * first draws exactly what the server drew. Once the page is there the browser's own clock takes over and ticks
 * every second: that moves the countdown, and switches everything off in a page that is left open past the end.
 */
let ticking = false

export function useXmas() {
  const now = useState('xmas-now', () => Date.now())
  // One clock for the whole website, started by whoever asks first. Nothing ticks once the promotion is over.
  if (import.meta.client && !ticking && xmasOn(now.value)) {
    ticking = true
    onNuxtReady(() => {
      const tick = () => {
        now.value = Date.now()
        if (!xmasOn(now.value)) clearInterval(timer)
      }
      const timer = setInterval(tick, 1000)
      tick()
    })
  }
  /** True while the promotion is on. It only changes once, at the end, so a page that reads it is not redrawn every second. */
  const on = computed(() => xmasOn(now.value))
  return { on, now }
}
