<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Editor article — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('editor.manage'))

// Typed as plain text: the route types cannot tell "/editor/<id>" from "/editor/suggest".
const url = computed<string>(() => `/api/admin/editor/${route.params.id}`)
const { data, status, error, refresh } = useLazyFetch<EditorArticleDetail>(url)
const a = computed(() => data.value)
const fromFile = computed(() => a.value?.origin === 'file')
const live = computed(() => a.value?.status === 'published')
const working = computed(() => a.value?.status === 'writing' && !a.value.stuck)
const hasText = computed(() => !!a.value?.body)
/** Before there is any text, only the plan can be changed. */
const planning = computed(() => !!a.value && !fromFile.value && !hasText.value && !working.value)

// While the AI is writing, the page looks again by itself.
let poll: ReturnType<typeof setInterval> | undefined
watch(working, (on) => {
  clearInterval(poll)
  if (on) poll = setInterval(() => refresh(), 6000)
}, { immediate: true })
onBeforeUnmount(() => clearInterval(poll))

// ---------- The form ----------
const form = reactive({
  title: '', slug: '', description: '', level: 'beginner' as EditorLevel, topic: 'basics' as EditorTopic,
  keyword: '', brief: '', takeaways: '', faq: [] as EditorFaq[], related: '', body: ''
})
const saved = ref('')
const dirty = computed(() => !!saved.value && JSON.stringify(form) !== saved.value)
function fill(x: EditorArticleDetail) {
  Object.assign(form, {
    title: x.title, slug: x.slug, description: x.description, level: x.level, topic: x.topic, keyword: x.keyword ?? '', brief: x.brief ?? '',
    takeaways: x.takeaways.join('\n'), faq: x.faq.map(f => ({ ...f })), related: x.related.join(', '), body: x.body ?? ''
  })
  saved.value = JSON.stringify(form)
}
// What the server sends replaces the form, unless there are changes that were not saved yet.
watch(data, (x) => { if (x && !dirty.value) fill(x) }, { immediate: true })

const tab = ref<'preview' | 'edit'>('preview')
const busy = ref('')
const pageError = ref('')

