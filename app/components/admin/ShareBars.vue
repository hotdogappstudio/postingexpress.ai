<script setup lang="ts">
/**
 * A list of names with a bar each, showing how a total is shared out (cost by section, customers by country).
 * Bars are sized against the largest row, so the biggest one fills the width and the others compare to it.
 * `detail` is extra text under the name; `muted` greys a row out (for "Not known yet" and the like).
 */
export interface ShareBarRow { key: string; label: string; value: number; color?: string; detail?: string; muted?: boolean }

const props = withDefaults(defineProps<{
  rows: ShareBarRow[]
  format?: (n: number) => string
  /** Show each row's share of the total as a percentage. */
  percent?: boolean
  /** Lay the rows out in two columns on wide screens (for long lists such as countries). */
  columns?: boolean
  /** What the list shows, for screen readers. */
  label: string
}>(), { format: (n: number) => n.toLocaleString('en'), percent: true })

const total = computed(() => props.rows.reduce((sum, r) => sum + Math.max(0, r.value), 0))
const largest = computed(() => Math.max(0, ...props.rows.map(r => r.value)))
const width = (v: number) => (largest.value > 0 ? `${Math.max(v > 0 ? 1.5 : 0, v / largest.value * 100)}%` : '0%')
const share = (v: number) => (total.value > 0 ? `${(v / total.value * 100).toFixed(v / total.value >= 0.1 || v === 0 ? 0 : 1)}%` : '–')
</script>

<template>
  <ul :class="columns ? 'grid gap-x-10 gap-y-2.5 sm:grid-cols-2' : 'space-y-2.5'" :aria-label="label">
    <li v-for="r in rows" :key="r.key" :class="r.muted ? 'opacity-60' : ''">
      <div class="flex items-baseline justify-between gap-3 text-sm">
        <span class="min-w-0 truncate font-semibold">{{ r.label }}</span>
        <span class="shrink-0 tabular-nums">
          <span class="font-bold">{{ format(r.value) }}</span>
          <span v-if="percent" class="ml-1.5 inline-block w-10 text-right text-xs text-muted-foreground">{{ share(r.value) }}</span>
        </span>
      </div>
      <div class="mt-1 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div class="h-full rounded-full" :style="{ width: width(r.value), backgroundColor: r.color ?? '#6c47ff' }" />
      </div>
      <p v-if="r.detail" class="mt-0.5 text-xs text-muted-foreground">{{ r.detail }}</p>
    </li>
  </ul>
</template>
