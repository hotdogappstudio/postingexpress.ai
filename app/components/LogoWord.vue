<script setup lang="ts">
// The brand name with the rising arrow drawn through the "O" of SEO. Set the text size with a class.
// `plain` keeps every letter in the surrounding text colour (dark staff screens); `short` leaves out ".ai".
// The name is written in the page once. Screen readers are told it is one picture called "SEOExpress.ai", so they
// say the name as one word and not letter by letter. Do not add a second, hidden copy of the name for them: search
// engines read both copies, and the logo's link to the home page was then labelled "SEOExpress.aiSEOExpress.ai".
const props = defineProps<{ plain?: boolean; short?: boolean }>()
const name = computed(() => (props.short ? 'SEOExpress' : 'SEOExpress.ai'))
</script>

<template>
  <span class="whitespace-nowrap font-extrabold tracking-tight" role="img" :aria-label="name"><span :class="plain ? '' : 'text-primary'">SE<span class="relative mr-[0.05em] inline-block">O<svg viewBox="-70 -70 140 140" class="pointer-events-none absolute left-1/2 top-1/2 h-[1.4em] w-[1.4em] -translate-x-1/2 -translate-y-[46%]" fill="none" stroke="#fbbf24" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M-38 22 -10 -12 4 0 42 -38" /><path d="M20 -38h22v22" /></svg></span></span>Express{{ short ? '' : '.ai' }}</span>
</template>
