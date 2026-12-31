<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Security — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const { say } = useAdminNotice()
const { refresh: refreshBubble } = useSecurityCount()
const manage = computed(() => can('security.manage'))

// ---------- Summary ----------
const { data, status, error, refresh } = useLazyFetch<AdminSecurityReport>('/api/admin/security')
const summary = computed(() => data.value?.summary ?? null)

// ---------- The log ----------
const severity = ref<'' | 'alert' | 'warning' | 'info'>('')
const kind = ref('')
const reviewStatus = ref<'' | 'open' | 'reviewed' | 'info'>('open')
const days = ref(30)
const page = ref(1)
watch([severity, kind, reviewStatus, days], () => { page.value = 1 })
const logQuery = computed(() => ({
  severity: severity.value || undefined,
  kind: (kind.value || undefined) as SecurityKind | undefined,
  status: reviewStatus.value || undefined,
  days: days.value,
  page: page.value,
  pageSize: 25
}))
const { data: log, status: logStatus, error: logError, refresh: refreshLog } = useLazyFetch<AdminPage<AdminSecurityEvent>>('/api/admin/security/events', { query: logQuery })

const meta = (k: string) => (isSecurityKind(k) ? SECURITY_KINDS[k] : null)
const severityTone = (s: string) => (s === 'alert' ? adminTones.bad : s === 'warning' ? adminTones.warn : adminTones.off)
const severityLabel = (s: string) => (s === 'alert' ? 'Alert' : s === 'warning' ? 'Warning' : 'Info')
function eventState(e: Pick<AdminSecurityEvent, 'severity' | 'reviewedAt'>): AdminTone {
  if (e.reviewedAt) return { label: 'Reviewed', tone: adminTones.good }
  if (e.severity === 'info') return { label: 'Log only', tone: adminTones.off }
  if (e.severity === 'alert') return { label: 'Needs review', tone: adminTones.bad }
  return { label: 'Needs review', tone: adminTones.warn }
}

async function reloadAll() {
  await Promise.all([refresh(), refreshLog(), refreshBubble()])
}

// ---------- Mark as reviewed ----------
const reviewing = ref<AdminSecurityEvent | null>(null)
const reviewKind = ref<SecurityKind | ''>('')
const note = ref('')
const reviewBusy = ref(false)
const reviewError = ref('')
function askReview(row: AdminSecurityEvent) {
  reviewing.value = row
  reviewKind.value = ''
  note.value = ''
  reviewError.value = ''
}
function askReviewKind(k: string) {
  if (!isSecurityKind(k)) return
  reviewing.value = null
  reviewKind.value = k
  note.value = ''
  reviewError.value = ''
}
async function review() {
  reviewBusy.value = true
  reviewError.value = ''
  try {
    const body = reviewing.value
      ? { id: reviewing.value.id, note: note.value.trim() || undefined }
      : { kind: reviewKind.value, note: note.value.trim() || undefined }
    await $fetch('/api/admin/security/review', { method: 'POST', body })
    const label = reviewing.value ? securityLabel(reviewing.value.kind) : securityLabel(reviewKind.value)
    say(`Marked as reviewed: ${label}. It comes back by itself if it happens again.`)
    reviewing.value = null
    reviewKind.value = ''
    await Promise.all([refresh(), refreshLog(), refreshBubble()])
  } catch (err) {
    reviewError.value = apiErrorMessage(err)
    refresh()
    refreshBubble()
  } finally {
    reviewBusy.value = false
  }
}

// ---------- Detail drawer ----------
const viewing = ref<AdminSecurityEvent | null>(null)
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    viewing.value = null
    reviewing.value = null
    reviewKind.value = ''
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50'
</script>

