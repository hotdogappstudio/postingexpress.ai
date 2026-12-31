<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Channels — PostingExpress.ai'), robots: 'noindex' })

// Connecting social media accounts is not built yet (docs/ROADMAP.md, step 8). Its menu tab is greyed out ("Coming soon", see `soon` in app/utils/dashboard.ts), so this page is only
// reached by typing its address, or from the menu of an account the owner tries new tabs on (see useEarlyTabs).
</script>

<template>
  <div>
    <DashPageHeader hub="channels" :description="tx(findHub('channels').blurb)" />
    <DashCard>
      <DashNeedsData :icon="findHub('channels').icon" :title="tx('Coming soon')" :text="tx('Here you will connect Instagram, Facebook Pages, Threads and X. Until then, copy each post from your calendar and publish it yourself.')">
        <NuxtLink to="/app/calendar" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="calendar" class="h-4 w-4" />{{ tx('Open the calendar') }}</NuxtLink>
      </DashNeedsData>
    </DashCard>
  </div>
</template>
