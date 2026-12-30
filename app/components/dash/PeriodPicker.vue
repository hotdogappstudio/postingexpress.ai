<script setup lang="ts">
/**
 * Picks the period the Traffic & Rivals page shows: a ready-made one (1 week to 1 year) or any two dates. The dates
 * are picked on the browser's own calendar, which every phone and computer shows in its owner's language.
 * What the choices stand for: shared/utils/trafficPeriod.ts.
 */
const period = defineModel<TrafficPeriod>({ required: true })

/** The ready-made period that is on, as its number of days. 0 while two picked dates are shown. */
const presetDays = computed(() => 'days' in period.value ? period.value.days : 0)
const picked = computed(() => 'days' in period.value ? null : period.value)
/** "1 Dec – 20 Dec 2026": the year is written once when both dates are in the same year. */
const pickedLabel = computed(() => {
  const p = picked.value
  return p ? `${trafficDay(p.start, p.start.slice(0, 4) !== p.end.slice(0, 4))} – ${trafficDay(p.end)}` : ''
})

const open = ref(false)
const start = ref('')
const end = ref('')
const error = ref('')
// The calendar only offers days Google can have numbers for.
const today = ref('')
const earliest = ref('')

watch(open, (isOpen) => {
  if (!isOpen) return
  today.value = new Date().toISOString().slice(0, 10)
  earliest.value = earliestTrafficDay()
  // The two boxes start on the days that are on screen now.
  const shown = periodRange(period.value, 0)
  start.value = shown.start
  end.value = shown.end
  error.value = ''
})

function choose(days: number) {
  period.value = { days }
  open.value = false
}

function apply() {
  const dates = cleanCustomPeriod(start.value, end.value)
  if (!dates) {
    error.value = isDay(start.value) && isDay(end.value) ? tx('The start date must not be after the end date.') : tx('Please pick both dates.')
    return
  }
  period.value = dates
  open.value = false
}

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="flex max-w-full flex-wrap items-center gap-2">
    <!-- On a narrow phone the five choices do not fit side by side, so the row can be pushed sideways. -->
    <!-- The buttons are as tall as the room inside the border, so the row never gets an up-and-down scroll bar. -->
    <div class="inline-flex h-10 max-w-full items-center overflow-x-auto overflow-y-hidden rounded-full border border-border bg-white p-1" role="group" :aria-label="tx('Period')">
      <button
        v-for="p in TRAFFIC_PRESETS" :key="p.days" type="button" :aria-pressed="presetDays === p.days"
        class="h-full shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-bold transition" :class="presetDays === p.days ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'"
        @click="choose(p.days)"
      >{{ tx(p.label) }}</button>
    </div>

    <div class="relative">
      <button
        type="button" aria-haspopup="dialog" :aria-expanded="open"
        class="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition" :class="picked ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50'"
        @click="open = !open"
      >
        <AppIcon name="calendar" class="h-4 w-4" />
        {{ picked ? pickedLabel : tx('Pick dates') }}
        <AppIcon name="chevron" class="h-3.5 w-3.5 transition-transform" :class="open ? 'rotate-180' : ''" />
      </button>

      <div v-if="open" class="fixed inset-0 z-30" @click="open = false" />
      <Transition name="fade">
        <form v-if="open" class="absolute left-0 z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-white p-4 shadow-soft sm:left-auto sm:right-0" role="dialog" :aria-label="tx('Pick dates')" novalidate @submit.prevent="apply">
          <div class="grid grid-cols-2 gap-2">
            <label class="text-[11px] font-bold text-muted-foreground">{{ tx('Start date') }}
              <input v-model="start" type="date" :min="earliest" :max="end || today" class="mt-1 h-9 w-full rounded-lg border border-border bg-white px-2 text-sm font-medium text-foreground outline-none focus:border-primary">
            </label>
            <label class="text-[11px] font-bold text-muted-foreground">{{ tx('End date') }}
              <input v-model="end" type="date" :min="start || earliest" :max="today" class="mt-1 h-9 w-full rounded-lg border border-border bg-white px-2 text-sm font-medium text-foreground outline-none focus:border-primary">
            </label>
          </div>
          <p v-if="error" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ error }}</p>
          <p class="mt-2 text-xs text-muted-foreground">{{ tx('Google keeps these numbers for 16 months.') }}</p>
          <button type="submit" class="mt-3 h-9 w-full rounded-full bg-primary text-sm font-bold text-white hover:brightness-110">{{ tx('Show these dates') }}</button>
        </form>
      </Transition>
    </div>
  </div>
</template>
