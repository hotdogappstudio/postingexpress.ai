<script setup lang="ts">
/**
 * One or two mascots standing or playing in a space of their own. A decoration: the scene is an ordinary block, as
 * tall as it needs, so the mascots have their own room on the page and are never over anything else.
 *
 *   act="stand"   one mascot standing: it breathes, looks left and right, and hops now and then.
 *   act="pair"    a big one with a small one beside it. The small one keeps hopping.
 *   act="catch"   two mascots throwing a star to each other, one at each end of the scene.
 *   act="chase"   two mascots running after each other from one end of the scene to the other, and back.
 *
 * Size and place come from the page's classes:
 *   `[--mascot:6rem]`      how wide one mascot is (`sm:[--mascot:10rem]` for a larger one on wider screens).
 *                          The scene is 1.95 × that tall (2.3 × for "catch", where the star flies over their heads).
 *   `w-72`, `mx-10`, …     how wide the scene is, for "catch" and "chase". Without it they take the full width.
 *                          "stand" and "pair" are as wide as their mascots: place them with `mx-auto`, `ml-auto`, …
 * The bottom edge of the scene is the floor they stand on. Put the scene right above a box and they stand on it.
 *
 * The mascots move only while they are on the screen, jump when the pointer touches them, and stand still for
 * visitors whose device asks for less motion. They say nothing to screen readers. `npm run check:mascots` looks at
 * every scene and says when something else is in its space.
 * For a mascot that looks out from behind a box, see <MascotPeek>.
 */
const props = withDefaults(defineProps<{
  act?: 'stand' | 'pair' | 'catch' | 'chase'
  /** How wide one mascot is on the screen, so the browser fetches a copy of the right size (see <MascotFigure>). */
  sizes?: string
}>(), { act: 'stand', sizes: '96px' })

const root = ref<HTMLElement>()
const awake = useOnScreen(root)
const actors = computed(() => (props.act === 'stand' ? 1 : 2))

