<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Article — PostingExpress.ai'), robots: 'noindex' })

const route = useRoute()
const id = computed(() => String(route.params.id))
const { can } = useCan()
// AI Content is shut for this person on the website being looked at (the account does not hold it, it does not
// work on this website, or the person has no seat in it): null for everyone else, and always for an account on a
// plan sold before the separate plans.
const lock = useTabLock('content')
/**
 * An article that exists stays readable, and can be copied, after AI Content is removed, and on a website AI
 * Content does not work on (decided by the owner on 29 December 2026). `kept`: the article is shown to read and
 * copy, and nothing else is asked of the server. `shut`: a person with no seat in AI Content sees the lock card in
 * place of the article, as before, and nothing is asked for.
 */
const planCover = usePlanCover()
const kept = computed(() => !!lock.value && planCover.whyNot('content') !== 'seat')
const shut = computed(() => !!lock.value && !kept.value)
// Changing, writing and publishing need the plan as well as the role: without it every such control below is
// hidden or switched off, the way it is for a person who may only read. The server refuses the same requests.
const canEdit = computed(() => can('content.publish') && !lock.value)
// Taking something away needs the role and never the plan (decided by the owner on 29 December 2026): without AI
// Content an article can still be deleted, and taken off the embed. The server does not refuse either (see
// requireArticleChange in server/services/articles.service.ts).
const canTakeAway = computed(() => kept.value && can('content.publish'))

const article = ref<Article | null>(null)
const loadError = ref('')
const form = reactive({ title: '', metaDescription: '', html: '', plannedFor: '', slug: '', imageAlt: '', keywords: [] as string[] })
const saved = ref('')
const busy = ref<'' | 'save' | 'write' | 'publish' | 'delete' | 'image' | 'cover' | 'upload' | 'embed' | 'topic' | 'posted'>('')
const error = ref('')
const notice = ref('')
const tab = ref<'preview' | 'edit'>('preview')

const snapshot = () => JSON.stringify(form)
const dirty = computed(() => !!article.value && snapshot() !== saved.value)
const working = computed(() => article.value?.status === 'writing' || article.value?.status === 'publishing')
const hasText = computed(() => !!article.value?.html)
const published = computed(() => article.value?.status === 'published')

// The blog connection (for the Publish button), and the extra article credits (for "Write it now" in a month that is written out).
const connection = ref<BlogConnection | null>(null)
/** Known once the website's connection has been read, so "no blog connected" is not shown while it still loads. */
const connectionLoaded = ref(false)
/**
 * Cafe24 only (BlogConnection.needs): the blog is connected, but nothing can be published on it until the board for
 * the articles is chosen, or the connection is approved again. The same words as on the Content tab. Null: nothing
 * is missing.
 */
const blogProblem = computed(() => {
  const needs = connection.value?.needs
  if (needs === 'reconnect') return { title: tx('Cafe24 stopped accepting this connection.'), text: tx('Articles cannot be published to your shop until you approve PostingExpress in Cafe24 again. Your board stays chosen.'), link: tx('Connect again') }
  if (needs === 'board') return { title: tx('The board your articles go in has not been chosen yet.'), text: tx('Articles cannot be published on Cafe24 until you choose it.'), link: tx('Choose the board') }
  return null
})
const credits = ref(0)
const { follow } = useCurrentSite()
// The Social tab makes posts from a written article. The button shows only where the tab is open (see SOCIAL_TAB_LIVE).
const { data: social } = useFetch<{ available: boolean }>('/api/social/available', { key: 'social-available', default: () => ({ available: false }), immediate: !lock.value })
const canSocial = computed(() => social.value.available && can('social.post'))
watch(() => article.value?.domain, async (domain) => {
  if (!domain) return
  // An article belongs to one website. Opened from a link while another website is selected, the dashboard moves
  // to the article's website, so the menu and "Back to calendar" are about the same website as this page.
  follow(domain)
  // The blog connection and the credits are for publishing and writing: not asked for without the plan. (Asking for
  // the month is also what starts a website's content reading.)
  if (lock.value) return
  try {
    const month = await $fetch<ArticleMonth>('/api/articles', { query: { domain, month: article.value!.plannedFor.slice(0, 7) } })
    connection.value = month.connection
    credits.value = month.canSpendCredits ? month.creditsLeft : 0
    connectionLoaded.value = true
  } catch { connection.value = null }
})
// The website's first written article: the left menu and the bell stop pointing to the Content tab (see useFirstArticle).
const { noteWritten } = useFirstArticle()
watch(article, (a) => { if (a && isWrittenArticle(a)) noteWritten(a.domain) })

function fill(a: Article) {
  article.value = a
  form.title = a.title ?? a.topic
  form.metaDescription = a.metaDescription ?? ''
  form.html = a.html ?? ''
  form.plannedFor = a.plannedFor
  form.slug = a.slug ?? ''
  form.imageAlt = a.imageAlt ?? ''
  form.keywords = [...a.keywords]
  saved.value = snapshot()
  topic.text = a.topic
  topic.keyword = a.keywords[0] ?? ''
}

let timer: ReturnType<typeof setTimeout> | undefined
async function load(quiet = false) {
  if (shut.value) return
  clearTimeout(timer)
  const current = id.value
  if (!quiet) { article.value = null; loadError.value = ''; error.value = ''; notice.value = '' }
  try {
    const a = await $fetch<Article>(`/api/articles/${current}`)
    if (id.value !== current) return
    const wasWorking = working.value
    fill(a)
    if (wasWorking && !working.value) tab.value = 'preview'
    if (a.status === 'writing' || a.status === 'publishing') timer = setTimeout(() => load(true), 4000)
  } catch (err) {
    if (!quiet) loadError.value = apiErrorMessage(err)
  }
}
onMounted(() => load())
watch(id, () => load())
onBeforeUnmount(() => clearTimeout(timer))

