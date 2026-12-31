<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'System health — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const { say } = useAdminNotice()
const { refresh: refreshBubble } = useHealthCount()
const manage = computed(() => can('health.manage'))

// ---------- Open issues, scan numbers, models ----------
const { data, status, error, refresh } = useLazyFetch<AdminHealthReport>('/api/admin/health')
const issues = computed(() => data.value?.issues ?? [])

const hours = ref<number>(HEALTH_PERIODS[0].hours)
const period = computed(() => data.value?.periods.find(p => p.hours === hours.value) ?? null)
const scans = computed(() => period.value?.scans ?? null)
/** Failed scans that are ours to fix: a website that could not be opened is the customer's, not a fault of the service. */
const ourFailed = computed(() => (scans.value ? Math.max(0, scans.value.failed - scans.value.siteUnreachable) : 0))
const finished = computed(() => (scans.value ? scans.value.done + scans.value.failed : 0))
const calls = computed(() => period.value?.calls ?? [])

const LEVELS: Record<string, string> = { full: 'Full scan', lite: 'Quick refresh / pre-scan', trial: 'Trial scan' }
const levelName = (level: string | null) => (level ? LEVELS[level] ?? level : '–')
const engineName = (id: string) => SCAN_ENGINES.find(e => e.id === id)?.name ?? id
const PROVIDERS: Record<string, string> = { openrouter: 'OpenRouter (AI models)', dataforseo: 'DataForSEO', pagespeed: 'Google PageSpeed' }
const providerName = (id: string) => PROVIDERS[id] ?? id

const seconds = (s: number | null) => (s === null ? '–' : s >= 90 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`)
const ms = (v: number | null) => (v === null ? '–' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`)
const failShare = (failed: number, total: number) => pctText(ratio(failed, total), 0)
/** Red from one call in five, amber from one in twenty: below that a model is simply having normal hiccups. */
const callTone = (failed: number, total: number) => {
  const share = total ? failed / total : 0
  return share >= 0.2 ? adminTones.bad : share >= 0.05 ? adminTones.warn : failed ? adminTones.off : adminTones.good
}

const meta = (cause: string) => (isHealthCause(cause) ? HEALTH_CAUSES[cause] : null)
const severityTone = (s: string) => (s === 'failed' ? adminTones.bad : adminTones.warn)
const severityLabel = (s: string) => (s === 'failed' ? 'Scan failed' : 'Part missing')

// ---------- Mark as solved ----------
const solving = ref<AdminHealthIssue | null>(null)
const note = ref('')
const solveBusy = ref(false)
const solveError = ref('')
function askSolve(issue: AdminHealthIssue) {
  solving.value = issue
  note.value = ''
  solveError.value = ''
}
async function solve() {
  if (!solving.value) return
  solveBusy.value = true
  solveError.value = ''
  try {
    await $fetch('/api/admin/health/resolve', { method: 'POST', body: { cause: solving.value.cause, model: solving.value.model, note: note.value.trim() || undefined } })
    say(`Marked as solved: ${healthLabel(solving.value.cause)}. It comes back by itself if it happens again.`)
    solving.value = null
    await Promise.all([refresh(), refreshLog(), refreshBubble()])
  } catch (err) {
    solveError.value = apiErrorMessage(err)
    // Someone else may have solved it in the meantime: show the list as it is now.
    refresh()
    refreshBubble()
  } finally {
    solveBusy.value = false
  }
}

// ---------- The log ----------
const severity = ref<'' | 'failed' | 'degraded'>('')
const cause = ref('')
const page = ref(1)
watch([severity, cause], () => { page.value = 1 })
const logQuery = computed(() => ({ severity: severity.value || undefined, cause: cause.value || undefined, page: page.value, pageSize: 25 }))
const { data: log, status: logStatus, error: logError, refresh: refreshLog } = useLazyFetch<AdminPage<AdminHealthEvent>>('/api/admin/health/events', { query: logQuery })

