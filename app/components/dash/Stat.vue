<script setup lang="ts">
// `detail`: the tile opens something that says more about its number (a long list, a bigger chart). The words are
// what a screen reader says for it, for example "Visits from Google: see the full list". The whole tile is then a
// button with a small arrow in its corner, and the page hears `open`.
const props = withDefaults(defineProps<{ label: string; value: string | number; delta?: string; hint?: string; icon?: string; tone?: string; detail?: string }>(), {
  tone: 'bg-secondary text-primary'
})
defineEmits<{ open: [] }>()

const deltaClass = computed(() => {
  if (!props.delta) return ''
  if (props.delta.startsWith('-')) return 'text-rose-600'
  if (props.delta.startsWith('+')) return 'text-emerald-600'
  return 'text-muted-foreground'
})
</script>

<template>
  <div class="relative rounded-2xl border border-border bg-white p-4" :class="detail ? 'transition hover:border-primary/50 hover:shadow-soft' : ''">
    <div class="flex items-center gap-2">
      <span v-if="icon" class="grid h-7 w-7 shrink-0 place-items-center rounded-lg" :class="tone"><AppIcon :name="icon" class="h-3.5 w-3.5" /></span>
      <p class="min-w-0 flex-1 text-xs font-semibold text-muted-foreground">{{ label }}</p>
      <AppIcon v-if="detail" name="arrow" class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </div>
    <p class="mt-2 text-2xl font-extrabold tracking-tight">{{ value }}</p>
    <p class="mt-0.5 text-xs font-bold" :class="deltaClass">{{ delta }}<span v-if="hint" class="font-medium text-muted-foreground" :class="delta ? 'ml-1' : ''">{{ hint }}</span></p>
    <!-- Lies over the whole tile, so a tap anywhere on it opens the detail. -->
    <button v-if="detail" type="button" class="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary" :aria-label="detail" @click="$emit('open')" />
  </div>
</template>
