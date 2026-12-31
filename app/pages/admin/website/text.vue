<script setup lang="ts">
/**
 * Website → Pages → Text: the visible text of one public page (its headings, paragraphs and lists).
 *
 * The text in the site's code is "the original". Staff change it here in three steps: Save draft keeps the work
 * without showing it to anyone, Preview opens the real page with the draft in it (only for a logged-in member of
 * staff), and Publish puts it on the website. Every published version is kept (the last 20) and can be brought back.
 *
 * The page's address is in the query: /admin/website/text?path=/pricing
 */
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Page text — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { can } = useStaff()
const manage = computed(() => can('website.manage'))
const path = computed(() => cleanPagePath(typeof route.query.path === 'string' && route.query.path ? route.query.path : '/'))

const { data, status, error } = useLazyFetch<SitePageText>('/api/admin/website/text', { query: { path } })

// ---------- Other languages ----------
// The switch above the boxes: English is the form as it always was. In another language each box shows the English
// that is on the website now and, under it, what visitors read in that language, which can be corrected here.
// A change to the English is translated by the server when it is published (see server/services/admin/siteTranslate.ts).
const tr = reactive(useSiteTranslations(() => path.value))
const trLanguage = computed(() => uiLanguage(tr.lang))
/** The whole English text that is on the website now: what the translations belong to. */
const liveText = computed(() => (data.value ? resolvePageText(data.value, data.value.live) : {}))
// How many boxes wait in each language is read once the page is there, and again for another page.
watch(() => data.value?.path, (now, before) => {
  if (!import.meta.client || !now) return
  if (before && before !== now) tr.reset()
  tr.load()
}, { immediate: true })
const boxCount = (n: number) => (n === 1 ? '1 box' : `${n} boxes`)

// ---------- The text being edited ----------
/** Every field of the page with the text that is in its box now. */
const form = ref<PageTextValues>({})
/** Starts the boxes from what is saved: the draft when there is one, else what the website shows. */
function load(page: SitePageText, text: PageTextValues = page.draft ?? page.live) {
  form.value = resolvePageText(page, text)
}
watch(data, page => { if (page) load(page) }, { immediate: true })

const check = computed(() => (data.value ? checkPageText(data.value, form.value) : { text: {}, problems: [] }))
const problems = computed(() => check.value.problems)
/** What is saved on the server as the working copy: the draft, or without one what the website shows. */
const saved = computed(() => data.value?.draft ?? data.value?.live ?? {})
const dirty = computed(() => !!data.value && (problems.value.length > 0 || !samePageText(data.value, check.value.text, saved.value)))
const hasDraft = computed(() => !!data.value?.draft)
/** The fields whose text is not what the website shows now. */
const toPublish = computed(() => {
  const page = data.value
  if (!page) return []
  return pageTextItems(page).filter(i => JSON.stringify(check.value.text[i.id] ?? null) !== JSON.stringify(page.live[i.id] ?? null))
})
const liveChanged = computed(() => Object.keys(data.value?.live ?? {}).length)

const formBox = ref<{ reveal: (id: string) => void }>()
const busy = ref('')
const problem = ref('')
// What just happened ("Draft saved"). It is shown in the bar of buttons, not in the admin's usual message at the
// bottom of the screen: that one would sit on top of the buttons.
const done = ref('')
let doneTimer: ReturnType<typeof setTimeout> | undefined
function say(message: string) {
  done.value = message
  clearTimeout(doneTimer)
  doneTimer = setTimeout(() => { done.value = '' }, 8000)
}
onBeforeUnmount(() => clearTimeout(doneTimer))

function firstProblem(): boolean {
  const first = problems.value[0]
  if (!first) return false
  done.value = ''
  problem.value = `${first.where}: ${first.message}`
  formBox.value?.reveal(first.id)
  return true
}

// Saving, publishing or throwing away a draft changes the number in the bubble on the Pages tab.
const { refresh: refreshWaiting } = useWebsiteWaiting()

async function send(what: string, call: () => Promise<SitePageText>): Promise<boolean> {
  busy.value = what
  problem.value = ''
  done.value = ''
  try {
    data.value = await call()
    refreshWaiting()
    return true
  } catch (err) {
    problem.value = apiErrorMessage(err)
    return false
  } finally {
    busy.value = ''
  }
}

// ---------- Save draft, Preview, Publish ----------
const putDraft = (text: PageTextValues | null) => $fetch<SitePageText>('/api/admin/website/text', { method: 'PUT', body: { path: path.value, text } })

async function saveDraft() {
  if (firstProblem()) return
  if (await send('draft', () => putDraft(check.value.text))) {
    say(hasDraft.value ? 'Draft saved. Visitors do not see it until you publish.' : 'Saved. This is the same as what the website shows, so there is no draft.')
  }
}

