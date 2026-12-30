<script setup lang="ts">
defineProps<{ title?: string; items: string[] }>()
</script>

<template>
  <div class="not-prose my-6 rounded-2xl border border-border bg-white p-5">
    <p v-if="title" class="mb-3 text-sm font-extrabold">{{ title }}</p>
    <ul class="space-y-2.5 text-sm sm:text-[15px]">
      <li v-for="i in items" :key="i" class="flex items-start gap-2.5">
        <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>{{ i }}</span>
      </li>
    </ul>
  </div>
</template>
