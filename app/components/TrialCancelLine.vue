<script setup lang="ts">
/**
 * The cancel promise shown next to trial CTAs (outside the button, so it does not look like a second control).
 * The wording lives here only, so every place says the same thing. `tone="dark"` is for light backgrounds.
 */
defineProps<{ tone?: 'light' | 'dark' }>()
</script>

<template>
  <span class="block text-[11px] font-medium leading-tight" style="text-wrap: balance" :class="tone === 'dark' ? 'text-muted-foreground' : 'text-white/85'">{{ tx('Cancel anytime before it ends. No charge.') }}</span>
</template>
