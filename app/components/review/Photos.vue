<script setup lang="ts">
/**
 * The photos of a review: small squares that are only fetched when they come into view (their 640-pixel copies),
 * and the full picture only when the visitor clicks one to see it larger.
 */
const props = defineProps<{ photos: Pick<ReviewPhoto, 'url' | 'thumbUrl' | 'width' | 'height'>[]; name: string }>()

/** Which photo is open large, by position, or null. */
const open = ref<number | null>(null)
const step = (by: number) => {
  if (open.value !== null) open.value = (open.value + by + props.photos.length) % props.photos.length
}
const onKey = (e: KeyboardEvent) => {
  if (open.value === null) return
  if (e.key === 'Escape') open.value = null
  else if (e.key === 'ArrowRight') step(1)
  else if (e.key === 'ArrowLeft') step(-1)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div>
    <div class="grid grid-cols-4 gap-2">
      <button v-for="(p, i) in photos" :key="p.thumbUrl" type="button" class="aspect-square overflow-hidden rounded-xl bg-muted transition hover:opacity-90" :aria-label="tx('Show photo {n} of {total} larger', { n: i + 1, total: photos.length })" @click="open = i">
        <img :src="p.thumbUrl" :width="p.width" :height="p.height" :alt="tx('Photo {n} from {name}\'s review', { n: i + 1, name })" loading="lazy" decoding="async" class="h-full w-full object-cover" />
      </button>
    </div>

    <Teleport to="body">
      <div v-if="open !== null && photos[open]" class="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4" role="dialog" aria-modal="true" :aria-label="tx('Photo from {name}\'s review', { name })" @click.self="open = null">
        <img :key="photos[open]!.url" :src="photos[open]!.url" :width="photos[open]!.width" :height="photos[open]!.height" :alt="tx('Photo {n} from {name}\'s review', { n: open + 1, name })" class="max-h-[88vh] w-auto max-w-full rounded-2xl object-contain" />
        <button type="button" class="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-zinc-900" :aria-label="tx('Close')" @click="open = null"><AppIcon name="x" class="h-5 w-5" /></button>
        <template v-if="photos.length > 1">
          <button type="button" class="absolute left-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-zinc-900" :aria-label="tx('Previous photo')" @click="step(-1)"><AppIcon name="arrow" class="h-5 w-5 rotate-180" /></button>
          <button type="button" class="absolute right-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-zinc-900" :aria-label="tx('Next photo')" @click="step(1)"><AppIcon name="arrow" class="h-5 w-5" /></button>
        </template>
      </div>
    </Teleport>
  </div>
</template>
