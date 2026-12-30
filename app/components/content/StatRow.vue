<script setup lang="ts">
// Big-number cards. Each stat must name its source: figures without one are not published.
defineProps<{ items: { value: string; label: string; source?: string; url?: string }[] }>()
</script>

<template>
  <div class="not-prose my-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    <figure v-for="s in items" :key="s.label" class="rounded-2xl border border-border bg-secondary/60 p-5">
      <p class="text-3xl font-extrabold tracking-tight text-primary">{{ s.value }}</p>
      <figcaption class="mt-1.5 text-sm font-semibold leading-snug">{{ s.label }}</figcaption>
      <TextParts v-if="s.source" tag="p" class="mt-2 text-xs text-muted-foreground" :text="tx('Source: {source}')">
        <template #source>
          <a v-if="s.url" :href="s.url" target="_blank" rel="noopener" class="underline underline-offset-2 hover:text-primary">{{ s.source }}</a>
          <span v-else>{{ s.source }}</span>
        </template>
      </TextParts>
    </figure>
  </div>
</template>
