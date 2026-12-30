<script setup lang="ts">
const props = defineProps<{ domain: string; canEdit: boolean; connected: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const request = useRequestFetch()
const { data, refresh, status } = useAsyncData(
  'article-index',
  () => props.domain ? request<{ articles: Article[] }>('/api/articles/all', { query: { domain: props.domain } }) : Promise.resolve(null),
  { watch: [() => props.domain], default: () => null }
)
defineExpose({ refresh })

const pad = (n: number) => String(n).padStart(2, '0')
const now = new Date()
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

const all = computed(() => data.value?.articles ?? [])
// The website's first written article: the left menu and the bell stop pointing to this tab (see useFirstArticle).
const { noteWritten } = useFirstArticle()
watch(all, (list) => { if (list.some(isWrittenArticle)) noteWritten(props.domain) }, { immediate: true })
const publishedCount = computed(() => all.value.filter(isPublished).length)
const scheduledCount = computed(() => all.value.length - publishedCount.value)

const filter = ref<'all' | 'scheduled' | 'published'>('all')
const newestFirst = ref(false)
const filtered = computed(() => {
  const list = all.value.filter(a => filter.value === 'all' || (filter.value === 'published') === isPublished(a))
  return newestFirst.value ? [...list].reverse() : list
})

// Oldest first runs from the first article to the ones still to come; a long history folds away so today stays in view.
const KEEP_BEFORE_TODAY = 4
const expanded = ref(false)
const hiddenBefore = computed(() => {
  if (expanded.value || newestFirst.value) return 0
  const firstUpcoming = filtered.value.findIndex(a => a.plannedFor >= today)
  const idx = firstUpcoming === -1 ? filtered.value.length : firstUpcoming
  return Math.max(0, idx - KEEP_BEFORE_TODAY)
})
const rows = computed(() => filtered.value.slice(hiddenBefore.value))

const cards = computed(() => [
  { id: 'all' as const, label: tx('Total articles'), n: all.value.length, icon: 'news' as const },
  { id: 'scheduled' as const, label: tx('Scheduled'), n: scheduledCount.value, icon: 'clock' as const },
  { id: 'published' as const, label: tx('Published'), n: publishedCount.value, icon: 'check' as const }
])

const dateLabel = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
const byHand = (a: Article) => a.status === 'published' && !a.publishedUrl
const canSwitch = (a: Article) => props.canEdit && (a.status === 'draft' || byHand(a))
const overdue = (a: Article) => !isPublished(a) && a.plannedFor < today && a.status !== 'planned'
// While Autopilot is paused for the website, its hourly job writes nothing: a planned topic waits for "Write it now".
const { sites } = useAuth()
const autopilotOn = computed(() => sites.value.find(s => s.domain === props.domain)?.autopilot !== false)
const notWritten = computed(() => autopilotOn.value
  ? tx('Not written yet. Autopilot writes it about two days before its date.')
  : tx('Not written yet. Autopilot is paused for this website: open it and press "Write it now".'))
const excerpt = (a: Article) => a.metaDescription || a.reason || (a.status === 'planned' ? notWritten.value : '')

const busyId = ref('')
const error = ref('')
async function toggle(a: Article) {
  if (!canSwitch(a) || busyId.value) return
  busyId.value = a.id
  error.value = ''
  const posted = !isPublished(a)
  try {
    const updated = await $fetch<Article>(`/api/articles/${a.id}/posted`, { method: 'POST', body: { posted } })
    if (data.value) data.value = { articles: data.value.articles.map(x => x.id === a.id ? { ...x, status: updated.status, publishedAt: updated.publishedAt, updatedAt: updated.updatedAt } : x) }
    emit('changed')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busyId.value = ''
  }
}
</script>

<template>
  <DashCard id="articles" :title="tx('All articles')" :subtitle="tx('Every article from the first one to the ones still to come. Scheduled means it is not on your website yet.')">
    <p v-if="error" role="alert" class="mb-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{{ error }}</p>
    <p v-if="!data && status === 'error'" role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your articles. Please refresh the page.') }}</p>
    <p v-else-if="!data" class="text-sm text-muted-foreground">{{ tx('Loading…') }}</p>
    <p v-else-if="!all.length" class="rounded-2xl bg-cream/60 p-4 text-sm text-muted-foreground">{{ tx('No articles yet. Add a topic above or let Autopilot plan your month.') }}</p>

    <template v-else>
      <!-- Totals, which also filter the list -->
      <div class="grid gap-3 sm:grid-cols-3" role="group" :aria-label="tx('Filter articles')">
        <button v-for="c in cards" :key="c.id" type="button" :aria-pressed="filter === c.id" class="flex items-center justify-between rounded-2xl border-2 bg-white p-4 text-left transition hover:bg-muted/40" :class="filter === c.id ? 'border-primary' : 'border-border'" @click="filter = c.id">
          <span>
            <span class="block text-xs font-semibold text-muted-foreground">{{ c.label }}</span>
            <span class="mt-1 block text-2xl font-extrabold">{{ c.n }}</span>
          </span>
          <span class="grid h-9 w-9 place-items-center rounded-full" :class="c.id === 'published' ? 'bg-emerald-100 text-emerald-700' : c.id === 'scheduled' ? 'bg-amber-100 text-amber-700' : 'bg-secondary text-primary'"><AppIcon :name="c.icon" class="h-4 w-4" /></span>
        </button>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <PageText v-if="!connected" tag="p" class="text-xs text-muted-foreground" bold="" :text="tx('Pasting articles into your site yourself? Switch each one to **Published** once it is up.')" />
        <span v-else />
        <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="newestFirst = !newestFirst">
          <AppIcon name="arrow" class="h-3.5 w-3.5 transition" :class="newestFirst ? 'rotate-90' : '-rotate-90'" />{{ newestFirst ? tx('Newest first') : tx('Oldest first') }}
        </button>
      </div>

      <p v-if="!rows.length" class="mt-4 text-sm text-muted-foreground">{{ tx('Nothing here.') }}</p>
      <ul v-else class="mt-3 space-y-3">
        <li v-if="hiddenBefore" class="text-center">
          <button type="button" class="text-xs font-bold text-primary hover:underline" @click="expanded = true">{{ hiddenBefore === 1 ? tx('Show {count} earlier article', { count: hiddenBefore }) : tx('Show {count} earlier articles', { count: hiddenBefore }) }}</button>
        </li>
        <li v-for="a in rows" :key="a.id" class="flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-3 transition hover:shadow-soft sm:flex-nowrap" :class="a.plannedFor === today ? 'border-primary/40' : 'border-border'">
          <NuxtLink :to="`/app/content/${a.id}`" class="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60 text-zinc-300" :aria-label="tx('Open {title}', { title: a.title || a.topic })" tabindex="-1">
            <img v-if="a.imageUrl" :src="a.imageUrl" :alt="a.imageAlt || ''" loading="lazy" class="h-full w-full object-cover">
            <AppIcon v-else name="image" class="h-7 w-7" />
          </NuxtLink>

          <div class="min-w-0 flex-1 basis-56">
            <NuxtLink :to="`/app/content/${a.id}`" class="block truncate text-sm font-extrabold hover:text-primary hover:underline">{{ a.title || a.topic }}</NuxtLink>
            <p v-if="excerpt(a)" class="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{{ excerpt(a) }}</p>
            <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span class="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold" :class="isPublished(a) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'">{{ isPublished(a) ? tx('Published') : tx('Scheduled') }}</span>
              <span class="inline-flex items-center gap-1 font-bold text-muted-foreground"><AppIcon name="calendar" class="h-3 w-3" />{{ dateLabel(a.plannedFor) }}</span>
              <span v-if="a.plannedFor === today" class="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">{{ tx('Today') }}</span>
              <span class="text-muted-foreground">{{ a.status === 'published' ? (a.publishedUrl ? tx('On your blog') : tx('Pasted on your website')) : tx(articleStage[a.status]) }}</span>
              <a v-if="a.publishedUrl" :href="a.publishedUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 font-bold text-primary hover:underline">{{ tx('View') }}<AppIcon name="external" class="h-3 w-3" /></a>
            </p>
            <p v-if="overdue(a)" class="mt-1 text-xs font-bold text-amber-700">{{ tx('The date has passed. Post it, then switch it to Published.') }}</p>
          </div>

          <div class="flex w-full shrink-0 items-center justify-end gap-2 sm:w-32">
            <template v-if="canSwitch(a)">
              <span class="text-[11px] font-bold text-muted-foreground">{{ isPublished(a) ? tx('Posted') : tx('Posted?') }}</span>
              <button type="button" role="switch" :aria-checked="isPublished(a)" :disabled="busyId === a.id" :aria-label="isPublished(a) ? tx('Mark {title} as not published', { title: a.title || a.topic }) : tx('Mark {title} as published', { title: a.title || a.topic })" class="relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50" :class="isPublished(a) ? 'bg-emerald-500' : 'bg-zinc-300'" @click="toggle(a)">
                <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="isPublished(a) ? 'left-[22px]' : 'left-0.5'" />
              </button>
            </template>
            <span v-else-if="a.status === 'planned'" class="text-[11px] text-muted-foreground">{{ tx('Write it first') }}</span>
          </div>
        </li>
      </ul>
    </template>
  </DashCard>
</template>