function eventState(e: Pick<AdminHealthEvent, 'alert' | 'resolvedAt'>): AdminTone {
  if (e.resolvedAt) return { label: 'Solved', tone: adminTones.good }
  if (e.alert === 'none') return { label: 'Log only', tone: adminTones.off }
  if (e.alert === 'now') return { label: 'Open', tone: adminTones.bad }
  return { label: 'Watching', tone: adminTones.info }
}

async function reloadAll() {
  await Promise.all([refresh(), refreshLog(), refreshBubble()])
}

// ---------- One scan in full ----------
const viewing = ref<AdminHealthScan | null>(null)
const viewBusy = ref('')
const viewError = ref('')
async function view(scanId: string | null) {
  if (!scanId) return
  viewBusy.value = scanId
  viewError.value = ''
  try {
    viewing.value = await $fetch<AdminHealthScan>(`/api/admin/health/scans/${scanId}`)
  } catch (err) {
    viewError.value = apiErrorMessage(err)
  } finally {
    viewBusy.value = ''
  }
}
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') viewing.value = null }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
const scanTook = (s: AdminHealthScan) => (s.startedAt && s.finishedAt ? seconds((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 1000) : '–')

const chip = 'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition'
const chipOn = 'border-primary bg-primary text-white'
const chipOff = 'border-border bg-white text-muted-foreground hover:text-foreground'
const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50'
</script>

<template>
  <div>
    <AdminPageHeader title="System health" description="Scans that failed, or finished with a part of the report missing, and what was behind it: Google's speed test, an AI model, the keyword data or our own server.">
      <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60" :disabled="status === 'pending'" @click="reloadAll">
        <AppIcon name="refresh" class="h-4 w-4" :class="status === 'pending' ? 'animate-spin' : ''" />Refresh
      </button>
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>

    <!-- Open issues: what the number in the menu counts -->
    <section aria-labelledby="health-issues">
      <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="health-issues" class="text-xl font-extrabold tracking-tight">
          Open issues
          <span v-if="issues.length" class="ml-1 inline-grid h-6 min-w-6 place-items-center rounded-full bg-rose-500 px-2 align-middle text-xs font-extrabold tabular-nums text-white">{{ issues.length }}</span>
        </h2>
        <p v-if="data" class="text-xs text-muted-foreground">
          A failed scan or an account problem opens an issue at once. A missing report part opens one after {{ data.repeat }} scans in {{ data.windowHours }} hours.
        </p>
      </div>

      <p v-if="!data && status === 'pending'" class="rounded-2xl border border-border bg-white px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
      <div v-else-if="data && !issues.length" class="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-900">
        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-100"><AppIcon name="check" class="h-4 w-4" /></span>
        <p><b>No open issues.</b> Nothing needs your attention right now. Single hiccups are in the log below.</p>
      </div>

      <div v-else class="space-y-3">
        <article v-for="i in issues" :key="`${i.cause}|${i.model}`" class="rounded-2xl border bg-white p-4 sm:p-5" :class="i.severity === 'failed' ? 'border-rose-200' : 'border-amber-200'">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <AdminBadge :tone="severityTone(i.severity)">{{ severityLabel(i.severity) }}</AdminBadge>
                <h3 class="text-base font-extrabold tracking-tight">{{ healthLabel(i.cause) }}</h3>
              </div>
              <p class="mt-1 text-sm text-muted-foreground">
                <b class="text-foreground">{{ meta(i.cause)?.part ?? providerName(i.provider) }}</b>
                <template v-if="i.model && i.model !== i.provider"> · model <code class="rounded bg-muted px-1 py-0.5 text-xs">{{ i.model }}</code></template>
                <template v-if="i.engines.length"> · {{ i.engines.map(engineName).join(', ') }}</template>
              </p>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <button v-if="i.lastScanId" type="button" :class="rowButton" :disabled="viewBusy === i.lastScanId" @click="view(i.lastScanId)">View latest scan</button>
              <button v-if="manage" type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-white hover:brightness-110" @click="askSolve(i)">
                <AppIcon name="check" class="h-3.5 w-3.5" />Mark as solved
              </button>
            </div>
          </div>

          <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div><dt class="text-xs text-muted-foreground">Scans hit</dt><dd class="font-extrabold tabular-nums">{{ i.scans }}</dd></div>
            <div><dt class="text-xs text-muted-foreground">Accounts hit</dt><dd class="font-extrabold tabular-nums">{{ i.accounts }}</dd></div>
            <div><dt class="text-xs text-muted-foreground">First seen</dt><dd class="font-semibold">{{ fmtDateTime(i.firstAt) }}</dd></div>
            <div><dt class="text-xs text-muted-foreground">Last seen</dt><dd class="font-semibold">{{ fmtDateTime(i.lastAt) }}<template v-if="i.lastDomain"> · {{ i.lastDomain }}</template></dd></div>
          </dl>

          <p v-if="i.lastError" class="mt-3 whitespace-pre-wrap break-words rounded-xl bg-zinc-900 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-zinc-100">{{ i.lastError }}</p>
          <p v-if="i.lastStage" class="mt-1.5 text-xs text-muted-foreground">The scan was at: {{ i.lastStage }}</p>

          <div v-if="meta(i.cause)" class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <p><span class="block text-xs font-bold uppercase tracking-wide text-muted-foreground">What it means</span>{{ meta(i.cause)!.meaning }}</p>
            <p><span class="block text-xs font-bold uppercase tracking-wide text-muted-foreground">What to do</span>{{ meta(i.cause)!.todo }}</p>
          </div>
        </article>
      </div>
    </section>

    <!-- How scans went -->
    <section class="mt-10" aria-labelledby="health-scans">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="health-scans" class="text-xl font-extrabold tracking-tight">How scans went</h2>
        <div class="flex gap-1.5" role="group" aria-label="Period">
          <button v-for="p in HEALTH_PERIODS" :key="p.hours" type="button" :class="[chip, hours === p.hours ? chipOn : chipOff]" :aria-pressed="hours === p.hours" @click="hours = p.hours">{{ p.label }}</button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminKpiCard label="Scans started" icon="search" :loading="!scans" :value="String(scans?.total ?? 0)" :hint="scans?.running ? `${scans.running} still running` : ''" />
        <AdminKpiCard label="Failed (ours to fix)" icon="alert" :tone="ourFailed ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'" :loading="!scans" :value="String(ourFailed)" :hint="finished ? `${failShare(ourFailed, finished)} of finished scans` : ''" />
        <AdminKpiCard label="Finished with a part missing" icon="hourglass" :tone="scans?.incomplete ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'" :loading="!scans" :value="String(scans?.incomplete ?? 0)" :hint="scans?.done ? `${failShare(scans.incomplete, scans.done)} of finished reports` : ''" />
        <AdminKpiCard label="Customer’s website unreachable" icon="x" tone="bg-zinc-100 text-zinc-700" :loading="!scans" :value="String(scans?.siteUnreachable ?? 0)" hint="not counted against us" />
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <h3 class="mb-2 text-sm font-extrabold tracking-tight">By kind of scan</h3>
          <AdminTable :loading="status === 'pending'" :empty="!scans?.levels.length" empty-text="No scans in this period.">
            <template #head>
              <tr><th>Kind</th><th class="num">Started</th><th class="num">Finished</th><th class="num">Failed</th><th class="num">Usual time</th><th class="num">Longest</th></tr>
            </template>
            <tr v-for="l in scans?.levels" :key="l.level">
              <td class="font-semibold">{{ levelName(l.level) }}</td>
              <td class="num">{{ l.total }}</td>
              <td class="num">{{ l.done }}</td>
              <td class="num" :class="l.failed ? 'font-bold text-rose-700' : ''">{{ l.failed }}</td>
              <td class="num">{{ seconds(l.avgSeconds) }}</td>
              <td class="num">{{ seconds(l.maxSeconds) }}</td>
            </tr>
          </AdminTable>
        </div>
        <div>
          <h3 class="mb-2 text-sm font-extrabold tracking-tight">What went wrong</h3>
          <AdminTable :loading="status === 'pending'" :empty="!scans?.causes.length" empty-text="Nothing went wrong in this period.">
            <template #head>
              <tr><th>Problem</th><th>Part</th><th class="num">Scans</th></tr>
            </template>
            <tr v-for="c in scans?.causes" :key="c.cause">
              <td class="font-semibold">{{ healthLabel(c.cause) }}</td>
              <td class="text-muted-foreground">{{ meta(c.cause)?.part ?? '–' }}</td>
              <td class="num font-bold">{{ c.events }}</td>
            </tr>
          </AdminTable>
        </div>
      </div>
    </section>

    <!-- Models and data sources -->
    <section class="mt-10" aria-labelledby="health-calls">
      <h2 id="health-calls" class="text-xl font-extrabold tracking-tight">AI models and data sources</h2>
      <p class="mb-3 mt-1 max-w-3xl text-sm text-muted-foreground">
        Every paid call in {{ HEALTH_PERIODS.find(p => p.hours === hours)?.label.toLowerCase() }}, scans and articles together. A model that fails often or answers slowly is the one to switch.
        One failed call does not fail a scan: it is asked again, and only shows above when a scan ends up short of answers.
      </p>
      <AdminTable :loading="status === 'pending'" :empty="!calls.length" empty-text="No calls in this period.">
        <template #head>
          <tr><th>Service</th><th>Model</th><th>Used for</th><th class="num">Calls</th><th class="num">Failed</th><th class="num">Usual answer time</th><th class="num">Slow ones (95%)</th><th>Last error</th></tr>
        </template>
        <tr v-for="c in calls" :key="`${c.provider}|${c.model}|${c.step}`">
          <td class="whitespace-nowrap">{{ providerName(c.provider) }}</td>
          <td class="max-w-56 truncate font-mono text-xs" :title="c.model">{{ c.model }}</td>
          <td class="whitespace-nowrap font-semibold">{{ usageStepLabel(c.step) }}</td>
          <td class="num">{{ c.calls.toLocaleString('en') }}</td>
          <td class="num"><AdminBadge :tone="callTone(c.failed, c.calls)">{{ c.failed }} · {{ failShare(c.failed, c.calls) }}</AdminBadge></td>
          <td class="num">{{ ms(c.avgMs) }}</td>
          <td class="num">{{ ms(c.p95Ms) }}</td>
          <td class="max-w-80">
            <span v-if="c.lastError" class="block truncate text-xs text-muted-foreground" :title="`${c.lastError} (${fmtDateTime(c.lastFailedAt)})`">{{ c.lastError }}</span>
            <span v-else class="text-xs text-muted-foreground">–</span>
          </td>
        </tr>
      </AdminTable>
    </section>

    <!-- The log -->
    <section class="mt-10" aria-labelledby="health-log">
      <h2 id="health-log" class="text-xl font-extrabold tracking-tight">Failed and incomplete scans</h2>
      <p class="mb-3 mt-1 text-sm text-muted-foreground">One line per problem, newest first, for the last 90 days. “View” shows the whole scan.</p>
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Kind of problem">
          <button type="button" :class="[chip, severity === '' ? chipOn : chipOff]" :aria-pressed="severity === ''" @click="severity = ''">All</button>
          <button type="button" :class="[chip, severity === 'failed' ? chipOn : chipOff]" :aria-pressed="severity === 'failed'" @click="severity = 'failed'">Scan failed</button>
          <button type="button" :class="[chip, severity === 'degraded' ? chipOn : chipOff]" :aria-pressed="severity === 'degraded'" @click="severity = 'degraded'">Part missing</button>
        </div>
        <select v-model="cause" :class="select" aria-label="Problem">
          <option value="">Every problem</option>
          <option v-for="(c, id) in HEALTH_CAUSES" :key="id" :value="id">{{ c.label }}</option>
        </select>
      </div>
      <p v-if="viewError" role="alert" class="mb-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ viewError }}</p>

      <AdminTable :loading="logStatus === 'pending'" :empty="!log?.rows.length" :error="logError ? apiErrorMessage(logError) : null" empty-text="Nothing in the log. Scans are finishing whole.">
        <template #head>
          <tr><th>When</th><th>Website</th><th>Scan</th><th>What went wrong</th><th>Error</th><th>State</th><th><span class="sr-only">Actions</span></th></tr>
        </template>
        <tr v-for="e in log?.rows" :key="e.id">
          <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(e.createdAt) }}</td>
          <td class="max-w-56">
            <span class="block truncate font-bold">{{ e.domain ?? '–' }}</span>
            <NuxtLink v-if="e.accountId && can('customers.view')" :to="`/admin/customers/${e.accountId}`" class="block truncate text-xs text-muted-foreground hover:text-primary">{{ e.email ?? 'Open the customer' }}</NuxtLink>
            <span v-else-if="e.email" class="block truncate text-xs text-muted-foreground">{{ e.email }}</span>
          </td>
          <td class="whitespace-nowrap">
            {{ levelName(e.level) }}
            <span class="block text-xs text-muted-foreground">{{ e.trigger === 'autopilot' ? 'Autopilot' : e.paidWith === 'credit' ? 'Extra credit' : e.paidWith === 'trial' ? 'Trial' : 'Plan' }}</span>
          </td>
          <td class="max-w-64">
            <AdminBadge :tone="severityTone(e.severity)">{{ severityLabel(e.severity) }}</AdminBadge>
            <span class="mt-1 block font-semibold">{{ healthLabel(e.cause) }}</span>
            <span v-if="e.engine || (e.model && e.model !== e.provider)" class="block truncate text-xs text-muted-foreground" :title="e.model">{{ e.engine ? engineName(e.engine) : '' }}{{ e.engine && e.model ? ' · ' : '' }}{{ e.model !== e.provider ? e.model : '' }}</span>
            <span v-if="e.severity === 'failed' && e.stage" class="block text-xs text-muted-foreground">at “{{ e.stage }}”<template v-if="e.progress !== null">, {{ e.progress }}%</template></span>
          </td>
          <td class="max-w-80"><span class="line-clamp-3 break-words font-mono text-xs text-muted-foreground" :title="e.error ?? ''">{{ e.error ?? '–' }}</span></td>
          <td class="whitespace-nowrap">
            <AdminBadge :tone="eventState(e).tone">{{ eventState(e).label }}</AdminBadge>
            <span v-if="e.resolvedAt" class="mt-1 block max-w-40 truncate text-xs text-muted-foreground" :title="`${e.resolvedBy ?? ''} · ${fmtDateTime(e.resolvedAt)}${e.resolveNote ? ` · ${e.resolveNote}` : ''}`">{{ e.resolveNote || e.resolvedBy }}</span>
          </td>
          <td class="whitespace-nowrap text-right">
            <button v-if="e.scanId" type="button" :class="rowButton" :disabled="viewBusy === e.scanId" @click="view(e.scanId)">{{ viewBusy === e.scanId ? 'Opening…' : 'View' }}</button>
          </td>
        </tr>
      </AdminTable>
      <AdminPager v-if="log" v-model:page="page" :page-size="log.pageSize" :total="log.total" />
      <p class="mt-3 text-xs text-muted-foreground">
        <b>Open</b>: counts as an issue now. <b>Watching</b>: one of the {{ data?.repeat ?? HEALTH_REPEAT }} it takes within {{ data?.windowHours ?? HEALTH_WINDOW_HOURS }} hours to become an issue.
        <b>Log only</b>: never an issue (the customer’s own website, or data we chose not to buy). <b>Solved</b>: closed by staff.
      </p>
    </section>

    <!-- Mark as solved -->
    <AdminDialog v-if="solving" title="Mark this issue as solved?" confirm-label="Mark as solved" :busy="solveBusy" :error="solveError" @close="solving = null" @confirm="solve">
      <p><b>{{ healthLabel(solving.cause) }}</b><template v-if="solving.model && solving.model !== solving.provider"> · <code class="rounded bg-muted px-1 py-0.5 text-xs">{{ solving.model }}</code></template></p>
      <p class="text-muted-foreground">It leaves the list and the number in the menu goes down. Nothing is deleted: the {{ solving.events }} {{ solving.events === 1 ? 'line stays' : 'lines stay' }} in the log, marked as solved. If it happens again, it opens again by itself.</p>
      <label class="block text-xs font-bold text-muted-foreground">What was done (optional)
        <textarea v-model="note" rows="3" :maxlength="HEALTH_NOTE_MAX" placeholder="For example: topped up OpenRouter, switched ChatGPT to another model" class="mt-1 w-full rounded-2xl border border-border bg-white px-3.5 py-2.5 text-sm font-normal text-foreground outline-none focus:border-primary" />
      </label>
    </AdminDialog>

    <!-- One scan in full -->
    <div v-if="viewing" class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-zinc-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="health-scan-title" @click.self="viewing = null">
      <div class="w-full max-w-4xl rounded-3xl bg-white p-6 shadow-pop">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <h2 id="health-scan-title" class="truncate text-lg font-extrabold tracking-tight">{{ viewing.domain }}</h2>
            <p class="mt-0.5 text-sm text-muted-foreground">
              {{ levelName(viewing.level) }} · started {{ fmtDateTime(viewing.startedAt ?? viewing.createdAt) }}
              <template v-if="viewing.email"> · <NuxtLink v-if="viewing.accountId && can('customers.view')" :to="`/admin/customers/${viewing.accountId}`" class="hover:text-primary hover:underline">{{ viewing.email }}</NuxtLink><template v-else>{{ viewing.email }}</template></template>
            </p>
          </div>
          <button type="button" class="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" aria-label="Close" @click="viewing = null"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>

        <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          <div><dt class="text-xs text-muted-foreground">Ended as</dt><dd><AdminBadge :tone="viewing.status === 'done' ? adminTones.good : viewing.status === 'failed' ? adminTones.bad : adminTones.info">{{ viewing.status === 'done' ? 'Finished' : viewing.status === 'failed' ? 'Failed' : 'Still running' }}</AdminBadge></dd></div>
          <div><dt class="text-xs text-muted-foreground">Got as far as</dt><dd class="font-semibold">{{ viewing.stage ?? '–' }} ({{ viewing.progress }}%)</dd></div>
          <div><dt class="text-xs text-muted-foreground">Took</dt><dd class="font-semibold">{{ scanTook(viewing) }}</dd></div>
          <div><dt class="text-xs text-muted-foreground">Cost us</dt><dd class="font-semibold">{{ adminCostFine(viewing.costUsd) }}</dd></div>
        </dl>
        <p v-if="viewing.aiLimits" class="mt-2 text-xs text-muted-foreground">AI check of the {{ planName(viewing.aiLimits.plan) }} plan: up to {{ viewing.aiLimits.engines }} AI {{ viewing.aiLimits.engines === 1 ? 'assistant' : 'assistants' }}, {{ viewing.aiLimits.questions }} questions.</p>

        <div v-if="viewing.error" class="mt-4">
          <h3 class="text-xs font-bold uppercase tracking-wide text-muted-foreground">What the customer was told</h3>
          <p class="mt-1 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{{ viewing.error }}</p>
        </div>

        <div class="mt-4">
          <h3 class="text-xs font-bold uppercase tracking-wide text-muted-foreground">What really happened</h3>
          <p v-if="!viewing.events.length" class="mt-1 text-sm text-muted-foreground">Nothing is in the health log for this scan{{ viewing.status === 'failed' ? ': it failed before the log existed' : '' }}.</p>
          <ul v-else class="mt-1 space-y-2">
            <li v-for="e in viewing.events" :key="e.id" class="rounded-xl border border-border p-3 text-sm">
              <div class="flex flex-wrap items-center gap-2">
                <AdminBadge :tone="severityTone(e.severity)">{{ severityLabel(e.severity) }}</AdminBadge>
                <b>{{ healthLabel(e.cause) }}</b>
                <span v-if="e.engine" class="text-muted-foreground">{{ engineName(e.engine) }}</span>
                <code v-if="e.model && e.model !== e.provider" class="rounded bg-muted px-1 py-0.5 text-xs">{{ e.model }}</code>
                <AdminBadge :tone="eventState(e).tone">{{ eventState(e).label }}</AdminBadge>
              </div>
              <p v-if="e.error" class="mt-2 whitespace-pre-wrap break-words rounded-lg bg-zinc-900 px-3 py-2 font-mono text-xs leading-relaxed text-zinc-100">{{ e.error }}</p>
              <p v-if="e.resolvedAt" class="mt-1.5 text-xs text-muted-foreground">Solved by {{ e.resolvedBy }} on {{ fmtDateTime(e.resolvedAt) }}<template v-if="e.resolveNote">: “{{ e.resolveNote }}”</template></p>
            </li>
          </ul>
        </div>

        <div v-if="viewing.notices.length" class="mt-4">
          <h3 class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Notices on the customer’s report</h3>
          <ul class="mt-1 list-disc space-y-1 pl-5 text-sm"><li v-for="n in viewing.notices" :key="n">{{ n }}</li></ul>
        </div>

        <div class="mt-4">
          <h3 class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Paid calls this scan made</h3>
          <p v-if="!viewing.steps.length" class="mt-1 text-sm text-muted-foreground">None on record. Either the scan stopped before its first paid call, or it ran before calls were recorded.</p>
          <div v-else class="mt-1 overflow-x-auto rounded-xl border border-border">
            <table class="admin-table w-full text-left text-sm">
              <thead><tr><th>Used for</th><th>Model</th><th class="num">Calls</th><th class="num">Failed</th><th class="num">Usual time</th><th class="num">Longest</th><th class="num">Cost</th></tr></thead>
              <tbody>
                <tr v-for="s in viewing.steps" :key="`${s.step}|${s.engine}|${s.model}`">
                  <td class="font-semibold">{{ usageStepLabel(s.step) }}<span v-if="s.engine" class="font-normal text-muted-foreground"> · {{ engineName(s.engine) }}</span></td>
                  <td class="max-w-56 truncate font-mono text-xs" :title="s.model">{{ s.model }}</td>
                  <td class="num">{{ s.calls }}</td>
                  <td class="num" :class="s.failed ? 'font-bold text-rose-700' : ''">{{ s.failed }}</td>
                  <td class="num">{{ ms(s.avgMs) }}</td>
                  <td class="num">{{ ms(s.maxMs) }}</td>
                  <td class="num">{{ adminCostFine(s.costUsd) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div v-if="viewing.failedCalls.length" class="mt-4">
          <h3 class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Its calls that failed{{ viewing.failedCalls.length >= 50 ? ' (the first 50)' : '' }}</h3>
          <ul class="mt-1 max-h-64 space-y-1 overflow-y-auto rounded-xl border border-border p-3 text-xs">
            <li v-for="(c, n) in viewing.failedCalls" :key="n" class="break-words">
              <span class="text-muted-foreground">{{ fmtDateTime(c.at) }} · {{ usageStepLabel(c.step) }}<template v-if="c.engine"> · {{ engineName(c.engine) }}</template> · after {{ ms(c.ms) }}</span>
              <span class="block font-mono">{{ c.error ?? 'No error text' }}</span>
            </li>
          </ul>
        </div>

        <div class="mt-5 flex justify-end">
          <button type="button" class="h-10 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted" @click="viewing = null">Close</button>
        </div>
      </div>
    </div>
  </div>
</template>
