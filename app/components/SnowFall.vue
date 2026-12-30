<script setup lang="ts">
/**
 * Snow falling over the public pages while the Christmas promotion is on (shared/utils/xmas.ts). A decoration:
 * it lies over the page but never takes a click, it passes behind the top bar, the sign-up box and every pop-up,
 * and it says nothing to screen readers. The flakes are pale blue, because white would not show on the cream page.
 * For a visitor whose device asks for less motion a few flakes stand still, and nothing of it is printed.
 */
const { on } = useXmas()

const FLAKES = 17
/** A number from 0 to 1 that is always the same for the same flake, so the server and the browser draw the same snow. */
const part = (flake: number, salt: number) => ((Math.imul(flake + 1, 2654435761) ^ Math.imul(salt, 362437)) >>> 7) % 1000 / 1000
const flakes = Array.from({ length: FLAKES }, (_, i) => ({
  // Every third one is a six-armed flake, the others are soft dots.
  star: i % 3 === 0,
  style: {
    '--x': `${Math.round(part(i, 1) * 1000) / 10}%`,
    '--y': `${Math.round(part(i, 2) * 900) / 10}%`,
    '--size': `${i % 3 === 0 ? 12 + Math.round(part(i, 3) * 10) : 5 + Math.round(part(i, 3) * 5)}px`,
    '--time': `${11 + Math.round(part(i, 4) * 12)}s`,
    // A wait below zero: the flake is already on its way down when the page opens, so the snow does not start in a row.
    '--wait': `-${Math.round(part(i, 5) * 230) / 10}s`,
    '--drift': `${Math.round(part(i, 6) * 120) - 60}px`,
    '--see': `${(45 + Math.round(part(i, 7) * 45)) / 100}`
  }
}))
</script>

<template>
  <div v-if="on" class="snow" aria-hidden="true">
    <span v-for="(f, i) in flakes" :key="i" class="snow__flake" :style="f.style">
      <svg v-if="f.star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <path v-for="turn in [0, 60, 120]" :key="turn" :transform="`rotate(${turn} 12 12)`" d="M12 2v20M9.4 4.4 12 7l2.6-2.6M9.4 19.6 12 17l2.6 2.6" />
      </svg>
      <span v-else class="snow__dot" />
    </span>
  </div>
</template>

<style>
/* Under the page's top bar (z-40) and everything that opens over the page; over the page itself. */
.snow { position: fixed; inset: 0; z-index: 35; overflow: hidden; pointer-events: none; user-select: none; -webkit-user-select: none; }
.snow__flake {
  position: absolute;
  left: var(--x);
  top: -32px;
  display: block;
  width: var(--size);
  height: var(--size);
  color: #9cc4f3;
  opacity: var(--see);
  filter: drop-shadow(0 1px 1px rgb(59 110 190 / .25));
  animation: snow-fall var(--time) linear var(--wait) infinite;
  will-change: transform;
}
.snow__flake svg { display: block; width: 100%; height: 100%; }
.snow__dot { display: block; width: 100%; height: 100%; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #ffffff, #b9d7f8 70%); }

@keyframes snow-fall {
  from { transform: translate3d(0, 0, 0) rotate(0); }
  to { transform: translate3d(var(--drift), calc(100vh + 64px), 0) rotate(200deg); }
}

/* Phones: half the snow. */
@media (max-width: 639px) {
  .snow__flake:nth-child(2n) { display: none; }
}
/* Less motion asked for: a few flakes, standing still. */
@media (prefers-reduced-motion: reduce) {
  .snow__flake { top: var(--y); animation: none; }
  .snow__flake:not(:nth-child(4n + 1)) { display: none; }
}
@media print {
  .snow { display: none; }
}
</style>
