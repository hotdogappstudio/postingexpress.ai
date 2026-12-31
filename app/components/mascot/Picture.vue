<script setup lang="ts">
/**
 * One of the four pictures of the PostingExpress.ai mascot, in a box with the shape of that picture. The page's classes
 * say where the box is, how large, and whether it leans or has a shadow:
 *
 *   <MascotPicture look="builder" sizes="144px" class="absolute inset-x-0 top-0 h-auto w-full" />
 *
 * While the Christmas promotion is on (shared/utils/xmas.ts) it shows the same mascot in a Christmas hat and scarf,
 * and goes back to the everyday picture by itself when the promotion is over. The Christmas pictures of the
 * monocle, the builder and the doctor have the frame of their everyday picture. The main one waves, and its hat and
 * its hand reach past the box at both sides, by an eighth of the box's width: its eyes and its feet are where the
 * everyday picture has them, so a page places it the same way. A page that cuts the mascot off at the sides leaves
 * room for that.
 *
 * The pictures are in public/images, each in a few widths. postingexpress-mascot.png (734 × 1289) and
 * postingexpress-mascot-monocle-full.webp are the original cut-outs of the main mascot and of the monocle.
 */
type Look = 'main' | 'monocle' | 'builder' | 'doctor'
const props = withDefaults(defineProps<{
  /** Which mascot. */
  look?: Look
  /** How wide the box is on the screen, so the browser fetches a copy of the right size: "96px", or "(min-width: 640px) 176px, 128px". */
  sizes?: string
}>(), { look: 'main', sizes: '112px' })

/** One picture: its copies by width (the last one is the sharpest), and the size of the sharpest copy. */
type Copies = { name: string, widths: number[], width: number, height: number }
const PICTURES: Record<Look, { box: string, everyday: Copies, xmas: Copies & { wide?: number } }> = {
  main: {
    box: '734 / 1289',
    everyday: { name: 'postingexpress-mascot', widths: [160, 320, 640], width: 640, height: 1124 },
    // These copies are 1.25 times as wide as their name says: the name is the width of the box inside them, which
    // is what the browser has to compare with `sizes`.
    xmas: { name: 'postingexpress-mascot-xmas', widths: [160, 320, 500], width: 625, height: 878, wide: 1.25 }
  },
  monocle: {
    box: '640 / 1115',
    everyday: { name: 'postingexpress-mascot-monocle', widths: [320, 640], width: 640, height: 1115 },
    xmas: { name: 'postingexpress-mascot-monocle-xmas', widths: [320, 588], width: 588, height: 1024 }
  },
  builder: {
    box: '640 / 1066',
    everyday: { name: 'postingexpress-mascot-builder', widths: [320, 640], width: 640, height: 1066 },
    xmas: { name: 'postingexpress-mascot-builder-xmas', widths: [320, 491], width: 491, height: 819 }
  },
  doctor: {
    box: '640 / 1127',
    everyday: { name: 'postingexpress-mascot-doctor', widths: [320, 640], width: 640, height: 1127 },
    xmas: { name: 'postingexpress-mascot-doctor-xmas', widths: [320, 580], width: 580, height: 1024 }
  }
}

const { on } = useXmas()
const picture = computed(() => PICTURES[props.look])
const copies = computed(() => (on.value ? picture.value.xmas : picture.value.everyday))
const file = (width: number) => `/images/${copies.value.name}-${width}.webp`
const srcset = computed(() => copies.value.widths.map(w => `${file(w)} ${w}w`).join(', '))
/** Where a picture that is wider than its box lies: the same part out at each side. */
const place = computed(() => {
  const wide = on.value ? picture.value.xmas.wide : undefined
  return wide ? { position: 'absolute' as const, top: '0', left: `${(1 - wide) * 50}%`, width: `${wide * 100}%` } : undefined
})
</script>

<template>
  <span class="mascot-picture" :style="{ aspectRatio: picture.box }">
    <img
      :key="copies.name"
      class="mascot-picture__img"
      :style="place"
      :src="file(copies.widths[copies.widths.length - 1]!)"
      :srcset="srcset"
      :sizes="sizes"
      :width="copies.width"
      :height="copies.height"
      alt=""
      loading="lazy"
      decoding="async"
      draggable="false"
    >
  </span>
</template>

<style>
/* Not scoped, and the box's own rules count for nothing (:where), so a page's classes always win. */
:where(.mascot-picture) { position: relative; display: block; }
.mascot-picture__img { display: block; width: 100%; height: 100%; max-width: none; }
</style>
