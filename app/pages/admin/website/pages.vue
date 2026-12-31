<script setup lang="ts">
/**
 * Website → Pages: the title and description of every public page (the two lines a search result shows), and the
 * pictures of the pages that have picture spots.
 * The text and pictures in the site's code are "the original"; what is saved here is shown instead, and can always
 * be put back.
 */
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Website pages — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('website.manage'))
const site = useSiteUrl()

const { data, status, error } = useLazyFetch<SitePageRow[]>('/api/admin/website/pages')
const rows = computed(() => data.value ?? [])
// The bubble on the Pages tab says what this list marks "Draft". Not before the list has loaded.
const { set: setWaiting } = useWebsiteWaiting()
watch(() => (data.value ? rows.value.filter(r => r.draft).length : null), (n) => { if (n !== null) setWaiting('pages', n) }, { immediate: true })

// ---------- What is shown ----------
type Show = 'all' | 'page' | 'guide' | 'changed' | 'long'
const q = ref('')
const show = ref<Show>('all')
const changed = (r: SitePageRow) => r.titleChanged || r.descriptionChanged || r.text === 'changed'
/** Longer than a search result usually shows. The words in curly braces are short numbers, so they barely count. */
const long = (r: SitePageRow) => r.title.length > SEO_TITLE.good || r.description.length > SEO_DESCRIPTION.good
const matches: Record<Show, (r: SitePageRow) => boolean> = {
  all: () => true,
  page: r => r.kind === 'page',
  guide: r => r.kind !== 'page',
  changed,
  long
}
const chips = computed<{ id: Show; label: string; count: number }[]>(() => [
  { id: 'all', label: 'All', count: rows.value.length },
  { id: 'page', label: 'Website pages', count: rows.value.filter(matches.page).length },
  { id: 'guide', label: 'Learn guides', count: rows.value.filter(matches.guide).length },
  { id: 'changed', label: 'Changed here', count: rows.value.filter(changed).length },
  { id: 'long', label: 'Too long for Google', count: rows.value.filter(long).length }
])
const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  return rows.value.filter(r => matches[show.value](r) && (!term || `${r.name} ${r.path} ${r.title} ${r.description}`.toLowerCase().includes(term)))
})

// ---------- Changing one page ----------
const editing = ref<SitePageRow | null>(null)
const form = reactive({ title: '', description: '' })
const busy = ref(false)
const formError = ref('')
// The language switch in the pop-up: English is the form as it always was. In another language the title and
// description that are on the website now are shown, each with what visitors read in that language under it, which
// can be corrected. A change to the English is translated by the server when it is saved.
const tr = reactive(useSiteTranslations(() => editing.value?.path ?? '/'))
const trLanguage = computed(() => uiLanguage(tr.lang))
function open(r: SitePageRow) {
  editing.value = r
  form.title = r.title
  form.description = r.description
  formError.value = ''
  tr.reset()
  tr.load()
}
/** An empty box means "use the original". */
const titleNow = computed(() => form.title.trim() || editing.value?.originalTitle || '')
const descriptionNow = computed(() => form.description.trim() || editing.value?.originalDescription || '')
const dirty = computed(() => !!editing.value && (titleNow.value !== editing.value.title || descriptionNow.value !== editing.value.description))
const problem = computed(() => {
  const r = editing.value
  if (!r) return null
  return (titleNow.value !== r.originalTitle && pageTextProblem('title', titleNow.value, r))
    || (descriptionNow.value !== r.originalDescription && pageTextProblem('description', descriptionNow.value, r)) || null
})
const valueNames = computed(() => Object.entries(editing.value?.values ?? {}))
const inBraces = (name: string) => `{${name}}`

function lengthNote(kind: 'title' | 'description', n: number): { text: string; tone: string } {
  const rule = kind === 'title' ? SEO_TITLE : SEO_DESCRIPTION
  if (n > rule.max) return { text: `${n} characters. The most that can be saved is ${rule.max}.`, tone: 'text-rose-700' }
  if (n > rule.good) return { text: `${n} characters. Google usually shows about ${rule.good}, so the end may be cut off.`, tone: 'text-amber-800' }
  if (n < rule.min) return { text: `${n} characters. Write at least ${rule.min}.`, tone: 'text-rose-700' }
  return { text: `${n} of about ${rule.good} characters. Good length.`, tone: 'text-emerald-700' }
}

