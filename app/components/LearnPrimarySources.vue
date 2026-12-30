<script setup lang="ts">
/**
 * Dense outbound citations for GEO / AI Learn guides — primary provider docs, not our own product pages.
 */
import { PRIMARY_SOURCES } from '#shared/utils/primarySources'

defineProps<{ compact?: boolean }>()
</script>

<template>
  <aside class="mt-12 rounded-3xl border border-border bg-cream/50 p-6 sm:p-8" :aria-label="tx('Independent primary sources')">
    <h2 class="text-xl font-extrabold sm:text-2xl">{{ tx('Independent primary sources') }}</h2>
    <p class="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
      {{ tx('Claims about crawlers, schema and AI answers should start from provider documentation. Open these when you change robots.txt or structured data.') }}
    </p>
    <ul class="mt-5 space-y-3">
      <li v-for="s in PRIMARY_SOURCES" :key="s.url" class="text-sm sm:text-base">
        <a :href="s.url" class="font-semibold text-primary underline underline-offset-2" rel="noopener noreferrer" target="_blank">{{ tx(s.name) }}</a>
        <span v-if="!compact" class="mt-0.5 block text-sm text-muted-foreground">{{ tx(s.note) }}</span>
      </li>
    </ul>
    <p class="mt-5 text-sm text-muted-foreground">
      <NuxtLinkLocale to="/learn/primary-sources" class="font-bold text-primary hover:underline">{{ tx('Full primary-sources list') }}</NuxtLinkLocale>
      ·
      <NuxtLinkLocale to="/research" class="font-bold text-primary hover:underline">{{ tx('Research & Insights') }}</NuxtLinkLocale>
      ·
      <NuxtLinkLocale to="/learn/how-we-test" class="font-bold text-primary hover:underline">{{ tx('Editorial standards') }}</NuxtLinkLocale>
    </p>
  </aside>
</template>
