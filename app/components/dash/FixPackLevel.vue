<script setup lang="ts">
/**
 * The fix cards of one level in the fix pack panel: first the scan's top fixes of that level ("Start here"), then
 * the other fixes by kind. Each list shows its first four cards and a button for the rest (ReportFixList). The
 * fixes, the platform and the ticks come from the panel (see useFixView).
 *
 * - level: which level.
 * - sealed: the reader has not agreed to the code warning above yet (Level 2), so each card keeps its code and
 *   steps hidden.
 */
const props = defineProps<{ level: Exclude<FixLevel, 'blocked'>; sealed?: boolean }>()
const { atLevel } = useFixView()

// The top fixes have their own list above, so they are not listed here again.
const rest = computed(() => atLevel(props.level).filter(f => !isTopFix(f)))
const groups = computed(() => FIX_GROUPS.map(g => ({ ...g, items: rest.value.filter(f => f.group === g.id) })).filter(g => g.items.length))
</script>

<template>
  <div class="space-y-5">
    <ReportStartHere :level="level" flat :sealed="sealed" />
    <section v-for="g in groups" :key="g.id">
      <h4 class="mb-2 flex items-center gap-2 text-sm font-extrabold"><AppIcon :name="g.icon" class="h-4 w-4 text-primary" />{{ tx(g.label) }}<span class="text-xs font-bold text-muted-foreground">{{ g.items.length }}</span></h4>
      <ReportFixList :items="g.items" :level="rest" :sealed="sealed" />
    </section>
  </div>
</template>
