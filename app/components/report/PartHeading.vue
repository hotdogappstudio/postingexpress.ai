<script setup lang="ts">
/**
 * The heading of one part of the report (REPORT_PARTS): its coloured label ("Level 1"), its title and the one line
 * under it. The report page shows it above each part (ReportPart) and the fix pack panel above each of its levels,
 * so a level looks the same in both.
 *
 * - id: which part. title: its heading, which can name the platform (see partTitle).
 * - tag: the heading element. The panel's levels sit under the panel's own title, so they are one step lower.
 * Slots: `badge` beside the title ("Beta"), `action` at the end of the row, `default` under the one line.
 */
const props = withDefaults(defineProps<{ id: ReportPartId; title: string; tag?: 'h2' | 'h3' }>(), { tag: 'h2' })
const part = computed(() => REPORT_PARTS.find(p => p.id === props.id)!)
</script>

<template>
  <header class="flex flex-wrap items-start gap-x-3 gap-y-1.5">
    <span class="mt-0.5 shrink-0 rounded-full px-3 py-1 text-xs font-extrabold" :class="REPORT_PART_TONE[id]">{{ tx(part.label) }}</span>
    <div class="min-w-0 flex-1">
      <component :is="tag" class="flex flex-wrap items-center gap-2 font-extrabold leading-snug tracking-tight" :class="tag === 'h2' ? 'text-lg sm:text-xl' : 'text-base'">{{ title }}<slot name="badge" /></component>
      <p class="mt-0.5 text-sm text-muted-foreground">{{ tx(part.blurb) }}</p>
      <slot />
    </div>
    <slot name="action" />
  </header>
</template>
