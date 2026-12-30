<script setup lang="ts">
/**
 * Under the lock card of the Content tab: the articles the website already has, to open, read and copy. An article
 * that exists stays readable after AI Content is removed, and on a website AI Content does not work on (decided by
 * the owner on 29 December 2026).
 *
 * Nothing here writes, changes or publishes. The only thing asked of the server is the list itself
 * (GET /api/articles/all), which needs no plan and starts nothing. A website without articles shows nothing, so a
 * customer who never had AI Content sees the lock card alone, as before.
 */
const props = defineProps<{ domain: string }>()
const { sites } = useAuth()

const request = useRequestFetch()
const { data, status } = useAsyncData(
  'articles-kept',
  () => props.domain ? request<{ articles: Article[] }>('/api/articles/all', { query: { domain: props.domain } }) : Promise.resolve(null),
  { watch: [() => props.domain], default: () => null }
)
/** Its text exists. (An article whose publishing failed keeps its text, and with it its title.) */
const written = (a: Article) => isWrittenArticle(a) || (a.status === 'failed' && !!a.title)
// Newest first: the article written last is the one a customer comes back for. The topics that were planned and
// never written have nothing to read: they come after the written ones.
const all = computed(() => {
  const newestFirst = [...(data.value?.articles ?? [])].reverse()
  return [...newestFirst.filter(written), ...newestFirst.filter(a => !written(a))]
})
const SHOWN_AT_FIRST = 20
const expanded = ref(false)
const rows = computed(() => expanded.value ? all.value : all.value.slice(0, SHOWN_AT_FIRST))
const hidden = computed(() => all.value.length - rows.value.length)
// To someone who can only read, an article is on the website, ready to read, or was never written.
const stateOf = (a: Article) => a.status === 'published'
  ? { label: tx('Published'), tone: 'bg-emerald-100 text-emerald-700' }
  : written(a)
    ? { label: tx('Ready to read'), tone: 'bg-amber-100 text-amber-800' }
    : { label: tx('Not written yet'), tone: 'bg-muted text-muted-foreground' }
const dateLabel = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
</script>

<template>
  <p v-if="!data && status === 'error'" role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your articles. Please refresh the page.') }}</p>
  <DashCard v-else-if="all.length" id="articles" :title="tx('Your articles')" :subtitle="tx('The articles of {site}, newest first. Open one to read it and copy it.', { site: domain })" data-articles-kept-list>
    <DashArticlesKeptNote />
    <p v-if="sites.length > 1" class="mt-3 text-xs text-muted-foreground">{{ tx('To see the articles of another website, choose that website first.') }}</p>

    <ul class="mt-4 space-y-3">
      <li v-for="a in rows" :key="a.id" class="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-white p-3 transition hover:shadow-soft sm:flex-nowrap">
        <NuxtLink :to="`/app/content/${a.id}`" class="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60 text-zinc-300" :aria-label="tx('Open {title}', { title: a.title || a.topic })" tabindex="-1">
          <img v-if="a.imageUrl" :src="a.imageUrl" :alt="a.imageAlt || ''" loading="lazy" class="h-full w-full object-cover">
          <AppIcon v-else name="image" class="h-7 w-7" />
        </NuxtLink>

        <div class="min-w-0 flex-1 basis-56">
          <NuxtLink :to="`/app/content/${a.id}`" class="block truncate text-sm font-extrabold hover:text-primary hover:underline">{{ a.title || a.topic }}</NuxtLink>
          <p v-if="a.metaDescription" class="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{{ a.metaDescription }}</p>
          <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span class="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold" :class="stateOf(a).tone">{{ stateOf(a).label }}</span>
            <span class="inline-flex items-center gap-1 font-bold text-muted-foreground"><AppIcon name="calendar" class="h-3 w-3" />{{ dateLabel(a.plannedFor) }}</span>
            <span class="text-muted-foreground [overflow-wrap:anywhere]">{{ a.domain }}</span>
            <a v-if="a.publishedUrl" :href="a.publishedUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 font-bold text-primary hover:underline">{{ tx('View') }}<AppIcon name="external" class="h-3 w-3" /></a>
          </p>
        </div>

        <NuxtLink :to="`/app/content/${a.id}`" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold hover:bg-muted">
          <AppIcon v-if="written(a)" name="copy" class="h-3.5 w-3.5" />{{ written(a) ? tx('Read and copy') : tx('Open article') }}
        </NuxtLink>
      </li>
      <li v-if="hidden" class="text-center">
        <button type="button" class="text-xs font-bold text-primary hover:underline" @click="expanded = true">{{ hidden === 1 ? tx('Show {count} earlier article', { count: hidden }) : tx('Show {count} earlier articles', { count: hidden }) }}</button>
      </li>
    </ul>
  </DashCard>
</template>
