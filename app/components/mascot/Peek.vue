<script setup lang="ts">
/**
 * The mascot looking out from behind a box. It is a decoration: never in front of anything.
 *
 * It is cut off along one straight line, the edge of the box it hides behind, so it cannot be drawn over that box.
 * The page decides the rest with ordinary classes: where the line is, how wide the mascot is, and on which screens
 * it is shown. The page must also make sure that the space the mascot comes out into is empty on every screen and
 * in every language: `npm run check:mascots` looks at every mascot and says when something is in its way.
 *
 *   <div class="relative">                                   the wrapper has the same top edge as the box
 *     <MascotPeek class="right-10 top-0 w-20 lg:w-24" />     over that top edge, 2.5rem from the right
 *     <div class="rounded-3xl border bg-white">…</div>
 *   </div>
 *
 *   from="top"    looks over a top edge: `top-0` puts it on the wrapper's top edge, `bottom-0` on the bottom edge of
 *                 a section. It comes up 0.9 × its width above the line.
 *   from="left"   leans out of the left side of a box: `left-0` and a `top-…`. It reaches 1 × its width out to the
 *   from="right"  side, between its `top` and 1.6 × its width below that, so the box must be at least that tall
 *                 there. `from="right"` is the same with `right-0`.
 *
 * Write it before the box in the template, so a box that lifts when the pointer is over it stays in front.
 * The mascot moves only while it is on the screen, ducks for a moment when the pointer touches it, and stands still
 * for visitors whose device asks for less motion. It says nothing to screen readers.
 * For a mascot that stands or plays in a space of its own, see <MascotScene>.
 */
const props = withDefaults(defineProps<{
  from?: 'top' | 'left' | 'right'
  /** Seconds to wait before it first comes out. Give the mascots of one page different waits, so they do not move together. */
  delay?: number
  /** Seconds from one time it comes out to the next. Higher is slower. */
  every?: number
  /** How far a top-edge (or flat side) mascot pops out, in percent of its height (48 = head only, 74 = head, magnifying glass and badge). */
  rise?: number
  /** For a side mascot (from="left" or from="right"): slide straight out horizontally (90°) instead of leaning at an angle. */
  flat?: boolean
  /** How wide the mascot is on the screen, so the browser fetches a sharp enough copy (see <MascotFigure>). */
  sizes?: string
}>(), { from: 'top', delay: 0.4, every: 16, rise: 48, flat: false, sizes: '112px' })

const root = ref<HTMLElement>()
const lift = ref<HTMLElement>()
// Own watcher (not useOnScreen): wake as soon as the peek is near the screen, so the rise starts when the
// visitor scrolls to the section instead of waiting until it sits in the middle of the viewport.
const awake = ref(false)
let watcher: IntersectionObserver | undefined
let back: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  if (!root.value) return
  watcher = new IntersectionObserver(([entry]) => { awake.value = !!entry?.isIntersecting }, { rootMargin: '120px 0px 120px 0px' })
  watcher.observe(root.value)
})
onBeforeUnmount(() => { watcher?.disconnect(); clearTimeout(back) })