async function save() {
  const x = a.value
  if (!x) return
  busy.value = 'save'
  pageError.value = ''
  try {
    const plan = { title: form.title, keyword: form.keyword, brief: form.brief, level: form.level, topic: form.topic }
    const body = planning.value
      ? plan
      : {
          ...plan, description: form.description, ...(live.value ? {} : { slug: form.slug }),
          takeaways: form.takeaways.split('\n').map(t => t.trim()).filter(Boolean),
          faq: form.faq.map(f => ({ q: f.q.trim(), a: f.a.trim() })).filter(f => f.q && f.a),
          related: form.related.split(/[\s,]+/).map(s => s.replace(/^\/?learn\//, '').trim()).filter(Boolean),
          body: form.body
        }
    const next = await $fetch<EditorArticleDetail>(url.value, { method: 'PATCH', body })
    data.value = next
    fill(next)
    say(`${live.value ? 'Saved. The change is live on the website.' : 'Saved.'}${next.fixed?.length ? ` ${next.fixed.join(' ')}` : ''}`)
  } catch (err) {
    pageError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

// ---------- Actions that ask first ----------
type Ask = 'write' | 'publish' | 'unpublish' | 'delete'
const asking = ref<Ask | null>(null)
const askError = ref('')
function ask(kind: Ask) {
  askError.value = ''
  asking.value = kind
}
const dialog = computed(() => {
  const x = a.value
  if (!x || !asking.value) return null
  if (asking.value === 'write') {
    return hasText.value
      ? { title: 'Write this guide again?', confirm: 'Write again', danger: true, text: 'The AI writes it from scratch. The text that is here now is replaced, including any changes you made by hand.' }
      : { title: 'Write this guide?', confirm: 'Write the draft', danger: false, text: 'The AI writes a full draft in the style of our other guides, linking to them instead of repeating them. It takes 2 to 4 minutes. Nothing goes on the website until someone has read it and pressed Publish.' }
  }
  if (asking.value === 'publish') return { title: 'Publish this guide?', confirm: 'Publish', danger: false, text: `It goes live at /learn/${x.slug}, on the Learn page, in the sitemap and in llms.txt.` }
  if (asking.value === 'unpublish') return { title: 'Take this guide off the website?', confirm: 'Take it off', danger: true, text: `/learn/${x.slug} stops working and the guide goes back to being a draft. Links to it from other guides or other websites will lead to a "not found" page.` }
  return { title: fromFile.value ? 'Remove this record?' : 'Delete this guide?', confirm: 'Delete', danger: true, text: fromFile.value ? 'The file is no longer in the site\'s code, so only this record is left. Removing it also lets the AI propose this subject again.' : 'The guide and its text are deleted. This cannot be undone. The AI may then propose this subject again.' }
})
async function confirm() {
  const kind = asking.value
  if (!kind) return
  busy.value = kind
  askError.value = ''
  try {
    if (kind === 'delete') {
      await $fetch(url.value, { method: 'DELETE' })
      say('Deleted.')
      saved.value = ''
      asking.value = null
      await navigateTo('/admin/editor')
      return
    }
    if (kind === 'write') {
      await $fetch(`${url.value}/write`, { method: 'POST' })
      saved.value = ''
      await refresh()
      say('The AI has started writing. It takes 2 to 4 minutes; you can leave this page.')
    } else {
      const next = await $fetch<EditorArticleDetail>(`${url.value}/${kind}`, { method: 'POST' })
      data.value = next
      fill(next)
      say(kind === 'publish' ? `Published. It is live at /learn/${next.slug}.` : 'Taken off the website. It is a draft again.')
    }
    asking.value = null
  } catch (err) {
    askError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

// ---------- Pictures from the website's library (Website → Files) ----------
const bodyBox = ref<HTMLTextAreaElement>()
const picking = ref(false)
/** Puts the picture on a line of its own where the cursor is (or was, before the button was pressed). */
function insertPicture({ file, alt }: { file: SiteMediaFile; alt: string }) {
  picking.value = false
  const at = bodyBox.value?.selectionStart ?? form.body.length
  // The copy that is 1280 pixels wide is plenty for an article and loads much faster than the full picture.
  const url = file.copies.find(c => c.width === 1280)?.url ?? file.url
  // Square brackets would end the alt text early in Markdown.
  const picture = `![${alt.replace(/[[\]\s]+/g, ' ').trim()}](${url})`
  const before = form.body.slice(0, at).replace(/\s+$/, '')
  form.body = [before, picture, form.body.slice(at).replace(/^\s+/, '')].filter(Boolean).join('\n\n')
  nextTick(() => {
    const end = before.length + (before ? 2 : 0) + picture.length
    bodyBox.value?.focus()
    bodyBox.value?.setSelectionRange(end, end)
  })
}

onBeforeRouteLeave(() => !dirty.value || window.confirm('You have changes that are not saved. Leave anyway?'))

const blocked = computed(() => a.value?.check?.problems ?? [])
const canPublish = computed(() => a.value?.status === 'draft' && hasText.value && !blocked.value.length && !dirty.value)
const publishHint = computed(() => (dirty.value ? 'Save your changes first.' : blocked.value.length ? 'Fix what is listed under "Before publishing" first.' : ''))
const canDelete = computed(() => !!a.value && manage.value && !working.value && (fromFile.value ? !a.value.fileExists : !live.value))

const button = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const field = 'mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary disabled:bg-muted/50 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
const dt = 'text-xs font-semibold text-muted-foreground'
</script>

<template>
  <div>
    <NuxtLink to="/admin/editor" class="mb-3 inline-flex items-center gap-1 text-sm font-bold text-muted-foreground hover:text-primary">
      <AppIcon name="chevron" class="h-4 w-4 rotate-90" />Editor articles
    </NuxtLink>

    <p v-if="error" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm font-semibold text-rose-800">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!a" class="py-20 text-center text-sm text-muted-foreground">{{ status === 'pending' ? 'Loading…' : '' }}</p>

    <template v-else>
      <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ a.title }}</h1>
          <p class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <AdminBadge :tone="editorStatuses[a.status].tone">{{ editorStatuses[a.status].label }}</AdminBadge>
            <AdminBadge :tone="adminTones.off">{{ levelOf(a.level)?.label ?? a.level }}</AdminBadge>
            <AdminBadge :tone="adminTones.off">{{ topicLabel(a.topic) }}</AdminBadge>
            <span>{{ fromFile ? "Lives in the site's code" : 'Made here' }}</span>
            <span>· /learn/{{ a.slug }}</span>
            <span v-if="a.readMinutes">· {{ a.readMinutes }} min read</span>
            <span v-if="a.costUsd">· AI cost {{ adminCost(a.costUsd) }}</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a v-if="live" :href="`/learn/${a.slug}`" target="_blank" rel="noopener" :class="button">See it on the site<AppIcon name="external" class="h-3.5 w-3.5" /></a>
          <template v-if="manage && !fromFile">
            <button v-if="hasText && !live && !working" type="button" :class="button" @click="ask('write')"><AppIcon name="refresh" class="h-3.5 w-3.5" />Write again</button>
            <button v-if="live" type="button" :class="button" @click="ask('unpublish')">Take off the website</button>
            <button v-if="a.status === 'draft'" type="button" :class="primary" :disabled="!canPublish" :title="publishHint" @click="ask('publish')"><AppIcon name="check" class="h-4 w-4" />Publish</button>
          </template>
          <button v-if="canDelete" type="button" :class="button" class="hover:!border-rose-300 hover:!text-rose-700" aria-label="Delete" @click="ask('delete')"><AppIcon name="trash" class="h-3.5 w-3.5" /></button>
        </div>
      </div>

      <p v-if="pageError" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ pageError }}</p>
      <p v-if="a.error" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ a.error }}</p>

      <!-- A guide from the site's code: a record, not something to edit here -->
      <template v-if="fromFile">
        <p class="mb-4 rounded-2xl border border-border bg-white px-4 py-3 text-sm text-muted-foreground">
          <template v-if="a.fileExists">This guide is a file in the site's code (<code class="text-xs">content/learn/{{ a.slug }}.md</code>), so it is changed there by a developer. It is recorded here so the history is complete and the AI never proposes the same subject again.</template>
          <template v-else><b class="text-amber-800">The file for this guide is no longer in the site's code</b>, so it is not on the website any more. You can remove this record with the bin button above.</template>
        </p>
        <div class="grid gap-6 lg:grid-cols-3">
          <DashCard class="lg:col-span-2" title="What it covers">
            <p class="text-sm">{{ a.description }}</p>
            <h3 class="mt-4 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">Key takeaways</h3>
            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="t in a.takeaways" :key="t">{{ t }}</li></ul>
            <h3 class="mt-4 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">Sections</h3>
            <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm"><li v-for="h in a.outline" :key="h">{{ h }}</li></ol>
            <template v-if="a.faq.length">
              <h3 class="mt-4 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">Questions answered</h3>
              <ul class="mt-2 list-disc space-y-1 pl-5 text-sm"><li v-for="f in a.faq" :key="f.q">{{ f.q }}</li></ul>
            </template>
          </DashCard>
          <DashCard title="Details">
            <dl class="space-y-2.5 text-sm">
              <div><dt :class="dt">Published</dt><dd class="font-semibold">{{ a.publishedOn ? fmtDay(a.publishedOn) : '–' }}</dd></div>
              <div><dt :class="dt">Last updated</dt><dd class="font-semibold">{{ a.updatedOn ? fmtDay(a.updatedOn) : '–' }}</dd></div>
              <div><dt :class="dt">Reading time</dt><dd class="font-semibold">{{ a.readMinutes }} min</dd></div>
              <div v-if="a.related.length"><dt :class="dt">Points readers to</dt><dd class="break-words text-xs">{{ a.related.join(', ') }}</dd></div>
            </dl>
          </DashCard>
        </div>
      </template>

      <!-- The AI is writing -->
      <div v-else-if="working" class="rounded-3xl border border-border bg-white px-6 py-16 text-center">
        <span class="mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
        <p class="mt-4 font-extrabold">The AI is writing this guide</p>
        <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">It usually takes 2 to 4 minutes. You can leave this page: the draft will be waiting here, and nothing is published until someone has checked it.</p>
      </div>

      <!-- Only a plan so far -->
      <div v-else-if="planning" class="grid gap-6 lg:grid-cols-3">
        <DashCard class="lg:col-span-2" title="The plan" subtitle="What the AI is told to write. Change anything before you start.">
          <fieldset :disabled="!manage" class="space-y-3">
            <label :class="label">Title<input v-model="form.title" type="text" maxlength="150" :class="field" /></label>
            <label :class="label">Search phrase it should answer<input v-model="form.keyword" type="text" maxlength="100" :class="field" /></label>
            <div class="grid grid-cols-2 gap-3">
              <label :class="label">Level<select v-model="form.level" :class="field" class="font-semibold"><option v-for="l in LEARN_LEVELS" :key="l.key" :value="l.key">{{ l.label }}</option></select></label>
              <label :class="label">Topic<select v-model="form.topic" :class="field" class="font-semibold"><option v-for="t in LEARN_TOPICS" :key="t.key" :value="t.key">{{ t.label }}</option></select></label>
            </div>
            <label :class="label">Notes for the writer<textarea v-model="form.brief" rows="4" maxlength="1500" placeholder="What it must cover, who it is for, what to leave out" :class="field" /></label>
          </fieldset>
          <p v-if="a.description" class="mt-3 text-sm text-muted-foreground"><b>What it will cover:</b> {{ a.description }}</p>
          <div v-if="manage" class="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" :class="button" :disabled="!dirty || busy === 'save'" @click="save">Save changes</button>
            <button type="button" :class="primary" :disabled="dirty" :title="dirty ? 'Save your changes first.' : ''" @click="ask('write')"><AppIcon name="sparkle" class="h-4 w-4" />{{ a.status === 'failed' || a.stuck ? 'Write again' : 'Write this guide' }}</button>
          </div>
        </DashCard>
        <DashCard title="What happens next">
          <ol class="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>The AI writes a draft, knowing every guide we already have so it does not repeat them.</li>
            <li>You read it here, the way it will look on the site, and change what you like.</li>
            <li>You press Publish. Only then does it appear on the Learn page.</li>
          </ol>
          <p v-if="a.stuck" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">The last attempt seems to have stopped half-way. It is safe to start again.</p>
        </DashCard>
      </div>

      <!-- Written: check, edit, publish -->
      <template v-else>
        <DashCard v-if="a.check" class="mb-6" title="Before publishing" :subtitle="`${a.check.words.toLocaleString('en')} words · about ${a.readMinutes} min read`">
          <ul v-if="a.check.problems.length" class="space-y-1.5 text-sm">
            <li v-for="p in a.check.problems" :key="p" class="flex items-start gap-2 font-semibold text-rose-800"><AppIcon name="alert" class="mt-0.5 h-4 w-4 shrink-0" />{{ p }}</li>
          </ul>
          <p v-else class="flex items-center gap-2 text-sm font-semibold text-emerald-800"><AppIcon name="check" class="h-4 w-4" />Nothing blocks publishing: the links lead somewhere and the blocks can be shown.</p>
          <ul v-if="a.check.notes.length" class="mt-3 space-y-1.5 border-t border-border pt-3 text-sm text-amber-900">
            <li v-for="n in a.check.notes" :key="n" class="flex items-start gap-2 break-words"><AppIcon name="eye" class="mt-0.5 h-4 w-4 shrink-0" /><span class="min-w-0">{{ n }}</span></li>
          </ul>
          <p class="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            The AI cannot look facts up. Before publishing, a person reads the guide and checks every claim about what Google or an AI company says or does, the way our <a href="/learn/how-we-test" target="_blank" rel="noopener" class="font-semibold underline underline-offset-2 hover:text-primary">editorial standards</a> promise.
          </p>
        </DashCard>

        <div class="mb-4 flex gap-1 border-b border-border" role="tablist">
          <button v-for="t in (['preview', 'edit'] as const)" :key="t" type="button" role="tab" :aria-selected="tab === t"
            class="-mb-px border-b-2 px-4 py-2 text-sm font-bold" :class="tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'" @click="tab = t">
            {{ t === 'preview' ? 'How it looks' : manage ? 'Edit' : 'Text' }}<span v-if="t === 'edit' && dirty" class="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" aria-label="Not saved" />
          </button>
        </div>

        <div v-show="tab === 'preview'" class="rounded-3xl border border-border bg-white p-6 sm:p-10">
          <p v-if="dirty" class="mb-6 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">This shows the last saved version. Save your changes to see them here.</p>
          <div class="mx-auto max-w-3xl">
            <h2 class="text-3xl font-extrabold tracking-tight">{{ a.title }}</h2>
            <p class="mt-3 text-muted-foreground">{{ a.description }}</p>
            <section class="mt-6 rounded-3xl border border-primary/20 bg-secondary/70 p-6">
              <h3 class="text-sm font-extrabold uppercase tracking-wider text-primary">Key takeaways</h3>
              <ul class="mt-3 space-y-2.5 text-sm font-medium leading-relaxed">
                <li v-for="t in a.takeaways" :key="t" class="flex items-start gap-2.5"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{{ t }}</span></li>
              </ul>
            </section>
            <ContentRenderer v-if="a.preview" :value="{ body: a.preview }" class="learn-prose mt-8" />
            <p v-else class="mt-8 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800">The text cannot be shown as it is. See "Before publishing" above.</p>
            <section v-if="a.faq.length" class="mt-12">
              <h3 class="text-2xl font-extrabold">Frequently asked questions</h3>
              <div class="mt-4 space-y-3">
                <div v-for="f in a.faq" :key="f.q" class="rounded-2xl border border-border p-5">
                  <p class="font-bold">{{ f.q }}</p>
                  <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ f.a }}</p>
                </div>
              </div>
            </section>
            <p v-if="a.related.length" class="mt-8 text-xs text-muted-foreground"><b>Keep learning:</b> {{ a.related.join(', ') }}</p>
          </div>
        </div>

        <div v-show="tab === 'edit'" class="rounded-3xl border border-border bg-white p-6">
          <fieldset :disabled="!manage" class="space-y-4">
            <div class="grid gap-4 lg:grid-cols-2">
              <label :class="label">Title<input v-model="form.title" type="text" maxlength="150" :class="field" /></label>
              <label :class="label">Address: /learn/…
                <input v-model="form.slug" type="text" maxlength="80" :disabled="live" :class="field" />
                <span v-if="live" class="mt-1 block font-normal">A live guide keeps its address.</span>
              </label>
            </div>
            <label :class="label">Summary (shown on the Learn page and in search results)
              <textarea v-model="form.description" rows="2" maxlength="300" :class="field" />
              <span class="mt-1 block font-normal">{{ form.description.length }} of 300 characters. About 120 to 160 is best.</span>
            </label>
            <div class="grid gap-4 sm:grid-cols-3">
              <label :class="label">Level<select v-model="form.level" :class="field" class="font-semibold"><option v-for="l in LEARN_LEVELS" :key="l.key" :value="l.key">{{ l.label }}</option></select></label>
              <label :class="label">Topic<select v-model="form.topic" :class="field" class="font-semibold"><option v-for="t in LEARN_TOPICS" :key="t.key" :value="t.key">{{ t.label }}</option></select></label>
              <label :class="label">Search phrase<input v-model="form.keyword" type="text" maxlength="100" :class="field" /></label>
            </div>
            <label :class="label">Key takeaways (one per line, 2 to 6)
              <textarea v-model="form.takeaways" rows="5" :class="field" />
            </label>
            <div>
              <div class="flex flex-wrap items-end justify-between gap-2">
                <label for="guide-body" :class="label">The guide (Markdown, the same format as the files in content/learn)</label>
                <button v-if="manage && can('website.view')" type="button" :class="button" class="!h-8 !text-xs" @click="picking = true"><AppIcon name="image" class="h-3.5 w-3.5" />Insert picture</button>
              </div>
              <textarea id="guide-body" ref="bodyBox" v-model="form.body" rows="28" spellcheck="true" :class="field" class="font-mono text-[13px] leading-relaxed" />
              <span class="mt-1 block text-xs text-muted-foreground">Sections start with "## ". Blocks start with a line like "::checklist" and end with a line holding only "::". Links to our own pages are written as [words](/learn/address). "Insert picture" puts a picture from Website → Files where the cursor is.</span>
            </div>

            <div>
              <p :class="label">Frequently asked questions</p>
              <div v-for="(f, i) in form.faq" :key="i" class="mt-2 rounded-xl border border-border p-3">
                <div class="flex items-start gap-2">
                  <input v-model="f.q" type="text" maxlength="300" placeholder="Question" :aria-label="`Question ${i + 1}`" :class="field" class="!mt-0 font-semibold" />
                  <button v-if="manage" type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-rose-50 hover:text-rose-700" :aria-label="`Remove question ${i + 1}`" @click="form.faq.splice(i, 1)"><AppIcon name="trash" class="h-4 w-4" /></button>
                </div>
                <textarea v-model="f.a" rows="2" maxlength="1200" placeholder="Answer" :aria-label="`Answer ${i + 1}`" :class="field" class="!mt-2" />
              </div>
              <button v-if="manage && form.faq.length < 8" type="button" :class="button" class="mt-2" @click="form.faq.push({ q: '', a: '' })"><AppIcon name="plus" class="h-3.5 w-3.5" />Add a question</button>
            </div>

            <label :class="label">Guides to point readers to next (addresses, separated by commas; up to 4)
              <input v-model="form.related" type="text" placeholder="what-is-seo, schema-markup-guide" :class="field" />
              <span class="mt-1 block font-normal">Only guides that are live are kept.</span>
            </label>
          </fieldset>
          <div v-if="manage" class="sticky bottom-0 -mx-6 -mb-6 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-b-3xl border-t border-border bg-white/95 px-6 py-3 backdrop-blur">
            <p class="text-xs text-muted-foreground">{{ dirty ? 'You have changes that are not saved.' : 'Everything is saved.' }}<span v-if="live && dirty" class="font-semibold text-amber-800"> This guide is live: saving changes the website straight away.</span></p>
            <div class="flex gap-2">
              <button type="button" :class="button" :disabled="!dirty || busy === 'save'" @click="a && fill(a)">Undo changes</button>
              <button type="button" :class="primary" :disabled="!dirty || busy === 'save'" @click="save"><span v-if="busy === 'save'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Save</button>
            </div>
          </div>
        </div>
      </template>
    </template>

    <AdminDialog v-if="asking && dialog" :title="dialog.title" :confirm-label="dialog.confirm" :danger="dialog.danger" :busy="!!busy" :error="askError" @close="asking = null" @confirm="confirm">
      <p class="font-semibold">{{ a?.title }}</p>
      <p class="text-muted-foreground">{{ dialog.text }}</p>
      <p v-if="asking === 'publish' && a?.check?.notes.length" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">Have the points under "Before publishing" been checked by a person? Publishing means the team stands behind every claim in it.</p>
    </AdminDialog>

    <AdminMediaPicker v-if="picking" @close="picking = false" @pick="insertPicture" />
  </div>
</template>
