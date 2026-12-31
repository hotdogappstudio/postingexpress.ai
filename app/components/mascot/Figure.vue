<script setup lang="ts">
/**
 * The picture of the PostingExpress.ai mascot, with its blink and the two small stars that twinkle by its head.
 * It is as wide as the box it is put in. Pages do not use it directly: they use <MascotPeek> (looking out from
 * behind a box) or <MascotScene> (standing or playing in a space of its own), which also decide when it moves:
 * the blink and the stars run while a parent has the class `is-awake`.
 *
 * The picture itself is <MascotPicture>: the everyday one, or the one in a Christmas hat and scarf while the
 * Christmas promotion is on. Each has its own strip with the eyes closed (-blink, and -xmas-blink), cut from the
 * same place of the picture.
 */
withDefaults(defineProps<{
  /** How wide the mascot is on the screen, so the browser fetches a copy of the right size: "96px", or "(min-width: 640px) 176px, 128px". */
  sizes?: string
}>(), { sizes: '112px' })

const { on: xmas } = useXmas()
</script>

<template>
  <span class="mascot-figure">
    <MascotPicture class="mascot-figure__img" :sizes="sizes" />
    <!-- The same eyes, closed. Shown for a moment now and then: a blink. -->
    <img v-if="xmas" class="mascot-figure__blink" src="/images/postingexpress-mascot-xmas-blink.webp" width="184" height="60" alt="" loading="lazy" decoding="async" draggable="false">
    <img v-else class="mascot-figure__blink" src="/images/postingexpress-mascot-blink.webp" width="160" height="52" alt="" loading="lazy" decoding="async" draggable="false">
    <svg v-for="n in 2" :key="n" class="mascot-figure__spark" :class="`mascot-figure__spark--${n}`" viewBox="0 0 24 24"><path fill="currentColor" d="M12 0c1 7 5 11 12 12-7 1-11 5-12 12-1-7-5-11-12-12 7-1 11-5 12-12Z" /></svg>
  </span>
</template>

<style>
/* Not scoped: <MascotPeek> and <MascotScene> move this picture with their own rules. */
.mascot-figure { position: relative; display: block; width: 100%; aspect-ratio: 734 / 1289; user-select: none; -webkit-user-select: none; }
.mascot-figure__img { width: 100%; height: 100%; filter: drop-shadow(0 2px 4px rgb(76 53 150 / .2)); }
/* Where the eyes are: in the 734 × 1289 picture their strip starts at 173, 450 and is 368 × 120. */
.mascot-figure__blink { position: absolute; left: 23.569%; top: 34.911%; width: 50.136%; height: 9.31%; opacity: 0; }
.mascot-figure__spark { position: absolute; width: 9%; height: auto; opacity: 0; }
.mascot-figure__spark--1 { left: 20%; top: 1%; color: #fbbf24; }
.mascot-figure__spark--2 { left: 76%; top: 7%; color: #a78bfa; }

.is-awake .mascot-figure__blink { animation: mascot-blink 4.7s step-end var(--mascot-delay, 0s) infinite; }
.is-awake .mascot-figure__spark { animation: mascot-twinkle 3.4s ease-in-out infinite; }
.is-awake .mascot-figure__spark--2 { animation-delay: 1.5s; }

@keyframes mascot-blink {
  0%, 100% { opacity: 0; }
  46% { opacity: 1; }
  49% { opacity: 0; }
  91% { opacity: 1; }
  93.5% { opacity: 0; }
  95.5% { opacity: 1; }
  98% { opacity: 0; }
}
@keyframes mascot-twinkle {
  0%, 55%, 100% { opacity: 0; transform: scale(.3) rotate(0); }
  72% { opacity: 1; transform: scale(1) rotate(40deg); }
  90% { opacity: 0; transform: scale(.4) rotate(80deg); }
}
@media (prefers-reduced-motion: reduce) {
  .is-awake .mascot-figure__blink,
  .is-awake .mascot-figure__spark { animation: none; }
}
</style>
