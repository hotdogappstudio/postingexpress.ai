<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Overview — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

import type { ShareBarRow } from '~/components/admin/ShareBars.vue'

const { can } = useStaff()
const { say } = useAdminNotice()
const r = useAdminRange()
const { data, status, error, refresh } = useLazyFetch<AdminOverview>('/api/admin/overview', { query: r.query })
const loading = computed(() => status.value === 'pending' && !data.value)

const money = computed(() => can('revenue.view'))
const k = computed(() => data.value?.kpis)
const prev = computed(() => data.value?.previousKpis)
const snap = computed(() => data.value?.snapshot)
const vs = computed(() => (data.value ? `vs ${fmtRange(data.value.previous)}` : ''))

/** Change against the period before, for a number picked out of the KPIs. */
const change = (pick: (kpis: AdminKpis) => number | undefined) => {
  if (!k.value || !prev.value) return undefined
  const cur = pick(k.value)
  const before = pick(prev.value)
  return cur === undefined || before === undefined ? undefined : pctChange(cur, before)
}

const count = (n: number, word: string) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`
// Every paid AI and data call in the period, failed ones included (see the Costs page for the detail).
const aiCost = computed(() => k.value?.aiCostUsd ?? 0)
const margin = computed(() => {
  const net = k.value?.revenue?.netCents
  return net ? ratio(net - aiCost.value * 100, net) : null
})
const conversion = computed(() => (k.value ? ratio(k.value.trialsConverted, k.value.trialsStarted) : null))
const failRate = computed(() => (k.value ? ratio(k.value.articlesFailed, k.value.articlesFailed + k.value.articlesWritten) : null))

const chart = computed(() => {
  const s = data.value?.series ?? []
  const bucket = data.value?.bucket ?? 'day'
  return {
    labels: s.map(p => bucketLabel(p.bucket, bucket)),
    titles: s.map(p => bucketLabel(p.bucket, bucket, true)),
    series: [
      { name: 'New plans', color: '#6c47ff', values: s.map(p => p.newCents) },
      { name: 'Renewals', color: '#b9a6ff', values: s.map(p => p.renewalCents) },
      { name: 'Credits (pay as you go)', color: '#fbbf24', values: s.map(p => p.creditsCents) }
    ]
  }
})

// ---- Customers by country: the 11 main markets always, the rest folded into one line until opened.
const otherOpen = ref(false)
const box = computed(() => data.value?.countries ?? null)
const countryRows = computed<ShareBarRow[]>(() => {
  const b = box.value
  if (!b) return []
  const line = (r: CountryRow, extra: Partial<ShareBarRow> = {}): ShareBarRow => ({
    key: r.code || 'unknown', label: r.name, value: r.accounts, muted: !r.accounts,
    detail: r.accounts ? `${r.paying.toLocaleString('en')} paying · ${r.newAccounts.toLocaleString('en')} new in this period` : undefined,
    ...extra
  })
  const others = otherOpen.value
    ? b.other.map(r => line(r, { color: '#b9a6ff' }))
    : [line(sumCountryRows(b.other, b.other.length ? `Other countries (${b.other.length})` : 'Other countries'), { color: '#b9a6ff' })]
  return [...b.main.map(r => line(r)), ...others, line(b.unknown, { color: '#a1a1aa', muted: true })]
})

// ---- One-off, super admins only: give websites scanned before categories existed their category.
const countrySubtitle = computed(() => (box.value && data.value
  ? `All ${box.value.total.toLocaleString('en')} accounts today. "New" counts sign-ups in ${fmtRange(data.value.range)}.`
  : ''))
const filling = ref(false)
async function fillCategories() {
  filling.value = true
  try {
    const res = await $fetch<{ done: number; failed: number; left: number }>('/api/admin/insights/categories', { method: 'POST' })
    const failed = res.failed ? `, ${res.failed} could not be read` : ''
    say(`${res.done} ${res.done === 1 ? 'website' : 'websites'} filled in${failed}. ${res.left ? `${res.left} still to do.` : 'All done.'}`)
    await refresh()
  } catch (err) {
    say(apiErrorMessage(err))
  } finally {
    filling.value = false
  }
}

// Things that need someone's attention today, whatever period is picked.
const alerts = computed(() => {
  const out: { text: string; to: string; cta: string }[] = []
  if (!snap.value) return out
  if (snap.value.pastDue && can('subscriptions.view')) {
    out.push({ text: `${snap.value.pastDue} ${snap.value.pastDue === 1 ? 'plan has' : 'plans have'} a failed payment and will be canceled if the card is not fixed.`, to: '/admin/subscriptions?status=past_due', cta: 'See them' })
  }
  const cc = data.value?.costCheck
  if (cc?.over) {
    out.push({ text: `${cc.over} ${cc.over === 1 ? 'customer has' : 'customers have'} cost more than ${Math.round(COST_SHARE * 100)}% of what they pay this month.`, to: '/admin/costs?state=over#budget', cta: 'See who' })
  }
  if (k.value?.articlesFailed && can('articles.view')) {
    out.push({ text: `${k.value.articlesFailed} ${k.value.articlesFailed === 1 ? 'article' : 'articles'} failed to write in this period.`, to: '/admin/articles?status=failed', cta: 'Review' })
  }
  return out
})
</script>

<template>
  <div>
    <AdminPageHeader title="Overview" description="How the business is doing: visits, sales, subscribers and the articles being generated.">
      <AdminRangePicker grouping />
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>

    <div v-for="a in alerts" :key="a.to" class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p class="flex items-center gap-2 font-semibold"><AppIcon name="alert" class="h-4 w-4 shrink-0" />{{ a.text }}</p>
      <NuxtLink :to="a.to" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100">{{ a.cta }}</NuxtLink>
    </div>

    <div v-if="data?.sitesWithoutCategory" class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
      <p class="flex items-center gap-2 font-semibold"><AppIcon name="grid" class="h-4 w-4 shrink-0" />{{ data.sitesWithoutCategory }} scanned {{ data.sitesWithoutCategory === 1 ? 'website has' : 'websites have' }} no business category yet. Filling them in costs well under one cent each.</p>
      <button type="button" :disabled="filling" class="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-60" @click="fillCategories">
        <span v-if="filling" class="h-3 w-3 animate-spin rounded-full border-2 border-sky-300 border-t-sky-800" />{{ filling ? 'Working…' : `Fill in ${Math.min(20, data.sitesWithoutCategory)} now` }}
      </button>
    </div>

    <!-- The trend first: visits, sign-ups, trials and plan sales against the period before -->
    <AdminTrendCard class="mb-3" :trend="data?.trend" :range="data?.range" :previous="data?.previous" :money="money" :loading="loading" />

    <!-- Money: only for roles that may see company revenue -->
    <section v-if="money" class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Revenue">
      <AdminKpiCard label="Net revenue" icon="trend" :value="adminUsdShort(k?.revenue?.netCents)" :change="change(x => x.revenue?.netCents)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="MRR (monthly recurring)" icon="refresh" :value="adminUsdShort(snap?.mrrCents)" :hint="snap?.mrrCents ? `${adminUsdShort(snap.mrrCents * 12)} a year` : 'right now'" :loading="loading" />
      <AdminKpiCard label="Plan payments" icon="card" :value="adminUsdShort(k?.revenue?.subscriptionCents)" :change="change(x => x.revenue?.subscriptionCents)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="Credits (pay as you go)" icon="wallet" tone="bg-amber-100 text-amber-800" :value="adminUsdShort(k?.revenue?.creditsCents)" :change="change(x => x.revenue?.creditsCents)" :hint="vs" :loading="loading" />
    </section>

    <section class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Customers">
      <AdminKpiCard label="New sign-ups" icon="user" tone="bg-sky-100 text-sky-800" :value="(k?.signups ?? 0).toLocaleString('en')" :change="change(x => x.signups)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="New paying customers" icon="star" tone="bg-emerald-100 text-emerald-800" :value="(k?.newPaying ?? 0).toLocaleString('en')" :change="change(x => x.newPaying)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="Trials started" icon="hourglass" tone="bg-sky-100 text-sky-800" :value="(k?.trialsStarted ?? 0).toLocaleString('en')" :hint="conversion === null ? 'none in this period' : `${pctText(conversion, 0)} have paid since`" :loading="loading" />
      <AdminKpiCard label="Cancellations" icon="x" tone="bg-rose-100 text-rose-800" good-when="down" :value="(k?.cancellations ?? 0).toLocaleString('en')" :change="change(x => x.cancellations)" :hint="k ? `${k.churnedPaid} were paying` : ''" :loading="loading" />
    </section>

    <section class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Product">
      <AdminKpiCard label="Articles written" icon="pen" tone="bg-fuchsia-100 text-fuchsia-800" :value="(k?.articlesWritten ?? 0).toLocaleString('en')" :change="change(x => x.articlesWritten)" :hint="vs" :loading="loading" />
      <AdminKpiCard label="Articles failed" icon="alert" tone="bg-rose-100 text-rose-800" good-when="down" :value="(k?.articlesFailed ?? 0).toLocaleString('en')" :hint="failRate === null ? '' : `${pctText(failRate, 0)} of attempts`" :loading="loading" />
      <AdminKpiCard label="AI cost" icon="bolt" tone="bg-amber-100 text-amber-800" good-when="down" :value="adminCost(aiCost)" :change="change(x => x.aiCostUsd)" :hint="k ? `${count(k.scans, 'scan')}, ${count(k.articlesWritten + k.articlesFailed, 'article')}` : ''" :loading="loading" />
      <AdminKpiCard v-if="money" label="Margin after AI cost" icon="chart" :value="pctText(margin, 0)" hint="net revenue minus AI cost" :loading="loading" />
      <AdminKpiCard v-else label="Articles published" icon="check" tone="bg-emerald-100 text-emerald-800" :value="(k?.articlesPublished ?? 0).toLocaleString('en')" :change="change(x => x.articlesPublished)" :hint="vs" :loading="loading" />
    </section>

    <div class="mt-6 grid gap-6 lg:grid-cols-3">
      <DashCard v-if="money" class="lg:col-span-2" title="Revenue" :subtitle="data ? `${fmtRange(data.range)}, ${ADMIN_BUCKET_LABELS[data.bucket].toLowerCase()}. Before refunds.` : ''">
        <template #action><NuxtLink to="/admin/sales" class="text-xs font-bold text-primary hover:underline">Open sales report</NuxtLink></template>
        <AdminBarChart v-bind="chart" :format="adminUsdShort" label="Revenue per period, split into new plans, renewals and credits" />
      </DashCard>

      <DashCard title="Subscribers right now" :class="money ? '' : 'lg:col-span-3'">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm" :class="money ? '' : 'sm:grid-cols-5'">
          <div><dt class="text-xs font-semibold text-muted-foreground">Paying</dt><dd class="text-xl font-extrabold tabular-nums">{{ snap?.active ?? '–' }}</dd></div>
          <div><dt class="text-xs font-semibold text-muted-foreground">On free trial</dt><dd class="text-xl font-extrabold tabular-nums">{{ snap?.trialing ?? '–' }}</dd></div>
          <div><dt class="text-xs font-semibold text-muted-foreground">Payment failed</dt><dd class="text-xl font-extrabold tabular-nums" :class="snap?.pastDue ? 'text-rose-700' : ''">{{ snap?.pastDue ?? '–' }}</dd></div>
          <div><dt class="text-xs font-semibold text-muted-foreground">Set to cancel</dt><dd class="text-xl font-extrabold tabular-nums" :class="snap?.canceling ? 'text-amber-700' : ''">{{ snap?.canceling ?? '–' }}</dd></div>
          <div><dt class="text-xs font-semibold text-muted-foreground">Free accounts</dt><dd class="text-xl font-extrabold tabular-nums">{{ snap?.free ?? '–' }}</dd></div>
        </dl>
        <table v-if="snap?.byPlan.length" class="mt-4 w-full border-t border-border text-sm">
          <caption class="sr-only">Subscribers by plan</caption>
          <thead><tr class="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground"><th class="py-2 font-bold">Plan</th><th class="py-2 text-right font-bold">Subscribers</th><th class="py-2 text-right font-bold">Trial</th><th v-if="money" class="py-2 text-right font-bold">MRR</th></tr></thead>
          <tbody>
            <tr v-for="p in snap.byPlan" :key="`${p.plan}/${p.cycle}`" class="border-t border-border">
              <td class="py-2 font-semibold">{{ planName(p.plan) }} <span class="text-xs font-medium text-muted-foreground">{{ p.cycle }}</span></td>
              <td class="py-2 text-right tabular-nums">{{ p.active + p.pastDue }}</td>
              <td class="py-2 text-right tabular-nums">{{ p.trialing }}</td>
              <td v-if="money" class="py-2 text-right font-semibold tabular-nums">{{ adminUsdShort(p.mrrCents) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="money && snap?.atRiskMrrCents" class="mt-3 text-xs font-semibold text-amber-800">{{ adminUsdShort(snap.atRiskMrrCents) }} of MRR is at risk (failed payments and plans set to cancel).</p>
      </DashCard>
    </div>

    <DashCard v-if="box" class="mt-6" title="Customers by country" :subtitle="countrySubtitle">
      <template #action><NuxtLink to="/admin/customers" class="text-xs font-bold text-primary hover:underline">All customers</NuxtLink></template>
      <AdminShareBars :rows="countryRows" columns label="Customer accounts by country" />
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
        <p><span class="font-bold text-foreground">{{ box.confirmed.toLocaleString('en') }}</span> confirmed by the customer, <span class="font-bold text-foreground">{{ box.estimated.toLocaleString('en') }}</span> estimated from where they signed up, <span class="font-bold text-foreground">{{ box.unknown.accounts.toLocaleString('en') }}</span> not known yet.</p>
        <button v-if="box.other.length" type="button" class="font-bold text-primary hover:underline" :aria-expanded="otherOpen" @click="otherOpen = !otherOpen">{{ otherOpen ? 'Group the other countries' : `Show the ${box.other.length} other ${box.other.length === 1 ? 'country' : 'countries'}` }}</button>
      </div>
    </DashCard>

    <div class="mt-6 grid gap-6 lg:grid-cols-2">
      <DashCard v-if="money" title="Latest payments">
        <template #action><NuxtLink to="/admin/sales#payments" class="text-xs font-bold text-primary hover:underline">All payments</NuxtLink></template>
        <ul class="divide-y divide-border text-sm">
          <li v-for="p in data?.recentPayments" :key="p.id" class="flex items-center gap-3 py-2.5">
            <AdminBadge :tone="paymentLabels[p.type].tone">{{ paymentLabels[p.type].label }}</AdminBadge>
            <NuxtLink :to="`/admin/customers/${p.userId}`" class="min-w-0 flex-1 truncate font-semibold hover:text-primary">{{ p.name || p.email }}</NuxtLink>
            <span class="hidden shrink-0 text-xs text-muted-foreground sm:block">{{ fmtDate(p.createdAt) }}</span>
            <span class="w-20 shrink-0 text-right font-bold tabular-nums" :class="p.type === 'refunded' ? 'text-amber-700' : p.type === 'payment_failed' ? 'text-rose-700 line-through' : ''">{{ p.type === 'payment_failed' ? adminUsd(p.amountCents) : paymentAmount(p) }}</span>
          </li>
        </ul>
        <p v-if="data && !data.recentPayments.length" class="py-6 text-center text-sm text-muted-foreground">No payments yet.</p>
      </DashCard>

      <DashCard v-if="can('customers.view')" title="Newest customers" :class="money ? '' : 'lg:col-span-2'">
        <template #action><NuxtLink to="/admin/customers" class="text-xs font-bold text-primary hover:underline">All customers</NuxtLink></template>
        <ul class="divide-y divide-border text-sm">
          <li v-for="c in data?.recentSignups" :key="c.id" class="flex items-center gap-3 py-2.5">
            <NuxtLink :to="`/admin/customers/${c.id}`" class="min-w-0 flex-1 hover:text-primary">
              <span class="block truncate font-semibold">{{ c.name || c.email }}</span>
              <span v-if="c.name" class="block truncate text-xs text-muted-foreground">{{ c.email }}</span>
            </NuxtLink>
            <AdminBadge :tone="accountBadge(c).tone">{{ accountBadge(c).label }}</AdminBadge>
            <span class="w-24 shrink-0 text-right text-xs text-muted-foreground">{{ fmtDate(c.createdAt) }}</span>
          </li>
        </ul>
        <p v-if="data && !data.recentSignups.length" class="py-6 text-center text-sm text-muted-foreground">No customers yet.</p>
      </DashCard>
    </div>
  </div>
</template>