/** Touched by the pointer: a happy jump. */
function cheer(event: PointerEvent) {
  const el = event.currentTarget as HTMLElement
  if ('cheer' in el.dataset || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.dataset.cheer = ''
  setTimeout(() => { delete el.dataset.cheer }, 750)
}
</script>

<template>
  <span ref="root" class="mascot-scene" :class="[`mascot-scene--${props.act}`, { 'is-awake': awake }]" aria-hidden="true">
    <!-- run: carries a mascot across the scene. actor: one mascot with the shadow at its feet. jump: its hops. -->
    <span v-for="n in actors" :key="n" class="mascot-scene__run" :class="`mascot-scene__run--${n}`">
      <span class="mascot-scene__actor" @pointerenter="cheer">
        <span class="mascot-scene__shadow" />
        <span class="mascot-scene__jump"><MascotFigure :sizes="props.sizes" /></span>
      </span>
    </span>
    <span v-if="props.act === 'catch'" class="mascot-scene__toss">
      <svg class="mascot-scene__star" viewBox="0 0 24 24"><path fill="#fbbf24" stroke="#f59e0b" stroke-width="1" stroke-linejoin="round" d="m12 2.2 2.9 6.2 6.7.8-5 4.6 1.4 6.7-6-3.4-6 3.4 1.4-6.7-5-4.6 6.7-.8Z" /></svg>
    </span>
  </span>
</template>

<style>
/* Not scoped: the page's own classes (size, place, which screens) must be able to win over these. */
.mascot-scene { position: relative; height: calc(var(--mascot) * 1.95); pointer-events: none; user-select: none; -webkit-user-select: none; }
.mascot-scene--catch { height: calc(var(--mascot) * 2.3); }
/* What a page's own classes replace. */
:where(.mascot-scene) { display: block; --mascot: 6rem; width: var(--mascot); }
:where(.mascot-scene--pair) { width: calc(var(--mascot) * 1.5); }
:where(.mascot-scene--catch, .mascot-scene--chase) { width: 100%; }

.mascot-scene__run { position: absolute; left: 0; bottom: 0; display: block; width: 100%; height: 0; }
.mascot-scene__actor { position: absolute; left: 0; bottom: 0; display: block; width: var(--mascot); pointer-events: auto; }
.mascot-scene__jump { position: relative; display: block; transform-origin: 50% 100%; }
.mascot-scene .mascot-figure { transform-origin: 50% 100%; }
.mascot-scene__shadow { position: absolute; left: 14%; bottom: 0; display: block; width: 72%; aspect-ratio: 7 / 1; border-radius: 50%; background: radial-gradient(closest-side, rgb(60 40 120 / .3), rgb(60 40 120 / 0)); }

/* pair: the small one stands at the big one's side. */
.mascot-scene--pair .mascot-scene__run--2 .mascot-scene__actor { left: calc(var(--mascot) * .98); width: calc(var(--mascot) * .5); }
/* catch: one at each end, the star between them at the height of their heads. */
.mascot-scene--catch .mascot-scene__run--2 .mascot-scene__actor { left: auto; right: 0; }
.mascot-scene__toss { position: absolute; left: calc(var(--mascot) * .9); bottom: calc(var(--mascot) * .95); display: block; width: calc(100% - var(--mascot) * 2.1); height: 0; }
.mascot-scene__star { position: absolute; left: 0; bottom: 0; width: calc(var(--mascot) * .3); height: auto; filter: drop-shadow(0 1px 2px rgb(180 100 0 / .35)); }
/* chase: each has its own stretch of the floor, so one is always a little ahead of the other. */
.mascot-scene--chase .mascot-scene__run { width: calc(100% - var(--mascot) * 2.15); }
.mascot-scene--chase .mascot-scene__run--1 { left: calc(var(--mascot) * 1.15); }

.mascot-scene.is-awake .mascot-figure { animation: mascot-scene-sway 6s ease-in-out infinite; }
.mascot-scene.is-awake .mascot-scene__jump { animation: mascot-scene-idle 8s ease-in-out .6s infinite; }
.mascot-scene--pair.is-awake .mascot-scene__run--2 .mascot-scene__jump { animation: mascot-scene-bounce 1.7s ease-in-out infinite; }
.mascot-scene--catch.is-awake .mascot-scene__run--1 .mascot-scene__jump { animation: mascot-scene-catch-1 3.6s ease-in-out infinite; }
.mascot-scene--catch.is-awake .mascot-scene__run--2 .mascot-scene__jump { animation: mascot-scene-catch-2 3.6s ease-in-out infinite; }
.mascot-scene--catch.is-awake .mascot-scene__toss { animation: mascot-scene-toss 3.6s linear infinite; }
.mascot-scene--catch.is-awake .mascot-scene__star { animation: mascot-scene-arc 3.6s linear infinite; }
.mascot-scene--chase.is-awake .mascot-scene__run { animation: mascot-scene-run 6.5s ease-in-out infinite alternate; will-change: transform; }
.mascot-scene--chase.is-awake .mascot-scene__jump { animation: mascot-scene-waddle .46s ease-in-out infinite alternate; }
.mascot-scene--chase.is-awake .mascot-scene__run--2 .mascot-scene__jump { animation-delay: -.23s; }
.mascot-scene--chase.is-awake .mascot-figure { animation: none; }
/* Touched by the pointer (see cheer() above). */
.mascot-scene .mascot-scene__actor[data-cheer] .mascot-scene__jump { animation: mascot-scene-cheer .75s ease-out; }

@keyframes mascot-scene-sway {
  0%, 100% { transform: rotate(0); }
  30% { transform: rotate(-2.5deg); }
  65% { transform: rotate(2.5deg); }
}
/* Breathing, then one hop: down, up, land. */
@keyframes mascot-scene-idle {
  0%, 26%, 52%, 82%, 100% { transform: none; }
  13%, 39% { transform: scale(1.012, .988); }
  62% { transform: scale(1.06, .92); }
  69% { transform: translateY(-8%) scale(.97, 1.04); }
  76% { transform: scale(1.05, .94); }
}
@keyframes mascot-scene-bounce {
  0%, 46%, 100% { transform: none; }
  12% { transform: scale(1.07, .91); }
  27% { transform: translateY(-17%) scale(.96, 1.05); }
  40% { transform: scale(1.06, .93); }
}
@keyframes mascot-scene-cheer {
  0% { transform: scale(1.08, .9); }
  38% { transform: translateY(-9.5%) scale(.96, 1.05); }
  72% { transform: scale(1.06, .93); }
  100% { transform: none; }
}
/* The star is with the first mascot until 8% of the time, in the air until 45%, with the second until 58%, and in
   the air again until 95%. Each of them hops as it throws. */
@keyframes mascot-scene-toss {
  0%, 8% { transform: translateX(0); }
  45%, 58% { transform: translateX(100%); }
  95%, 100% { transform: translateX(0); }
}
@keyframes mascot-scene-arc {
  0% { transform: translateY(0) rotate(0); }
  8% { transform: translateY(0) rotate(0); animation-timing-function: cubic-bezier(.2, .55, .45, 1); }
  26.5% { transform: translateY(-300%) rotate(180deg); animation-timing-function: cubic-bezier(.55, 0, .8, .45); }
  45% { transform: translateY(0) rotate(360deg); }
  58% { transform: translateY(0) rotate(360deg); animation-timing-function: cubic-bezier(.2, .55, .45, 1); }
  76.5% { transform: translateY(-300%) rotate(180deg); animation-timing-function: cubic-bezier(.55, 0, .8, .45); }
  95%, 100% { transform: translateY(0) rotate(0); }
}
@keyframes mascot-scene-catch-1 {
  0%, 14%, 100% { transform: none; }
  3% { transform: scale(1.06, .92); }
  8% { transform: translateY(-6%) scale(.97, 1.04); }
  96% { transform: scale(1.03, .96); }
}
@keyframes mascot-scene-catch-2 {
  0%, 44%, 64%, 100% { transform: none; }
  46% { transform: scale(1.03, .96); }
  53% { transform: scale(1.06, .92); }
  58% { transform: translateY(-6%) scale(.97, 1.04); }
}
@keyframes mascot-scene-run {
  from { transform: translateX(0); }
  to { transform: translateX(100%); }
}
@keyframes mascot-scene-waddle {
  from { transform: translateY(0) rotate(-6deg); }
  50% { transform: translateY(-3.5%) rotate(0); }
  to { transform: translateY(0) rotate(6deg); }
}

/* Less motion asked for: they simply stand there. (!important: some rules above name more classes.) */
@media (prefers-reduced-motion: reduce) {
  .mascot-scene .mascot-figure,
  .mascot-scene .mascot-scene__jump,
  .mascot-scene .mascot-scene__run,
  .mascot-scene .mascot-scene__toss,
  .mascot-scene .mascot-scene__star { animation: none !important; }
}
@media print {
  .mascot-scene { display: none; }
}
</style>