/** Opens the real page with the draft in it. What is typed is saved as the draft first, so the preview shows it. */
async function preview() {
  if (firstProblem()) return
  // The tab is opened at once, while the browser still knows it was a click: a tab opened later is blocked.
  const tab = window.open('', '_blank')
  if (manage.value && dirty.value && !(await send('preview', () => putDraft(check.value.text)))) {
    tab?.close()
    return
  }
  const address = `${path.value}?preview=1`
  if (tab) tab.location.href = address
  else window.location.href = address
}

const confirming = ref<'publish' | 'discard' | null>(null)
function askPublish() {
  if (firstProblem()) return
  problem.value = ''
  confirming.value = 'publish'
}
async function publish() {
  const back = Object.keys(check.value.text).length === 0
  const ok = await send('publish', () => $fetch<SitePageText>('/api/admin/website/text/publish', { method: 'POST', body: { path: path.value, text: check.value.text } }))
  if (!ok) return
  confirming.value = null
  // The server translated what changed into the other languages while it published: its answer says how that went.
  const translated = data.value?.translation?.message ?? ''
  say(`${back ? `${data.value?.name} is back to the original text. The website shows it within about a minute.` : `Published. ${data.value?.name} shows the new text within about a minute.`}${translated ? ` ${translated}` : ''}`)
  tr.load()
}
/** Throws away what is typed and the saved draft: the boxes show what the website shows. */
async function discard() {
  const page = data.value
  if (!page) return
  if (page.draft && !(await send('discard', () => putDraft(null)))) return
  if (data.value) load(data.value)
  confirming.value = null
  say('The changes were thrown away. The boxes show what is on the website now.')
}

// ---------- Earlier versions ----------
const showVersions = ref(false)
const sameAsForm = (text: PageTextValues) => !!data.value && samePageText(data.value, text, check.value.text) && !problems.value.length
function use(text: PageTextValues, what: string) {
  if (!data.value) return
  load(data.value, text)
  showVersions.value = false
  problem.value = ''
  say(`${what} is in the boxes now. Nothing is saved yet: look it over, then save a draft or publish.`)
}

