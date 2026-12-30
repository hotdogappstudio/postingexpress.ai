<script setup lang="ts">
/**
 * Shown where a part of the dashboard has nothing to show yet: what is missing, in a sentence or two, and in the slot
 * the button that gets it (run a scan, connect Google). The dashboard never fills such a part with example numbers.
 * `alert`: the title says that something did not work, so it is red (see .cursor/rules/red-notices.mdc).
 */
withDefaults(defineProps<{ title: string; text?: string; icon?: string; alert?: boolean }>(), { icon: 'chart' })
</script>

<template>
  <div class="grid place-items-center rounded-2xl bg-muted/40 px-6 py-10 text-center">
    <span class="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="icon" class="h-6 w-6" /></span>
    <p class="mt-3 text-base font-extrabold [overflow-wrap:anywhere]" :class="alert && 'text-rose-600'" :role="alert ? 'alert' : undefined">{{ title }}</p>
    <p v-if="text" class="mt-1 max-w-md text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ text }}</p>
    <div v-if="$slots.default" class="mt-4 flex flex-wrap items-center justify-center gap-2"><slot /></div>
  </div>
</template>