/** Touched by the pointer: it ducks behind its box from wherever it is, then comes out again from the start. */
function duck() {
  const box = root.value
  const el = lift.value
  if (!box || !el || 'shy' in box.dataset || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.style.transform = getComputedStyle(el).transform
  box.dataset.shy = ''
  void el.offsetWidth
  el.style.transform = ''
  back = setTimeout(() => { delete box.dataset.shy }, 1400)
}
</script>

<template>
  <span
    ref="root"
    class="mascot-peek"
    :class="[`mascot-peek--${props.from}`, { 'mascot-peek--flat': props.flat, 'is-awake': awake }]"
    :style="{ '--mascot-delay': `${props.delay}s`, '--mascot-every': `${props.every}s`, '--mascot-rise': `${props.rise}%` }"
    aria-hidden="true"
  >
    <span ref="lift" class="mascot-peek__lift" @pointerenter="duck"><MascotFigure :sizes="props.sizes" /></span>
  </span>
</template>

<style>
/* Not scoped: the page's own classes (width, place, which screens) must be able to win over these. */
.mascot-peek {
  position: absolute;
  height: 0;
  pointer-events: none;
  /* Nothing below the line is drawn: that part is "behind the box". */
  clip-path: inset(-999px -999px 0 -999px);
}
/* What a page's own classes replace: `hidden lg:block` for the screens it is shown on, `w-…` for its size. */
:where(.mascot-peek) { display: block; width: 5.5rem; }
/* Nothing to the right (left) of the line is drawn. */
.mascot-peek--left { clip-path: inset(-999px 100% -999px -999px); }
.mascot-peek--right { clip-path: inset(-999px -999px -999px 100%); }

/* The picture starts fully behind the line. The numbers in the keyframes are parts of the picture's height:
   the eyes are 39.5% down, the mouth 43%, the chin 50%. */
.mascot-peek__lift { position: absolute; left: 0; top: 0; display: block; width: 100%; pointer-events: auto; }
.mascot-peek--left .mascot-peek__lift,
.mascot-peek--right .mascot-peek__lift { margin-top: -30%; transform-origin: 50% 100%; }
.mascot-peek .mascot-figure { transform-origin: 50% 78%; }
.mascot-peek--left .mascot-figure,
.mascot-peek--right .mascot-figure { transform-origin: 50% 100%; }

.mascot-peek.is-awake .mascot-peek__lift { animation: mascot-peek-top var(--mascot-every) ease-in-out var(--mascot-delay) infinite; will-change: transform; }
.mascot-peek--left.is-awake .mascot-peek__lift { animation-name: mascot-peek-left; }
.mascot-peek--right.is-awake .mascot-peek__lift { animation-name: mascot-peek-right; }
.mascot-peek.is-awake .mascot-figure { animation: mascot-peek-wobble calc(var(--mascot-every) * 0.45) ease-in-out infinite; }
.mascot-peek--left.is-awake .mascot-figure,
.mascot-peek--right.is-awake .mascot-figure { animation-name: mascot-peek-sway; }

/* Horizontal side peek: rotate the top-peek 90° so it slides straight out sideways behind the card's edge. */
.mascot-peek--right.mascot-peek--flat {
  left: 100%;
  right: auto;
  clip-path: inset(-999px -999px 0 -999px);
  transform-origin: 0% 0%;
  transform: rotate(90deg);
}
.mascot-peek--left.mascot-peek--flat {
  right: 100%;
  left: auto;
  clip-path: inset(-999px -999px 0 -999px);
  transform-origin: 100% 0%;
  transform: rotate(-90deg);
}
.mascot-peek--flat .mascot-peek__lift { margin-top: 0; transform-origin: 50% 100%; }
.mascot-peek--flat .mascot-figure { transform-origin: 50% 78%; }
.mascot-peek--flat.is-awake .mascot-peek__lift { animation-name: mascot-peek-top; }
.mascot-peek--flat.is-awake .mascot-figure { animation-name: mascot-peek-wobble; }

/* Ducking away from the pointer (see duck() above): from where it is, back behind the line. */
.mascot-peek[data-shy] .mascot-peek__lift { animation: none; transition: transform .35s cubic-bezier(.5, 0, .9, .5); }

/* Rise starts early in the cycle so when the section scrolls into view the peek motion begins at once; then it holds, hops, and ducks away. */
@keyframes mascot-peek-top {
  0% { transform: translateY(0); }
  4%, 9% { transform: translateY(-42.5%); }
  14% { transform: translateY(calc(var(--mascot-rise) * -1 - 2.5%)); }
  17% { transform: translateY(calc(var(--mascot-rise) * -1 + 1%)); }
  19%, 54% { transform: translateY(calc(var(--mascot-rise) * -1)); }
  57% { transform: translateY(calc(var(--mascot-rise) * -1 - 3%)); }
  60%, 82% { transform: translateY(calc(var(--mascot-rise) * -1)); }
  84.5% { transform: translateY(calc(var(--mascot-rise) * -1 - 1.5%)); }
  92%, 100% { transform: translateY(0); }
}
/* Leaning out sideways: a little first, then far enough to show the whole face. */
@keyframes mascot-peek-left {
  0% { transform: none; }
  4%, 9% { transform: translateX(-5%) rotate(-31deg); }
  12% { transform: translateX(-5%) rotate(-46deg); }
  14%, 80% { transform: translateX(-5%) rotate(-42deg); }
  82% { transform: translateX(-5%) rotate(-44deg); }
  87%, 100% { transform: none; }
}
@keyframes mascot-peek-right {
  0% { transform: none; }
  4%, 9% { transform: translateX(5%) rotate(31deg); }
  12% { transform: translateX(5%) rotate(46deg); }
  14%, 80% { transform: translateX(5%) rotate(42deg); }
  82% { transform: translateX(5%) rotate(44deg); }
  87%, 100% { transform: none; }
}
@keyframes mascot-peek-wobble {
  0%, 100% { transform: rotate(0); }
  18% { transform: rotate(-5deg); }
  42% { transform: rotate(4deg); }
  66% { transform: rotate(-2deg); }
  84% { transform: rotate(2deg); }
}
@keyframes mascot-peek-sway {
  0%, 100% { transform: rotate(0); }
  30% { transform: rotate(-3deg); }
  65% { transform: rotate(3deg); }
}

/* Less motion asked for: it is simply there, looking out. (!important: the rules above name more classes.) */
@media (prefers-reduced-motion: reduce) {
  .mascot-peek .mascot-peek__lift { animation: none !important; transform: translateY(calc(var(--mascot-rise) * -1)); }
  .mascot-peek--left .mascot-peek__lift { transform: translateX(-5%) rotate(-42deg); }
  .mascot-peek--right .mascot-peek__lift { transform: translateX(5%) rotate(42deg); }
  .mascot-peek.mascot-peek--flat .mascot-peek__lift { transform: translateY(calc(var(--mascot-rise) * -1)); }
  .mascot-peek .mascot-figure { animation: none !important; }
}
@media print {
  .mascot-peek { display: none; }
}
</style>
