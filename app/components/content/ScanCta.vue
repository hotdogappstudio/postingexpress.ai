<script setup lang="ts">
// Contextual call to action: "check this on your own site". Links into the existing free-check scan.
// Without a text or a button of its own, it shows the usual ones below, in the reader's language.
withDefaults(defineProps<{ text?: string; button?: string; to?: string }>(), {
  to: '/free-check'
})
</script>

<template>
  <aside class="not-prose my-8 flex flex-col items-start justify-between gap-4 rounded-2xl bg-primary px-6 py-5 text-white shadow-pop sm:flex-row sm:items-center">
    <p class="text-sm font-semibold leading-snug sm:max-w-md sm:text-base">{{ text ?? tx('Want to see how your own site does on this? Paste your link and get a free check.') }}</p>
    <NuxtLinkLocale :to="to" class="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-sm font-extrabold text-primary transition hover:-translate-y-0.5">
      {{ button ?? tx('Check my site free') }}<AppIcon name="arrow" class="h-4 w-4" />
    </NuxtLinkLocale>
  </aside>
</template>