onBeforeRouteLeave(() => {
  if (dirty.value && !window.confirm(tx('You have changes that are not saved. Leave anyway?'))) return false
})
const onUnload = (e: BeforeUnloadEvent) => { if (dirty.value) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))

async function act(kind: typeof busy.value, run: () => Promise<void>) {
  busy.value = kind
  error.value = ''
  notice.value = ''
  try {
    await run()
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

// ---------- Live SEO score ----------
// tx is handed over, so the labels and tips of the score come back in the reader's language (see scoreArticle).
const result = computed(() => scoreArticle({
  title: form.title, metaDescription: form.metaDescription, slug: form.slug, html: form.html, keywords: form.keywords,
  imageUrl: article.value?.imageUrl ?? null, imageAlt: form.imageAlt, host: article.value?.domain ?? ''
}, tx, uiTag()))
const statusDot = { great: 'bg-emerald-500', good: 'bg-amber-400', poor: 'bg-rose-500' } as const
const statusWord = { great: 'Great', good: 'Good', poor: 'Needs work' } as const
const openGroup = ref('')

// ---------- Save / write / publish ----------
async function saveNow() {
  const a = await $fetch<Article>(`/api/articles/${article.value!.id}`, {
    method: 'PATCH',
    body: { title: form.title, metaDescription: form.metaDescription, html: form.html, plannedFor: form.plannedFor, slug: form.slug, imageAlt: form.imageAlt, keywords: form.keywords }
  })
  fill(a)
}
const save = () => act('save', async () => {
  await saveNow()
  notice.value = published.value ? tx('Saved here. Your blog keeps the version that was published.') : tx('Saved.')
})

// An article is written once (ARTICLE_WRITE_LIMIT): there is no "Write again", the text is changed in the editor.
// Writing a plan article takes one of the articles the plan writes this month, whatever its date on the calendar.
// The server holds both counts; this only shows what is left and what pressing the button will use.
const allowances = useAllowances()
const canWriteNow = computed(() => !!article.value && (article.value.status === 'planned' || article.value.status === 'failed') && !hasText.value && article.value.writesLeft > 0)
const monthLeft = computed(() => article.value?.takesAllowance ? allowances.left('article_write') : null)
/** plan: one of this month's articles. credit: the month is written out, an extra credit pays. none: nothing left to write it with. */
const writePays = computed<'plan' | 'credit' | 'none'>(() => monthLeft.value !== 0 ? 'plan' : credits.value > 0 ? 'credit' : 'none')
const writeHint = computed(() => {
  const u = allowances.usage.value
  if (monthLeft.value === null || !u) return ''
  const limit = u.actions.article_write.limit
  if (writePays.value === 'plan') return tx('Writing it uses 1 of the {limit} articles your plan writes a month: {left} left this month.', { limit, left: monthLeft.value })
  if (writePays.value === 'credit') return `${tx('Your plan\'s {limit} articles for this month are all written.', { limit })} ${usesCredit()}`
  return `${allowances.usedUpText('article_write')} ${tx('It can be written then, or buy an extra article credit on the Content page to write it now.')}`
})
/** "Writing this one now uses 1 of your 3 extra article credits.": said in the hint and asked again before writing. */
const usesCredit = () => credits.value === 1
  ? tx('Writing this one now uses 1 of your {credits} extra article credit.', { credits: credits.value })
  : tx('Writing this one now uses 1 of your {credits} extra article credits.', { credits: credits.value })
const write = () => {
  const pays = writePays.value
  if (pays === 'credit' && !window.confirm(`${tx('Your plan\'s articles for this month are all written.')} ${usesCredit()} ${tx('Go on?')}`)) return
  return act('write', async () => {
    try {
      fill(await $fetch<Article>(`/api/articles/${article.value!.id}/write`, { method: 'POST' }))
      if (pays === 'credit') credits.value = Math.max(0, credits.value - 1)
      timer = setTimeout(() => load(true), 4000)
    } finally {
      await allowances.refresh()
    }
  })
}

const publish = () => act('publish', async () => {
  if (dirty.value) await saveNow()
  fill(await $fetch<Article>(`/api/articles/${article.value!.id}/publish`, { method: 'POST' }))
  notice.value = tx('Published on your blog.')
})

const remove = () => {
  // A written article is counted in the month it was written, so deleting it does not give that one back.
  // Without AI Content there is no month to count in and no calendar: what matters is that it cannot be brought back.
  const ask = kept.value
    ? tx('Delete this article? This cannot be undone.')
    : hasText.value ? tx('Delete this article and its text? It stays counted as one of the articles written that month.') : tx('Delete this article? This frees its place on the calendar.')
  if (!window.confirm(ask)) return
  return act('delete', async () => {
    await $fetch(`/api/articles/${article.value!.id}`, { method: 'DELETE' })
    saved.value = snapshot()
    await navigateTo(kept.value ? '/app/content#articles' : '/app/content#calendar')
  })
}

// ---------- Topic (before the article is written) ----------
const topic = reactive({ text: '', keyword: '' })
const topicDirty = computed(() => !!article.value && (topic.text.trim() !== article.value.topic || topic.keyword.trim() !== (article.value.keywords[0] ?? '')))
// The date of an article that is not written yet is saved with the same button: before, a change of date alone
// showed "Unsaved changes" and no button to save it.
const dateDirty = computed(() => !!article.value && !!form.plannedFor && form.plannedFor !== article.value.plannedFor)
const saveTopic = () => act('topic', async () => {
  // Only the date changed: the article is moved, as when it is dragged on the calendar (the same checks apply).
  if (!topicDirty.value) {
    fill(await $fetch<Article>(`/api/articles/${article.value!.id}/move`, { method: 'POST', body: { plannedFor: form.plannedFor } }))
    notice.value = tx('Saved.')
    return
  }
  fill(await $fetch<Article>(`/api/articles/${article.value!.id}/topic`, { method: 'PATCH', body: { topic: topic.text, keyword: topic.keyword, plannedFor: form.plannedFor } }))
  notice.value = tx('Topic saved.')
})

// ---------- Keywords ----------
const newKeyword = ref('')
function addKeyword() {
  const k = newKeyword.value.trim()
  if (k && !form.keywords.includes(k) && form.keywords.length < 8) form.keywords.push(k)
  newKeyword.value = ''
}
const removeKeyword = (k: string) => { form.keywords = form.keywords.filter(x => x !== k) }
const makeMain = (k: string) => { form.keywords = [k, ...form.keywords.filter(x => x !== k)] }

// ---------- Pictures: up to ARTICLE_IMAGE_LIMIT ----------
const imagesMade = computed(() => article.value?.imageOptions.length ?? 0)
const imagesLeft = computed(() => Math.max(0, ARTICLE_IMAGE_LIMIT - imagesMade.value))
const coverLocked = computed(() => published.value)
const canMakeImage = computed(() => canEdit.value && hasText.value && !working.value && !coverLocked.value && imagesLeft.value > 0)
// A free trial makes 1 AI picture for the article; paying lifts it to ARTICLE_IMAGE_LIMIT. Uploading your own is not part of that.
const { account, sites } = useAuth()
const onTrial = computed(() => account.value?.status === 'trialing')
// While Autopilot is paused for the article's website, its hourly job writes nothing: a planned topic waits here.
const autopilotOn = computed(() => sites.value.find(s => s.domain === article.value?.domain)?.autopilot !== false)
// Once a trial's free allowance is used, the button that would spend more of it becomes Subscribe.
// Paying updates the account straight away, so the normal buttons come back without a reload.
const sub = useSubscribeNow()
const needSubscribe = computed(() => onTrial.value && sub.allowed.value)
const canGenerate = computed(() => canMakeImage.value && imagesMade.value < (onTrial.value ? TRIAL_IMAGE_LIMIT : ARTICLE_IMAGE_LIMIT))
const fileName = computed(() => decodeURIComponent((article.value?.imageUrl ?? '').split('?')[0]!.split('/').pop() ?? ''))

// Only the picture changes, so typed edits that are not saved yet stay in the form.
function fillCover(a: Article) {
  if (!article.value) return fill(a)
  article.value = { ...article.value, imageUrl: a.imageUrl, imageAlt: a.imageAlt, imageOptions: a.imageOptions, updatedAt: a.updatedAt }
  if (!form.imageAlt) form.imageAlt = a.imageAlt ?? ''
  saved.value = JSON.stringify({ ...JSON.parse(saved.value), imageAlt: JSON.parse(saved.value).imageAlt || a.imageAlt || '' })
}
const regenerate = () => act('image', async () => { fillCover(await $fetch<Article>(`/api/articles/${article.value!.id}/image`, { method: 'POST' })) })
const chooseCover = (index: number) => {
  if (article.value?.imageOptions[index] === article.value?.imageUrl) return
  return act('cover', async () => { fillCover(await $fetch<Article>(`/api/articles/${article.value!.id}/cover`, { method: 'POST', body: { index } })) })
}
const fileInput = ref<HTMLInputElement | null>(null)
function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) return
  return act('upload', async () => {
    const body = new FormData()
    body.append('file', file)
    fillCover(await $fetch<Article>(`/api/articles/${article.value!.id}/upload`, { method: 'POST', body }))
  })
}

