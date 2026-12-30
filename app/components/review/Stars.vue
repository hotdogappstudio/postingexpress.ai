<script setup lang="ts">
/** The stars of one review, or of the average: `rating` out of five, rounded to whole stars. */
const props = withDefaults(defineProps<{ rating: number; small?: boolean }>(), { small: false })
const full = computed(() => Math.max(0, Math.min(5, Math.round(props.rating))))
</script>

<template>
  <div class="flex" role="img" :aria-label="tx('{stars} out of 5 stars', { stars: full })">
    <AppIcon v-for="n in 5" :key="n" name="star" filled :class="[small ? 'h-3.5 w-3.5' : 'h-4 w-4', n <= full ? 'text-amber-400' : 'text-zinc-200']" />
  </div>
</template>
