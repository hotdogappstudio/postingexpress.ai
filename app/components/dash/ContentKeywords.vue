<script setup lang="ts">
const props = defineProps<{
  domain: string
  canEdit: boolean
  canWrite: boolean
  /**
   * Where the website's content reading stands (see useContentReading). Null for a website that works from its
   * full scans. A website AI Content works on without SEO & GEO Scan is read for the writer instead of scanned,
   * and its keywords come from that reading: no scan is asked for here.
   */
  reading?: ContentReadingState | null
}>()
const emit = defineEmits<{
  added: [articles: Article[]]
  /** The website has no room for more topics: the page opens the step that sets its number of articles a month. */
  changeNumber: []
}>()
/** The keywords picked for the next articles. The writer, "Suggest topics" and "Plan my month" use them first. */
const selected = defineModel<string[]>({ default: () => [] })

const request = useRequestFetch()
const { data, status, refresh } = useAsyncData(
  'content-keywords',
  () => props.domain ? request<ContentKeywordList>('/api/content/keywords', { query: { domain: props.domain } }) : Promise.resolve(null),
  { watch: [() => props.domain], default: () => null }
)

const MAX_PICKED = 8
const query = ref('')
const level = ref<'all' | 'easy' | 'medium' | 'hard'>('all')
const showHidden = ref(false)
const showAll = ref(false)
const error = ref('')
const notice = ref('')
/** A keyword the owner is typing in themselves. */
const own = ref('')
const adding = ref(false)

watch(() => props.domain, () => { selected.value = []; error.value = ''; notice.value = ''; own.value = ''; planOpen.value = false })

const dismissed = computed(() => new Set(data.value?.dismissed ?? []))
const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (data.value?.keywords ?? []).filter(k =>
    (showHidden.value || !dismissed.value.has(k.keyword)) &&
    (level.value === 'all' || k.level === level.value) &&
    (!q || k.keyword.toLowerCase().includes(q))
  )
})
const visible = computed(() => showAll.value ? rows.value : rows.value.slice(0, 12))
const hiddenCount = computed(() => (data.value?.keywords ?? []).filter(k => dismissed.value.has(k.keyword)).length)

const levelTone = { easy: 'text-emerald-600', medium: 'text-amber-600', hard: 'text-rose-600' }
const levelFilters = ['all', 'easy', 'medium', 'hard'] as const
/** The words shown for them (the page writes them with a capital letter). */
const levelNames = { all: phrase('all'), easy: phrase('easy'), medium: phrase('medium'), hard: phrase('hard') }

function toggle(k: ContentKeyword) {
  const i = selected.value.indexOf(k.keyword)
  if (i >= 0) { selected.value = selected.value.filter(x => x !== k.keyword); return }
  if (selected.value.length >= MAX_PICKED) { error.value = tx('You can pick up to {max} keywords at a time.', { max: MAX_PICKED }); return }
  error.value = ''
  selected.value = [...selected.value, k.keyword]
}

async function dismiss(k: ContentKeyword, hide: boolean) {
  error.value = ''
  try {
    const res = await $fetch<{ dismissed: string[] }>('/api/content/keywords', { method: 'POST', body: { domain: props.domain, keyword: k.keyword, dismissed: hide } })
    if (data.value) data.value = { ...data.value, dismissed: res.dismissed }
    if (hide) selected.value = selected.value.filter(x => x !== k.keyword)
  } catch (err) {
    error.value = apiErrorMessage(err)
  }
}

/** "Baby Carrier" and "babycarrier" are the same keyword; the server matches them the same way. */
const plain = (k: string) => k.toLowerCase().replace(/\s+/g, '')

/** Ticks a keyword the owner just typed, and shows its row whatever the search and filter were. */
function pickTyped(keyword: string, already: boolean) {
  own.value = ''
  query.value = ''
  level.value = 'all'
  if (rows.value.findIndex(k => k.keyword === keyword) >= 12) showAll.value = true
  if (selected.value.includes(keyword)) { notice.value = already ? tx('"{keyword}" is already in your list and picked.', { keyword }) : tx('Added "{keyword}" and picked.', { keyword }); return }
  if (selected.value.length >= MAX_PICKED) {
    notice.value = already
      ? tx('"{keyword}" is already in your list. You have {max} keywords picked already, so untick one to use it.', { keyword, max: MAX_PICKED })
      : tx('Added "{keyword}". You have {max} keywords picked already, so untick one to use it.', { keyword, max: MAX_PICKED })
    return
  }
  selected.value = [...selected.value, keyword]
  notice.value = already ? tx('"{keyword}" is already in your list, so we picked it for you.', { keyword }) : tx('Added "{keyword}" and picked it for your next article.', { keyword })
}

