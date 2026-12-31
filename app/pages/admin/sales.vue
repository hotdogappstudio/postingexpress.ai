<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Sales — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const r = useAdminRange()
const { data, status, error, refresh } = useLazyFetch<AdminSales>('/api/admin/sales', { query: r.query })
const loading = computed(() => status.value === 'pending' && !data.value)

const k = computed(() => data.value?.kpis)
const prev = computed(() => data.value?.previousKpis)
const vs = computed(() => (data.value && prev.value ? `vs ${fmtRange(data.value.previous)}` : ''))
const change = (pick: (kpis: AdminRevenueKpis) => number) =>
  (k.value && prev.value ? pctChange(pick(k.value), pick(prev.value)) : undefined)

const averagePayment = computed(() => (k.value?.payments ? Math.round((k.value.subscriptionCents + k.value.creditsCents) / k.value.payments) : null))
const creditShare = computed(() => (k.value ? ratio(k.value.creditsCents, k.value.subscriptionCents + k.value.creditsCents) : null))

const chart = computed(() => {
  const s = data.value?.series ?? []
  const bucket = data.value?.bucket ?? 'day'
  const before = data.value?.previousSeries
  return {
    labels: s.map(p => bucketLabel(p.bucket, bucket)),
    titles: s.map(p => bucketLabel(p.bucket, bucket, true)),
    series: [
      { name: 'New plans', color: '#6c47ff', values: s.map(p => p.newCents) },
      { name: 'Renewals', color: '#b9a6ff', values: s.map(p => p.renewalCents) },
      { name: 'Credits (pay as you go)', color: '#fbbf24', values: s.map(p => p.creditsCents) }
    ],
    // The period before, lined up bar for bar (first day against first day).
    line: before ? { name: 'Previous period (plans + credits)', values: before.map(p => p.subscriptionCents + p.creditsCents) } : null
  }
})

// The same numbers as the chart, newest first, as a table people can read and copy.
const showAllRows = ref(false)
const rows = computed(() => [...(data.value?.series ?? [])].reverse())
const visibleRows = computed(() => (showAllRows.value ? rows.value : rows.value.slice(0, 14)))

const planTotal = computed(() => (data.value?.byPlan ?? []).reduce((sum, p) => sum + p.subscriptionCents + p.creditsCents, 0))

// ---------- Payments list ----------
const paymentType = ref<'payments' | 'refunds' | 'failed' | 'all'>('payments')
const page = ref(1)
watch([paymentType, () => r.query.value.from, () => r.query.value.to], () => { page.value = 1 })
const paymentsQuery = computed(() => ({ from: r.query.value.from, to: r.query.value.to, tz: r.query.value.tz, type: paymentType.value, page: page.value, pageSize: 25 }))
const { data: payments, status: paymentsStatus, error: paymentsError } = useLazyFetch<AdminPage<AdminPayment>>('/api/admin/payments', { query: paymentsQuery })
const paymentTabs = [
  { id: 'payments', label: 'Payments' }, { id: 'refunds', label: 'Refunds' }, { id: 'failed', label: 'Failed' }, { id: 'all', label: 'Everything' }
] as const

const exportHref = computed(() => `/api/admin/export?${new URLSearchParams({ from: r.query.value.from, to: r.query.value.to, tz: r.query.value.tz })}`)
</script>

