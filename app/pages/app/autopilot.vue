<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Autopilot — PostingExpress.ai'), robots: 'noindex' })

// The autopilot switches are not built yet (docs/ROADMAP.md, step 8 and stage 2). Its menu tab is greyed out ("Coming soon", see `soon` in app/utils/dashboard.ts), so this page is only
// reached by typing its address, or from the menu of an account the owner tries new tabs on (see useEarlyTabs).
</script>

<template>
  <div>
    <DashPageHeader hub="autopilot" :description="tx(findHub('autopilot').blurb)" />
    <DashCard>
      <DashNeedsData :icon="findHub('autopilot').icon" :title="tx('Coming soon')" :text="tx('Here you will choose which tasks run by themselves for each brand. Everything stays off until you turn it on.')">
        <NuxtLink to="/app/calendar" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="calendar" class="h-4 w-4" />{{ tx('Open the calendar') }}</NuxtLink>
      </DashNeedsData>
    </DashCard>
  </div>
</template>
