<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Ads — PostingExpress.ai'), robots: 'noindex' })

// This tool is not built yet. Its menu tab is greyed out ("Coming soon", see `soon` in app/utils/dashboard.ts), so
// this page is only reached by typing its address, or from the menu of an account the owner tries new tabs on (see
// useEarlyTabs). It says what is coming and shows no example ads or numbers.
</script>

<template>
  <div>
    <DashPageHeader hub="ads" :description="tx(findHub('ads').blurb)" />

    <DashCard>
      <DashNeedsData icon="megaphone" :title="tx('Coming soon')" :text="tx('This tool is not open yet. When it is, you will launch Google and Meta ads from here and see what each one costs and brings in.')">
        <NuxtLink to="/app" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="home" class="h-4 w-4" />{{ tx('Go to Home') }}</NuxtLink>
      </DashNeedsData>
    </DashCard>
  </div>
</template>
