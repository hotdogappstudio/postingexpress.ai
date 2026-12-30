<script setup lang="ts">
/**
 * Picks the countries a report covers: none for everywhere, one to look at a single market, two or more to compare
 * them side by side. The 11 main markets are always offered; other countries appear once they have something to show.
 */
const props = withDefaults(defineProps<{
  /** Two-letter codes, or 'unknown' for visitors whose country could not be told. */
  modelValue: string[]
  /** Countries that have numbers in this period, with what to show next to the name. */
  available?: { code: string; name: string; visits: number }[]
  max?: number
}>(), { available: () => [], max: MARKETING_MAX_COUNTRIES })
const emit = defineEmits<{ 'update:modelValue': [codes: string[]] }>()

const open = ref(false)
const visitsOf = computed(() => new Map(props.available.map(c => [c.code, c.visits])))
const groups = computed(() => {
  const main = MAIN_COUNTRIES.map(c => ({ code: c.code as string, name: c.name }))
  const listed = new Set(main.map(c => c.code))
  // A picked country stays in the list when it has nothing in this period, so it can be unticked.
  const other = [
    ...props.available.filter(c => c.code !== 'unknown' && !listed.has(c.code)).map(c => ({ code: c.code, name: c.name })),
    ...props.modelValue.filter(c => c !== 'unknown' && !listed.has(c) && !visitsOf.value.has(c)).map(c => ({ code: c, name: countryName(c) }))
  ]
  return [
    { title: 'Main markets', rows: main },
    { title: 'Other countries', rows: [...other, { code: 'unknown', name: 'Not known' }] }
  ]
})

const isPicked = (code: string) => props.modelValue.includes(code)
const full = computed(() => props.modelValue.length >= props.max)
function toggle(code: string) {
  if (isPicked(code)) emit('update:modelValue', props.modelValue.filter(c => c !== code))
  else if (!full.value) emit('update:modelValue', [...props.modelValue, code])
}
const text = computed(() => {
  const names = props.modelValue.map(marketingCountryName)
  return names.length ? names.join(', ') : 'All countries'
})

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="relative">
    <button type="button" class="inline-flex h-10 max-w-72 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50" aria-haspopup="dialog" :aria-expanded="open" @click="open = !open">
      <AppIcon name="globe" class="h-4 w-4 shrink-0 text-primary" />
      <span class="truncate">{{ text }}</span>
      <AppIcon name="chevron" class="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>

    <div v-if="open" class="fixed inset-0 z-30" @click="open = false" />
    <Transition name="fade">
      <div v-if="open" class="absolute left-0 z-40 mt-2 w-72 rounded-2xl border border-border bg-white p-2 shadow-soft sm:left-auto sm:right-0" role="dialog" aria-label="Choose countries">
        <div class="flex items-center justify-between gap-2 px-2 pb-1 pt-1">
          <p class="text-xs font-semibold text-muted-foreground">Pick one, or up to {{ max }} to compare</p>
          <button v-if="modelValue.length" type="button" class="shrink-0 text-xs font-bold text-primary hover:underline" @click="emit('update:modelValue', [])">All countries</button>
        </div>
        <div class="max-h-80 overflow-y-auto">
          <template v-for="g in groups" :key="g.title">
            <p class="px-2 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{{ g.title }}</p>
            <label
              v-for="c in g.rows"
              :key="c.code"
              class="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm font-semibold"
              :class="!isPicked(c.code) && full ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:bg-muted/70'"
            >
              <input type="checkbox" class="h-4 w-4 accent-[hsl(var(--primary))]" :checked="isPicked(c.code)" :disabled="!isPicked(c.code) && full" @change="toggle(c.code)" />
              <span class="min-w-0 flex-1 truncate">{{ c.name }}</span>
              <span class="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{{ visitsOf.has(c.code) ? `${visitsOf.get(c.code)!.toLocaleString('en')} visits` : '' }}</span>
            </label>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>
