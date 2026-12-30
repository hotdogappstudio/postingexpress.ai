<script setup lang="ts">
const props = withDefaults(defineProps<{ value: number; size?: number; label?: string }>(), { size: 88 })

const color = computed(() => scoreBand(props.value).color)
const C = 2 * Math.PI * 40
</script>

<template>
  <div class="relative shrink-0" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg viewBox="0 0 100 100" class="h-full w-full -rotate-90" role="img" :aria-label="tx('{label}: {value} out of 100', { label: label || tx('Score'), value })">
      <circle cx="50" cy="50" r="40" fill="none" stroke="#f1ece4" stroke-width="10" />
      <circle cx="50" cy="50" r="40" fill="none" :stroke="color" stroke-width="10" stroke-linecap="round" :stroke-dasharray="C" :stroke-dashoffset="C * (1 - value / 100)" class="chart-line" />
    </svg>
    <span v-if="size >= 48" class="absolute inset-0 grid place-items-center text-center">
      <span>
        <span class="block font-extrabold leading-none" :style="{ fontSize: `${size / 4}px` }">{{ value }}</span>
        <span v-if="label" class="mt-0.5 block text-[10px] font-semibold text-muted-foreground">{{ label }}</span>
      </span>
    </span>
  </div>
</template>
