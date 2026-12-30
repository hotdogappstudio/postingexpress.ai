<script setup lang="ts">
// The note shown next to a "Connect" button for Search Console or Analytics, before it is connected: asks whether the
// customer has set the Google tool up for their website at all, and opens our step-by-step guide in a new tab (so the
// setup steps or the Integrations page stay open behind it). The guide opens in the language the dashboard is read in.
defineProps<{ service: 'search' | 'analytics' }>()
</script>

<template>
  <p class="rounded-xl bg-secondary px-3 py-2 text-xs leading-relaxed text-secondary-foreground">
    <template v-if="service === 'search'">{{ tx('Before connecting: have you already set up Google Search Console for your website?') }}</template>
    <template v-else>{{ tx('Before connecting: have you already set up Google Analytics 4 for your website?') }}</template>
    <NuxtLinkLocale :to="GOOGLE_SETUP_GUIDES[service]" target="_blank" class="ml-1 inline-flex items-center gap-1 whitespace-nowrap font-bold text-primary hover:underline">
      {{ tx('See how') }}<AppIcon name="external" class="h-3 w-3" />
    </NuxtLinkLocale>
  </p>
</template>