async function addOwn() {
  const typed = own.value.trim().replace(/\s+/g, ' ')
  error.value = ''
  notice.value = ''
  if (typed.length < 2) { error.value = tx('Please type a keyword of at least 2 characters.'); return }
  const have = data.value?.keywords.find(k => plain(k.keyword) === plain(typed))
  if (have && !dismissed.value.has(have.keyword)) { pickTyped(have.keyword, true); return }
  adding.value = true
  try {
    const res = await $fetch<{ list: ContentKeywordList; keyword: string }>('/api/content/custom-keywords', { method: 'POST', body: { domain: props.domain, keyword: typed } })
    data.value = res.list
    pickTyped(res.keyword, !!have)
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    adding.value = false
  }
}

/** A keyword the owner typed is theirs to delete; one from the scan can only be hidden. */
async function removeOwn(k: ContentKeyword) {
  error.value = ''
  notice.value = ''
  try {
    const res = await $fetch<{ list: ContentKeywordList }>('/api/content/custom-keywords', { method: 'POST', body: { domain: props.domain, keyword: k.keyword, remove: true } })
    data.value = res.list
    selected.value = selected.value.filter(x => x !== k.keyword)
  } catch (err) {
    error.value = apiErrorMessage(err)
  }
}

// "Add to calendar" asks the AI for the topics, so it has a monthly number (see ACTION_LIMITS). One press counts
// once, for one keyword or for all the picked ones together.
const allowances = useAllowances()
const addOut = computed(() => allowances.usedUp('keyword_topics'))

// Both "Add to calendar" buttons open the step that asks on which days the topics go (DashKeywordPlanDialog): the
// same schedules as "Plan my month", for exactly these keywords. Nothing is added until that step is confirmed.
const planOpen = ref(false)
const planFor = ref<string[]>([])
function addToCalendar(keywords: string[]) {
  if (!keywords.length) return
  error.value = ''
  notice.value = ''
  planFor.value = [...keywords]
  planOpen.value = true
}

const monthName = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString(uiTag(), { month: 'long' })
/**
 * "Added 8 topics to your calendar in December.", or "…to your calendar: 3 in December and 5 in January.": the topics
 * can run into the next months when this one is full.
 */
function addedText(articles: Article[]): string {
  const count = articles.length
  const perMonth = Map.groupBy(articles, a => a.plannedFor.slice(0, 7))
  const months = [...perMonth.keys()].sort()
  if (months.length < 2) {
    const month = months[0] ? monthName(months[0]) : ''
    if (!month) return count === 1 ? tx('Added {count} topic to your calendar.', { count }) : tx('Added {count} topics to your calendar.', { count })
    return count === 1 ? tx('Added {count} topic to your calendar in {month}.', { count, month }) : tx('Added {count} topics to your calendar in {month}.', { count, month })
  }
  const parts = months.map(m => tx('{count} in {month}', { count: perMonth.get(m)!.length, month: monthName(m) }))
  const list = tx('{list} and {last}', { list: parts.slice(0, -1).join(', '), last: parts.at(-1)! })
  return tx('Added {count} topics to your calendar: {list}.', { count, list })
}
async function onAdded(articles: Article[], placed: string[], remembered: boolean) {
  const left = planFor.value.length - placed.length
  notice.value = [
    addedText(articles),
    tx('Open one to edit its topic.'),
    left > 0 ? (left === 1 ? tx('{count} keyword did not fit in the days ahead and was not added.', { count: left }) : tx('{count} keywords did not fit in the days ahead and were not added.', { count: left })) : '',
    remembered ? tx('{domain} now follows this schedule every month.', { domain: props.domain }) : ''
  ].filter(Boolean).join(' ')
  // Only the keywords that got a day are unticked: the others are still there to add another way.
  selected.value = selected.value.filter(x => !placed.includes(x))
  emit('added', articles)
  await refresh()
}

const fmtVolume = (n: number | null) => n == null ? '–' : tx('~{count}/mo', { count: n.toLocaleString() })
</script>

