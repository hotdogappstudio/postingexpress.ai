<script setup lang="ts">
// How far a brand's Brand Brain is filled in: one small bar per part, and the number in words.
const props = defineProps<{ parts: readonly BrandPart[] }>()
const words = computed(() => props.parts.length === BRAND_PARTS.length
  ? tx('Brand Brain filled in')
  : tx('Brand Brain: {done} of {total} parts filled in', { done: props.parts.length, total: BRAND_PARTS.length }))
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
    <span class="flex gap-1" aria-hidden="true">
      <span v-for="p in BRAND_PARTS" :key="p.id" class="h-1.5 w-6 rounded-full" :class="parts.includes(p.id) ? 'bg-emerald-500' : 'bg-zinc-200'" />
    </span>
    <span class="text-xs text-muted-foreground">{{ words }}</span>
  </div>
</template>
