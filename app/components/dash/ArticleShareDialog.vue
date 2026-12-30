<script setup lang="ts">
// The step behind "Plan my month": how many of the plan's monthly articles this website gets, and the days they go
// on. The plan's articles are shared by all the account's websites, so without this one website could take them all.
// The number and the schedule are remembered for the website: "Plan my month" and Autopilot follow them every month.
// The dates shown here are worked out by the same functions the server plans with (shared/utils/articleShare.ts).
const props = defineProps<{
  open: boolean
  domain: string
  /** Keywords picked in the keyword picker; the planner uses them first. */
  keywords: string[]
  /** The website has a full scan (or its content reading) and a saved Brand DNA, so topics can be planned now. */
  canPlan: boolean
  /** The website is read for the writer instead of scanned (AI Content without SEO & GEO Scan): no scan is asked for. */
  readForWriter?: boolean
}>()
const emit = defineEmits<{ close: []; saved: []; planned: [added: number] }>()

const { account, sites } = useAuth()
const allowances = useAllowances()

const pad = (n: number) => String(n).padStart(2, '0')
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

// Always this month, whatever month the calendar behind is showing: planning is for the month that is running.
const today = ref(localDay())
const current = ref<ArticleMonth | null>(null)
const loading = ref(false)
const loadError = ref('')
const busy = ref<'' | 'save' | 'plan'>('')
const error = ref('')
const form = reactive({ articles: 0 as number | string, schedule: scheduleForm(null, 'interval') })

const share = computed(() => current.value?.share ?? null)
const quota = computed(() => share.value ? share.value.effective + share.value.others : 0)
/** The most this website can have: the plan's articles less what the other websites chose. */
const max = computed(() => share.value ? share.value.effective + share.value.unassigned : 0)
const lastDay = computed(() => lastDayOfMonth(today.value.slice(0, 7)))
const autopilotOn = computed(() => sites.value.find(s => s.domain === props.domain)?.autopilot !== false)
const manySites = computed(() => (account.value?.siteLimit ?? 1) > 1)