<template>
  <DashCard id="keywords" :title="tx('Keywords')" :subtitle="reading ? tx('Keywords we found for your website, plus any you add yourself. Pick the ones your next articles should target.') : tx('Keywords from your scan, plus any you add yourself. Pick the ones your next articles should target.')">
    <template #action>
      <span v-if="selected.length" class="rounded-full bg-secondary px-3 py-1 text-xs font-extrabold text-primary">{{ tx('{count} picked', { count: selected.length }) }}</span>
    </template>

    <p v-if="error" role="alert" class="mb-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{{ error }}</p>
    <p v-if="notice" role="status" class="mb-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">{{ notice }}</p>

    <!-- The owner's own keywords: shown whenever there is a scan to write from, also when it found no keywords. -->
    <form v-if="canEdit && data?.available" class="mb-3 flex flex-wrap items-center gap-2" novalidate @submit.prevent="addOwn">
      <label class="relative min-w-0 flex-1 basis-56">
        <AppIcon name="plus" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input v-model="own" type="text" maxlength="120" :placeholder="tx('Add your own keyword, e.g. best stroller for twins')" class="h-9 w-full rounded-full border border-border bg-white pl-9 pr-3 text-sm outline-none focus:border-primary" :aria-label="tx('Add your own keyword')">
      </label>
      <button type="submit" :disabled="adding || !own.trim()" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60">
        <span v-if="adding" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Add keyword') }}
      </button>
    </form>

    <p v-if="status === 'pending' && !data" class="py-6 text-center text-sm text-muted-foreground">{{ tx('Loading your keywords…') }}</p>
    <!-- Read for the writer instead of scanned: grey while we read the website, red when the reading failed. -->
    <div v-else-if="!data?.available && reading && reading.status !== 'ready'" class="rounded-2xl bg-cream/60 px-4 py-5">
      <DashContentReading :reading="reading" :can-edit="canEdit" />
      <p class="mt-2 text-sm text-muted-foreground">{{ tx('Your keywords come from what we find on your website.') }}</p>
    </div>
    <!-- The reading is there and the list is on its way (the page loads it again by itself). -->
    <p v-else-if="!data?.available && reading" class="py-6 text-center text-sm text-muted-foreground">{{ tx('Loading your keywords…') }}</p>
    <div v-else-if="!data?.available" class="rounded-2xl bg-cream/60 px-4 py-5 text-sm text-muted-foreground">
      {{ tx('Run a full scan of {domain} first. Your keywords come from it.', { domain }) }}
      <NuxtLink to="/app" class="ml-1 font-bold text-primary underline">{{ tx('Go to Home') }}</NuxtLink>
    </div>
    <div v-else-if="!data.keywords.length && reading" class="rounded-2xl bg-cream/60 px-4 py-5 text-sm text-muted-foreground">
      {{ canEdit ? tx("We didn't find keywords for this website yet. Add your own above, or type a topic in the writer below.") : tx("We didn't find keywords for this website yet. You can type a topic in the writer below.") }}
    </div>
    <div v-else-if="!data.keywords.length" class="rounded-2xl bg-cream/60 px-4 py-5 text-sm text-muted-foreground">
      {{ canEdit ? tx("The scan didn't find keywords for this website yet. Add your own above, run a new scan, or type a topic in the writer below.") : tx("The scan didn't find keywords for this website yet. Run a new scan, or type a topic in the writer below.") }}
    </div>

    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <label class="relative min-w-0 flex-1 basis-48">
          <AppIcon name="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input v-model="query" type="search" :placeholder="tx('Search keywords')" class="h-9 w-full rounded-full border border-border bg-white pl-9 pr-3 text-sm outline-none focus:border-primary" :aria-label="tx('Search keywords')">
        </label>
        <div class="flex gap-1" role="group" :aria-label="tx('Difficulty')">
          <button v-for="l in levelFilters" :key="l" type="button" :aria-pressed="level === l" class="h-9 rounded-full border px-3 text-xs font-bold capitalize transition" :class="level === l ? 'border-primary bg-primary text-white' : 'border-border bg-white hover:bg-muted'" @click="level = l">{{ tx(levelNames[l]) }}</button>
        </div>
      </div>

      <ul class="mt-3 space-y-2">
        <li v-for="k in visible" :key="k.keyword" class="flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition" :class="[selected.includes(k.keyword) ? 'border-primary bg-secondary/40' : 'border-border', dismissed.has(k.keyword) && 'opacity-60']">
          <button type="button" role="checkbox" :aria-checked="selected.includes(k.keyword)" :aria-label="tx('Pick {keyword}', { keyword: k.keyword })" :disabled="!canEdit || dismissed.has(k.keyword)" class="grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition disabled:opacity-40" :class="selected.includes(k.keyword) ? 'border-primary bg-primary text-white' : 'border-zinc-300 bg-white'" @click="toggle(k)">
            <AppIcon v-if="selected.includes(k.keyword)" name="check" class="h-3 w-3" />
          </button>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold">{{ k.keyword }}<span v-if="k.source === 'custom'" class="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-primary">{{ tx('Yours') }}</span><span v-if="k.used" class="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{{ tx('In use') }}</span></p>
            <p class="text-xs font-semibold">
              <span v-if="k.level" :class="levelTone[k.level]" class="capitalize">{{ tx(levelNames[k.level]) }}</span>
              <span v-else class="text-muted-foreground" :title="k.source === 'custom' ? tx('Keywords you add yourself are not measured') : tx('Difficulty is only measured for keywords you already rank for')">{{ tx('Not measured') }}</span>
              <span class="text-muted-foreground"> · {{ fmtVolume(k.volume) }}</span>
              <span v-if="k.rank" class="text-muted-foreground"> · {{ tx('ranks #{rank}', { rank: k.rank }) }}</span>
              <span v-else-if="k.intent" class="text-muted-foreground"> · {{ k.intent }}</span>
            </p>
          </div>
          <template v-if="canEdit">
            <button v-if="dismissed.has(k.keyword)" type="button" class="h-8 shrink-0 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="dismiss(k, false)">{{ tx('Restore') }}</button>
            <template v-else>
              <button v-if="k.source === 'custom'" type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-white text-muted-foreground hover:bg-muted" :aria-label="tx('Remove {name}', { name: k.keyword })" :title="tx('Remove this keyword')" @click="removeOwn(k)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
              <button v-else type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-white text-muted-foreground hover:bg-muted" :aria-label="tx('Hide {keyword}', { keyword: k.keyword })" :title="tx('Hide this keyword')" @click="dismiss(k, true)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
              <button type="button" :disabled="!canWrite || addOut" :title="addOut ? allowances.usedUpText('keyword_topics') : allowances.leftText('keyword_topics')" class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted disabled:opacity-50" @click="addToCalendar([k.keyword])">
                <AppIcon name="calendar" class="h-3.5 w-3.5" />{{ tx('Add to calendar') }}
              </button>
            </template>
          </template>
        </li>
        <li v-if="!visible.length" class="rounded-2xl bg-cream/60 px-4 py-4 text-center text-sm text-muted-foreground">{{ tx('No keywords match.') }}</li>
      </ul>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-3">
          <button v-if="rows.length > 12" type="button" class="font-bold text-primary underline" @click="showAll = !showAll">{{ showAll ? tx('Show fewer') : tx('Show all {count}', { count: rows.length }) }}</button>
          <button v-if="hiddenCount" type="button" class="font-bold text-muted-foreground underline" @click="showHidden = !showHidden">{{ showHidden ? tx('Hide the hidden ones') : tx('{count} hidden', { count: hiddenCount }) }}</button>
        </div>
        <div v-if="selected.length && canEdit" class="flex items-center gap-2">
          <button type="button" class="font-bold text-muted-foreground underline" @click="selected = []">{{ tx('Clear') }}</button>
          <button type="button" :disabled="!canWrite || addOut" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="addToCalendar(selected)">
            <AppIcon name="calendar" class="h-3.5 w-3.5" />{{ tx('Add {count} to calendar', { count: selected.length }) }}
          </button>
        </div>
      </div>
      <template v-if="canEdit && canWrite">
        <p v-if="addOut" class="mt-2 text-xs font-semibold text-amber-800">{{ allowances.usedUpText('keyword_topics') }} {{ tx('You can still pick keywords for "Write it now" below.') }}</p>
        <p v-else-if="allowances.leftText('keyword_topics')" class="mt-2 text-xs text-muted-foreground">{{ tx('"Add to calendar": {left}. Adding several picked keywords at once counts as one. You choose the days in the next step.', { left: allowances.leftText('keyword_topics') }) }}</p>
      </template>
      <p v-if="selected.length" class="mt-2 text-xs text-muted-foreground">{{ tx('Picked keywords are used by "Write it now", "Suggest topics" and "Plan my month" below.') }}</p>
    </template>

    <DashKeywordPlanDialog :open="planOpen" :domain="domain" :keywords="planFor" @close="planOpen = false" @added="onAdded" @change-number="emit('changeNumber')" />
  </DashCard>
</template>