// ---------- Export ----------
const fullHtml = computed(() => {
  const a = article.value
  if (!a) return ''
  const img = a.imageUrl ? `<img src="${a.imageUrl}" alt="${form.imageAlt.replace(/"/g, '&quot;')}">\n` : ''
  return `<h1>${form.title.replace(/</g, '&lt;')}</h1>\n${img}${form.html}`
})
const markdown = computed(() => {
  const a = article.value
  const img = a?.imageUrl ? `![${form.imageAlt}](${a.imageUrl})\n\n` : ''
  return `# ${form.title}\n\n${img}${htmlToMarkdown(form.html)}\n`
})
const copied = ref('')
async function copy(kind: 'html' | 'md') {
  try {
    await navigator.clipboard.writeText(kind === 'html' ? fullHtml.value : markdown.value)
    copied.value = kind
    setTimeout(() => { if (copied.value === kind) copied.value = '' }, 1500)
  } catch { error.value = tx('Your browser blocked copying. Use Download instead.') }
}
function download(kind: 'html' | 'md') {
  const base = form.slug || slugify(form.title) || 'article'
  const page = kind === 'html'
    ? `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${form.title.replace(/</g, '&lt;')}</title><meta name="description" content="${form.metaDescription.replace(/"/g, '&quot;')}"></head><body>\n${fullHtml.value}\n</body></html>\n`
    : markdown.value
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([page], { type: kind === 'html' ? 'text/html' : 'text/markdown' }))
  link.download = `${base}.${kind}`
  link.click()
  URL.revokeObjectURL(link.href)
}

// ---------- Pasted by hand: a reminder for blogs we can't connect to ----------
const postedByHand = computed(() => published.value && !article.value?.publishedUrl)
const canSwitchPosted = computed(() => canEdit.value && (article.value?.status === 'draft' || postedByHand.value))
const togglePosted = () => act('posted', async () => {
  const posted = !published.value
  const a = await $fetch<Article>(`/api/articles/${article.value!.id}/posted`, { method: 'POST', body: { posted } })
  article.value = { ...article.value!, status: a.status, publishedAt: a.publishedAt, updatedAt: a.updatedAt }
  notice.value = posted ? tx('Marked as published. It is now Published in your article list.') : tx('Marked as scheduled again.')
})

