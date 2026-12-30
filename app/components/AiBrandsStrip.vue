<script setup lang="ts">
import { SCAN_ENGINES } from '#shared/utils/scanSurvey'
import { AI_BRAND_LOGOS } from '~/utils/aiBrandLogos'

// One tile per assistant, each with the brand's own logo (app/utils/aiBrandLogos.ts). `--logo-h` is how tall a logo is
// shown; each logo's `scale` nudges that so the names look the same size. Two tiles a row on a phone, and as many as
// fit from there on (two in the narrow column of the home page, three on How it works).
const engines = SCAN_ENGINES.map(e => ({ id: e.id, name: e.name, logo: AI_BRAND_LOGOS[e.id] }))
</script>

<template>
  <ul
    class="mx-auto grid w-full max-w-2xl grid-cols-2 gap-3 [--logo-h:1.75rem] sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:gap-4 sm:[--logo-h:2.5rem]"
    :aria-label="tx('AI assistants we check')"
  >
    <li
      v-for="e in engines"
      :key="e.id"
      class="flex h-16 items-center justify-center rounded-2xl border border-border bg-white px-3 shadow-sm sm:h-20"
    >
      <AiLogo v-if="e.logo" :name="e.name" :logo="e.logo" lazy />
      <!-- An assistant added to the scan before its logo is: its name alone. -->
      <span v-else class="text-base font-extrabold tracking-tight sm:text-lg">{{ e.name }}</span>
    </li>
  </ul>
</template>