async function load() {
  today.value = localDay()
  current.value = null
  loadError.value = ''
  error.value = ''
  loading.value = true
  try {
    const month = await $fetch<ArticleMonth>('/api/articles', { query: { domain: props.domain, month: today.value.slice(0, 7) } })
    current.value = month
    if (!month.share) return
    form.articles = month.share.chosen ?? month.share.effective
    // A website without a schedule starts from one that spreads its number over the month.
    form.schedule = scheduleForm(month.share.schedule ?? suggestSchedule(form.articles || max.value, Number(lastDay.value.slice(8))))
  } catch (err) {
    loadError.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}
watch(() => [props.open, props.domain] as const, ([open]) => { if (open) load() }, { immediate: true })

const numberOk = computed(() => Number.isInteger(form.articles) && Number(form.articles) >= 0 && Number(form.articles) <= max.value)
const numberError = computed(() => {
  if (!share.value || numberOk.value) return ''
  if (!Number.isInteger(form.articles) || Number(form.articles) < 0) return tx('Enter a whole number of articles.')
  return share.value.assignedToOthers
    ? tx('This website can have up to {max}: your other websites have {others} of your plan\'s {quota}. Lower another website\'s number first to give this one more.', { max: max.value, others: share.value.assignedToOthers, quota: quota.value })
    : tx('Your plan includes {quota} articles a month.', { quota: quota.value })
})
/** Null while the picker is not complete (no day ticked, or a number of days out of range); the picker says what is missing. */
const schedule = computed(() => formSchedule(form.schedule))

// ---------- What "Save and plan now" would add this month ----------
/** What the account still has free this month, over all its websites. */
const accountFree = computed(() => current.value ? Math.max(0, quota.value - current.value.used) : 0)
/** New topics this website still gets this month: its number, less what it already has, and never more than the account has free. */
const toPlan = computed(() => share.value && numberOk.value ? Math.max(0, Math.min(Number(form.articles) - share.value.taken, accountFree.value)) : 0)
const dates = computed(() => {
  if (!current.value || !share.value || !schedule.value || !toPlan.value) return []
  const days = current.value.articles.map(a => a.plannedFor)
  const before = days.filter(d => d < today.value).sort().at(-1)
  return articleDates(schedule.value, { from: today.value, to: lastDay.value, count: toPlan.value, busy: days.filter(d => d >= today.value), last: before ?? share.value.lastDate })
})
const dateLabel = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(uiTag('en-GB'), { weekday: 'short', day: 'numeric', month: 'short' })
const previewNote = computed(() => {
  if (!share.value || !numberOk.value || !schedule.value) return ''
  const wanted = Number(form.articles) - share.value.taken
  if (wanted <= 0) return share.value.taken ? tx('This website already has {taken} this month, so there is nothing new to plan now. Your number counts from next month.', { taken: share.value.taken }) : ''
  if (!accountFree.value) return tx('All of your plan\'s articles for this month are taken, so nothing new can be planned until next month.')
  const notes: string[] = []
  if (wanted > accountFree.value) {
    notes.push(accountFree.value === 1
      ? tx('Only {free} of your plan\'s articles is still free this month.', { free: accountFree.value })
      : tx('Only {free} of your plan\'s articles are still free this month.', { free: accountFree.value }))
  }
  const missing = toPlan.value - dates.value.length
  if (missing > 0) {
    // Two sentences: how many fit, and what happens to the ones that do not.
    if (dates.value.length) {
      notes.push(tx('Only {fit} of the {wanted} fit this schedule before the month ends.', { fit: dates.value.length, wanted: toPlan.value }))
      notes.push(missing === 1
        ? tx('The other {missing} is not planned and stays free this month.', { missing })
        : tx('The other {missing} are not planned and stay free this month.', { missing }))
    } else {
      notes.push(tx('No day of this schedule is left this month, so nothing is planned now. It starts next month.'))
    }
  }
  return notes.join(' ')
})

const planOut = computed(() => allowances.usedUp('plan_month'))
const canPlanNow = computed(() => props.canPlan && dates.value.length > 0 && !planOut.value)

async function save(plan: boolean) {
  if (busy.value || !numberOk.value || !schedule.value) return
  busy.value = plan ? 'plan' : 'save'
  error.value = ''
  let saved = false
  try {
    await $fetch('/api/articles/share', { method: 'PUT', body: { domain: props.domain, articles: form.articles, schedule: schedule.value } })
    saved = true
    if (!plan) {
      emit('saved')
      emit('close')
      return
    }
    const { added } = await $fetch<{ added: number }>('/api/articles/plan', { method: 'POST', body: { domain: props.domain, keywords: props.keywords, from: today.value } })
    emit('planned', added)
    emit('close')
  } catch (err) {
    // The number and the schedule can be saved while the planning after it fails: say which of the two it was.
    error.value = saved ? `${tx('Your number and schedule are saved, but the topics were not planned.')} ${apiErrorMessage(err)}` : apiErrorMessage(err)
    if (saved) emit('saved')
  } finally {
    busy.value = ''
    if (plan) allowances.refresh()
  }
}
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title" @click.self="!busy && emit('close')">
      <div class="mx-auto my-6 w-full max-w-lg rounded-3xl bg-white p-6 shadow-pop sm:p-7">
        <div class="flex items-start justify-between">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="calendar" class="h-5 w-5" /></span>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="!!busy" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <h2 id="share-dialog-title" class="mt-4 text-xl font-extrabold">{{ tx('Articles for {domain}', { domain }) }}</h2>

        <p v-if="loading" class="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><span class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />{{ tx('Loading…') }}</p>
        <p v-else-if="loadError" role="alert" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ loadError }}</p>
        <p v-else-if="current && !share" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ current.reason || tx('Monthly articles are part of paid plans.') }}</p>

        <template v-else-if="current && share">
          <p class="mt-1 text-sm text-muted-foreground">
            {{ manySites ? tx('Your {plan} plan includes {quota} articles a month, shared by all your websites.', { plan: heldPlanName(account, 'content'), quota }) : tx('Your {plan} plan includes {quota} articles a month.', { plan: heldPlanName(account, 'content'), quota }) }}
            {{ tx('Choose how many this website gets and when they come out.') }}
            {{ tx('"Plan my month" and Autopilot follow it every month, until you change it.') }}
          </p>

          <label class="mt-5 block">
            <span class="text-sm font-extrabold">{{ tx('How many articles a month for this website?') }}</span>
            <span class="mt-2 flex items-center gap-2.5">
              <input v-model.number="form.articles" type="number" inputmode="numeric" min="0" :max="max" step="1" :disabled="!!busy" class="h-11 w-24 rounded-xl border border-border bg-white px-3 text-base font-bold outline-none focus:border-primary" :class="numberError && 'border-rose-400'">
              <span class="text-sm text-muted-foreground">{{ tx('of {quota}.', { quota }) }} <PageText :text="tx('This website can have up to **{max}**.', { max })" /></span>
            </span>
          </label>
          <p v-if="numberError" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ numberError }}</p>
          <PageText
            v-else-if="manySites" tag="p" class="mt-2 text-xs text-muted-foreground"
            :text="share.assignedToOthers
              ? tx('That leaves **{left}** for your other websites: {assigned} already assigned to them, {free} not assigned.', { left: quota - Number(form.articles), assigned: share.assignedToOthers, free: max - Number(form.articles) })
              : tx('That leaves **{left}** for your other websites.', { left: quota - Number(form.articles) })"
          />

          <p class="mt-5 text-sm font-extrabold">{{ tx('When should they come out?') }}</p>
          <DashArticleSchedulePicker v-model="form.schedule" class="mt-2" :disabled="!!busy" />

          <div class="mt-5 rounded-2xl bg-muted/50 px-4 py-3.5" aria-live="polite">
            <!-- One sentence, with the grey part about what the website already has where {onTop} is. -->
            <TextParts tag="p" class="text-xs font-bold" :text="dates.length === 1 ? tx('This month: {count} new topic{onTop}', { count: dates.length }) : tx('This month: {count} new topics{onTop}', { count: dates.length })">
              <template #onTop><span v-if="share.taken" class="font-normal text-muted-foreground">{{ tx(', on top of the {taken} this website already has', { taken: share.taken }) }}</span></template>
            </TextParts>
            <ul v-if="dates.length" class="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              <li v-for="d in dates" :key="d" class="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-primary ring-1 ring-border">{{ dateLabel(d) }}</li>
            </ul>
            <p v-if="previewNote" class="mt-2 text-xs font-semibold text-amber-800">{{ previewNote }}</p>
          </div>

          <p v-if="error" role="alert" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ error }}</p>

          <div class="mt-5 flex flex-wrap gap-2">
            <button v-if="canPlan" type="button" :disabled="!!busy || !numberOk || !schedule || !canPlanNow" class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="save(true)">
              <span v-if="busy === 'plan'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="sparkle" class="h-4 w-4" />
              {{ busy === 'plan' ? tx('Picking topics…') : tx('Save and plan now') }}
            </button>
            <button type="button" :disabled="!!busy || !numberOk || !schedule" class="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted disabled:opacity-60" :class="!canPlan && 'flex-1'" @click="save(false)">
              <span v-if="busy === 'save'" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />{{ tx('Save') }}
            </button>
          </div>
          <!-- {{ ' ' }} is the space between two sentences: a space typed at the edge of a <template> is dropped. -->
          <p class="mt-2 text-xs text-muted-foreground">
            <template v-if="!canPlan">{{ readForWriter ? tx('Topics can be planned once we have read this website and its Brand DNA is saved.') : tx('Topics can be planned once this website has a full scan and a saved Brand DNA.') }}{{ ' ' }}</template>
            <template v-else-if="planOut"><span class="font-semibold text-amber-800">{{ allowances.usedUpText('plan_month') }}</span> </template>
            <template v-else>{{ allowances.leftText('plan_month') ? tx('"Save and plan now" adds the topics above to your calendar and uses 1 "Plan my month" ({left}).', { left: allowances.leftText('plan_month') }) : tx('"Save and plan now" adds the topics above to your calendar and uses 1 "Plan my month".') }}{{ ' ' }}</template>
            <template v-if="autopilotOn">{{ tx('"Save" keeps the number and the schedule, and Autopilot plans the topics by itself.') }}</template>
            <template v-else>{{ tx('Autopilot is paused for this website, so "Save" alone plans nothing: press "Save and plan now" each month, or turn Autopilot on in Settings.') }}</template>
          </p>
        </template>
      </div>
    </div>
  </Transition>
</template>
