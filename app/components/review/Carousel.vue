<script setup lang="ts">
/**
 * The row of reviews on the home page. It is the browser's own sideways scrolling with snap points, plus two arrow
 * buttons: no slider library, nothing to download. It never shows a review's photos or video (those are on the
 * Reviews page, which a review that has them links to), so the home page stays light.
 */
defineProps<{ reviews: PublicReview[] }>()

const track = ref<HTMLElement | null>(null)
const atStart = ref(true)
const atEnd = ref(true)

function measure() {
  const el = track.value
  if (!el) return
  atStart.value = el.scrollLeft <= 4
  atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
}
/** One box to the left or right. */
function move(direction: 1 | -1) {
  const el = track.value
  if (!el) return
  const box = el.firstElementChild as HTMLElement | null
  el.scrollBy({ left: direction * (box ? box.offsetWidth + 16 : el.clientWidth), behavior: 'smooth' })
}
onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => window.removeEventListener('resize', measure))
</script>

<template>
  <div>
    <!-- One or two reviews sit in the middle (where they fit side by side) instead of at the left edge. -->
    <ul ref="track" class="track flex snap-x snap-mandatory gap-4 overflow-x-auto pb-1" :class="reviews.length === 1 ? 'justify-center' : reviews.length === 2 ? 'sm:justify-center' : ''" tabindex="0" :aria-label="tx('Customer reviews')" @scroll.passive="measure">
      <li v-for="r in reviews" :key="r.id" class="flex w-[86%] shrink-0 snap-start sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]">
        <ReviewCard :review="r" clamp class="w-full">
          <NuxtLinkLocale v-if="r.kind !== 'text'" :to="`/customer-stories#review-${r.id}`" class="mt-3 inline-flex items-center gap-1.5 self-start text-sm font-bold text-primary hover:underline">
            <AppIcon :name="r.kind === 'video' ? 'play' : 'image'" class="h-4 w-4" />{{ r.kind === 'video' ? tx('Watch the video') : tx('See the photos') }}
          </NuxtLinkLocale>
        </ReviewCard>
      </li>
    </ul>
    <div v-if="!(atStart && atEnd)" class="mt-6 flex justify-center gap-3">
      <button type="button" class="grid h-11 w-11 place-items-center rounded-full border border-border bg-white shadow-soft transition hover:border-primary hover:text-primary disabled:opacity-40 disabled:hover:border-border disabled:hover:text-inherit" :disabled="atStart" :aria-label="tx('Earlier reviews')" @click="move(-1)"><AppIcon name="arrow" class="h-5 w-5 rotate-180" /></button>
      <button type="button" class="grid h-11 w-11 place-items-center rounded-full border border-border bg-white shadow-soft transition hover:border-primary hover:text-primary disabled:opacity-40 disabled:hover:border-border disabled:hover:text-inherit" :disabled="atEnd" :aria-label="tx('More reviews')" @click="move(1)"><AppIcon name="arrow" class="h-5 w-5" /></button>
    </div>
  </div>
</template>

<style scoped>
/* The arrows and a swipe move the row; a scrollbar under it would only be clutter. */
.track { scrollbar-width: none; }
.track::-webkit-scrollbar { display: none; }
</style>
