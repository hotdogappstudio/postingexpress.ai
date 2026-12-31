<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'AI articles — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('articles.manage'))
const r = useAdminRange()

const { data: report, status: reportStatus, error: reportError, refresh: refreshReport } = useLazyFetch<AdminArticles>('/api/admin/articles/report', { query: r.query })
const loading = computed(() => reportStatus.value === 'pending' && !report.value)
const stats = computed(() => report.value?.stats)
const attempts = computed(() => (stats.value ? stats.value.written + stats.value.failed : 0))
const failRate = computed(() => (stats.value ? ratio(stats.value.failed, attempts.value) : null))

const chart = computed(() => {
  const s = report.value?.series ?? []
  const bucket = report.value?.bucket ?? 'day'
  return {
    labels: s.map(p => bucketLabel(p.bucket, bucket)),
    titles: s.map(p => bucketLabel(p.bucket, bucket, true)),
    series: [
      { name: 'Written', color: '#6c47ff', values: s.map(p => p.written) },
      { name: 'Failed', color: '#f43f5e', values: s.map(p => p.failed) }
    ]
  }
})

/** Articles are counted in whole numbers, so the scale leaves out marks like 0.25. */
const wholeOnly = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en') : '')

// ---------- List ----------
type Status = AdminArticleRow['status']
const linked = String(route.query.status ?? '')
const typed = ref(String(route.query.q ?? ''))
const search = ref(typed.value.trim())
const status = ref<Status | ''>((ARTICLE_STATUS_ORDER as readonly string[]).includes(linked) ? linked as Status : '')
const source = ref('')
const page = ref(1)

let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { search.value = v.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch([search, status, source, () => r.query.value.from, () => r.query.value.to], () => { page.value = 1 })

const query = computed(() => ({
  from: r.query.value.from, to: r.query.value.to, tz: r.query.value.tz,
  q: search.value || undefined, status: status.value || undefined, source: source.value || undefined, page: page.value, pageSize: 25
}))
const { data, status: state, error, refresh } = useLazyFetch<AdminPage<AdminArticleRow>>('/api/admin/articles', { query })

function reload() {
  refresh()
  refreshReport()
}

// ---------- Read one ----------
const viewing = ref<AdminArticleDetail | null>(null)
const viewError = ref('')
const opening = ref('')
async function view(a: AdminArticleRow) {
  opening.value = a.id
  viewError.value = ''
  try {
    viewing.value = await $fetch<AdminArticleDetail>(`/api/admin/articles/${a.id}`)
  } catch (err) {
    viewError.value = apiErrorMessage(err)
  } finally {
    opening.value = ''
  }
}
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!)
/**
 * The article as its own little page. It is shown in a locked frame (`sandbox`), so whatever is in the text cannot
 * run scripts, send forms or reach the admin area around it.
 */
