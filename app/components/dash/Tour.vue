<script setup lang="ts">
// The first-login tour: a shadow over the dashboard, and the flow of the dashboard in five steps (DASH_TOUR_STEPS
// in utils/dashboard.ts). Each step lights up one part of the screen, with an arrow and a few words beside it, and
// has "Next", "Back" and "Skip to the dashboard".
//
// A person sees it once: the first time their dashboard opens, on whichever device. Finishing it or skipping it is
// kept on their login (`Me.tourSeen`, see server/api/settings/tour.post.ts); closing the browser in the middle is
// not, so it starts again next time. People who had a login before it was released never see it.
//
// Used once, in layouts/app.vue. The parts it lights up carry a `data-tour` mark there.
// Released on 27 December 2026, so it carries the "Beta" label (see .cursor/rules/beta-before-new.mdc).

/** The left menu. A phone keeps it closed, so the tour opens it for the steps that point into it. */
const sidebar = defineModel<boolean>('sidebar', { default: false })
/** The dashboard is open (the account has a trial or a plan) on a page where the tour may start. */
const props = defineProps<{ ready: boolean }>()

const auth = useAuth()
/** Finished or skipped during this visit. Kept apart from `tourSeen`, so it stays closed even if saving that failed. */
const closed = useState('dashTourClosed', () => false)
// In the browser only: the tour is placed by measuring the page.
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const open = computed(() => mounted.value && props.ready && auth.me.value?.tourSeen === false && !closed.value)

const targets = (id: DashTourStepId) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)].filter(el => el.getClientRects().length)

/** The steps whose part is on this person's screen (a tab can be switched off, or hidden from a team member). */
const steps = ref<typeof DASH_TOUR_STEPS>([])
const index = ref(0)
const step = computed(() => steps.value[index.value])
const last = computed(() => index.value === steps.value.length - 1)

// ---------- Where the light and the card go ----------
const card = ref<HTMLElement>()
const nextButton = ref<HTMLButtonElement>()
/** The lit part of the screen. Everything around it is in the shadow. */
const spot = ref<{ top: number; left: number; width: number; height: number } | null>(null)
/** The card: beside the lit part on a wide screen, under it (or above it) on a phone. `arrow` is how far along the card's edge the arrow sits. */
const at = ref<{ side: 'right' | 'below' | 'above'; top: number; left: number; arrow: number }>({ side: 'below', top: 0, left: 0, arrow: 24 })

const PAD = 4
/** The room between the lit part and the card, which the arrow crosses. */
const GAP = 44
const EDGE = 12
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)))

function place() {
  const s = step.value
  if (!s) return
  const els = targets(s.id)
  if (!els.length) return
  const rects = els.map(el => el.getBoundingClientRect())
  const top = Math.min(...rects.map(r => r.top)) - PAD
  const left = Math.min(...rects.map(r => r.left)) - PAD
  const width = Math.max(...rects.map(r => r.right)) + PAD - left
  const height = Math.max(...rects.map(r => r.bottom)) + PAD - top
  spot.value = { top, left, width, height }

  const vw = window.innerWidth
  const vh = window.innerHeight
  const cw = card.value?.offsetWidth ?? 320
  const ch = card.value?.offsetHeight ?? 240
  if (s.menu && left + width + GAP + cw + EDGE <= vw) {
    const cardTop = clamp(top + height / 2 - 48, EDGE, vh - ch - EDGE)
    at.value = { side: 'right', top: cardTop, left: left + width + GAP, arrow: clamp(top + height / 2 - cardTop, 24, ch - 24) }
    return
  }
  const below = top + height + GAP + ch + EDGE <= vh
  const cardLeft = clamp(left + width / 2 - cw / 2, EDGE, vw - cw - EDGE)
  at.value = {
    side: below ? 'below' : 'above',
    top: below ? top + height + GAP : Math.max(EDGE, top - GAP - ch),
    left: cardLeft,
    arrow: clamp(left + width / 2 - cardLeft, 24, cw - 24)
  }
}

/** The arrow's box is 32px square and sits in the gap, its middle on the line from the card to the lit part. */
const arrowStyle = computed(() => at.value.side === 'right'
  ? { left: '-38px', top: `${at.value.arrow - 16}px` }
  : at.value.side === 'below'
    ? { top: '-38px', left: `${at.value.arrow - 16}px` }
    : { bottom: '-38px', left: `${at.value.arrow - 16}px` })

// ---------- Showing a step ----------
let timers: ReturnType<typeof setTimeout>[] = []
let ticker: ReturnType<typeof setInterval> | undefined
/** Shows the step: the left menu opens or closes for it, its part is brought into view, and the light moves there. */
async function show() {
  const s = step.value
  if (!s) return
  sidebar.value = s.menu
  await nextTick()
  // The left menu scrolls on a short screen: the tab may be below its edge.
  for (const el of targets(s.id).reverse()) el.scrollIntoView({ block: 'nearest' })
  place()
  // The card is hidden until it has a place, and a hidden button cannot take the keyboard.
  await nextTick()
  nextButton.value?.focus({ preventScroll: true })
  // On a phone the left menu slides in, and the card's height follows its text: look again once both have settled.
  timers.forEach(clearTimeout)
  timers = [60, 200, 400].map(ms => setTimeout(place, ms))
}