// ---------- Embed ----------
const toggleEmbed = () => act('embed', async () => {
  const on = !article.value!.embedPublishedAt
  const a = await $fetch<Article>(`/api/articles/${article.value!.id}/embed`, { method: 'POST', body: { enabled: on } })
  article.value = { ...article.value!, embedPublishedAt: a.embedPublishedAt }
  notice.value = on ? tx('Published to your embed. It is now in your RSS feed.') : tx('Removed from your embed.')
})
// Without AI Content the embed can only be switched off: showing an article there is publishing, which needs the
// plan. So the customer is asked first, and told what it takes to put the article back.
const takeOffEmbed = () => {
  if (!article.value?.embedPublishedAt) return
  if (!window.confirm(tx('Take this article off your embed and your RSS feed? To show it there again you need {module}.', { module: MODULES.content.name }))) return
  return toggleEmbed()
}

const statusLabel: Record<ArticleStatus, string> = { planned: phrase('Planned'), writing: phrase('Writing…'), draft: phrase('Ready to read'), publishing: phrase('Publishing…'), published: phrase('Published'), failed: phrase('Needs attention') }
const platformName: Record<BlogPlatform, string> = { wordpress: 'WordPress', shopify: 'Shopify', wix: 'Wix', shopline: 'SHOPLINE', cafe24: 'Cafe24' }
const dateLabel = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString(uiTag(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const stamp = (iso: string) => new Date(iso).toLocaleString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const btn = 'inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted disabled:opacity-50'
const input = 'mt-1.5 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary disabled:bg-muted/40'
</script>

<template>
  <div v-if="shut">
    <DashModuleLocked v-if="lock" :module="lock" hub="content" />
  </div>
  <div v-else>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <!-- Without AI Content the Content tab has no calendar: the way back is to the list of the articles. -->
      <NuxtLink :to="kept ? '/app/content#articles' : '/app/content#calendar'" class="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground hover:text-foreground"><AppIcon name="arrow" class="h-4 w-4 rotate-180" />{{ kept ? tx('Back to your articles') : tx('Back to calendar') }}</NuxtLink>
      <div v-if="article && canEdit" class="flex flex-wrap items-center gap-2">
        <span v-if="dirty" class="text-xs font-bold text-amber-700">{{ tx('Unsaved changes') }}</span>
        <button v-if="hasText" type="button" :disabled="!!busy || working || !dirty" :class="btn" @click="save">
          <span v-if="busy === 'save'" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />{{ tx('Save') }}
        </button>
        <button v-if="onTrial && hasText && needSubscribe" type="button" :disabled="sub.busy.value" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-50" @click="sub.subscribe()">
          <span v-if="sub.busy.value" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="card" class="h-4 w-4" />{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe to write more') }}
        </button>
        <button v-else-if="canWriteNow" type="button" :disabled="!!busy || writePays === 'none'" :title="writeHint" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-50" @click="write">
          <span v-if="busy === 'write'" class="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /><AppIcon v-else name="sparkle" class="h-4 w-4" />{{ tx('Write it now') }}
        </button>
        <NuxtLink v-if="hasText && !working && canSocial" :to="{ path: '/app/social', query: { article: article.id } }" :class="btn"><AppIcon name="share" class="h-4 w-4" />{{ tx('Turn into social posts') }}</NuxtLink>
        <!-- No blog connected: a greyed-out Publish looked as if the article had been published already, so the button says what to do instead. -->
        <NuxtLink v-if="article.status === 'draft' && connectionLoaded && !connection" to="/app/apps" :title="tx('Publishing sends this article to your blog. Connect your blog first, or copy the article below.')" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">
          <AppIcon name="external" class="h-4 w-4" />{{ tx('Connect blog to publish') }}
        </NuxtLink>
        <!-- Connected, but the blog cannot take an article yet (Cafe24): a Publish that can only fail is not offered, the way to fix it is. -->
        <NuxtLink v-else-if="article.status === 'draft' && blogProblem" to="/app/apps#blog" :title="`${blogProblem.title} ${blogProblem.text}`" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">
          <AppIcon name="alert" class="h-4 w-4" />{{ blogProblem.link }}
        </NuxtLink>
        <button v-else-if="article.status === 'draft'" type="button" :disabled="!!busy || !connection" :title="connection ? tx('Publish on {platform}', { platform: platformName[connection.platform] }) : tx('Connect your blog first')" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-50" @click="publish">
          <span v-if="busy === 'publish'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="external" class="h-4 w-4" />{{ connection ? tx('Publish on {platform}', { platform: platformName[connection.platform] }) : tx('Publish') }}
        </button>
        <button v-if="!working" type="button" :disabled="!!busy" class="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50" @click="remove"><AppIcon name="trash" class="h-4 w-4" />{{ tx('Delete') }}</button>
      </div>
      <!-- Without AI Content: deleting takes something away, and that is never refused. -->
      <button v-else-if="article && canTakeAway && !working" type="button" :disabled="!!busy" class="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50" @click="remove">
        <span v-if="busy === 'delete'" class="h-4 w-4 animate-spin rounded-full border-2 border-rose-200 border-t-rose-600" /><AppIcon v-else name="trash" class="h-4 w-4" />{{ tx('Delete') }}
      </button>
    </div>

    <!-- Where the customer stands without AI Content: the article is here to read and copy, and how to get the rest back. -->
    <DashArticlesKeptNote v-if="kept" offer :jump="hasText ? 'export' : undefined" class="mb-4" />

    <p v-if="loadError" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ loadError }} <NuxtLink :to="kept ? '/app/content#articles' : '/app/content#calendar'" class="underline">{{ kept ? tx('Back to your articles') : tx('Back to calendar') }}</NuxtLink></p>
    <p v-else-if="!article" class="py-16 text-center text-sm text-muted-foreground">{{ tx('Loading the article…') }}</p>

    <template v-else>
      <p v-if="error || sub.error.value" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error || sub.error.value }}</p>
      <p v-if="notice" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{{ notice }}</p>
      <!-- What went wrong with the writing or the publishing, and what to press: not said where nothing can be pressed. -->
      <p v-if="article.error && !working && !kept" role="alert" class="mb-4 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"><AppIcon name="alert" class="mt-0.5 h-4 w-4 shrink-0" />{{ article.error }}</p>
      <p v-if="published && article.publishedUrl" class="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <AppIcon name="check" class="h-4 w-4 shrink-0" />{{ tx('Live on your blog.') }}
        <a :href="article.publishedUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-bold underline">{{ tx('View on website') }}<AppIcon name="external" class="h-3.5 w-3.5" /></a>
      </p>
      <!-- Published, but can visitors click to the blog from the website's menu? -->
      <DashBlogLinkNote v-if="published && article.publishedUrl && connection" :connection="connection" :domain="article.domain" class="mb-4" />

      <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <!-- Left: the content -->
        <div class="min-w-0 space-y-4">
          <section class="rounded-3xl border border-border bg-white p-5 shadow-soft">
            <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
              <span class="rounded-full px-2 py-0.5 text-[11px]" :class="articleStatusTone[article.status]">{{ tx(statusLabel[article.status]) }}</span>
              <span>{{ dateLabel(article.plannedFor) }} · {{ tx(article.language) }} · {{ article.source === 'autopilot' ? tx('Planned by Autopilot') : tx('Added by you') }}</span>
            </div>
            <p class="mt-3 text-xs font-bold text-muted-foreground">{{ tx('Topic') }}</p>
            <template v-if="(article.status === 'planned' || article.status === 'failed') && canEdit">
              <textarea v-model="topic.text" rows="2" maxlength="300" class="mt-1 w-full resize-none rounded-xl border border-border bg-white p-3 text-sm font-bold outline-none focus:border-primary" :aria-label="tx('Topic')" />
              <label class="mt-2 block text-xs font-bold text-muted-foreground">{{ tx('Main keyword') }}
                <input v-model="topic.keyword" type="text" maxlength="120" :class="input" class="h-10 font-normal text-foreground">
              </label>
              <button v-if="topicDirty || dateDirty" type="button" :disabled="!!busy" class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="saveTopic"><span v-if="busy === 'topic'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save topic') }}</button>
            </template>
            <p v-else class="mt-1 text-sm font-bold">{{ article.topic }}</p>
            <p v-if="article.reason" class="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground"><AppIcon name="sparkle" class="mt-px h-3.5 w-3.5 shrink-0 text-primary" /><span><b class="text-foreground">{{ tx('Why this topic:') }}</b> {{ article.reason }}</span></p>
          </section>

          <div v-if="article.status === 'writing'" class="rounded-3xl border border-border bg-white p-10 text-center">
            <span class="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-secondary border-t-primary" />
            <p class="mt-4 font-extrabold">{{ tx('Writing your article and making its picture') }}</p>
            <p class="mt-1 text-sm text-muted-foreground">{{ tx('A long, well-structured article takes about 2–3 minutes. You can leave this page; it keeps going.') }}</p>
          </div>

          <div v-else-if="!hasText" class="rounded-3xl border border-border bg-white p-6">
            <p v-if="kept" class="text-sm text-muted-foreground">{{ tx('This article was planned, and it was not written. There is no text to read or copy.') }}</p>
            <p v-else class="text-sm text-muted-foreground">{{ article.status === 'planned' ? (autopilotOn ? tx('Autopilot writes this about two days before its date, so you have time to read it. Or write it now.') : tx('Autopilot is paused for this website, so this article is not written by itself. Press "Write it now".')) : tx('Press "Write it now" to try again. A writing that did not work is not counted.') }}</p>
            <p v-if="canEdit && canWriteNow && writeHint" class="mt-2 text-xs" :class="writePays === 'plan' ? 'text-muted-foreground' : 'font-semibold text-amber-800'">{{ writeHint }}</p>
            <p v-if="canEdit && canWriteNow" class="mt-2 text-xs text-muted-foreground">{{ tx('An article is written once. After that you change the text yourself in the editor.') }}</p>
            <p v-if="article.keywords.length" class="mt-3 flex flex-wrap items-center gap-1.5 text-xs"><b>{{ tx('Keywords:') }}</b><span v-for="k in article.keywords" :key="k" class="rounded-full bg-secondary px-2.5 py-1 font-bold text-primary">{{ k }}</span></p>
            <label class="mt-4 block max-w-xs text-xs font-bold text-muted-foreground">{{ tx('Date on the calendar') }}
              <input v-model="form.plannedFor" type="date" :disabled="!canEdit" :class="input" class="h-10 font-normal text-foreground">
            </label>
            <PageText v-if="dirty" tag="p" class="mt-2 text-xs text-muted-foreground" bold="" :text="tx('Change the topic or date, then press **Save topic** above.')" />
          </div>

          <section v-else class="rounded-3xl border border-border bg-white p-5 shadow-soft">
            <!-- To read and copy: the title as text that can be selected, and the article itself without the editor. -->
            <h1 v-if="kept" class="text-xl font-extrabold tracking-tight [overflow-wrap:anywhere]">{{ form.title }}</h1>
            <label v-else class="block text-xs font-bold text-muted-foreground">{{ tx('Title') }}
              <input v-model="form.title" type="text" maxlength="200" :disabled="!canEdit || working" :class="input" class="h-11 text-base font-extrabold text-foreground">
            </label>
            <div v-if="!kept" class="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="tablist">
              <button type="button" role="tab" :aria-selected="tab === 'preview'" class="h-9 rounded-lg text-sm font-bold transition" :class="tab === 'preview' ? 'bg-white shadow-soft' : 'text-muted-foreground'" @click="tab = 'preview'">{{ tx('Preview') }}</button>
              <button type="button" role="tab" :aria-selected="tab === 'edit'" class="h-9 rounded-lg text-sm font-bold transition" :class="tab === 'edit' ? 'bg-white shadow-soft' : 'text-muted-foreground'" @click="tab = 'edit'">{{ tx('Edit') }}</button>
            </div>
            <div class="mt-4">
              <div v-if="tab === 'preview' || kept" class="article-body rounded-2xl border border-border px-5 py-4" v-html="form.html" />
              <ClientOnly v-else>
                <DashArticleEditor v-model="form.html" :disabled="!canEdit || working" />
                <template #fallback><div class="min-h-[22rem] rounded-2xl border border-border bg-white" /></template>
              </ClientOnly>
            </div>
          </section>
        </div>

        <!-- Right: score and settings -->
        <aside v-if="hasText && article.status !== 'writing'" class="space-y-4">
          <section class="rounded-3xl border border-border bg-white p-5 shadow-soft" aria-labelledby="score-title">
            <h2 id="score-title" class="text-sm font-extrabold">{{ tx('SEO score') }}</h2>
            <div class="mt-3 flex flex-col items-center">
              <DashRing :value="result.score" :size="132" :label="tx('out of 100')" />
              <p class="mt-2 text-center text-xs font-semibold text-muted-foreground">{{ result.summary }}</p>
            </div>
            <ul class="mt-4 divide-y divide-border/70">
              <li v-for="g in result.groups" :key="g.id">
                <button type="button" class="flex w-full items-center gap-2.5 py-2 text-left text-sm" :aria-expanded="openGroup === g.id" @click="openGroup = openGroup === g.id ? '' : g.id">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="statusDot[g.status]" />
                  <span class="flex-1 font-semibold">{{ g.label }}</span>
                  <span class="text-xs font-semibold text-muted-foreground">{{ g.value }}</span>
                  <span class="w-12 text-right text-xs font-extrabold" :class="g.status === 'poor' ? 'text-rose-600' : g.status === 'good' ? 'text-amber-600' : 'text-emerald-600'">{{ g.points }}/{{ g.max }}</span>
                </button>
                <ul v-if="openGroup === g.id" class="mb-2 space-y-1.5 rounded-xl bg-cream/50 p-3 text-xs">
                  <li v-for="c in g.checks" :key="c.id" class="flex items-start gap-2">
                    <AppIcon :name="c.ok ? 'check' : 'alert'" class="mt-px h-3.5 w-3.5 shrink-0" :class="c.ok ? 'text-emerald-600' : 'text-amber-600'" />
                    <span class="flex-1"><b>{{ c.label }}</b><span v-if="!c.ok" class="block text-muted-foreground">{{ c.tip }}</span></span>
                    <span class="font-bold text-muted-foreground">{{ c.points }}/{{ c.max }}</span>
                  </li>
                </ul>
              </li>
            </ul>
            <p class="mt-3 text-[11px] text-muted-foreground">{{ tx('Our own checklist for Google and AI answers, updated as you edit. It is not a Google score.') }}</p>
          </section>

          <section class="rounded-3xl border border-border bg-white p-5 shadow-soft">
            <h2 class="text-sm font-extrabold">{{ tx('SEO settings') }}</h2>
            <div class="mt-3">
              <p class="text-xs font-bold text-muted-foreground">{{ tx('Keywords') }}</p>
              <ul class="mt-1.5 flex flex-wrap gap-1.5">
                <li v-for="(k, i) in form.keywords" :key="k" class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold" :class="i === 0 ? 'bg-primary text-white' : 'bg-secondary text-primary'">
                  <button type="button" :disabled="!canEdit || i === 0" :title="i === 0 ? tx('Main keyword') : tx('Make this the main keyword')" @click="makeMain(k)">{{ k }}</button>
                  <button v-if="canEdit" type="button" class="grid h-4 w-4 place-items-center rounded-full hover:bg-white/30" :aria-label="tx('Remove {keyword}', { keyword: k })" @click="removeKeyword(k)"><AppIcon name="x" class="h-3 w-3" /></button>
                </li>
                <li v-if="!form.keywords.length" class="text-xs text-muted-foreground">{{ tx('No keyword yet. Add one to get a keyword score.') }}</li>
              </ul>
              <form v-if="canEdit" class="mt-2 flex gap-2" @submit.prevent="addKeyword">
                <input v-model="newKeyword" type="text" maxlength="120" :placeholder="tx('Add a keyword')" class="h-9 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary">
                <button type="submit" class="h-9 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted">{{ tx('Add') }}</button>
              </form>
              <p v-if="!kept" class="mt-1 text-[11px] text-muted-foreground">{{ tx('The first one is the main keyword. Changes apply when you save.') }}</p>
            </div>
            <!-- The example in the box stays as it is: a slug is written in English letters in every language. -->
            <label class="mt-4 block text-xs font-bold text-muted-foreground">{{ tx('URL slug') }}
              <input v-model="form.slug" type="text" maxlength="80" :disabled="!canEdit || working" :class="input" class="h-10 font-normal text-foreground" placeholder="my-article-title">
            </label>
            <label class="mt-4 block text-xs font-bold text-muted-foreground">
              <span class="flex justify-between">{{ tx('Meta description') }}<span :class="form.metaDescription.length > 160 ? 'text-amber-700' : ''">{{ form.metaDescription.length }} / 160</span></span>
              <textarea v-model="form.metaDescription" rows="4" maxlength="300" :disabled="!canEdit || working" class="mt-1.5 w-full resize-none rounded-xl border border-border bg-white p-3 text-sm font-normal text-foreground outline-none focus:border-primary" />
            </label>
          </section>

          <section class="rounded-3xl border border-border bg-white p-5 shadow-soft" aria-labelledby="image-title">
            <div class="flex items-center justify-between gap-2">
              <h2 id="image-title" class="text-sm font-extrabold">{{ tx('Featured image') }}</h2>
              <span v-if="!kept" class="text-xs font-bold text-muted-foreground">{{ tx('{made} of {limit}', { made: onTrial ? Math.min(imagesMade, TRIAL_IMAGE_LIMIT) : imagesMade, limit: onTrial ? TRIAL_IMAGE_LIMIT : ARTICLE_IMAGE_LIMIT }) }}</span>
            </div>
            <div class="relative mt-3 overflow-hidden rounded-2xl bg-muted">
              <img v-if="article.imageUrl" :src="article.imageUrl" :alt="form.imageAlt" class="aspect-video w-full object-cover" :class="(busy === 'image' || busy === 'upload') && 'opacity-40'">
              <div v-else class="grid aspect-video place-items-center px-6 text-center text-sm text-muted-foreground"><span><AppIcon name="image" class="mx-auto mb-2 h-8 w-8 opacity-50" />{{ tx('No featured image yet.') }}</span></div>
              <div v-if="busy === 'image' || busy === 'upload'" class="absolute inset-0 grid place-items-center">
                <div class="rounded-2xl bg-white/90 px-5 py-4 text-center shadow-pop">
                  <span class="mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-primary" />
                  <p class="mt-2 text-sm font-extrabold">{{ busy === 'image' ? tx('Making a new picture') : tx('Uploading') }}</p>
                  <p v-if="busy === 'image'" class="text-xs text-muted-foreground">{{ tx('About 20–40 seconds') }}</p>
                </div>
              </div>
            </div>
            <div v-if="imagesMade > 1" class="mt-3 grid grid-cols-3 gap-2" role="radiogroup" :aria-label="tx('Pick the featured image')">
              <button v-for="(url, i) in article.imageOptions" :key="url" type="button" role="radio" :aria-checked="url === article.imageUrl" :aria-label="tx('Picture {number}', { number: i + 1 })" :disabled="!canEdit || coverLocked || !!busy || working" class="relative overflow-hidden rounded-xl border-2 transition disabled:cursor-not-allowed" :class="url === article.imageUrl ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100'" @click="chooseCover(i)">
                <img :src="url" alt="" class="aspect-video w-full object-cover">
                <span v-if="url === article.imageUrl" class="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-primary text-white"><AppIcon name="check" class="h-3 w-3" /></span>
              </button>
            </div>
            <div v-if="canEdit" class="mt-3 grid grid-cols-2 gap-2">
              <button v-if="needSubscribe && imagesMade >= TRIAL_IMAGE_LIMIT" type="button" :disabled="sub.busy.value" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50" @click="sub.subscribe()">
                <span v-if="sub.busy.value" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="card" class="h-4 w-4" />{{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe') }}
              </button>
              <button v-else type="button" :disabled="!canGenerate || !!busy" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-white px-3 text-sm font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50" @click="regenerate">
                <AppIcon :name="imagesMade ? 'refresh' : 'sparkle'" class="h-4 w-4" />{{ imagesMade ? tx('Re-generate') : tx('Generate') }}
              </button>
              <button type="button" :disabled="!canMakeImage || !!busy" class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-white px-3 text-sm font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50" @click="fileInput?.click()"><AppIcon name="download" class="h-4 w-4 rotate-180" />{{ tx('Upload image') }}</button>
              <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="onFile">
            </div>
            <p v-if="!kept" class="mt-2 text-xs text-muted-foreground">
              <template v-if="coverLocked">{{ tx('This article is on your blog, so its picture stays as it is.') }}</template>
              <template v-else-if="onTrial && imagesMade >= TRIAL_IMAGE_LIMIT">{{ tx('Your free trial includes {count} AI picture. Subscribe to make {more} more for this article. You can still upload your own.', { count: TRIAL_IMAGE_LIMIT, more: ARTICLE_IMAGE_LIMIT - TRIAL_IMAGE_LIMIT }) }}<template v-if="!sub.allowed.value">{{ ' ' }}{{ tx('Ask the account owner to subscribe.') }}</template></template>              <template v-else-if="!imagesLeft">{{ tx('You\'ve used all {count} pictures. Pick the one you like best.', { count: ARTICLE_IMAGE_LIMIT }) }}</template>
              <template v-else>{{ imagesLeft === 1 ? tx('{count} more picture left, generated or uploaded.', { count: imagesLeft }) : tx('{count} more pictures left, generated or uploaded.', { count: imagesLeft }) }}</template>
            </p>
            <label v-if="article.imageUrl" class="mt-3 block text-xs font-bold text-muted-foreground">{{ tx('Alt text') }}
              <input v-model="form.imageAlt" type="text" maxlength="200" :disabled="!canEdit || coverLocked" :class="input" class="h-9 font-normal text-foreground" :placeholder="tx('Describe the picture, with your keyword')">
            </label>
            <TextParts v-if="fileName" tag="p" class="mt-2 truncate text-xs text-muted-foreground" :title="fileName" :text="tx('File name: {name}')">
              <template #name><b class="text-foreground">{{ fileName }}</b></template>
            </TextParts>
          </section>

          <section class="rounded-3xl border border-border bg-white p-5 shadow-soft">
            <h2 class="text-sm font-extrabold">{{ tx('Article info') }}</h2>
            <dl class="mt-3 space-y-2 text-sm">
              <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Word count') }}</dt><dd class="font-bold">{{ result.wordCount.toLocaleString() }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Language') }}</dt><dd class="font-bold">{{ tx(article.language) }}</dd></div>
              <div class="flex items-center justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Scheduled for') }}</dt><dd><input v-model="form.plannedFor" type="date" :disabled="!canEdit || working || published" class="h-8 rounded-lg border border-border bg-white px-2 text-xs font-bold outline-none focus:border-primary disabled:bg-muted/40"></dd></div>
              <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Created') }}</dt><dd class="font-bold">{{ stamp(article.createdAt) }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ tx('Last updated') }}</dt><dd class="font-bold">{{ stamp(article.updatedAt) }}</dd></div>
            </dl>
          </section>

          <!-- Copying and downloading need no plan: they work on what the page already holds, and ask the server for nothing. -->
          <section id="export" class="scroll-mt-24 rounded-3xl border border-border bg-white p-5 shadow-soft">
            <h2 class="text-sm font-extrabold">{{ tx('Export') }}</h2>
            <div class="mt-3 space-y-2">
              <button type="button" class="flex h-10 w-full items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold hover:bg-muted" :class="kept && copied === 'md' ? 'text-emerald-700' : ''" @click="copy('md')"><AppIcon :name="copied === 'md' ? 'check' : 'copy'" class="h-4 w-4" />{{ copied === 'md' ? tx('Copied') : tx('Copy as Markdown') }}</button>
              <button type="button" class="flex h-10 w-full items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold hover:bg-muted" :class="kept && copied === 'html' ? 'text-emerald-700' : ''" @click="copy('html')"><AppIcon :name="copied === 'html' ? 'check' : 'copy'" class="h-4 w-4" />{{ copied === 'html' ? tx('Copied') : tx('Copy as HTML') }}</button>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" class="flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold hover:bg-muted" @click="download('md')"><AppIcon name="download" class="h-4 w-4" />.md</button>
                <button type="button" class="flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold hover:bg-muted" @click="download('html')"><AppIcon name="download" class="h-4 w-4" />.html</button>
              </div>
            </div>
          </section>

          <!-- Without AI Content an article that is shown through the embed can be taken off it, and never put on. -->
          <section v-if="canTakeAway && article.embedPublishedAt" class="rounded-3xl border border-border bg-white p-5 shadow-soft" data-embed-kept>
            <h2 class="text-sm font-extrabold">{{ tx('Embed publishing') }}</h2>
            <p class="mt-2 text-xs text-muted-foreground">{{ tx('Available in your RSS feed and embed.') }}</p>
            <button type="button" :disabled="!!busy || working" :class="btn" class="mt-3" @click="takeOffEmbed">
              <span v-if="busy === 'embed'" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />{{ tx('Take it off the embed') }}
            </button>
          </section>

          <!-- Publishing, marking as pasted and the embed are AI Content's work: not offered without the plan. -->
          <section v-if="!kept" class="rounded-3xl border border-border bg-white p-5 shadow-soft">
            <h2 class="text-sm font-extrabold">{{ tx('Publishing') }}</h2>
            <div class="mt-3 space-y-3 text-sm">
              <!-- Connected, but nothing can be published on it yet (Cafe24 only): no green tick, and what is missing instead. -->
              <div v-if="blogProblem && !published">
                <p class="flex items-start gap-1.5 font-bold text-amber-800"><AppIcon name="alert" class="mt-0.5 h-4 w-4 shrink-0" />{{ blogProblem.title }}</p>
                <p class="text-xs font-semibold text-amber-800">{{ blogProblem.text }} <NuxtLink to="/app/apps#blog" class="font-bold underline">{{ blogProblem.link }}</NuxtLink></p>
              </div>
              <div v-else>
                <p class="flex items-center gap-1.5 font-bold">
                  <AppIcon v-if="published || connection" name="check" class="h-4 w-4 text-emerald-600" />{{ connection ? tx('{platform} connected', { platform: platformName[connection.platform] }) : tx('No blog connected') }}
                </p>
                <p class="text-xs text-muted-foreground">
                  <template v-if="published">{{ tx('Published {date}.', { date: article.publishedAt ? stamp(article.publishedAt) : '' }) }}</template>
                  <template v-else-if="connection">{{ tx('Use Publish at the top to send it to {site}.', { site: connection.siteUrl }) }}</template>
                  <TextParts v-else :text="tx('{link} to publish from here, or copy the article.')">
                    <template #link><NuxtLink to="/app/apps" class="font-bold text-primary underline">{{ tx('Connect your blog') }}</NuxtLink></template>
                  </TextParts>
                </p>
              </div>
              <div v-if="canSwitchPosted || postedByHand" class="border-t border-border pt-3">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <p class="font-bold">{{ tx('I pasted it on my website') }}</p>
                    <p class="text-xs text-muted-foreground">{{ published ? tx('Marked as published. Switch off if it is not up yet.') : tx('Switch on once you have pasted it, so you remember it is done.') }}</p>
                  </div>
                  <button type="button" role="switch" :aria-checked="published" :disabled="!canSwitchPosted || !!busy" class="relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50" :class="published ? 'bg-emerald-500' : 'bg-zinc-300'" :aria-label="tx('Mark as pasted on my website')" @click="togglePosted">
                    <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="published ? 'left-[22px]' : 'left-0.5'" />
                  </button>
                </div>
              </div>
              <div class="border-t border-border pt-3">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <p class="font-bold">{{ tx('Embed publishing') }}</p>
                    <p class="text-xs text-muted-foreground">{{ article.embedPublishedAt ? tx('Available in your RSS feed and embed.') : tx('Show it on any web page and in your RSS feed.') }}</p>
                  </div>
                  <button type="button" role="switch" :aria-checked="!!article.embedPublishedAt" :disabled="!canEdit || !!busy || working || dirty" :title="dirty ? tx('Save your changes first') : ''" class="relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50" :class="article.embedPublishedAt ? 'bg-primary' : 'bg-zinc-300'" :aria-label="tx('Publish to embed')" @click="toggleEmbed">
                    <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="article.embedPublishedAt ? 'left-[22px]' : 'left-0.5'" />
                  </button>
                </div>
                <p v-if="article.embedPublishedAt" class="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><AppIcon name="check" class="h-3.5 w-3.5" />{{ tx('Published to embed') }}<NuxtLink to="/app/content#embed" class="ml-auto font-bold text-primary underline">{{ tx('Get the code') }}</NuxtLink></p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>
