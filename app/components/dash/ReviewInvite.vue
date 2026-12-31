<script setup lang="ts">
/**
 * The small box at the top right of the dashboard home that asks the customer for a review, with the thank-you that
 * goes with it: one extra full scan credit, added when our team approves the review (once per account).
 *
 * Shown until this person has written a review, or closes the box (remembered in this browser). An account that
 * already got its credit is still asked, without the promise. The form itself is on /app/review, and stays in
 * Settings for changing the review later.
 */
const CLOSED_KEY = 'postingexpress:review-invite-closed'

const { data, status } = useMyReview()
const closed = ref(false)
onMounted(() => { closed.value = localStorage.getItem(CLOSED_KEY) === '1' })
function close() {
  closed.value = true
  localStorage.setItem(CLOSED_KEY, '1')
}

const show = computed(() => status.value === 'success' && !data.value.review && !closed.value)
const gift = computed(() => data.value.reward === 'open')
</script>

<template>
  <aside v-if="show" :aria-label="tx('Write a review')" class="relative w-full rounded-2xl border border-amber-200 bg-amber-50 p-4 pr-10 sm:max-w-sm">
    <button type="button" class="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-amber-900/60 hover:bg-amber-100 hover:text-amber-900" :aria-label="tx('Close')" @click="close"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
    <p class="flex items-center gap-2 text-sm font-extrabold text-amber-950">
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-400 text-white"><AppIcon name="star" class="h-3.5 w-3.5" filled /></span>
      {{ gift ? tx('Write a review, get a free full scan') : tx('Enjoying PostingExpress.ai? Write a review') }}
    </p>
    <p class="mt-1.5 text-xs leading-relaxed text-amber-950/80">
      <template v-if="gift">{{ tx('Tell other business owners how PostingExpress.ai works for you. Once our team approves your review, 1 extra full scan credit is added to your account.') }}</template>
      <template v-else>{{ tx('Tell other business owners how it works for you. It takes about two minutes.') }}</template>
    </p>
    <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <NuxtLink to="/app/review" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="pen" class="h-3.5 w-3.5" />{{ tx('Write a review') }}</NuxtLink>
      <span v-if="gift" class="text-[11px] font-semibold text-amber-950/70">{{ tx('One credit per account.') }}</span>
    </div>
  </aside>
</template>