const next = () => {
  if (last.value) return finish()
  index.value++
  show()
}
const back = () => {
  if (index.value === 0) return
  index.value--
  show()
}

/** The last step's button, or "Skip to the dashboard": the tour is over for this person, on every device. */
async function finish() {
  closed.value = true
  sidebar.value = false
  if (auth.me.value) auth.me.value = { ...auth.me.value, tourSeen: true }
  try {
    await $fetch('/api/settings/tour', { method: 'POST' })
  } catch {
    // Not saved this time (offline, say): the tour is shown once more at the next login.
  }
}

// ---------- Keys: Esc skips, the arrow keys go forward and back, Tab stays inside the card ----------
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') finish()
  else if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') back()
  else if (e.key === 'Tab') {
    const buttons = [...(card.value?.querySelectorAll<HTMLElement>('button') ?? [])]
    if (!buttons.length) return
    const i = buttons.indexOf(document.activeElement as HTMLElement)
    buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]!.focus()
  } else if (!((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) return
  // Handled here, or "Jump to a tool", which would open behind the shadow: the dashboard's own keys do not run.
  e.preventDefault()
  e.stopPropagation()
}

function stop() {
  timers.forEach(clearTimeout)
  timers = []
  clearInterval(ticker)
  window.removeEventListener('resize', place)
  window.removeEventListener('scroll', place, true)
  window.removeEventListener('keydown', onKey, true)
}

watch(open, async (now) => {
  stop()
  if (!now) return
  await nextTick()
  // A locked tab carries no mark, so its step is left out; the other steps speak of the modules this account holds.
  steps.value = dashTourSteps(auth.account.value?.modules).filter(s => targets(s.id).length)
  // Nothing to point at: said nowhere and kept nowhere, so it is tried again the next time the dashboard opens.
  if (!steps.value.length) { closed.value = true; return }
  index.value = 0
  spot.value = null
  window.addEventListener('resize', place)
  window.addEventListener('scroll', place, true)
  window.addEventListener('keydown', onKey, true)
  // The page keeps loading under the shadow (a banner can push the top bar down): the light follows its part.
  ticker = setInterval(place, 500)
  show()
})
// Moving to another page closes the left menu (layouts/app.vue). A step that points into it opens it again.
watch(sidebar, (shown) => { if (open.value && step.value?.menu && !shown) show() })
onBeforeUnmount(stop)
</script>

<template>
  <Transition name="fade">
    <!-- Above everything else in the dashboard, its pop-ups included, also while it fades in. -->
    <div v-if="open && step" class="relative z-[90]">
      <!-- Nothing behind the tour can be pressed or scrolled. Before the light is placed, this is the shadow too. -->
      <div class="fixed inset-0" :class="spot ? '' : 'bg-zinc-900/60'" aria-hidden="true" @wheel.prevent @touchmove.prevent />
      <!-- The light: an empty box over the part, whose very large shadow darkens everything around it. -->
      <div
        v-if="spot"
        class="pointer-events-none fixed rounded-2xl shadow-[0_0_0_9999px_rgba(24,24,27,0.6)] ring-2 ring-white transition-[top,left,width,height] duration-200 motion-reduce:transition-none"
        :style="{ top: `${spot.top}px`, left: `${spot.left}px`, width: `${spot.width}px`, height: `${spot.height}px` }"
        aria-hidden="true"
      />
      <div
        ref="card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dash-tour-title"
        aria-describedby="dash-tour-text"
        class="fixed w-[min(20rem,calc(100vw-1.5rem))] rounded-3xl bg-white p-5 shadow-pop transition-[top,left] duration-200 motion-reduce:transition-none"
        :class="spot ? '' : 'invisible'"
        :style="{ top: `${at.top}px`, left: `${at.left}px` }"
      >
        <!-- The arrow, from the card to the lit part. Drawn pointing left, and turned to point up or down. -->
        <span
          class="pointer-events-none absolute grid h-8 w-8 place-items-center text-white"
          :class="at.side === 'below' ? 'rotate-90' : at.side === 'above' ? '-rotate-90' : ''"
          :style="arrowStyle"
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" class="tour-arrow h-8 w-8" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M29 16H5M14 7l-9 9 9 9" /></svg>
        </span>

        <p class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          {{ tx('Step {n} of {total}', { n: index + 1, total: steps.length }) }}
          <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
        </p>
        <h2 id="dash-tour-title" class="mt-1.5 text-lg font-extrabold leading-snug tracking-tight text-foreground">{{ tx(step.title) }}</h2>
        <p id="dash-tour-text" class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(step.text) }}</p>
        <div class="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button v-if="index > 0" type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted" @click="back">{{ tx('Back') }}</button>
          <button ref="nextButton" type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="next">
            {{ last ? tx('Let\'s start') : tx('Next') }}<AppIcon name="arrow" class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-3 border-t border-border pt-3 text-center">
          <button type="button" class="text-xs font-bold text-muted-foreground hover:text-foreground hover:underline" @click="finish">{{ tx('Skip to the dashboard') }}</button>
        </p>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* The arrow moves a little towards the part it points at, so the eye follows it. */
@keyframes tour-nudge { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(-5px); } }
.tour-arrow { animation: tour-nudge 1.1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .tour-arrow { animation: none; } }
</style>
