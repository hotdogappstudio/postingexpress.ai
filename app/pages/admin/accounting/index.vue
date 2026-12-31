<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Accounting — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const router = useRouter()
const { can } = useStaff()
const { say } = useAdminNotice()
const r = useAdminRange()
const period = computed(() => ({ from: r.query.value.from, to: r.query.value.to, tz: r.query.value.tz }))

// ---------- The period's money ----------
const { data, status, error, refresh } = useLazyFetch<AdminAccounting>('/api/admin/accounting', { query: period })
const loading = computed(() => status.value === 'pending' && !data.value)

// Stripe pays out in our bank's currency. With more than one, the figures are shown one currency at a time: they cannot be added up.
const picked = ref('')
const currencies = computed(() => [...new Set([
  ...(data.value?.totals ?? []).map(x => x.currency), ...(data.value?.balance ?? []).map(x => x.currency), ...(data.value?.inTransit ?? []).map(x => x.currency)
])])
const currency = computed(() => (currencies.value.includes(picked.value) ? picked.value : currencies.value[0] ?? 'usd'))
const t = computed(() => data.value?.totals.find(x => x.currency === currency.value))
const inStripe = computed(() => data.value?.balance?.find(x => x.currency === currency.value))
const moving = computed(() => data.value?.inTransit.find(x => x.currency === currency.value))
const money = (amount: number | null | undefined) => adminMoney(amount, currency.value)
/** A cost: shown with a minus, or as a dash when there was none. */
const minus = (amount: number | null | undefined, cur = currency.value) => (amount ? adminMoney(-amount, cur) : '–')
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
const feeShare = computed(() => (t.value ? ratio(t.value.fees, t.value.gross) : null))
const failedPayouts = computed(() => (data.value?.totals ?? []).reduce((n, x) => n + x.failedPayouts, 0))

// ---------- Payouts, transactions, disputes ----------
const TABS = ['payouts', 'transactions', 'disputes'] as const
type Tab = typeof TABS[number]
const linked = String(route.query.tab ?? '')
const tab = ref<Tab>((TABS as readonly string[]).includes(linked) ? linked as Tab : 'payouts')
watch(tab, v => router.replace({ query: { ...route.query, tab: v === 'payouts' ? undefined : v } }))

const payoutPage = ref(1)
const payoutQuery = computed(() => ({ ...period.value, page: payoutPage.value, pageSize: 25 }))
const { data: payouts, status: payoutsStatus, error: payoutsError, refresh: refreshPayouts } = useLazyFetch<AdminPage<AdminPayout>>('/api/admin/accounting/payouts', { query: payoutQuery })

