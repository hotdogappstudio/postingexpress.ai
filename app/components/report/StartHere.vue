<script setup lang="ts">
/**
 * What a level opens with, on the report page and in the fix pack panel: the scan's top fixes that belong to that
 * level, in the order the scan ranked them, each with its place ("Priority 2 of 8"). They are shown here and nowhere
 * else, so the part above the levels holds only what we measured and no fix is said twice.
 *
 * A report made before the levels existed has top fixes nobody sorted. They all open Level 3 (see fixLevel), with a
 * line that says so.
 *
 * - level: which level this opens.
 * - sealed: the reader has not agreed to the code warning yet (Level 2), so each card keeps its "how" hidden.
 * - flat: a heading with the cards under it, as the other kinds of fix in the panel have, in place of a box that
 *   folds away (the report).
 */
const props = defineProps<{ level: Exclude<FixLevel, 'blocked'>; sealed?: boolean; flat?: boolean }>()
const { atLevel } = useFixView()

const list = computed(() => atLevel(props.level).filter(isTopFix))
const unsorted = computed(() => list.value.some(f => !f.level))
const note = computed(() => tx('The fixes from your scan that help most, in the order the scan ranked them.'))
const unsortedNote = computed(() => tx('This report was made before fixes were sorted into levels, so they are all listed here. Your next full scan sorts them.'))
</script>

<template>
  <section v-if="list.length && flat">
    <h4 class="flex items-center gap-2 text-sm font-extrabold"><AppIcon name="bolt" class="h-4 w-4 text-primary" />{{ tx('Start here') }}<span class="text-xs font-bold text-muted-foreground">{{ list.length }}</span></h4>
    <p class="mb-2 mt-0.5 text-xs text-muted-foreground">{{ note }}</p>
    <p v-if="unsorted" class="mb-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">{{ unsortedNote }}</p>
    <ReportFixList :items="list" :level="list" :sealed="sealed" />
  </section>
  <DashCard v-else-if="list.length" dense :id="`start-${level}`" collapsible :title="tx('Start here')" :subtitle="note">
    <p v-if="unsorted" class="mb-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">{{ unsortedNote }}</p>
    <ReportFixList :items="list" :level="list" :sealed="sealed" />
  </DashCard>
</template>
