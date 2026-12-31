<script setup lang="ts">
// Write a review: the customer's own review of us, on a page of its own. The dashboard home links here (see
// DashReviewInvite), and so does the public Reviews page. The same form is also in Settings.
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Write a review — PostingExpress.ai'), robots: 'noindex' })
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <NuxtLink to="/app" class="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"><AppIcon name="arrow" class="h-4 w-4 rotate-180" />{{ tx('Back to Home') }}</NuxtLink>
    <h1 class="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{{ tx('Write a review') }}</h1>
    <ReviewMine class="mt-6" />
  </div>
</template>