const KINDS = [
  { id: 'all', label: 'Everything' }, { id: 'payments', label: 'Payments' }, { id: 'refunds', label: 'Refunds and disputes' }, { id: 'other', label: 'Stripe fees and adjustments' }
] as const
const kind = ref<typeof KINDS[number]['id']>('all')
const typed = ref('')
const search = ref('')
const txnPage = ref(1)
let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { search.value = v.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch([kind, search, () => period.value.from, () => period.value.to], () => { txnPage.value = 1 })
watch([() => period.value.from, () => period.value.to], () => { payoutPage.value = 1 })
const txnQuery = computed(() => ({ ...period.value, kind: kind.value, q: search.value || undefined, page: txnPage.value, pageSize: 25 }))
const { data: txns, status: txnsStatus, error: txnsError, refresh: refreshTxns } = useLazyFetch<AdminPage<AdminLedgerRow>>('/api/admin/accounting/transactions', { query: txnQuery })

const { data: disputes, status: disputesStatus, error: disputesError, refresh: refreshDisputes } = useLazyFetch<AdminDispute[]>('/api/admin/accounting/disputes')

const tabs = computed(() => [
  { id: 'payouts' as const, label: 'Payouts to the bank', n: payouts.value?.total ?? null },
  { id: 'transactions' as const, label: 'Transactions', n: txns.value?.total ?? null },
  { id: 'disputes' as const, label: 'Disputes', n: disputes.value?.length ?? null }
])
const refreshAll = () => Promise.all([refresh(), refreshPayouts(), refreshTxns(), refreshDisputes()])

// ---------- Copy from Stripe now ----------
const syncing = ref(false)
const syncError = ref('')
/** `quiet`: run after something we did ourselves (a refund), so only the lists change and nothing is announced. */
async function sync(quiet = false) {
  if (syncing.value) return
  syncing.value = true
  syncError.value = ''
  try {
    const res = await $fetch<AdminLedgerSync>('/api/admin/accounting/sync', { method: 'POST' })
    await refreshAll()
    if (!quiet) say(res.more ? 'Copied part of the history from Stripe. Press Sync now again to carry on.' : 'Up to date with Stripe.')
  } catch (err) {
    if (quiet) await refreshAll()
    else syncError.value = apiErrorMessage(err)
  } finally {
    syncing.value = false
  }
}

// ---------- What staff can do on one payment ----------
const target = ref<AdminCustomerDetail | null>(null)
const action = ref<AdminAction | null>(null)
const payment = ref<AdminPayment | null>(null)
const resend = ref<AdminPayment | null>(null)
const opening = ref('')
const rowError = ref('')
let doing: 'refund' | 'credits' | null = null
/** The refund and credit pop-ups need the account as it is right now (its plan, what it holds), so it is loaded first. */
async function open(row: AdminLedgerRow, what: 'refund' | 'credits') {
  if (!row.userId || opening.value) return
  opening.value = `${row.id}:${what}`
  rowError.value = ''
  try {
    target.value = await $fetch<AdminCustomerDetail>(`/api/admin/customers/${row.userId}`)
    payment.value = what === 'refund' ? row.payment : null
    doing = what
    action.value = what
  } catch (err) {
    rowError.value = apiErrorMessage(err)
  } finally {
    opening.value = ''
  }
}
function done(message: string) {
  say(message)
  // Stripe writes a refund into its ledger at once. Copying it now shows it here without waiting for the hourly run.
  if (doing === 'refund') sync(true)
}

const exportHref = (what: 'transactions' | 'payouts') => `/api/admin/accounting/export?${new URLSearchParams({ ...period.value, what })}`
const what = (row: AdminLedgerRow) => row.payment?.detail || (row.payment?.plan ? `${planName(row.payment.plan)} plan` : '') || row.description || '–'
const bank = (p: AdminPayout) => [p.bankName, p.bankLast4 ? `·· ${p.bankLast4}` : ''].filter(Boolean).join(' ') || '–'
const overdue = (d: AdminDispute) => disputeNeedsAnswer(d.status) && !!d.evidenceDueAt && new Date(d.evidenceDueAt).getTime() < Date.now()

const pill = 'inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-60'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50'
</script>

<template>
  <div>
    <AdminPageHeader title="Accounting" description="What happened to the money after customers paid: what Stripe kept in fees, what went back in refunds, and what reached our bank account.">
      <template v-if="data?.connected">
        <select v-if="currencies.length > 1" v-model="picked" class="h-10 rounded-full border border-border bg-white px-3 text-sm font-bold uppercase outline-none focus:border-primary" aria-label="Currency">
          <option v-for="c in currencies" :key="c" :value="c">{{ c }}</option>
        </select>
        <AdminRangePicker />
        <button type="button" :class="pill" :disabled="syncing" @click="sync()">
          <AppIcon name="refresh" class="h-4 w-4 text-primary" :class="syncing ? 'animate-spin' : ''" />{{ syncing ? 'Copying from Stripe…' : 'Sync now' }}
        </button>
      </template>
    </AdminPageHeader>

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>

    <!-- Simulated payments: nothing ever reaches Stripe, so there are no fees or payouts to show. -->
    <DashCard v-if="data && !data.connected" title="Accounting starts with real payments">
      <p class="max-w-2xl text-sm text-muted-foreground">
        Payouts, Stripe fees and disputes only exist for real card payments. This site is in test mode (simulated payments), so there is nothing to show yet.
        Once Stripe is switched on (<span class="font-mono text-xs">NUXT_BILLING_PROVIDER=stripe</span> with a Stripe key), this page fills in by itself within the hour.
      </p>
      <p class="mt-3 text-sm text-muted-foreground">What customers paid in test mode is on <NuxtLink to="/admin/sales" class="font-bold text-primary hover:underline">Sales</NuxtLink>.</p>
    </DashCard>

    <template v-else>
      <p v-if="syncError" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ syncError }}</p>
      <p v-if="data && !data.livemode" class="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
        The Stripe key is a test key: these payouts and fees are Stripe's test records, not real money.
      </p>
      <p v-if="data?.catchingUp" class="mb-4 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <b>The first copy from Stripe has not finished.</b> Older payments and payouts may be missing until it has. It carries on by itself every hour; "Sync now" speeds it up.
      </p>
      <p v-if="data?.disputesToAnswer" role="alert" class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
        {{ count(data.disputesToAnswer, 'dispute') }} {{ data.disputesToAnswer === 1 ? 'waits' : 'wait' }} for our answer. Without one before the deadline, the money is lost.
        <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="tab = 'disputes'">Show</button>
      </p>
      <p v-if="failedPayouts" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
        {{ count(failedPayouts, 'payout') }} in this period did not reach the bank. The money went back to the Stripe balance: check the bank details in Stripe.
      </p>

      <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Accounting figures">
        <AdminKpiCard label="Charged to customers (gross)" icon="card" :value="money(t?.gross ?? 0)" :hint="t ? count(t.payments, 'payment') : 'before fees and refunds'" :loading="loading" />
        <AdminKpiCard label="Refunds" icon="refresh" tone="bg-amber-100 text-amber-800" :value="minus(t?.refunds)" :hint="t?.refundCount ? count(t.refundCount, 'refund') : ''" :loading="loading" />
        <AdminKpiCard label="Stripe fees" icon="report" tone="bg-zinc-100 text-zinc-700" :value="minus(t?.fees)" :hint="feeShare === null ? '' : `${pctText(feeShare)} of what was charged`" :loading="loading" />
        <AdminKpiCard label="Net (after fees and refunds)" icon="trend" tone="bg-emerald-100 text-emerald-800" :value="money(t?.net ?? 0)" hint="what is left for us" :loading="loading" />
        <AdminKpiCard label="Sent to the bank" icon="wallet" tone="bg-emerald-100 text-emerald-800" :value="money(t?.paidOut ?? 0)" :hint="t ? `${count(t.payouts, 'payout')} in this period` : ''" :loading="loading" />
        <AdminKpiCard label="On the way to the bank" icon="clock" tone="bg-sky-100 text-sky-800" :value="money(moving?.amount ?? 0)" :hint="moving?.nextArrival ? `next arrives ${fmtDay(moving.nextArrival, false)}` : 'right now'" :loading="loading" />
        <AdminKpiCard label="Still in Stripe" icon="lock" :value="data?.balance ? money((inStripe?.available ?? 0) + (inStripe?.pending ?? 0)) : '–'" :hint="data?.balance ? `${money(inStripe?.available ?? 0)} ready, ${money(inStripe?.pending ?? 0)} held` : 'Stripe could not be asked just now'" :loading="loading" />
        <AdminKpiCard label="Disputes" icon="alert" tone="bg-rose-100 text-rose-800" :value="minus(t?.disputes)" :hint="data?.disputesToAnswer ? `${data.disputesToAnswer} to answer` : 'taken back by banks'" :loading="loading" />
      </section>

      <DashCard class="mt-6" title="How this period adds up" :subtitle="data ? `${fmtRange(data.range)}. Payments and refunds count on the day they were made, payouts on the day they were sent.` : ''">
        <template #action>
          <p v-if="data?.syncedAt" class="text-xs text-muted-foreground">Copied from Stripe {{ fmtDateTime(data.syncedAt) }}</p>
        </template>
        <dl class="max-w-xl text-sm tabular-nums">
          <div class="flex justify-between gap-4 py-1.5"><dt>Charged to customers</dt><dd class="font-semibold">{{ money(t?.gross ?? 0) }}</dd></div>
          <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Refunds</dt><dd>{{ minus(t?.refunds) }}</dd></div>
          <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Disputes</dt><dd>{{ minus(t?.disputes) }}</dd></div>
          <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Stripe fees</dt><dd>{{ minus(t?.fees) }}</dd></div>
          <div v-if="t?.other" class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Other adjustments by Stripe</dt><dd>{{ money(t.other) }}</dd></div>
          <div class="flex justify-between gap-4 border-t-2 border-border py-2 font-extrabold"><dt>Net: what is left for us</dt><dd>{{ money(t?.net ?? 0) }}</dd></div>
          <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Sent to the bank in this period</dt><dd>{{ money(t?.paidOut ?? 0) }}</dd></div>
        </dl>
        <p class="mt-3 max-w-xl text-xs text-muted-foreground">
          Net and "sent to the bank" rarely match for one period: Stripe holds each payment for a few days before paying it out, so money earned at the end of a period reaches the bank in the next one.
        </p>
      </DashCard>

      <div class="mb-4 mt-8 flex flex-wrap items-end justify-between gap-3 border-b border-border">
        <div class="flex gap-1 overflow-x-auto overflow-y-hidden" role="tablist">
          <button
            v-for="x in tabs"
            :key="x.id"
            type="button"
            role="tab"
            :aria-selected="tab === x.id"
            class="-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-bold transition"
            :class="tab === x.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'"
            @click="tab = x.id"
          >
            {{ x.label }} <span v-if="x.n" class="ml-0.5 text-xs font-semibold tabular-nums opacity-70">{{ x.n.toLocaleString('en') }}</span>
          </button>
        </div>
        <div v-if="can('revenue.export') && tab !== 'disputes'" class="pb-2">
          <a :href="exportHref(tab)" download class="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-xs font-bold hover:border-primary/50"><AppIcon name="download" class="h-4 w-4 text-primary" />Export {{ tab }} (CSV)</a>
        </div>
      </div>

      <!-- Payouts -->
      <section v-if="tab === 'payouts'" aria-label="Payouts to the bank">
        <AdminTable :loading="payoutsStatus === 'pending'" :empty="!payouts?.rows.length" :error="payoutsError ? apiErrorMessage(payoutsError) : null" empty-text="No payout was sent in this period.">
          <template #head><tr><th>Sent</th><th>At the bank</th><th>Status</th><th>Bank account</th><th class="num">Charged (gross)</th><th class="num">Refunds and disputes</th><th class="num">Stripe fees</th><th class="num">Reaches the bank</th><th><span class="sr-only">Details</span></th></tr></template>
          <tr v-for="p in payouts?.rows" :key="p.id">
            <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(p.createdAt) }}</td>
            <td class="whitespace-nowrap font-semibold">{{ fmtDay(p.arrivalDate) }}</td>
            <td>
              <AdminBadge :tone="payoutStatus(p.status).tone">{{ payoutStatus(p.status).label }}</AdminBadge>
              <span v-if="p.failureMessage" class="mt-0.5 block max-w-56 truncate text-xs text-rose-700" :title="p.failureMessage">{{ p.failureMessage }}</span>
            </td>
            <td class="whitespace-nowrap text-muted-foreground">{{ bank(p) }}</td>
            <template v-if="p.breakdown">
              <td class="num">{{ adminMoney(p.breakdown.gross, p.currency) }}</td>
              <td class="num" :class="p.breakdown.refunds + p.breakdown.disputes ? 'text-amber-700' : 'text-muted-foreground'">{{ minus(p.breakdown.refunds + p.breakdown.disputes, p.currency) }}</td>
              <td class="num text-muted-foreground">{{ minus(p.breakdown.fees, p.currency) }}</td>
            </template>
            <td v-else colspan="3" class="text-right text-xs text-muted-foreground">{{ p.automatic ? 'Not copied from Stripe yet' : 'Made by hand in Stripe: no breakdown' }}</td>
            <td class="num font-bold">{{ adminMoney(p.amount, p.currency) }}</td>
            <td class="text-right"><NuxtLink :to="`/admin/accounting/payouts/${p.id}`" :class="rowButton">What is in it</NuxtLink></td>
          </tr>
        </AdminTable>
        <AdminPager v-if="payouts" v-model:page="payoutPage" :page-size="payouts.pageSize" :total="payouts.total" />
        <p class="mt-2 text-xs text-muted-foreground">"Reaches the bank" is the amount on the bank statement. Open a payout to see every payment, refund and fee inside it.</p>
      </section>

      <!-- Transactions -->
      <section v-else-if="tab === 'transactions'" aria-label="Transactions">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <label class="relative min-w-56 flex-1 sm:max-w-sm">
            <span class="sr-only">Search transactions</span>
            <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <input v-model="typed" type="search" maxlength="100" placeholder="Search by customer, email or invoice number" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
          </label>
          <div class="inline-flex flex-wrap rounded-full border border-border bg-white p-1" role="group" aria-label="Show">
            <button v-for="k in KINDS" :key="k.id" type="button" class="h-8 rounded-full px-3 text-xs font-bold transition" :class="kind === k.id ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'" :aria-pressed="kind === k.id" @click="kind = k.id">{{ k.label }}</button>
          </div>
        </div>
        <p v-if="rowError" role="alert" class="mb-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ rowError }}</p>
        <AdminTable :loading="txnsStatus === 'pending'" :empty="!txns?.rows.length" :error="txnsError ? apiErrorMessage(txnsError) : null" :empty-text="search ? 'Nothing matches this search in this period.' : 'Nothing in this period.'">
          <template #head><tr><th>Date</th><th>Customer</th><th>Type</th><th>What</th><th>Invoice</th><th class="num">Gross</th><th class="num">Stripe fee</th><th class="num">Net</th><th>Paid out</th><th><span class="sr-only">Actions</span></th></tr></template>
          <tr v-for="x in txns?.rows" :key="x.id">
            <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(x.createdAt) }}</td>
            <td class="max-w-48">
              <NuxtLink v-if="x.userId" :to="`/admin/customers/${x.userId}`" class="block truncate font-semibold hover:text-primary">{{ x.name || x.email }}</NuxtLink>
              <span v-else class="text-muted-foreground">–</span>
            </td>
            <td><AdminBadge :tone="ledgerKinds[x.kind].tone">{{ ledgerKinds[x.kind].label }}</AdminBadge></td>
            <td class="max-w-56 truncate text-muted-foreground" :title="what(x)">{{ what(x) }}</td>
            <td class="whitespace-nowrap text-xs text-muted-foreground">{{ x.payment?.invoiceNumber ?? '–' }}</td>
            <td class="num" :class="x.amount < 0 ? 'text-amber-700' : ''">{{ adminMoney(x.amount, x.currency) }}</td>
            <td class="num text-muted-foreground">{{ minus(x.fee, x.currency) }}</td>
            <td class="num font-bold">{{ adminMoney(x.net, x.currency) }}</td>
            <td class="whitespace-nowrap">
              <NuxtLink v-if="x.payoutId" :to="`/admin/accounting/payouts/${x.payoutId}`" class="font-semibold hover:text-primary hover:underline" :title="x.payoutStatus ? payoutStatus(x.payoutStatus).label : ''">{{ x.payoutArrival ? fmtDay(x.payoutArrival, false) : 'Payout' }}</NuxtLink>
              <span v-else class="text-xs text-muted-foreground">Not yet</span>
            </td>
            <td class="whitespace-nowrap text-right">
              <div v-if="x.kind === 'payment'" class="inline-flex gap-1.5">
                <template v-if="x.payment">
                  <button v-if="can('refunds.issue') && x.payment.refundable" type="button" :class="[rowButton, 'hover:!border-rose-300 hover:!text-rose-700']" :disabled="!!opening" @click="open(x, 'refund')">{{ opening === `${x.id}:refund` ? '…' : 'Refund' }}</button>
                  <button v-if="can('invoices.resend') && x.payment.viaStripe" type="button" :class="rowButton" @click="resend = x.payment">Send receipt</button>
                  <a v-if="can('billing.view') && x.payment.viaStripe" :href="`/api/admin/payments/${x.payment.id}/invoice`" download :class="rowButton">Invoice PDF</a>
                </template>
                <button v-if="can('credits.adjust') && x.userId" type="button" :class="rowButton" :disabled="!!opening" @click="open(x, 'credits')">{{ opening === `${x.id}:credits` ? '…' : 'Credits' }}</button>
              </div>
            </td>
          </tr>
        </AdminTable>
        <AdminPager v-if="txns" v-model:page="txnPage" :page-size="txns.pageSize" :total="txns.total" />
        <p class="mt-2 text-xs text-muted-foreground">Amounts are as Stripe booked them, in the currency it pays out in. Times are in your own time zone. Payout lines themselves are under "Payouts to the bank".</p>
      </section>

      <!-- Disputes -->
      <section v-else aria-label="Disputes">
        <AdminTable :loading="disputesStatus === 'pending'" :empty="!disputes?.length" :error="disputesError ? apiErrorMessage(disputesError) : null" empty-text="No disputes. A dispute is when a customer's bank asks for a payment back.">
          <template #head><tr><th>Opened</th><th>Customer</th><th>Invoice</th><th class="num">Amount</th><th>Reason</th><th>Status</th><th>Answer by</th><th><span class="sr-only">Stripe</span></th></tr></template>
          <tr v-for="d in disputes" :key="d.id">
            <td class="whitespace-nowrap text-muted-foreground">{{ fmtDate(d.createdAt) }}</td>
            <td class="max-w-48">
              <NuxtLink v-if="d.userId" :to="`/admin/customers/${d.userId}`" class="block truncate font-semibold hover:text-primary">{{ d.name || d.email }}</NuxtLink>
              <span v-else class="text-muted-foreground">–</span>
            </td>
            <td class="whitespace-nowrap text-xs text-muted-foreground">{{ d.invoiceNumber ?? '–' }}</td>
            <td class="num font-bold">{{ adminMoney(d.amount, d.currency) }}</td>
            <td class="text-muted-foreground">{{ disputeReason(d.reason) }}</td>
            <td><AdminBadge :tone="disputeStatus(d.status).tone">{{ disputeStatus(d.status).label }}</AdminBadge></td>
            <td class="whitespace-nowrap" :class="disputeNeedsAnswer(d.status) ? 'font-bold text-rose-700' : 'text-muted-foreground'">{{ d.evidenceDueAt ? fmtDateTime(d.evidenceDueAt) : '–' }}<span v-if="overdue(d)"> (passed)</span></td>
            <td class="text-right"><a :href="stripeDashboardUrl('disputes', d.id, d.livemode)" target="_blank" rel="noopener noreferrer" :class="[rowButton, 'inline-flex items-center gap-1']">Open in Stripe<AppIcon name="external" class="h-3 w-3" /></a></td>
          </tr>
        </AdminTable>
        <p class="mt-2 text-xs text-muted-foreground">Every dispute, whatever period is picked. The answer and its evidence are sent in Stripe itself. A dispute's amount is in the currency the customer paid in.</p>
      </section>
    </template>

    <AdminCustomerActions v-if="target" v-model:action="action" :customer="target.customer" :credits="target.credits" :payment="payment" @done="done" />
    <AdminInvoiceResend :payment="resend" @close="resend = null" @done="say" />
  </div>
</template>