// ---------- Not losing work ----------
const LEAVE = 'You have changes that are not saved. Leave this page and lose them?'
onBeforeRouteLeave(() => !dirty.value || window.confirm(LEAVE))
const warn = (e: BeforeUnloadEvent) => { if (dirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', warn))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))

const inBraces = (name: string) => `{${name}}`
const button = 'inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:text-foreground'
const primary = 'inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const spinner = 'h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-primary'
</script>

<template>
  <div>
    <AdminPageHeader :title="data ? `Text of ${data.name}` : 'Page text'" description="The headings, paragraphs and lists visitors read on this page. Save a draft to keep your work, look at it with Preview, then Publish to put it on the website.">
      <NuxtLink to="/admin/website/pages" :class="button">All pages</NuxtLink>
      <a v-if="data" :href="data.path" target="_blank" rel="noopener" :class="button">Open the page</a>
    </AdminPageHeader>
    <AdminWebsiteTabs active="/admin/website/pages" />

    <p v-if="status === 'pending' && !data" class="rounded-2xl border border-border bg-white px-4 py-10 text-center text-sm text-muted-foreground">Loading the text…</p>
    <div v-else-if="error || !data" role="alert" class="rounded-2xl border border-border bg-white px-4 py-10 text-center text-sm">
      <p class="font-semibold text-rose-700">{{ error ? apiErrorMessage(error) : 'The text of this page could not be loaded.' }}</p>
      <NuxtLink to="/admin/website/pages" class="mt-3 inline-block font-bold text-primary hover:underline">Back to all pages</NuxtLink>
    </div>

    <template v-else>
      <!-- Where things stand -->
      <div class="mb-4 space-y-1 rounded-2xl border border-border bg-white px-4 py-3 text-sm">
        <p>
          <b>On the website now:</b>
          <template v-if="liveChanged"> changed text ({{ liveChanged }} {{ liveChanged === 1 ? 'field differs' : 'fields differ' }} from the original)<template v-if="data.publishedAt">, last published {{ fmtDateTime(data.publishedAt) }}<template v-if="data.publishedBy"> by {{ data.publishedBy }}</template></template>.</template>
          <template v-else> the original text.</template>
        </p>
        <p v-if="hasDraft" class="font-semibold text-amber-900"><b>Draft:</b> saved {{ fmtDateTime(data.draftAt) }}<template v-if="data.draftBy"> by {{ data.draftBy }}</template>. Visitors do not see it until it is published.</p>
        <p v-if="dirty" class="font-semibold text-primary">You have changes in the boxes that are not saved yet.</p>
      </div>

      <AdminLanguageSwitch :model-value="tr.lang" :languages="tr.data?.languages" :disabled="!!busy || !!tr.busy" class="mb-4" @update:model-value="tr.load($event)" />

      <!-- English: the form as it always was. -->
      <template v-if="tr.lang === 'en'">
      <details class="mb-4 rounded-2xl border border-border bg-white px-4 py-3 text-sm">
        <summary class="cursor-pointer font-bold">How to write in the boxes</summary>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>A short box is one line (a heading, a button, a label). It is shown exactly as you type it.</li>
          <li>A tall box is a paragraph. There you can make words bold with two stars on each side, <b class="text-foreground">**like this**</b>, and add a link as <b class="text-foreground">[the words to click](/pricing)</b> for one of our pages or <b class="text-foreground">[the words to click](https://example.com)</b> for another website. Press Enter for a new line.</li>
          <li>Some boxes say that curly braces mark words with a special look. Keep the braces around the words that should get it.</li>
          <li v-for="[name, meaning] in Object.entries(data.values)" :key="name"><b class="text-foreground">{{ inBraces(name) }}</b> is filled in by the page itself: {{ meaning }}. Keep it, with its curly braces, wherever it should appear.</li>
          <li>Pictures are changed under Pictures in the list of pages. Prices, plan limits and the words inside working forms are not here, so they cannot go wrong.</li>
        </ul>
      </details>

      <AdminPageTextForm ref="formBox" v-model="form" :sections="data.sections" :changed="check.text" :problems="problems" :disabled="!manage || !!busy" />

      <!-- The buttons stay in view while the form scrolls. -->
      <div class="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-border bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <p v-if="problem" role="alert" class="mb-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ problem }}</p>
        <p v-else-if="done" role="status" class="mb-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800"><AppIcon name="check" class="h-4 w-4 shrink-0" />{{ done }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <template v-if="manage">
            <button type="button" :class="button" :disabled="!!busy || !dirty" @click="saveDraft"><span v-if="busy === 'draft'" :class="spinner" />Save draft</button>
            <button type="button" :class="button" :disabled="!!busy" @click="preview"><span v-if="busy === 'preview'" :class="spinner" />Preview</button>
            <button type="button" :class="primary" :disabled="!!busy || !toPublish.length" @click="askPublish">Publish</button>
            <button v-if="hasDraft || dirty" type="button" :class="button" :disabled="!!busy" @click="confirming = 'discard'">Throw away changes</button>
          </template>
          <button v-else type="button" :class="button" @click="preview">{{ hasDraft ? 'Preview the draft' : 'Open the page' }}</button>
          <button type="button" :class="button" class="ml-auto" :disabled="!!busy" @click="showVersions = true">Earlier versions</button>
        </div>
        <p class="mt-2 text-xs text-muted-foreground">
          <template v-if="!manage">You can read the text here. Changing it needs the "manage website" permission.</template>
          <template v-else-if="problems.length">{{ problems.length }} {{ problems.length === 1 ? 'box needs' : 'boxes need' }} fixing before this can be saved.</template>
          <template v-else-if="toPublish.length">{{ toPublish.length }} {{ toPublish.length === 1 ? 'field is' : 'fields are' }} different from what the website shows now.</template>
          <template v-else>The boxes show what is on the website now.</template>
        </p>
      </div>
      </template>

      <!-- Another language: the English that is on the website, and under each box what visitors read instead. -->
      <template v-else>
        <div class="mb-4 space-y-2 rounded-2xl border border-border bg-white px-4 py-3 text-sm">
          <p><b>{{ trLanguage?.name }}:</b> what visitors read when they open this page in {{ trLanguage?.name }}. Each box shows the English that is on the website now, and under it the translation, which you can correct. A corrected translation shows on the website within about a minute.</p>
          <p class="text-muted-foreground">When you publish a change to the English, it is translated by itself. Text that was never changed here is translated together with the rest of the website, not from this page.<template v-if="dirty || hasDraft"> English that is typed or saved as a draft is not here yet: it is translated when it is published.</template></p>
          <p v-if="tr.language" class="font-semibold" :class="tr.language.waiting || tr.language.look ? 'text-amber-900' : 'text-emerald-800'">
            <template v-if="tr.language.waiting">{{ boxCount(tr.language.waiting) }} changed here {{ tr.language.waiting === 1 ? 'is' : 'are' }} not translated yet: visitors see the English there. </template>
            <template v-if="tr.language.look">{{ boxCount(tr.language.look) }} {{ tr.language.look === 1 ? 'needs' : 'need' }} a look: a wording corrected by hand was replaced by a new automatic translation.</template>
            <template v-if="!tr.language.waiting && !tr.language.look">Nothing is waiting and nothing needs a look.</template>
          </p>
          <p v-if="tr.data?.capReached" class="rounded-xl bg-amber-50 px-3.5 py-2.5 font-semibold text-amber-900">{{ siteTranslateBlock(true) }}</p>
          <p v-if="tr.error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-700">{{ tr.error }}</p>
          <p v-else-if="tr.note" role="status" class="rounded-xl bg-emerald-50 px-3.5 py-2.5 font-semibold text-emerald-800">{{ tr.note }}</p>
          <button v-if="manage && tr.language?.waiting" type="button" :class="primary" :disabled="!!tr.busy || tr.data?.capReached" @click="tr.translateMissing()"><span v-if="tr.busy === 'missing'" :class="spinner" />{{ tr.busy === 'missing' ? 'Translating…' : 'Translate what is missing' }}</button>
          <p v-if="!manage" class="text-xs text-muted-foreground">You can read the translations here. Changing them needs the "manage website" permission.</p>
        </div>
        <p v-if="!tr.texts" class="rounded-2xl border border-border bg-white px-4 py-10 text-center text-sm text-muted-foreground">{{ tr.loading ? 'Loading the translations…' : 'The translations could not be loaded.' }}</p>
        <AdminPageTranslateForm v-else :sections="data.sections" :text="liveText" :of="tr.of" :language="trLanguage?.name ?? ''" :tag="trLanguage?.tag ?? 'en'" :busy="tr.busy" :problems="tr.problems" :disabled="!manage"
          @save="(english, text) => tr.save(english, text)" @back="english => tr.save(english, null)" />
      </template>

      <AdminDialog v-if="confirming === 'publish'" :title="Object.keys(check.text).length ? `Publish the text of ${data.name}?` : `Put the original text of ${data.name} back on the website?`" confirm-label="Publish" :busy="busy === 'publish'" :error="problem" @close="confirming = null" @confirm="publish">
        <p>Visitors will see the new text within about a minute. Google and AI assistants pick it up the next time they visit the page.</p>
        <p class="font-semibold">{{ toPublish.length }} {{ toPublish.length === 1 ? 'field changes' : 'fields change' }}:</p>
        <ul class="max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-muted-foreground">
          <li v-for="i in toPublish" :key="i.id">{{ i.label }}</li>
        </ul>
        <p class="text-muted-foreground">The text that is on the website now is kept under Earlier versions, so you can bring it back.</p>
      </AdminDialog>

      <AdminDialog v-if="confirming === 'discard'" danger title="Throw away your changes?" confirm-label="Throw away" :busy="busy === 'discard'" :error="problem" @close="confirming = null" @confirm="discard">
        <p>{{ hasDraft ? 'The saved draft and anything typed since are removed.' : 'What you typed since the last save is removed.' }} The boxes go back to what the website shows now. The website itself does not change.</p>
      </AdminDialog>

      <AdminDialog v-if="showVersions" wide no-cancel title="Earlier versions" confirm-label="Done" @close="showVersions = false" @confirm="showVersions = false">
        <p class="text-muted-foreground">Every text that was published on this page is kept here, the last 20. "Use this text" puts a version into the boxes; nothing changes on the website until you publish.</p>
        <ul class="max-h-[55vh] divide-y divide-border overflow-y-auto rounded-2xl border border-border">
          <li v-for="(v, i) in data.versions" :key="v.id" class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
            <div class="min-w-0">
              <p class="font-semibold">{{ fmtDateTime(v.savedAt) }} <AdminBadge v-if="i === 0 && liveChanged" :tone="adminTones.good">On the website now</AdminBadge></p>
              <p class="text-xs text-muted-foreground">{{ v.savedBy || 'Unknown' }} · {{ Object.keys(v.text).length ? `${Object.keys(v.text).length} ${Object.keys(v.text).length === 1 ? 'field differs' : 'fields differ'} from the original` : 'the original text' }}</p>
            </div>
            <button v-if="manage" type="button" :class="button" class="h-8 px-3 text-xs" :disabled="sameAsForm(v.text)" @click="use(v.text, `The version of ${fmtDateTime(v.savedAt)}`)">{{ sameAsForm(v.text) ? 'In the boxes now' : 'Use this text' }}</button>
          </li>
          <li class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
            <div class="min-w-0">
              <p class="font-semibold">The original <AdminBadge v-if="!liveChanged" :tone="adminTones.good">On the website now</AdminBadge></p>
              <p class="text-xs text-muted-foreground">The text as it is written in the site's code.</p>
            </div>
            <button v-if="manage" type="button" :class="button" class="h-8 px-3 text-xs" :disabled="sameAsForm({})" @click="use({}, 'The original text')">{{ sameAsForm({}) ? 'In the boxes now' : 'Use this text' }}</button>
          </li>
        </ul>
      </AdminDialog>
    </template>
  </div>
</template>
