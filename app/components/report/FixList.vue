<script setup lang="ts">
/**
 * The fix cards of one kind in a level, on the report page and in the fix pack panel (see useFixView). A long list
 * shows its first few and a button for the rest, so the level stays short enough to read down. Nothing is left out:
 * the button opens all of them.
 *
 * - items: the fixes to show. level: every fix of the level they are in, to know which card opens its clicks.
 * - sealed: the reader has not agreed to the code warning above yet, so each card keeps its code and steps hidden.
 */
const props = defineProps<{ items: FixItem[]; level: FixItem[]; sealed?: boolean }>()
const { platform, detected, opensSteps, wide, canTick, isDone, stillThere, setDone, saving } = useFixView()

const FIRST = 4
const all = ref(false)
const shown = computed(() => all.value ? props.items : props.items.slice(0, FIRST))
</script>

<template>
  <div>
    <!-- grid-cols-1, said out loud: a column that may be narrower than its widest card. Without it one long page
         address (it does not break) pushed every card of the list past the edge of a small phone. -->
    <ul class="grid grid-cols-1 gap-3" :class="wide && 'lg:grid-cols-2'">
      <ReportFixCard
        v-for="f in shown" :key="f.key" :fix="f" :platform="platform" :detected="detected"
        :done="isDone(f.key)" :still-there="stillThere(f.key)" :can-tick="canTick" :saving="saving === f.key" :open-steps="opensSteps(f, level)" :sealed="sealed"
        @tick="done => setDone(f.key, done)"
      />
    </ul>
    <button v-if="items.length > FIRST" type="button" :aria-expanded="all" class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold text-primary hover:bg-secondary" @click="all = !all">
      <AppIcon name="chevron" class="h-3.5 w-3.5 transition" :class="all && 'rotate-180'" />{{ all ? tx('Show fewer') : tx('Show all {count}', { count: items.length }) }}
    </button>
  </div>
</template>
