<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Editor articles — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('editor.manage'))

const { data, status, error, refresh } = useLazyFetch<EditorList>('/api/admin/editor')
const rows = computed(() => data.value?.rows ?? [])

// While the AI is writing, the list looks again by itself so the draft shows up without a reload.
const writing = computed(() => rows.value.some(r => r.status === 'writing' && !r.stuck))
let poll: ReturnType<typeof setInterval> | undefined
watch(writing, (on) => {
  clearInterval(poll)
  if (on) poll = setInterval(() => refresh(), 8000)
}, { immediate: true })
onBeforeUnmount(() => clearInterval(poll))

// ---------- Filters ----------
const q = ref('')
const state = ref<EditorStatus | ''>('')
const topic = ref<EditorTopic | ''>('')
const origin = ref<'' | 'file' | 'admin'>('')
const day = (r: EditorArticleRow) => r.updatedOn ?? r.updatedAt.slice(0, 10)
const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  return rows.value
    .filter(r => (!state.value || r.status === state.value) && (!topic.value || r.topic === topic.value) && (!origin.value || r.origin === origin.value)
      && (!term || `${r.title} ${r.slug} ${r.keyword ?? ''} ${r.description}`.toLowerCase().includes(term)))
    .sort((a, b) => EDITOR_STATUS_ORDER.indexOf(a.status) - EDITOR_STATUS_ORDER.indexOf(b.status) || day(b).localeCompare(day(a)) || a.title.localeCompare(b.title))
})
const filtering = computed(() => !!(q.value.trim() || state.value || topic.value || origin.value))
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`

// ---------- Ask the AI for new subjects ----------
const suggesting = ref(false)
const suggest = reactive({ count: 5, focus: '' })
const busy = ref(false)
const formError = ref('')
const skipped = ref<EditorSuggestResult['skipped']>([])
function openSuggest() {
  formError.value = ''
  suggesting.value = true
}
async function runSuggest() {
  busy.value = true
  formError.value = ''
  try {
    const res = await $fetch<EditorSuggestResult>('/api/admin/editor/suggest', { method: 'POST', body: { count: suggest.count, focus: suggest.focus } })
    skipped.value = res.skipped
    suggesting.value = false
    suggest.focus = ''
    state.value = res.added.length ? 'idea' : state.value
    say(res.added.length ? `${count(res.added.length, 'new idea')} added. Open one and press "Write" when you want it drafted.` : 'The AI found nothing new this time. Try again with a focus.')
    await refresh()
  } catch (err) {
    formError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Add a subject by hand ----------
const adding = ref(false)
const idea = reactive({ title: '', keyword: '', brief: '', level: 'beginner' as EditorLevel, topic: 'basics' as EditorTopic })
function openAdd() {
  formError.value = ''
  adding.value = true
}
async function add() {
  if (idea.title.trim().length < 8) { formError.value = 'Please write a full title for the guide.'; return }
  busy.value = true
  formError.value = ''
  try {
    const row = await $fetch<EditorArticleRow>('/api/admin/editor', { method: 'POST', body: { ...idea } })
    adding.value = false
    Object.assign(idea, { title: '', keyword: '', brief: '' })
    say('Idea added.')
    await navigateTo(`/admin/editor/${row.id}`)
  } catch (err) {
    formError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const field = 'mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary'
const label = 'block text-xs font-bold text-muted-foreground'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary'
</script>

<template>
  <div>
    <AdminPageHeader title="Editor articles" description="Our own guides on the Learn hub: everything already published, and new ones the AI drafts for the team to check and publish. (Articles written for customers are under AI articles.)">
      <template v-if="manage">
        <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary" @click="openAdd"><AppIcon name="plus" class="h-4 w-4" />Add a topic</button>
        <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110" @click="openSuggest"><AppIcon name="sparkle" class="h-4 w-4" />Suggest new topics</button>
      </template>
    </AdminPageHeader>

    <section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="Guides by status">
      <button v-for="s in EDITOR_STATUS_ORDER" :key="s" type="button" class="rounded-2xl border bg-white p-4 text-left transition hover:border-primary/50"
        :class="state === s ? 'border-primary ring-2 ring-primary/15' : 'border-border'" :aria-pressed="state === s" @click="state = state === s ? '' : s">
        <AdminBadge :tone="editorStatuses[s].tone">{{ editorStatuses[s].label }}</AdminBadge>
        <span class="mt-2 block text-2xl font-extrabold tabular-nums">{{ data ? data.counts[s].toLocaleString('en') : '–' }}</span>
      </button>
    </section>
    <p v-if="data" class="mt-3 text-xs text-muted-foreground">
      {{ count(data.fromFiles, 'guide') }} {{ data.fromFiles === 1 ? 'lives' : 'live' }} in the site's code and {{ data.fromFiles === 1 ? 'is' : 'are' }} recorded here automatically. {{ count(data.fromAdmin, 'guide') }} {{ data.fromAdmin === 1 ? 'was' : 'were' }} made here.
      New subjects are checked against all of them, so nothing is written twice.
    </p>

    <div v-if="skipped.length" class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <div class="flex items-start justify-between gap-3">
        <p class="font-semibold">{{ count(skipped.length, 'idea') }} from the AI {{ skipped.length === 1 ? 'was' : 'were' }} left out, because we already cover {{ skipped.length === 1 ? 'it' : 'them' }}:</p>
        <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold hover:bg-amber-100" @click="skipped = []">Hide</button>
      </div>
      <ul class="mt-1.5 list-disc space-y-0.5 pl-5 text-xs">
        <li v-for="s in skipped" :key="s.title"><b>{{ s.title }}</b> · {{ s.because }}</li>
      </ul>
    </div>

    <div class="mb-4 mt-6 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search guides</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="q" type="search" maxlength="100" placeholder="Search by title, address or search phrase" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <select v-model="state" :class="select" aria-label="Status">
        <option value="">All statuses</option>
        <option v-for="s in EDITOR_STATUS_ORDER" :key="s" :value="s">{{ editorStatuses[s].label }}</option>
      </select>
      <select v-model="topic" :class="select" aria-label="Topic">
        <option value="">All topics</option>
        <option v-for="t in LEARN_TOPICS" :key="t.key" :value="t.key">{{ t.label }}</option>
      </select>
      <select v-model="origin" :class="select" aria-label="Where it lives">
        <option value="">Site's code and made here</option>
        <option value="file">In the site's code</option>
        <option value="admin">Made here</option>
      </select>
    </div>

    <AdminTable :loading="status === 'pending'" :empty="!shown.length" :error="error ? apiErrorMessage(error) : null"
      :empty-text="filtering ? 'No guides match.' : 'No guides yet.'">
      <template #head><tr><th>Guide</th><th>Status</th><th>Topic and level</th><th class="hidden lg:table-cell">Lives in</th><th>Updated</th><th class="num hidden xl:table-cell">Read</th><th><span class="sr-only">Actions</span></th></tr></template>
      <tr v-for="r in shown" :key="r.id">
        <td class="max-w-[17rem] xl:max-w-sm">
          <NuxtLink :to="`/admin/editor/${r.id}`" class="block truncate font-semibold hover:text-primary" :title="r.title">{{ r.title }}</NuxtLink>
          <span v-if="r.error" class="block truncate text-xs text-rose-700" :title="r.error">{{ r.error }}</span>
          <span v-else-if="r.stuck" class="block truncate text-xs text-amber-800">The writing seems to have stopped. Open it to start again.</span>
          <span v-else class="block truncate text-xs text-muted-foreground">/learn/{{ r.slug }}</span>
        </td>
        <td>
          <AdminBadge :tone="editorStatuses[r.status].tone">
            <span v-if="r.status === 'writing' && !r.stuck" class="mr-1 inline-block h-2.5 w-2.5 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700 align-[-1px]" />{{ editorStatuses[r.status].label }}
          </AdminBadge>
        </td>
        <td class="whitespace-nowrap text-muted-foreground">{{ topicLabel(r.topic) }}<span class="block text-xs">{{ levelOf(r.level)?.label ?? r.level }}</span></td>
        <td class="hidden whitespace-nowrap text-muted-foreground lg:table-cell">{{ r.origin === 'file' ? "Site's code" : 'Made here' }}</td>
        <td class="whitespace-nowrap text-muted-foreground">{{ fmtDay(day(r)) }}</td>
        <td class="num hidden text-muted-foreground xl:table-cell">{{ r.readMinutes ? `${r.readMinutes} min` : '–' }}</td>
        <td class="whitespace-nowrap text-right">
          <a v-if="r.status === 'published'" :href="`/learn/${r.slug}`" target="_blank" rel="noopener" :class="rowButton" class="mr-1.5 inline-flex items-center gap-1" :aria-label="`See ${r.title} on the site`">Site<AppIcon name="external" class="h-3 w-3" /></a>
          <NuxtLink :to="`/admin/editor/${r.id}`" :class="rowButton" class="inline-block">Open</NuxtLink>
        </td>
      </tr>
    </AdminTable>

    <AdminDialog v-if="suggesting" title="Suggest new topics" confirm-label="Suggest topics" :busy="busy" :error="formError" @close="suggesting = false" @confirm="runSuggest">
      <p class="text-muted-foreground">The AI reads every guide we have (published, drafted and planned) and proposes subjects none of them cover. They are added as ideas: nothing is written or published until you say so.</p>
      <label :class="label">How many
        <select v-model.number="suggest.count" :class="field" class="font-semibold">
          <option v-for="n in [3, 5, 8, 10]" :key="n" :value="n">{{ n }} ideas</option>
        </select>
      </label>
      <label :class="label">Focus (optional)
        <textarea v-model="suggest.focus" rows="3" maxlength="500" placeholder="e.g. local SEO for restaurants and clinics, or guides for Shopify stores selling to Japan" :class="field" />
      </label>
      <p v-if="busy" class="text-xs text-muted-foreground">This takes up to half a minute.</p>
    </AdminDialog>

    <AdminDialog v-if="adding" title="Add a topic" confirm-label="Add idea" :busy="busy" :error="formError" @close="adding = false" @confirm="add">
      <p class="text-muted-foreground">It is checked against every guide we have first. If one already covers it, you are told which.</p>
      <label :class="label">Title of the guide
        <input v-model="idea.title" type="text" maxlength="150" placeholder="e.g. Google Business Profile: a setup guide for small shops" :class="field" />
      </label>
      <label :class="label">Search phrase it should answer (optional)
        <input v-model="idea.keyword" type="text" maxlength="100" placeholder="e.g. how to set up google business profile" :class="field" />
      </label>
      <div class="grid grid-cols-2 gap-3">
        <label :class="label">Level
          <select v-model="idea.level" :class="field" class="font-semibold"><option v-for="l in LEARN_LEVELS" :key="l.key" :value="l.key">{{ l.label }}</option></select>
        </label>
        <label :class="label">Topic
          <select v-model="idea.topic" :class="field" class="font-semibold"><option v-for="t in LEARN_TOPICS" :key="t.key" :value="t.key">{{ t.label }}</option></select>
        </label>
      </div>
      <label :class="label">Notes for the writer (optional)
        <textarea v-model="idea.brief" rows="3" maxlength="1500" placeholder="What it must cover, who it is for, what to leave out" :class="field" />
      </label>
      <p v-if="busy" class="text-xs text-muted-foreground">Checking it against our other guides…</p>
    </AdminDialog>
  </div>
</template>
