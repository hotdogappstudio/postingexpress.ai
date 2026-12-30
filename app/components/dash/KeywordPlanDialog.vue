<script setup lang="ts">
// The step behind "Add to calendar" in the keyword picker: on which days the topics of the picked keywords go.
// It offers the same three schedules as the step behind "Plan my month" (DashArticleShareDialog), but it places
// exactly the picked keywords, one topic each, and never changes the website's number of articles a month.
// The topics count towards that number: a month takes no more than the website has left there, and when this month
// is full or over the schedule carries on in the next ones. The days shown here are worked out by the same function
// the server places them with (keywordDates in shared/utils/articleShare.ts), so what is shown is what is added.
const props = defineProps<{
  open: boolean
  domain: string
  /** The keywords to turn into topics, in the order they get their days. */
  keywords: string[]
}>()
const emit = defineEmits<{
  close: []
  /** `placed`: the keywords that got a day. `remembered`: the schedule was also saved for the website. */
  added: [articles: Article[], placed: string[], remembered: boolean]
  /** The website has no room: open the step that sets its number of articles a month. */
  changeNumber: []
}>()

const allowances = useAllowances()

const pad = (n: number) => String(n).padStart(2, '0')
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

const room = ref<ArticleRoom | null>(null)
const loading = ref(false)
const loadError = ref('')
const busy = ref(false)
const error = ref('')
const form = ref<ScheduleForm>(scheduleForm(null))
const remember = ref(false)

