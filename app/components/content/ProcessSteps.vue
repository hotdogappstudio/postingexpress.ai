<script setup lang="ts">
defineProps<{ title?: string; items: { title: string; body: string }[] }>()
</script>

<template>
  <div class="not-prose my-6">
    <p v-if="title" class="mb-3 text-sm font-extrabold">{{ title }}</p>
    <ol class="space-y-3">
      <li v-for="(s, i) in items" :key="s.title" class="flex gap-4 rounded-2xl border border-border bg-white p-4">
        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-extrabold text-white">{{ i + 1 }}</span>
        <div>
          <p class="font-bold">{{ s.title }}</p>
          <p class="mt-1 text-sm leading-relaxed text-muted-foreground">{{ s.body }}</p>
        </div>
      </li>
    </ol>
  </div>
</template>
