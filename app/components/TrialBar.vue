<script setup lang="ts">
/**
 * The one "Start your 7-day free trial" bar fixed to the bottom of the screen. Every page that has such a bar uses
 * this, so it looks and reads the same everywhere:
 *   - the layout, on every public page, for a visitor who did a free check (see useTrialBar): a link back to it;
 *   - the free check (/scan): a button that opens the sign-up box;
 *   - /results, on phones, for a visitor with no free check yet: a button that scrolls to the website box.
 * Hand over `to` for a link; without it the bar is a button that says `start`.
 * The layout keeps room for it under the footer (app/layouts/default.vue), and the help bubble sits above it.
 */
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
  to?: RouteLocationRaw
  /** Phones only: from tablet width up the bar is not shown. */
  phone?: boolean
}>()
const emit = defineEmits<{ start: [] }>()

const look = 'mx-auto flex h-12 w-full max-w-lg items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop transition hover:brightness-110'
</script>

<template>
  <!-- Under the page's top bar (z-40), so the open menu on a phone covers it, not the other way round. -->
  <div class="trial-bar fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white/95 p-3 backdrop-blur" :class="phone ? 'trial-bar-phone sm:hidden' : ''">
    <NuxtLink v-if="to" :to="to" :class="look">
      {{ tx('Start your 7-day free trial') }} <AppIcon name="arrow" class="h-4 w-4" />
    </NuxtLink>
    <button v-else type="button" :class="look" @click="emit('start')">
      {{ tx('Start your 7-day free trial') }} <AppIcon name="arrow" class="h-4 w-4" />
    </button>
    <TrialCancelLine tone="dark" class="mt-1.5 text-center" />
  </div>
</template>