const preview = computed(() => {
  const a = viewing.value
  if (!a) return ''
  const style = 'body{font:16px/1.7 system-ui,sans-serif;color:#18181b;max-width:720px;margin:0 auto;padding:24px}img{max-width:100%;height:auto;border-radius:12px}h1{font-size:28px;line-height:1.25}h2{font-size:21px;margin-top:1.6em}a{color:#6c47ff}table{border-collapse:collapse}td,th{border:1px solid #e4e4e7;padding:6px 10px}'
  const cover = a.imageUrl ? `<img src="${esc(a.imageUrl)}" alt="">` : ''
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'"><base target="_blank"><style>${style}</style></head><body><h1>${esc(a.title || a.topic)}</h1>${cover}${a.html ?? ''}</body></html>`
})
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') viewing.value = null }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// ---------- Retry / delete ----------
const confirming = ref<{ kind: 'retry' | 'delete'; article: AdminArticleRow } | null>(null)
const busy = ref(false)
const actionError = ref('')
function ask(kind: 'retry' | 'delete', article: AdminArticleRow) {
  actionError.value = ''
  confirming.value = { kind, article }
}
async function confirm() {
  const job = confirming.value
  if (!job) return
  busy.value = true
  actionError.value = ''
  try {
    // Typed as plain text: the route types cannot tell "/articles/<id>" from "/articles/report", which only reads.
    const url: string = `/api/admin/articles/${job.article.id}`
    if (job.kind === 'retry') await $fetch(`${url}/retry`, { method: 'POST' })
    else await $fetch(url, { method: 'DELETE' })
    say(job.kind === 'retry' ? 'Writing started again. It takes a few minutes.' : 'Article deleted.')
    confirming.value = null
    if (viewing.value?.id === job.article.id) viewing.value = null
    reload()
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}
const canDelete = (a: AdminArticleRow) => a.status !== 'writing' && a.status !== 'publishing'
const PAID_WITH: Record<AdminArticleRow['paidWith'], string> = { plan: 'Plan', credit: 'Extra credit', trial: 'Free trial' }

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50'
</script>

<template>
  <div>
    <AdminPageHeader title="AI articles" description="Every article the AI writes for customers' own websites: how many, how many fail, and what they cost us. Our own Learn guides are under Editor articles.">
      <AdminRangePicker grouping />
    </AdminPageHeader>

    <p v-if="reportError" role="alert" class="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ apiErrorMessage(reportError) }}</p>

    <div v-if="stats?.stuck" class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p class="flex items-center gap-2 font-semibold"><AppIcon name="alert" class="h-4 w-4 shrink-0" />{{ stats.stuck }} {{ stats.stuck === 1 ? 'article has' : 'articles have' }} been "writing" for over 30 minutes. The job probably stopped.</p>
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold hover:bg-amber-100" @click="status = 'writing'">Show them</button>
    </div>

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Articles in this period">
      <AdminKpiCard label="Written" icon="pen" tone="bg-fuchsia-100 text-fuchsia-800" :value="(stats?.written ?? 0).toLocaleString('en')" :hint="stats ? `${stats.autopilot} by autopilot, ${stats.manual} by hand` : ''" :loading="loading" />
      <AdminKpiCard label="Failed" icon="alert" tone="bg-rose-100 text-rose-800" :value="(stats?.failed ?? 0).toLocaleString('en')" :hint="failRate === null ? '' : `${pctText(failRate, 0)} of attempts`" :loading="loading" />
      <AdminKpiCard label="Published" icon="check" tone="bg-emerald-100 text-emerald-800" :value="(stats?.published ?? 0).toLocaleString('en')" hint="went live in this period" :loading="loading" />
      <AdminKpiCard label="AI cost" icon="bolt" tone="bg-amber-100 text-amber-800" :value="adminCost(stats?.costUsd ?? 0)" :hint="attempts ? `${adminCost((stats?.costUsd ?? 0) / attempts)} per article` : ''" :loading="loading" />
    </section>

    <div class="mt-6 grid gap-6 lg:grid-cols-3">
      <DashCard class="lg:col-span-2" title="Articles over time" :subtitle="report ? `${fmtRange(report.range)}, ${ADMIN_BUCKET_LABELS[report.bucket].toLowerCase()}. By the day writing started.` : ''">
        <AdminBarChart v-bind="chart" :format="wholeOnly" label="Articles written and failed per period" />
      </DashCard>

      <DashCard title="All articles right now" subtitle="Every customer, whatever period is picked.">
        <dl class="space-y-2 text-sm">
          <div v-for="s in ARTICLE_STATUS_ORDER" :key="s" class="flex items-center justify-between gap-3">
            <dt><AdminBadge :tone="articleStatuses[s].tone">{{ articleStatuses[s].label }}</AdminBadge></dt>
            <dd class="font-bold tabular-nums">{{ (stats?.pipeline[s] ?? 0).toLocaleString('en') }}</dd>
          </div>
        </dl>
        <dl v-if="stats" class="mt-4 space-y-2 border-t border-border pt-3 text-sm">
          <div class="flex justify-between gap-3"><dt class="text-xs font-semibold text-muted-foreground">Average SEO score (this period)</dt><dd class="font-bold tabular-nums">{{ stats.avgScore ?? '–' }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-xs font-semibold text-muted-foreground">Paid with (this period)</dt><dd class="text-right font-semibold">{{ Object.entries(stats.paidWith).map(([k, n]) => `${PAID_WITH[k as AdminArticleRow['paidWith']] ?? k} ${n}`).join(' · ') || '–' }}</dd></div>
        </dl>
      </DashCard>
    </div>

    <section class="mt-8">
      <h2 class="mb-3 text-base font-extrabold tracking-tight">Articles in this period</h2>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <label class="relative min-w-56 flex-1 sm:max-w-sm">
          <span class="sr-only">Search articles</span>
          <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <input v-model="typed" type="search" maxlength="100" placeholder="Search by title, website or customer email" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
        </label>
        <select v-model="status" :class="select" aria-label="Status">
          <option value="">All statuses</option>
          <option v-for="s in ARTICLE_STATUS_ORDER" :key="s" :value="s">{{ articleStatuses[s].label }}</option>
        </select>
        <select v-model="source" :class="select" aria-label="Made by">
          <option value="">Autopilot and by hand</option>
          <option value="autopilot">Autopilot</option>
          <option value="manual">By hand</option>
        </select>
      </div>

      <p v-if="viewError" role="alert" class="mb-3 rounded-2xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{{ viewError }}</p>

      <AdminTable :loading="state === 'pending'" :empty="!data?.rows.length" :error="error ? apiErrorMessage(error) : null" empty-text="No articles match in this period.">
        <template #head><tr><th>Article</th><th>Customer</th><th>Status</th><th>Made by</th><th>Date</th><th class="num">SEO</th><th class="num">AI cost</th><th><span class="sr-only">Actions</span></th></tr></template>
        <tr v-for="a in data?.rows" :key="a.id">
          <td class="max-w-sm">
            <span class="block truncate font-semibold" :title="a.title || a.topic">{{ a.title || a.topic }}</span>
            <span v-if="a.error" class="block truncate text-xs text-rose-700" :title="a.error">{{ a.error }}</span>
            <a v-else-if="a.publishedUrl" :href="a.publishedUrl" target="_blank" rel="noopener noreferrer nofollow" class="block truncate text-xs text-muted-foreground hover:text-primary">{{ a.publishedUrl }}</a>
          </td>
          <td class="max-w-52">
            <NuxtLink v-if="can('customers.view')" :to="`/admin/customers/${a.userId}`" class="block truncate hover:text-primary">{{ a.email }}</NuxtLink>
            <span class="block truncate text-xs text-muted-foreground">{{ a.domain }}</span>
          </td>
          <td><AdminBadge :tone="articleStatuses[a.status].tone">{{ articleStatuses[a.status].label }}</AdminBadge></td>
          <td class="whitespace-nowrap text-muted-foreground">{{ a.source === 'autopilot' ? 'Autopilot' : 'By hand' }}<span class="block text-xs">{{ PAID_WITH[a.paidWith] }}</span></td>
          <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(a.writingStartedAt ?? a.createdAt) }}</td>
          <td class="num">{{ a.seoScore ?? '–' }}</td>
          <td class="num">{{ a.costUsd ? adminCost(a.costUsd) : '–' }}</td>
          <td class="whitespace-nowrap text-right">
            <button type="button" :class="rowButton" :disabled="opening === a.id" @click="view(a)">View</button>
            <template v-if="manage">
              <button v-if="a.status === 'failed'" type="button" class="ml-1.5" :class="rowButton" @click="ask('retry', a)">Write again</button>
              <button v-if="canDelete(a)" type="button" class="ml-1.5 hover:!border-rose-300 hover:!text-rose-700" :class="rowButton" :aria-label="`Delete ${a.title || a.topic}`" @click="ask('delete', a)"><AppIcon name="trash" class="h-3.5 w-3.5" /></button>
            </template>
          </td>
        </tr>
      </AdminTable>
      <AdminPager v-if="data" v-model:page="page" :page-size="data.pageSize" :total="data.total" />
    </section>

    <!-- Read one article -->
    <div v-if="viewing" class="fixed inset-0 z-[60] grid place-items-center bg-zinc-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="article-title" @click.self="viewing = null">
      <div class="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-pop">
        <header class="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div class="min-w-0">
            <h2 id="article-title" class="truncate text-lg font-extrabold tracking-tight">{{ viewing.title || viewing.topic }}</h2>
            <p class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <AdminBadge :tone="articleStatuses[viewing.status].tone">{{ articleStatuses[viewing.status].label }}</AdminBadge>
              <span>{{ viewing.domain }}</span><span>· {{ viewing.email }}</span><span>· {{ viewing.language }}</span>
              <span v-if="viewing.seoScore !== null">· SEO score {{ viewing.seoScore }}</span>
              <span v-if="viewing.costUsd">· AI cost {{ adminCost(viewing.costUsd) }}</span>
            </p>
          </div>
          <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" aria-label="Close" @click="viewing = null"><AppIcon name="x" class="h-4 w-4" /></button>
        </header>
        <div class="space-y-2 border-b border-border bg-muted/30 px-6 py-3 text-xs">
          <p v-if="viewing.error" class="font-semibold text-rose-700"><b>Why it failed:</b> {{ viewing.error }}</p>
          <p v-if="viewing.metaDescription"><b class="text-muted-foreground">Search description:</b> {{ viewing.metaDescription }}</p>
          <p v-if="viewing.keywords.length"><b class="text-muted-foreground">Keywords:</b> {{ viewing.keywords.join(', ') }}</p>
          <p v-if="viewing.publishedUrl"><b class="text-muted-foreground">Live at:</b> <a :href="viewing.publishedUrl" target="_blank" rel="noopener noreferrer nofollow" class="text-primary hover:underline">{{ viewing.publishedUrl }}</a></p>
        </div>
        <iframe v-if="viewing.html" :srcdoc="preview" sandbox="allow-popups" referrerpolicy="no-referrer" title="Article text" class="min-h-0 w-full shrink bg-white" style="height: 65vh" />
        <p v-else class="px-6 py-16 text-center text-sm text-muted-foreground">This article has no text yet.</p>
        <footer v-if="manage" class="flex justify-end gap-2 border-t border-border px-6 py-3">
          <button v-if="viewing.status === 'failed'" type="button" class="h-9 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50" @click="ask('retry', viewing)">Write again</button>
          <button v-if="canDelete(viewing)" type="button" class="h-9 rounded-full border border-border bg-white px-4 text-sm font-bold text-rose-700 hover:border-rose-300" @click="ask('delete', viewing)">Delete</button>
        </footer>
      </div>
    </div>

    <AdminDialog
      v-if="confirming"
      :title="confirming.kind === 'retry' ? 'Write this article again?' : 'Delete this article?'"
      :confirm-label="confirming.kind === 'retry' ? 'Write again' : 'Delete article'"
      :danger="confirming.kind === 'delete'"
      :busy="busy"
      :error="actionError"
      @close="confirming = null"
      @confirm="confirm"
    >
      <p class="font-semibold">{{ confirming.article.title || confirming.article.topic }}</p>
      <p class="text-muted-foreground">{{ confirming.article.domain }} · {{ confirming.article.email }}</p>
      <p v-if="confirming.kind === 'retry'" class="text-muted-foreground">The AI writes it from scratch, under the customer's own plan. If their plan has ended, it is refused. This costs us AI usage again.</p>
      <template v-else>
        <p class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">It disappears from the customer's dashboard, with its pictures. This cannot be undone.</p>
        <p v-if="confirming.article.publishedUrl" class="text-xs text-muted-foreground">It was published to the customer's own blog. That copy stays there: deleting here does not take it off their blog.</p>
        <p v-else-if="confirming.article.status === 'published'" class="text-xs text-muted-foreground">If the customer shows their articles on their website through our embed, it disappears from there too.</p>
        <p v-else-if="confirming.article.paidWith === 'credit' && (confirming.article.status === 'planned' || confirming.article.status === 'failed')" class="text-xs text-muted-foreground">It was never written, so the customer gets their extra credit back.</p>
      </template>
    </AdminDialog>
  </div>
</template>