<template>
  <div>
    <AdminPageHeader title="Sales" description="Money in from plans and pay-as-you-go credits, by day, week or month.">
      <AdminRangePicker grouping comparing />
      <a v-if="can('revenue.export')" :href="exportHref" download class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50"><AppIcon name="download" class="h-4 w-4 text-primary" />Export CSV</a>
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Sales figures">
      <AdminKpiCard label="Net revenue" icon="trend" :value="adminUsdShort(k?.netCents)" :change="change(x => x.netCents)" :hint="vs || 'after refunds'" :loading="loading" />
      <AdminKpiCard label="Plan payments" icon="card" :value="adminUsdShort(k?.subscriptionCents)" :change="change(x => x.subscriptionCents)" :hint="k ? `${adminUsdShort(k.newCents)} new, ${adminUsdShort(k.renewalCents)} renewals` : ''" :loading="loading" />
      <AdminKpiCard label="Credits (pay as you go)" icon="wallet" tone="bg-amber-100 text-amber-800" :value="adminUsdShort(k?.creditsCents)" :change="change(x => x.creditsCents)" :hint="creditShare === null ? '' : `${pctText(creditShare, 0)} of sales`" :loading="loading" />
      <AdminKpiCard label="Refunds" icon="refresh" tone="bg-rose-100 text-rose-800" good-when="down" :value="adminUsdShort(k?.refundsCents)" :change="change(x => x.refundsCents)" :hint="k ? `${k.refunds} ${k.refunds === 1 ? 'refund' : 'refunds'}` : ''" :loading="loading" />
      <AdminKpiCard label="Payments" icon="check" tone="bg-emerald-100 text-emerald-800" :value="(k?.payments ?? 0).toLocaleString('en')" :change="change(x => x.payments)" :hint="k ? `from ${k.payingCustomers} ${k.payingCustomers === 1 ? 'customer' : 'customers'}` : ''" :loading="loading" />
      <AdminKpiCard label="Average payment" icon="chart" :value="adminUsdShort(averagePayment)" hint="plans and credits" :loading="loading" />
      <AdminKpiCard label="Failed payments" icon="alert" tone="bg-rose-100 text-rose-800" good-when="down" :value="(k?.failedPayments ?? 0).toLocaleString('en')" :change="change(x => x.failedPayments)" :hint="k?.failedCents ? `${adminUsdShort(k.failedCents)} not collected` : ''" :loading="loading" />
      <AdminKpiCard label="MRR (monthly recurring)" icon="refresh" :value="adminUsdShort(data?.snapshot.mrrCents)" :hint="data?.snapshot.atRiskMrrCents ? `${adminUsdShort(data.snapshot.atRiskMrrCents)} at risk` : 'right now'" :loading="loading" />
    </section>

    <DashCard class="mt-6" title="Sales over time" :subtitle="data ? `${fmtRange(data.range)}, ${ADMIN_BUCKET_LABELS[data.bucket].toLowerCase()}. Bars show money in, before refunds.` : ''">
      <AdminBarChart v-bind="chart" :format="adminUsdShort" :height="260" label="Sales per period, split into new plans, renewals and credits" />
    </DashCard>

    <div class="mt-6 grid gap-6 lg:grid-cols-2">
      <DashCard :title="`By ${data?.bucket ?? 'day'}`" subtitle="The same numbers as the chart, newest first.">
        <div class="-mx-2 overflow-x-auto">
          <table class="w-full min-w-[480px] text-sm">
            <thead><tr class="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              <th class="px-2 py-2 font-bold">Period</th><th class="px-2 py-2 text-right font-bold">Plans</th><th class="px-2 py-2 text-right font-bold">Credits</th><th class="px-2 py-2 text-right font-bold">Refunds</th><th class="px-2 py-2 text-right font-bold">Net</th><th class="px-2 py-2 text-right font-bold">Payments</th>
            </tr></thead>
            <tbody>
              <tr v-for="p in visibleRows" :key="p.bucket" class="border-t border-border tabular-nums" :class="p.payments || p.refunds ? '' : 'text-muted-foreground'">
                <td class="whitespace-nowrap px-2 py-2 font-semibold">{{ bucketLabel(p.bucket, data!.bucket, true) }}</td>
                <td class="px-2 py-2 text-right">{{ adminUsd(p.subscriptionCents) }}</td>
                <td class="px-2 py-2 text-right">{{ adminUsd(p.creditsCents) }}</td>
                <td class="px-2 py-2 text-right" :class="p.refundsCents ? 'text-amber-700' : ''">{{ p.refundsCents ? adminUsd(-p.refundsCents) : '–' }}</td>
                <td class="px-2 py-2 text-right font-bold">{{ adminUsd(p.netCents) }}</td>
                <td class="px-2 py-2 text-right">{{ p.payments }}</td>
              </tr>
            </tbody>
            <tfoot v-if="k">
              <tr class="border-t-2 border-border font-extrabold tabular-nums">
                <td class="px-2 py-2">Total</td>
                <td class="px-2 py-2 text-right">{{ adminUsd(k.subscriptionCents) }}</td>
                <td class="px-2 py-2 text-right">{{ adminUsd(k.creditsCents) }}</td>
                <td class="px-2 py-2 text-right">{{ k.refundsCents ? adminUsd(-k.refundsCents) : '–' }}</td>
                <td class="px-2 py-2 text-right">{{ adminUsd(k.netCents) }}</td>
                <td class="px-2 py-2 text-right">{{ k.payments }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <button v-if="rows.length > 14" type="button" class="mt-3 text-xs font-bold text-primary hover:underline" @click="showAllRows = !showAllRows">{{ showAllRows ? 'Show fewer' : `Show all ${rows.length}` }}</button>
      </DashCard>

      <div class="space-y-6">
        <DashCard title="Sales by plan" subtitle="In this period. Credits count towards the plan the customer was on.">
          <table class="w-full text-sm">
            <thead><tr class="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground"><th class="py-2 font-bold">Plan</th><th class="py-2 text-right font-bold">Plans</th><th class="py-2 text-right font-bold">Credits</th><th class="py-2 text-right font-bold">Share</th></tr></thead>
            <tbody>
              <tr v-for="p in data?.byPlan.filter(x => x.plan)" :key="p.plan!" class="border-t border-border tabular-nums">
                <td class="py-2 font-semibold">{{ planName(p.plan) }}</td>
                <td class="py-2 text-right">{{ adminUsd(p.subscriptionCents) }}</td>
                <td class="py-2 text-right">{{ adminUsd(p.creditsCents) }}</td>
                <td class="py-2 text-right text-muted-foreground">{{ pctText(ratio(p.subscriptionCents + p.creditsCents, planTotal), 0) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="data && !data.byPlan.some(x => x.plan)" class="py-6 text-center text-sm text-muted-foreground">No sales in this period.</p>
        </DashCard>

        <DashCard title="Subscribers by plan" subtitle="Right now, whatever period is picked.">
          <table class="w-full text-sm">
            <thead><tr class="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground"><th class="py-2 font-bold">Plan</th><th class="py-2 text-right font-bold">Subscribers</th><th class="py-2 text-right font-bold">On trial</th><th class="py-2 text-right font-bold">MRR</th></tr></thead>
            <tbody>
              <tr v-for="p in data?.snapshot.byPlan" :key="`${p.plan}/${p.cycle}`" class="border-t border-border tabular-nums">
                <td class="py-2 font-semibold">{{ planName(p.plan) }} <span class="text-xs font-medium text-muted-foreground">{{ p.cycle }}</span></td>
                <td class="py-2 text-right">{{ p.active + p.pastDue }}</td>
                <td class="py-2 text-right">{{ p.trialing }}</td>
                <td class="py-2 text-right font-semibold">{{ adminUsdShort(p.mrrCents) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="data && !data.snapshot.byPlan.length" class="py-6 text-center text-sm text-muted-foreground">No subscribers yet.</p>
        </DashCard>

        <!-- The "Modules" rows above, split by module and size. -->
        <AdminModuleSizes :report="data?.snapshot.modules" money />
      </div>
    </div>

    <DashCard class="mt-6" title="Top customers" subtitle="Who paid the most in this period, after refunds.">
      <ol class="divide-y divide-border text-sm">
        <li v-for="(c, i) in data?.topCustomers" :key="c.id" class="flex items-center gap-3 py-2.5">
          <span class="w-5 shrink-0 text-xs font-bold text-muted-foreground">{{ i + 1 }}</span>
          <NuxtLink :to="`/admin/customers/${c.id}`" class="min-w-0 flex-1 truncate font-semibold hover:text-primary">{{ c.name || c.email }}</NuxtLink>
          <span class="hidden shrink-0 text-xs text-muted-foreground sm:block">{{ planName(c.plan) }} · {{ c.payments }} {{ c.payments === 1 ? 'payment' : 'payments' }}</span>
          <span class="w-24 shrink-0 text-right font-bold tabular-nums">{{ adminUsd(c.netCents) }}</span>
        </li>
      </ol>
      <p v-if="data && !data.topCustomers.length" class="py-6 text-center text-sm text-muted-foreground">No sales in this period.</p>
    </DashCard>

    <section id="payments" class="mt-8 scroll-mt-24">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-base font-extrabold tracking-tight">Payments in this period</h2>
        <div class="inline-flex rounded-full border border-border bg-white p-1" role="group" aria-label="Show">
          <button v-for="t in paymentTabs" :key="t.id" type="button" class="h-8 rounded-full px-3 text-xs font-bold transition" :class="paymentType === t.id ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'" :aria-pressed="paymentType === t.id" @click="paymentType = t.id">{{ t.label }}</button>
        </div>
      </div>
      <AdminTable :loading="paymentsStatus === 'pending'" :empty="!payments?.rows.length" :error="paymentsError ? apiErrorMessage(paymentsError) : null" empty-text="Nothing in this period.">
        <template #head><tr><th>Date</th><th>Customer</th><th>Type</th><th>What</th><th>Invoice</th><th class="num">Amount</th></tr></template>
        <tr v-for="p in payments?.rows" :key="p.id">
          <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(p.createdAt) }}</td>
          <td class="max-w-56"><NuxtLink :to="`/admin/customers/${p.userId}`" class="block truncate font-semibold hover:text-primary">{{ p.name || p.email }}</NuxtLink></td>
          <td><AdminBadge :tone="paymentLabels[p.type].tone">{{ paymentLabels[p.type].label }}</AdminBadge></td>
          <td class="text-muted-foreground">{{ p.detail || planName(p.plan) }}</td>
          <td class="whitespace-nowrap text-xs text-muted-foreground">{{ p.invoiceNumber ?? '–' }}</td>
          <td class="num font-bold" :class="p.type === 'refunded' ? 'text-amber-700' : p.type === 'payment_failed' ? 'text-rose-700' : ''">{{ p.type === 'payment_failed' ? adminUsd(p.amountCents) : paymentAmount(p) }}</td>
        </tr>
      </AdminTable>
      <AdminPager v-if="payments" v-model:page="page" :page-size="payments.pageSize" :total="payments.total" />
    </section>
  </div>
</template>
