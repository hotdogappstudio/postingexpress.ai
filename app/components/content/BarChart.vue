<script setup lang="ts">
// Horizontal bars in plain HTML (no chart library, so it renders on the server and is readable by crawlers).
const props = defineProps<{
  title: string
  unit?: string
  items: { label: string; value: number }[]
  source?: string
  max?: number
}>()

const top = computed(() => props.max ?? Math.max(...props.items.map(i => i.value), 1))
</script>

<template>
  <figure class="not-prose my-6 rounded-2xl border border-border bg-white p-5">
    <figcaption class="text-sm font-extrabold">{{ title }}</figcaption>
    <ul class="mt-4 space-y-3">
      <li v-for="i in items" :key="i.label">
        <div class="flex items-baseline justify-between gap-3 text-sm">
          <span class="font-semibold">{{ i.label }}</span>
          <span class="font-bold tabular-nums text-primary">{{ i.value }}{{ unit }}</span>
        </div>
        <div class="mt-1 h-2.5 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary" :style="{ width: `${(i.value / top) * 100}%` }" /></div>
      </li>
    </ul>
    <p v-if="source" class="mt-3 text-xs text-muted-foreground">{{ tx('Source: {source}', { source }) }}</p>
  </figure>
</template>