<template>
  <div>
    <AdminPageHeader title="Security" description="Failed and blocked logins, forged calls, hack probes, dangerous uploads and other alerts. Mark an alert as reviewed once you have looked into it; it comes back by itself if it happens again.">
      <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60" :disabled="status === 'pending'" @click="reloadAll">
        <AppIcon name="refresh" class="h-4 w-4" :class="status === 'pending' ? 'animate-spin' : ''" />Refresh
      </button>
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <AdminKpiCard label="Unreviewed alerts" icon="alert" :tone="summary?.alerts ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'" :loading="!summary" :value="String(summary?.open ?? 0)" :hint="summary ? `${summary.alerts} serious` : ''" />
      <AdminKpiCard label="Hits in last 24 hours" icon="bolt" :loading="!summary" :value="String(summary?.events24h ?? 0)" :hint="summary ? `${summary.rows24h} grouped rows` : ''" />
      <AdminKpiCard label="Top network" icon="globe" :loading="!summary" :value="summary?.topNetworks[0]?.subject || '–'" :hint="summary?.topNetworks[0] ? `${summary.topNetworks[0].hits} hits` : 'none in 24 hours'" />
      <AdminKpiCard label="Top email targeted" icon="mail" :loading="!summary" :value="summary?.topEmails[0]?.subject || '–'" :hint="summary?.topEmails[0] ? `${summary.topEmails[0].hits} hits` : 'none in 24 hours'" />
    </div>

    <section class="mt-10" aria-labelledby="security-log">
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 id="security-log" class="text-xl font-extrabold tracking-tight">Log</h2>
        <div class="flex flex-wrap gap-2">
          <label class="text-xs font-bold text-muted-foreground">Level
            <select v-model="severity" class="mt-1 block" :class="select">
              <option value="">All</option>
              <option value="alert">Alert</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          </label>
          <label class="text-xs font-bold text-muted-foreground">Kind
            <select v-model="kind" class="mt-1 block max-w-[14rem]" :class="select">
              <option value="">All</option>
              <option v-for="id in SECURITY_KIND_IDS" :key="id" :value="id">{{ SECURITY_KINDS[id].label }}</option>
            </select>
          </label>
          <label class="text-xs font-bold text-muted-foreground">Status
            <select v-model="reviewStatus" class="mt-1 block" :class="select">
              <option value="open">Needs review</option>
              <option value="reviewed">Reviewed</option>
              <option value="info">Info only</option>
              <option value="">All</option>
            </select>
          </label>
          <label class="text-xs font-bold text-muted-foreground">Days
            <select v-model.number="days" class="mt-1 block" :class="select">
              <option :value="7">7</option>
              <option :value="30">30</option>
              <option :value="90">90</option>
              <option :value="365">365</option>
            </select>
          </label>
        </div>
      </div>

      <p v-if="logError" role="alert" class="mb-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(logError) }}</p>

      <AdminTable :loading="logStatus === 'pending'" :empty="!log?.rows.length" empty-text="No security events match these filters.">
        <template #head>
          <tr>
            <th>When</th>
            <th>What</th>
            <th>Who / where</th>
            <th class="num">Times</th>
            <th>Status</th>
            <th />
          </tr>
        </template>
        <tr v-for="e in log?.rows" :key="e.id">
          <td class="whitespace-nowrap text-sm">
            <span class="font-semibold">{{ fmtDateTime(e.lastAt) }}</span>
            <span v-if="e.count > 1" class="mt-0.5 block text-xs text-muted-foreground">first {{ fmtDateTime(e.firstAt) }}</span>
          </td>
          <td>
            <div class="flex flex-wrap items-center gap-1.5">
              <AdminBadge :tone="severityTone(e.severity)">{{ severityLabel(e.severity) }}</AdminBadge>
              <button type="button" class="text-left text-sm font-extrabold hover:text-primary" @click="viewing = e">{{ securityLabel(e.kind) }}</button>
            </div>
            <p v-if="e.path" class="mt-0.5 truncate font-mono text-xs text-muted-foreground" :title="e.path">{{ e.path }}</p>
          </td>
          <td class="text-sm">
            <p v-if="e.email || e.subject" class="font-semibold">{{ e.email || e.subject }}</p>
            <p v-if="e.ip" class="font-mono text-xs text-muted-foreground">{{ e.ip }}</p>
          </td>
          <td class="num font-extrabold tabular-nums">{{ e.count }}</td>
          <td><AdminBadge :tone="eventState(e).tone">{{ eventState(e).label }}</AdminBadge></td>
          <td class="text-right">
            <div class="flex flex-wrap justify-end gap-1.5">
              <button type="button" :class="rowButton" @click="viewing = e">Details</button>
              <button
                v-if="manage && !e.reviewedAt && e.severity !== 'info'"
                type="button"
                class="inline-flex h-7 items-center gap-1 rounded-full bg-primary px-2.5 text-xs font-bold text-white hover:brightness-110"
                @click="askReview(e)"
              >
                <AppIcon name="check" class="h-3 w-3" />Reviewed
              </button>
            </div>
          </td>
        </tr>
      </AdminTable>

      <AdminPager v-if="log && log.total > log.pageSize" class="mt-4" v-model:page="page" :page-size="log.pageSize" :total="log.total" />
    </section>

    <!-- Detail -->
    <div v-if="viewing" class="fixed inset-0 z-50 flex items-end justify-center bg-zinc-900/40 p-4 sm:items-center" @click.self="viewing = null">
      <div role="dialog" aria-modal="true" aria-labelledby="security-detail-title" class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-pop sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div>
            <AdminBadge :tone="severityTone(viewing.severity)">{{ severityLabel(viewing.severity) }}</AdminBadge>
            <h3 id="security-detail-title" class="mt-2 text-lg font-extrabold tracking-tight">{{ securityLabel(viewing.kind) }}</h3>
          </div>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" aria-label="Close" @click="viewing = null"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <dl class="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt class="text-xs text-muted-foreground">Times this hour</dt><dd class="font-extrabold tabular-nums">{{ viewing.count }}</dd></div>
          <div><dt class="text-xs text-muted-foreground">Last seen</dt><dd class="font-semibold">{{ fmtDateTime(viewing.lastAt) }}</dd></div>
          <div><dt class="text-xs text-muted-foreground">First seen</dt><dd class="font-semibold">{{ fmtDateTime(viewing.firstAt) }}</dd></div>
          <div><dt class="text-xs text-muted-foreground">Subject</dt><dd class="break-all font-semibold">{{ viewing.subject || '–' }}</dd></div>
          <div><dt class="text-xs text-muted-foreground">Email</dt><dd class="break-all font-semibold">{{ viewing.email || '–' }}</dd></div>
          <div><dt class="text-xs text-muted-foreground">IP</dt><dd class="font-mono text-xs">{{ viewing.ip || '–' }}</dd></div>
          <div class="col-span-2"><dt class="text-xs text-muted-foreground">Path</dt><dd class="break-all font-mono text-xs">{{ viewing.path || '–' }}</dd></div>
          <div class="col-span-2"><dt class="text-xs text-muted-foreground">User agent</dt><dd class="break-all font-mono text-xs">{{ viewing.userAgent || '–' }}</dd></div>
        </dl>
        <div v-if="meta(viewing.kind)" class="mt-4 grid gap-3 text-sm">
          <p><span class="block text-xs font-bold uppercase tracking-wide text-muted-foreground">What it means</span>{{ meta(viewing.kind)!.meaning }}</p>
          <p><span class="block text-xs font-bold uppercase tracking-wide text-muted-foreground">What to do</span>{{ meta(viewing.kind)!.todo }}</p>
        </div>
        <pre v-if="Object.keys(viewing.detail).length" class="mt-4 overflow-x-auto rounded-xl bg-zinc-900 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-zinc-100">{{ JSON.stringify(viewing.detail, null, 2) }}</pre>
        <p v-if="viewing.reviewedAt" class="mt-4 text-sm text-muted-foreground">
          Reviewed by {{ viewing.reviewedBy }} on {{ fmtDateTime(viewing.reviewedAt) }}
          <template v-if="viewing.reviewNote"> — {{ viewing.reviewNote }}</template>
        </p>
        <div class="mt-5 flex flex-wrap gap-2">
          <button
            v-if="manage && !viewing.reviewedAt && viewing.severity !== 'info'"
            type="button"
            class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110"
            @click="askReview(viewing); viewing = null"
          >
            <AppIcon name="check" class="h-4 w-4" />Mark as reviewed
          </button>
          <button
            v-if="manage && isSecurityKind(viewing.kind)"
            type="button"
            :class="rowButton"
            class="!h-10 !px-4 !text-sm"
            @click="askReviewKind(viewing.kind); viewing = null"
          >
            Review all of this kind
          </button>
          <button type="button" :class="rowButton" class="!h-10 !px-4 !text-sm" @click="viewing = null">Close</button>
        </div>
      </div>
    </div>

    <!-- Review dialog -->
    <div v-if="reviewing || reviewKind" class="fixed inset-0 z-50 flex items-end justify-center bg-zinc-900/40 p-4 sm:items-center" @click.self="reviewing = null; reviewKind = ''">
      <div role="dialog" aria-modal="true" aria-labelledby="security-review-title" class="w-full max-w-md rounded-2xl bg-white p-5 shadow-pop sm:p-6">
        <h3 id="security-review-title" class="text-lg font-extrabold tracking-tight">
          Mark as reviewed
        </h3>
        <p class="mt-1 text-sm text-muted-foreground">
          <template v-if="reviewing">{{ securityLabel(reviewing.kind) }} · {{ reviewing.subject || reviewing.ip || 'this row' }}</template>
          <template v-else>Every unreviewed {{ securityLabel(reviewKind) }} alert</template>
        </p>
        <label class="mt-4 block text-xs font-bold text-muted-foreground">Note (optional)
          <textarea v-model="note" rows="3" maxlength="500" class="mt-1 block w-full rounded-2xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" placeholder="What you checked or did" />
        </label>
        <p v-if="reviewError" role="alert" class="mt-3 text-sm font-semibold text-rose-700">{{ reviewError }}</p>
        <div class="mt-5 flex flex-wrap gap-2">
          <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" :disabled="reviewBusy" @click="review">
            <AppIcon name="check" class="h-4 w-4" />{{ reviewBusy ? 'Saving…' : 'Mark as reviewed' }}
          </button>
          <button type="button" :class="rowButton" class="!h-10 !px-4 !text-sm" :disabled="reviewBusy" @click="reviewing = null; reviewKind = ''">Cancel</button>
        </div>
      </div>
    </div>
  </div>
</template>
