<script setup lang="ts">
/**
 * One headline number. `change` is the difference with the period before, in percent (null when there was nothing
 * to compare with). `goodWhen` says which direction is good news, so a drop in refunds shows green, not red.
 */
const props = withDefaults(defineProps<{
  label: string; value: string; change?: number | null; goodWhen?: 'up' | 'down'; hint?: string; icon?: string; tone?: string; loading?: boolean
}>(), { goodWhen: 'up', tone: 'bg-secondary text-primary' })

// Nothing to say when the number did not move (0 against 0 is the usual case).
const hasChange = computed(() => props.change !== undefined && props.change !== 0)
// `null` means there was nothing in the period before, so anything now is a rise.
const direction = computed(() => (props.change === null ? 'up' : !props.change ? 'flat' : props.change > 0 ? 'up' : 'down'))
const changeClass = computed(() =>
  direction.value === 'flat' ? 'text-muted-foreground' : direction.value === props.goodWhen ? 'text-emerald-700' : 'text-rose-700')
const changeText = computed(() => (props.change === null ? 'new' : pctText(Math.abs(props.change ?? 0))))
</script>

<template>
  <div class="rounded-2xl border border-border bg-white p-4">
    <div class="flex items-center gap-2">
      <span v-if="icon" class="grid h-7 w-7 shrink-0 place-items-center rounded-lg" :class="tone"><AppIcon :name="icon" class="h-3.5 w-3.5" /></span>
      <p class="text-xs font-semibold text-muted-foreground">{{ label }}</p>
    </div>
    <p class="mt-2 text-2xl font-extrabold tracking-tight tabular-nums" :class="loading ? 'animate-pulse text-muted-foreground/40' : ''">{{ loading ? '–' : value }}</p>
    <p class="mt-0.5 min-h-4 text-xs">
      <span v-if="hasChange && !loading" class="font-bold" :class="changeClass">
        <span aria-hidden="true">{{ direction === 'up' ? '↑' : direction === 'down' ? '↓' : '' }}</span>
        <span class="sr-only">{{ direction === 'up' ? 'up' : direction === 'down' ? 'down' : 'no change' }}</span>
        {{ changeText }}
      </span>
      <span v-if="hint" class="font-medium text-muted-foreground" :class="hasChange && !loading ? 'ml-1' : ''">{{ hint }}</span>
    </p>
  </div>
</template>