async function load() {
  room.value = null
  loadError.value = ''
  error.value = ''
  remember.value = false
  loading.value = true
  try {
    const r = await $fetch<ArticleRoom>('/api/articles/room', { query: { domain: props.domain, from: localDay() } })
    room.value = r
    // The website's own schedule to start from; one a day when it has none, as "Add to calendar" always did.
    form.value = scheduleForm(r.schedule)
  } catch (err) {
    loadError.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}
watch(() => props.open, (open) => { if (open) load() }, { immediate: true })

const count = computed(() => props.keywords.length)
const many = computed(() => count.value !== 1)
/** Null while the picker is not complete; the picker says what is missing. */
const schedule = computed(() => formSchedule(form.value))
const dates = computed(() => room.value && schedule.value ? keywordDates(schedule.value, room.value, count.value) : [])
const missing = computed(() => count.value - dates.value.length)

/** This website's number of plan articles a month. */
const number = computed(() => room.value?.months[0]?.number ?? 0)
/** Nothing can be added whatever the schedule: no number set aside, or every coming month is full. */
const blocked = computed(() => !!room.value && room.value.months.every(m => !m.room))

const monthName = (month: string, year = false) => new Date(`${month}-01T00:00:00`).toLocaleDateString(uiTag(), year ? { month: 'long', year: 'numeric' } : { month: 'long' })
const dateLabel = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(uiTag('en-GB'), { weekday: 'short', day: 'numeric', month: 'short' })

/** Each keyword with its day, month by month: keyword 1 gets the first day, keyword 2 the next, and so on. */
const plan = computed(() => {
  const months: { month: string; rows: { day: string; keyword: string }[] }[] = []
  dates.value.forEach((day, i) => {
    const month = day.slice(0, 7)
    if (months.at(-1)?.month !== month) months.push({ month, rows: [] })
    months.at(-1)!.rows.push({ day, keyword: props.keywords[i]! })
  })
  return months
})

/** Why the days are not simply the next ones of the schedule: the months that could not take (all of) them. */
const monthNotes = computed(() => {
  const r = room.value
  if (!r || !schedule.value || blocked.value) return []
  const free = articleDates(schedule.value, { from: r.from, to: r.to, count: count.value, busy: r.busy, last: r.last })
  if (free.join() === dates.value.join()) return []
  const lastMonth = missing.value > 0 ? r.to.slice(0, 7) : dates.value.at(-1)!.slice(0, 7)
  const notes: string[] = []
  for (const m of r.months) {
    if (m.month > lastMonth) break
    const placed = dates.value.filter(d => d.startsWith(m.month)).length
    if (placed < m.room || (m.month === lastMonth && !missing.value)) continue
    const name = monthName(m.month)
    if (m.room) notes.push(tx('{month} has room for {count} more.', { month: name, count: m.room }))
    else if (m.taken >= m.number) notes.push(m.number === 1 ? tx('{month}: this website already has its {count} article.', { month: name, count: m.number }) : tx('{month}: this website already has its {count} articles.', { month: name, count: m.number }))
    else notes.push(tx("{month}: your plan's articles are all taken.", { month: name }))
  }
  return notes
})

/** The tick box is only there when the choice is not the schedule the website already has. */
const canRemember = computed(() => !!room.value && !!schedule.value && !sameSchedule(schedule.value, room.value.schedule))
const addOut = computed(() => allowances.usedUp('keyword_topics'))

async function add() {
  if (busy.value || !room.value || !schedule.value || !dates.value.length) return
  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ added: number; articles: Article[]; remembered: boolean }>('/api/articles/from-keywords', {
      method: 'POST',
      body: { domain: props.domain, keywords: props.keywords, schedule: schedule.value, from: room.value.from, remember: canRemember.value && remember.value }
    })
    emit('added', res.articles, props.keywords.slice(0, res.added), res.remembered)
    emit('close')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
    allowances.refresh()
  }
}
function changeNumber() {
  emit('close')
  emit('changeNumber')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="keyword-plan-title" @click.self="!busy && emit('close')">
        <div class="mx-auto my-6 w-full max-w-lg rounded-3xl bg-white p-6 shadow-pop sm:p-7">
          <div class="flex items-start justify-between">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="calendar" class="h-5 w-5" /></span>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="busy" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>
          <h2 id="keyword-plan-title" class="mt-4 text-xl font-extrabold">{{ many ? tx('Add {count} topics to calendar', { count }) : tx('Add {count} topic to calendar', { count }) }}</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            {{ many ? tx('The AI turns each keyword you picked into a topic for {domain}.', { domain }) : tx('The AI turns this keyword into a topic for {domain}.', { domain }) }} <template v-if="!blocked">{{ many ? tx('Choose the days they go on.') : tx('Choose the day it goes on.') }}</template>
          </p>

          <p v-if="loading" class="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><span class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />{{ tx('Loading…') }}</p>
          <p v-else-if="loadError" role="alert" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ loadError }}</p>

          <!-- No room whatever the schedule: the way on is the step that sets this website's number. -->
          <template v-else-if="room && blocked">
            <p class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
              <template v-if="!number">{{ tx('No articles a month are set aside for {domain} yet, so nothing can be added to its calendar. Choose its number first.', { domain }) }}</template>
              <template v-else>{{ number === 1 ? tx('{domain} gets {number} article a month and the coming months are full. Give this website a higher number, or delete a planned article first.', { domain, number }) : tx('{domain} gets {number} articles a month and the coming months are full. Give this website a higher number, or delete a planned article first.', { domain, number }) }}</template>
            </p>
            <div class="mt-5 flex flex-wrap gap-2">
              <button type="button" class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="changeNumber">{{ number ? tx('Change the number') : tx('Choose the number') }}</button>
              <button type="button" class="inline-flex h-11 items-center justify-center rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted" @click="emit('close')">{{ tx('Cancel') }}</button>
            </div>
          </template>

          <template v-else-if="room">
            <p class="mt-5 text-sm font-extrabold">{{ many ? tx('When should they come out?') : tx('When should it come out?') }}</p>
            <DashArticleSchedulePicker v-model="form" class="mt-2" :disabled="busy" />

            <div class="mt-5 rounded-2xl bg-muted/50 px-4 py-3.5" aria-live="polite">
              <p class="text-xs font-bold">
                <template v-if="!schedule">{{ tx('Choose a schedule to see the days.') }}</template>
                <template v-else-if="!dates.length">{{ tx('No free day is left for this schedule in the coming months. Choose another schedule.') }}</template>
                <template v-else>{{ dates.length === 1 ? tx('{count} topic on this day', { count: dates.length }) : tx('{count} topics on these days', { count: dates.length }) }}</template>
              </p>
              <div v-if="plan.length" class="mt-2 max-h-64 space-y-2.5 overflow-y-auto">
                <div v-for="m in plan" :key="m.month">
                  <p class="text-[11px] font-extrabold uppercase tracking-wide text-muted-foreground">{{ monthName(m.month, true) }}</p>
                  <ul class="mt-1 space-y-1">
                    <li v-for="r in m.rows" :key="r.day" class="flex items-center gap-2 text-xs">
                      <span class="w-24 shrink-0 rounded-full bg-white px-2.5 py-1 text-center text-[11px] font-bold text-primary ring-1 ring-border">{{ dateLabel(r.day) }}</span>
                      <span class="min-w-0 truncate font-semibold">{{ r.keyword }}</span>
                    </li>
                  </ul>
                </div>
              </div>
              <p v-if="monthNotes.length" class="mt-2 text-xs font-semibold text-amber-800">{{ monthNotes.join(' ') }} {{ tx('The schedule carries on in the next month with room.') }}</p>
              <p v-if="schedule && dates.length && missing > 0" class="mt-2 text-xs font-semibold text-amber-800">
                {{ tx('Only {placed} of the {count} fit in the days ahead on this schedule.', { placed: dates.length, count }) }} {{ missing === 1 ? tx('The last keyword is not added and stays picked.') : tx('The last {missing} keywords are not added and stay picked.', { missing }) }}
              </p>
            </div>

            <label v-if="canRemember" class="mt-4 flex cursor-pointer items-start gap-2.5 text-sm">
              <input v-model="remember" type="checkbox" :disabled="busy" class="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-primary">
              <span>
                <b>{{ tx('Use this schedule for this website every month') }}</b>
                <span class="block text-xs text-muted-foreground">{{ room.schedule ? tx('Autopilot and "Plan my month" then follow it too, instead of {schedule}.', { schedule: scheduleText(room.schedule, tx) }) : tx('Autopilot and "Plan my month" then follow it too.') }} {{ many ? tx('Left unticked, it is only for these topics.') : tx('Left unticked, it is only for this topic.') }}</span>
              </span>
            </label>
            <p v-else-if="schedule" class="mt-4 text-xs text-muted-foreground">{{ tx('This is the schedule saved for this website.') }}</p>

            <p v-if="error" role="alert" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ error }}</p>

            <div class="mt-5 flex flex-wrap gap-2">
              <button type="button" :disabled="busy || !dates.length || addOut" class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="add">
                <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="calendar" class="h-4 w-4" />
                {{ busy ? tx('Picking topics…') : dates.length ? tx('Add {count} to calendar', { count: dates.length }) : tx('Add to calendar') }}
              </button>
              <button type="button" :disabled="busy" class="inline-flex h-11 items-center justify-center rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted disabled:opacity-60" @click="emit('close')">{{ tx('Cancel') }}</button>
            </div>
            <p class="mt-2 text-xs text-muted-foreground">
              <span v-if="addOut" class="font-semibold text-amber-800">{{ allowances.usedUpText('keyword_topics') }} </span>
              <template v-else>{{ allowances.leftText('keyword_topics') ? tx('This uses 1 "Add to calendar" ({left}), however many keywords it adds.', { left: allowances.leftText('keyword_topics') }) : tx('This uses 1 "Add to calendar", however many keywords it adds.') }} </template>
              {{ number === 1 ? tx("Each topic counts as one of this website's {number} article for its month, and you can still drag it to another day.", { number }) : tx("Each topic counts as one of this website's {number} articles for its month, and you can still drag it to another day.", { number }) }}
            </p>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
