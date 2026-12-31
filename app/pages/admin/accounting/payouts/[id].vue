<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Payout — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const page = ref(1)
const query = computed(() => ({ page: page.value, pageSize: 50 }))
const { data, status, error, refresh } = useLazyFetch<AdminPayoutDetail>(() => `/api/admin/accounting/payouts/${route.params.id}`, { query })

const p = computed(() => data.value?.payout)
const b = computed(() => p.value?.breakdown ?? null)
const money = (amount: number | null | undefined) => adminMoney(amount, p.value?.currency ?? 'usd')
const minus = (amount: number | null | undefined) => (amount ? money(-amount) : '–')
const bank = computed(() => [p.value?.bankName, p.value?.bankLast4 ? `·· ${p.value.bankLast4}` : ''].filter(Boolean).join(' ') || '–')
// Stripe's lines should add up to the payout exactly. When they do not, the copy is not complete yet: say so, do not hide it.
const gap = computed(() => (p.value && b.value ? p.value.amount - b.value.net : 0))
const what = (row: AdminLedgerRow) => row.payment?.detail || (row.payment?.plan ? `${planName(row.payment.plan)} plan` : '') || row.description || '–'
</script>

<template>
  <div>
    <NuxtLink to="/admin/accounting" class="mb-3 inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-primary">
      <AppIcon name="chevron" class="h-3.5 w-3.5 rotate-180" />Accounting
    </NuxtLink>

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>
    <p v-else-if="!p" class="py-16 text-center text-sm text-muted-foreground">{{ status === 'pending' ? 'Loading…' : 'Payout not found.' }}</p>

    <template v-if="p && data">
      <AdminPageHeader :title="`Payout of ${money(p.amount)}`" :description="`Sent ${fmtDateTime(p.createdAt)}. ${p.status === 'paid' ? 'Arrived' : 'Expected'} at the bank on ${fmtDay(p.arrivalDate)}.`">
        <AdminBadge :tone="payoutStatus(p.status).tone">{{ payoutStatus(p.status).label }}</AdminBadge>
        <a :href="stripeDashboardUrl('payouts', p.id, p.livemode)" target="_blank" rel="noopener noreferrer" class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50">
          Open in Stripe<AppIcon name="external" class="h-3.5 w-3.5 text-primary" />
        </a>
      </AdminPageHeader>

      <p v-if="p.failureMessage" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
        This payout did not reach the bank: {{ p.failureMessage }} The money went back to the Stripe balance.
      </p>

      <div class="grid gap-4 lg:grid-cols-2">
        <DashCard title="What it is made of" :subtitle="b ? `${b.lines.toLocaleString('en')} ${b.lines === 1 ? 'line' : 'lines'} in Stripe's ledger` : ''">
          <dl v-if="b" class="text-sm tabular-nums">
            <div class="flex justify-between gap-4 py-1.5"><dt>Charged to customers (gross)</dt><dd class="font-semibold">{{ money(b.gross) }}</dd></div>
            <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Refunds</dt><dd>{{ minus(b.refunds) }}</dd></div>
            <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Disputes</dt><dd>{{ minus(b.disputes) }}</dd></div>
            <div class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Stripe fees</dt><dd>{{ minus(b.fees) }}</dd></div>
            <div v-if="b.other" class="flex justify-between gap-4 py-1.5"><dt class="text-muted-foreground">Other adjustments by Stripe</dt><dd>{{ money(b.other) }}</dd></div>
            <div class="flex justify-between gap-4 border-t-2 border-border py-2 font-extrabold"><dt>Reaches the bank</dt><dd>{{ money(p.amount) }}</dd></div>
          </dl>
          <p v-else class="text-sm text-muted-foreground">
            {{ p.automatic
              ? 'The lines inside this payout have not been copied from Stripe yet. They follow with the next hourly run, or press "Sync now" on the Accounting page.'
              : 'This payout was made by hand in Stripe. Stripe does not say which payments are inside one of those, so there is no breakdown.' }}
          </p>
          <p v-if="gap" class="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            The lines copied so far add up to {{ money(b?.net) }}, {{ money(Math.abs(gap)) }} {{ gap > 0 ? 'less' : 'more' }} than the payout. The copy from Stripe is probably not complete yet.
          </p>
        </DashCard>

        <DashCard title="Details">
          <dl class="space-y-2 text-sm">
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Bank account</dt><dd class="font-semibold">{{ bank }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Sent</dt><dd class="font-semibold">{{ fmtDateTime(p.createdAt) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ p.status === 'paid' ? 'Arrived' : 'Expected' }} at the bank</dt><dd class="font-semibold">{{ fmtDay(p.arrivalDate) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Currency</dt><dd class="font-semibold uppercase">{{ p.currency }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Started</dt><dd class="font-semibold">{{ p.automatic ? 'By Stripe, on its schedule' : 'By hand in Stripe' }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Stripe ID (on the bank statement)</dt><dd class="font-mono text-xs">{{ p.id }}</dd></div>
          </dl>
        </DashCard>
      </div>

      <h2 class="mb-3 mt-8 text-sm font-extrabold">Every line in this payout</h2>
      <AdminTable :loading="status === 'pending'" :empty="!data.lines.rows.length" empty-text="No lines are known for this payout.">
        <template #head><tr><th>Date</th><th>Customer</th><th>Type</th><th>What</th><th>Invoice</th><th class="num">Gross</th><th class="num">Stripe fee</th><th class="num">Net</th></tr></template>
        <tr v-for="x in data.lines.rows" :key="x.id">
          <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(x.createdAt) }}</td>
          <td class="max-w-48">
            <NuxtLink v-if="x.userId" :to="`/admin/customers/${x.userId}`" class="block truncate font-semibold hover:text-primary">{{ x.name || x.email }}</NuxtLink>
            <span v-else class="text-muted-foreground">–</span>
          </td>
          <td><AdminBadge :tone="ledgerKinds[x.kind].tone">{{ ledgerKinds[x.kind].label }}</AdminBadge></td>
          <td class="max-w-64 truncate text-muted-foreground" :title="what(x)">{{ what(x) }}</td>
          <td class="whitespace-nowrap text-xs text-muted-foreground">{{ x.payment?.invoiceNumber ?? '–' }}</td>
          <td class="num" :class="x.amount < 0 ? 'text-amber-700' : ''">{{ adminMoney(x.amount, x.currency) }}</td>
          <td class="num text-muted-foreground">{{ x.fee ? adminMoney(-x.fee, x.currency) : '–' }}</td>
          <td class="num font-bold">{{ adminMoney(x.net, x.currency) }}</td>
        </tr>
      </AdminTable>
      <AdminPager v-model:page="page" :page-size="data.lines.pageSize" :total="data.lines.total" />
      <p class="mt-2 text-xs text-muted-foreground">To refund a payment or send its receipt again, find it under Transactions on the Accounting page, or open the customer.</p>
    </template>
  </div>
</template>
