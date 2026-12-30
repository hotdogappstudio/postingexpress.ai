<script setup lang="ts">
/**
 * Picks the period the admin reports cover: quick choices (today, last 30 days, this month...) or any two dates.
 * `grouping` adds the daily / weekly / monthly switch, `comparing` the "compare with the period before" switch.
 */
defineProps<{ grouping?: boolean; comparing?: boolean }>()

const r = useAdminRange()
const open = ref(false)
const from = ref('')
const to = ref('')
const error = ref('')

watch(open, (isOpen) => {
  if (!isOpen) return
  from.value = r.range.value.from
  to.value = r.range.value.to
  error.value = ''
})

function pick(id: Exclude<AdminPreset, 'custom'>) {
  r.setPreset(id)
  open.value = false
}

function applyCustom() {
  if (!isDay(from.value) || !isDay(to.value)) { error.value = 'Please pick both dates.'; return }
  if (from.value > to.value) { error.value = 'The start date must not be after the end date.'; return }
  if (rangeDays({ from: from.value, to: to.value }) > ADMIN_MAX_RANGE_DAYS) { error.value = 'Please pick a period of 5 years or less.'; return }
  r.setCustom(from.value, to.value)
  open.value = false
}

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <label v-if="comparing" class="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-border bg-white px-3.5 text-xs font-bold text-muted-foreground">
      <input type="checkbox" class="h-3.5 w-3.5 accent-[hsl(var(--primary))]" :checked="r.compare.value" @change="r.setCompare(($event.target as HTMLInputElement).checked)" />
      Compare with previous period
    </label>

    <div v-if="grouping && r.buckets.value.length > 1" class="inline-flex h-10 items-center rounded-full border border-border bg-white p-1" role="group" aria-label="Group by">
      <button
        v-for="b in r.buckets.value"
        :key="b"
        type="button"
        class="h-8 rounded-full px-3 text-xs font-bold transition"
        :class="r.bucket.value === b ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'"
        :aria-pressed="r.bucket.value === b"
        @click="r.setBucket(b)"
      >{{ ADMIN_BUCKET_LABELS[b] }}</button>
    </div>

    <div class="relative">
      <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50" aria-haspopup="dialog" :aria-expanded="open" @click="open = !open">
        <AppIcon name="calendar" class="h-4 w-4 text-primary" />
        {{ r.label.value }}
        <span class="hidden font-medium text-muted-foreground sm:inline">{{ fmtRange(r.range.value) }}</span>
        <AppIcon name="chevron" class="h-4 w-4 text-muted-foreground" />
      </button>

      <div v-if="open" class="fixed inset-0 z-30" @click="open = false" />
      <Transition name="fade">
        <div v-if="open" class="absolute left-0 z-40 mt-2 w-72 rounded-2xl border border-border bg-white p-2 shadow-soft sm:left-auto sm:right-0" role="dialog" aria-label="Choose a period">
          <div class="grid grid-cols-2 gap-1">
            <button
              v-for="p in ADMIN_PRESETS"
              :key="p.id"
              type="button"
              class="rounded-xl px-3 py-2 text-left text-sm font-semibold transition"
              :class="r.preset.value === p.id ? 'bg-secondary text-primary' : 'hover:bg-muted/70'"
              @click="pick(p.id)"
            >{{ p.label }}</button>
          </div>
          <form class="mt-2 border-t border-border px-1 pt-3" novalidate @submit.prevent="applyCustom">
            <p class="px-1 text-xs font-bold text-muted-foreground">Or pick your own dates</p>
            <div class="mt-2 grid grid-cols-2 gap-2">
              <label class="text-[11px] font-bold text-muted-foreground">From
                <input v-model="from" type="date" :max="to || undefined" class="mt-1 h-9 w-full rounded-lg border border-border bg-white px-2 text-sm font-medium text-foreground outline-none focus:border-primary" />
              </label>
              <label class="text-[11px] font-bold text-muted-foreground">To
                <input v-model="to" type="date" :min="from || undefined" class="mt-1 h-9 w-full rounded-lg border border-border bg-white px-2 text-sm font-medium text-foreground outline-none focus:border-primary" />
              </label>
            </div>
            <p v-if="error" role="alert" class="mt-2 px-1 text-xs font-semibold text-rose-600">{{ error }}</p>
            <button type="submit" class="mt-3 h-9 w-full rounded-full bg-primary text-sm font-bold text-white hover:brightness-110">Apply</button>
          </form>
        </div>
      </Transition>
    </div>
  </div>
</template>