async function save() {
  const r = editing.value
  if (!r || !data.value) return
  if (problem.value) { formError.value = problem.value; return }
  busy.value = true
  formError.value = ''
  try {
    const next = await $fetch<SitePageRow>('/api/admin/website/pages', {
      method: 'PATCH',
      body: { path: r.path, title: titleNow.value === r.originalTitle ? null : titleNow.value, description: descriptionNow.value === r.originalDescription ? null : descriptionNow.value }
    })
    data.value = data.value.map(x => (x.path === next.path ? next : x))
    editing.value = null
    // The server translated what changed into the other languages while it saved: its answer says how that went.
    const translated = next.translation?.message ? ` ${next.translation.message}` : ''
    say(`${next.titleChanged || next.descriptionChanged ? `Saved. ${next.name} shows the new title and description within about a minute.` : `${next.name} is back to the original title and description. The website shows them within about a minute.`}${translated}`)
  } catch (err) {
    formError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- The pictures of one page ----------
const route = useRoute()
const { data: slots, error: slotsError } = useLazyFetch<SiteSlotRow[]>('/api/admin/website/slots')
const spotsOn = (path: string) => (slots.value ?? []).filter(s => s.pages.includes(path))
const picturesOf = ref<SitePageRow | null>(null)
function spotChanged(next: SiteSlotRow) {
  if (slots.value) slots.value = slots.value.map(s => (s.id === next.id ? next : s))
}
// A link from the file library opens a page's pictures: /admin/website/pages?pictures=/results
watch(() => [data.value, slots.value, route.query.pictures] as const, ([pages, spots, path]) => {
  const r = typeof path === 'string' && spots ? pages?.find(x => x.path === path) : undefined
  if (!r) return
  if (spotsOn(r.path).length) picturesOf.value = r
  navigateTo({ path: route.path, query: { ...route.query, pictures: undefined } }, { replace: true })
}, { immediate: true })

/** How the page's address looks in a Google result: "www.postingexpress.ai › learn › what-is-seo". */
const crumb = (path: string) => [site.replace(/^https?:\/\//, ''), ...path.split('/').filter(Boolean)].join(' › ')

const field = 'mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary disabled:bg-muted/50 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary'
const reset = 'font-bold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline'
</script>

<template>
  <div>
    <AdminPageHeader title="Website" description="The title and description of each public page: the two lines people see in Google, and what AI assistants read first. Pages with photos also have a Pictures button to swap them, and pages with a Page text button let you change the headings and paragraphs visitors read. Private pages (the dashboard, this admin area) are not listed." />
    <AdminWebsiteTabs />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search pages</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="q" type="search" maxlength="100" placeholder="Search by page, address or words in the text" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <button v-for="c in chips" :key="c.id" type="button" class="h-9 rounded-full border px-3.5 text-xs font-bold transition"
        :class="show === c.id ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50'" :aria-pressed="show === c.id" @click="show = c.id">
        {{ c.label }} <span class="tabular-nums opacity-70">{{ c.count.toLocaleString('en') }}</span>
      </button>
    </div>

    <AdminTable :loading="status === 'pending'" :empty="!shown.length" :error="error ? apiErrorMessage(error) : null" :empty-text="q.trim() || show !== 'all' ? 'No pages match.' : 'No pages.'">
      <template #head><tr><th>Page</th><th>Title and description</th><th>Status</th><th class="hidden lg:table-cell">Last changed</th><th><span class="sr-only">Actions</span></th></tr></template>
      <tr v-for="r in shown" :key="r.path">
        <td class="max-w-48 align-top">
          <span class="block truncate font-semibold" :title="r.name">{{ r.name }}</span>
          <a :href="r.path" target="_blank" rel="noopener" class="block truncate text-xs text-muted-foreground hover:text-primary" :title="`Open ${r.path} on the site`">{{ r.path }}</a>
        </td>
        <td class="max-w-md align-top">
          <span class="block truncate font-semibold" :title="r.title">{{ r.title }}</span>
          <span class="line-clamp-2 text-xs text-muted-foreground" :title="r.description">{{ r.description }}</span>
          <span v-if="long(r)" class="mt-0.5 block text-xs font-semibold text-amber-800">
            {{ [r.title.length > SEO_TITLE.good ? `Title: ${r.title.length} characters` : '', r.description.length > SEO_DESCRIPTION.good ? `Description: ${r.description.length} characters` : ''].filter(Boolean).join(' · ') }}
          </span>
        </td>
        <td class="whitespace-nowrap align-top">
          <AdminBadge v-if="r.kind === 'editor'" :tone="adminTones.off">Editor article</AdminBadge>
          <AdminBadge v-else-if="changed(r)" :tone="adminTones.brand">Changed here</AdminBadge>
          <AdminBadge v-else :tone="adminTones.off">Original</AdminBadge>
          <!-- A draft of the page's text is saved but not on the website yet. -->
          <AdminBadge v-if="r.draft" :tone="adminTones.warn" class="ml-1">Draft</AdminBadge>
        </td>
        <td class="hidden whitespace-nowrap align-top text-muted-foreground lg:table-cell">
          <template v-if="r.kind !== 'editor' && r.updatedAt">{{ fmtDate(r.updatedAt) }}<span class="block text-xs">{{ r.updatedBy }}</span></template>
          <template v-else>–</template>
        </td>
        <td class="whitespace-nowrap text-right align-top">
          <!-- A guide made in Editor articles has its title and summary there, with the rest of its text. -->
          <NuxtLink v-if="r.kind === 'editor'" :to="`/admin/editor/${r.editorId}`" :class="rowButton" class="inline-block">Open in Editor articles</NuxtLink>
          <template v-else>
            <button v-if="spotsOn(r.path).length" type="button" :class="rowButton" class="mr-1.5" :aria-label="`${manage ? 'Change' : 'See'} the pictures of ${r.name}`" @click="picturesOf = r">Pictures <span class="tabular-nums opacity-70">{{ spotsOn(r.path).length }}</span></button>
            <!-- The headings and paragraphs of the page: only for the pages that have been prepared for it. -->
            <NuxtLink v-if="r.text !== 'none'" :to="{ path: '/admin/website/text', query: { path: r.path } }" :class="rowButton" class="mr-1.5 inline-block" :aria-label="`${manage ? 'Change' : 'See'} the page text of ${r.name}`">Page text</NuxtLink>
            <button type="button" :class="rowButton" :aria-label="`${manage ? 'Change' : 'See'} the title and description of ${r.name}`" @click="open(r)">Title &amp; description</button>
          </template>
        </td>
      </tr>
    </AdminTable>
    <p class="mt-3 text-xs text-muted-foreground">A change shows on the website within about a minute. Google and AI assistants pick it up the next time they visit the page, which can take days.</p>
    <p v-if="slotsError" role="alert" class="mt-2 text-xs font-semibold text-rose-700">The pictures of the pages could not be loaded: {{ apiErrorMessage(slotsError) }}</p>

    <AdminPagePictures v-if="picturesOf" :page="picturesOf" :spots="spotsOn(picturesOf.path)" :manage="manage" @close="picturesOf = null" @changed="spotChanged" />

    <AdminDialog v-if="editing" wide :title="editing.name" confirm-label="Save" :busy="busy" :disabled="!manage || !dirty || !!problem" :error="formError" @close="editing = null" @confirm="save">
      <p class="text-muted-foreground">
        <a :href="editing.path" target="_blank" rel="noopener" class="font-semibold underline underline-offset-2 hover:text-primary">{{ site }}{{ editing.path === '/' ? '' : editing.path }}</a>
      </p>
      <AdminLanguageSwitch :model-value="tr.lang" :languages="tr.data?.languages" :disabled="busy || !!tr.busy" @update:model-value="tr.load($event)" />

      <!-- Another language: the title and description that are on the website now, and what visitors read instead. -->
      <template v-if="tr.lang !== 'en'">
        <p class="text-muted-foreground">What search results show for this page in {{ trLanguage?.name }}. Each box shows the English that is on the website now, and under it the translation, which you can correct. A changed English title or description is translated by itself when it is saved; one that was never changed here is translated together with the rest of the website.<template v-if="dirty"> The English you typed is not saved yet, so it is not here.</template></p>
        <p v-if="tr.data?.capReached" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900">{{ siteTranslateBlock(true) }}</p>
        <p v-if="tr.error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ tr.error }}</p>
        <p v-else-if="tr.note" role="status" class="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">{{ tr.note }}</p>
        <p v-if="!tr.texts" class="text-muted-foreground">{{ tr.loading ? 'Loading the translations…' : 'The translations could not be loaded.' }}</p>
        <template v-else>
          <AdminTranslateBox :key="`title ${editing.title}`" :english="editing.title" kind="line" :max="SEO_TITLE.max" label="Title" :language="trLanguage?.name ?? ''" :tag="trLanguage?.tag ?? 'en'"
            :saved="tr.of(editing.title)" :problem="tr.problems[editing.title]" :busy="tr.busy === editing.title" :disabled="!manage || (!!tr.busy && tr.busy !== editing.title)"
            @save="tr.save(editing!.title, $event)" @back="tr.save(editing!.title, null)" />
          <AdminTranslateBox :key="`description ${editing.description}`" :english="editing.description" kind="text" :max="SEO_DESCRIPTION.max" label="Description" :language="trLanguage?.name ?? ''" :tag="trLanguage?.tag ?? 'en'"
            :saved="tr.of(editing.description)" :problem="tr.problems[editing.description]" :busy="tr.busy === editing.description" :disabled="!manage || (!!tr.busy && tr.busy !== editing.description)"
            @save="tr.save(editing!.description, $event)" @back="tr.save(editing!.description, null)" />
          <button v-if="manage && tr.language?.waiting" type="button" :class="rowButton" :disabled="!!tr.busy || tr.data?.capReached" @click="tr.translateMissing()">{{ tr.busy === 'missing' ? 'Translating…' : 'Translate what is missing' }}</button>
        </template>
      </template>

      <!-- English: the form as it always was. -->
      <template v-else>
      <fieldset :disabled="!manage" class="space-y-3">
        <label :class="label">Title
          <input v-model="form.title" type="text" :maxlength="SEO_TITLE.max" :placeholder="editing.originalTitle" :class="field" />
          <span class="mt-1 flex flex-wrap justify-between gap-x-4 font-normal">
            <span :class="lengthNote('title', titleNow.length).tone">{{ lengthNote('title', titleNow.length).text }}</span>
            <button v-if="manage" type="button" :class="reset" :disabled="titleNow === editing.originalTitle" @click="form.title = editing.originalTitle">Back to the original</button>
          </span>
        </label>
        <label :class="label">Description
          <textarea v-model="form.description" rows="4" :maxlength="SEO_DESCRIPTION.max" :placeholder="editing.originalDescription" :class="field" />
          <span class="mt-1 flex flex-wrap justify-between gap-x-4 font-normal">
            <span :class="lengthNote('description', descriptionNow.length).tone">{{ lengthNote('description', descriptionNow.length).text }}</span>
            <button v-if="manage" type="button" :class="reset" :disabled="descriptionNow === editing.originalDescription" @click="form.description = editing.originalDescription">Back to the original</button>
          </span>
        </label>
      </fieldset>
      <p v-if="problem && dirty" class="text-xs font-semibold text-rose-700">{{ problem }}</p>
      <p v-for="[name, meaning] in valueNames" :key="name" class="rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
        <b class="text-foreground">{{ inBraces(name) }}</b> is filled in by the page itself: {{ meaning }}. Keep it, with its curly braces, wherever that number should appear.
      </p>

      <div>
        <p :class="label">How it can look in Google</p>
        <div class="mt-1 rounded-2xl border border-border px-4 py-3">
          <p class="truncate text-xs text-[#4d5156]">{{ crumb(editing.path) }}</p>
          <p class="mt-0.5 truncate text-lg leading-snug text-[#1a0dab]">{{ titleNow }}</p>
          <p class="mt-0.5 line-clamp-2 text-sm leading-snug text-[#4d5156]">{{ descriptionNow }}</p>
        </div>
        <p class="mt-1 text-xs text-muted-foreground">Google decides what it shows and sometimes writes its own lines, but it starts from these.</p>
      </div>
      </template>
    </AdminDialog>
  </div>
</template>
