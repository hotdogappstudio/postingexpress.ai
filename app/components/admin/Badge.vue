<script setup lang="ts">
defineProps<{ tone?: string }>()
</script>

<template>
  <span class="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold" :class="tone ?? 'bg-zinc-100 text-zinc-700'"><slot /></span>
</template>
