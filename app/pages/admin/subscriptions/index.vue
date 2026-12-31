<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Subscriptions — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { staff, can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('subscriptions.manage'))
const money = computed(() => can('revenue.view'))

const STATUSES = ['active', 'trialing', 'past_due', 'canceling', 'canceled'] as const
type Status = typeof STATUSES[number]
const fromLink = String(route.query.status ?? '')

const typed = ref('')
const search = ref('')
const plan = ref('')
const cycle = ref('')
const status = ref<Status | ''>((STATUSES as readonly string[]).includes(fromLink) ? fromLink as Status : '')
const sort = ref('renewal')
const page = ref(1)

let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { search.value = v.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch([search, plan, cycle, status, sort], () => { page.value = 1 })

const query = computed(() => ({
  scope: 'subscriptions', q: search.value || undefined, plan: plan.value || undefined, cycle: cycle.value || undefined,
  status: status.value || undefined, sort: sort.value, page: page.value, pageSize: 25
}))
const { data, status: state, error, refresh } = useLazyFetch<AdminPage<AdminCustomerRow>>('/api/admin/customers', { query })

// The counts on the chips come with the overview, which every staff role may read.
const r = useAdminRange()
const { data: overview, refresh: refreshCounts } = useLazyFetch<AdminOverview>('/api/admin/overview', { query: r.query })
const snap = computed(() => overview.value?.snapshot)
const chips = computed(() => [
  { id: '' as const, label: 'All', n: null },
  { id: 'active' as const, label: 'Active', n: snap.value?.active },
  { id: 'trialing' as const, label: 'Free trial', n: snap.value?.trialing },
  { id: 'past_due' as const, label: 'Payment failed', n: snap.value?.pastDue },
  { id: 'canceling' as const, label: 'Set to cancel', n: snap.value?.canceling },
  { id: 'canceled' as const, label: 'Canceled', n: snap.value?.canceled }
])

/** The date that matters most for a plan, and what it means. */
function nextDate(c: AdminCustomerRow): { label: string; date: string | null; tone: string } {
  if (c.status === 'canceled') return { label: 'Ended', date: c.periodEnd, tone: 'text-muted-foreground' }
  if (c.status === 'past_due') return { label: 'Cancels if unpaid', date: c.graceUntil ?? c.periodEnd, tone: 'text-rose-700' }
  if (c.cancelAtPeriodEnd) return { label: 'Ends', date: c.periodEnd, tone: 'text-amber-700' }
  if (c.status === 'trialing') return { label: 'Trial ends', date: c.trialEnd ?? c.periodEnd, tone: '' }
  // A smaller plan that waits for the renewal: until then the customer keeps the plan they paid for.
  if (c.pendingPlan) return { label: `Renews as ${planName(c.pendingPlan)}`, date: c.periodEnd, tone: 'text-amber-700' }
  // The same for an account sold in modules: a module removed or set a size smaller (the Plan column says which).
  if (c.pendingModules) return { label: 'Renews with a change', date: c.periodEnd, tone: 'text-amber-700' }
  return { label: 'Renews', date: c.periodEnd, tone: '' }
}
const running = (c: AdminCustomerRow) => c.status === 'active' || c.status === 'trialing' || c.status === 'past_due'

const target = ref<AdminCustomerRow | null>(null)
const action = ref<AdminAction | null>(null)
function open(c: AdminCustomerRow, a: AdminAction) {
  target.value = c
  action.value = a
}
function done(message: string) {
  say(message)
  refresh()
  refreshCounts()
  refreshMomentum()
}

// The two boxes at the top: the income that may come (trials) and the income that is here (paying plans).
const { data: momentum, status: momentumState, error: momentumError, refresh: refreshMomentum } = useLazyFetch<AdminMomentum>('/api/admin/subscriptions/momentum')
const list = ref<HTMLElement | null>(null)
function show(s: Status) {
  status.value = s
  list.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary'
</script>

<template>
  <div>
    <AdminPageHeader title="Subscriptions" description="What is coming, what is here, and every plan: who is paying, who is on a free trial, and who is about to leave." />

    <AdminSubscriptionTabs />

    <AdminSubscriptionMomentum :data="momentum" :money="money" :loading="momentumState === 'pending'" :error="momentumError ? apiErrorMessage(momentumError) : null" @retry="refreshMomentum()" @show="show" />

    <!-- The accounts behind the "Modules" rows of the two boxes: which modules they hold, at which sizes. -->
    <AdminModuleSizes v-if="momentum" class="mb-6" :report="momentum.modules" :money="money" />

    <div ref="list" class="mb-3 flex scroll-mt-24 flex-wrap gap-1.5" role="group" aria-label="Status">
      <button
        v-for="c in chips"
        :key="c.id"
        type="button"
        class="inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition"
        :class="status === c.id ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground hover:text-foreground'"
        :aria-pressed="status === c.id"
        @click="status = c.id"
      >
        {{ c.label }}
        <span v-if="c.n !== null && c.n !== undefined" class="rounded-full px-1.5 text-[11px] tabular-nums" :class="status === c.id ? 'bg-white/20' : 'bg-muted'">{{ c.n }}</span>
      </button>
    </div>

    <p v-if="staff?.billingProvider === 'stripe' && data?.rows.some(c => c.provider !== 'stripe')" class="mb-3 text-xs text-muted-foreground">
      Plans marked <b>Test</b> were not paid through Stripe (test or manually added accounts). They are listed here, but left out of the two boxes and the counts above, and of MRR.
    </p>

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search subscriptions</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="typed" type="search" maxlength="100" placeholder="Search by email, name or website" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <select v-model="plan" :class="select" aria-label="Plan">
        <option value="">All plans</option>
        <option v-for="(p, id) in PLANS" :key="id" :value="id">{{ p.name }}</option>
      </select>
      <select v-model="cycle" :class="select" aria-label="Billing">
        <option value="">Monthly and yearly</option>
        <option value="monthly">Monthly</option>
        <option value="yearly">Yearly</option>
      </select>
      <select v-model="sort" :class="select" aria-label="Sort by">
        <option value="renewal">Next renewal</option>
        <option value="newest">Newest customers</option>
        <option v-if="can('billing.view')" value="spend">Most paid</option>
        <option value="last_seen">Last seen</option>
      </select>
    </div>

    <AdminTable :loading="state === 'pending'" :empty="!data?.rows.length" :error="error ? apiErrorMessage(error) : null" empty-text="No subscriptions match.">
      <template #head>
        <tr><th>Customer</th><th>Plan</th><th>Status</th><th>Next date</th><th>Card</th><th v-if="money" class="num">MRR</th><th v-if="manage"><span class="sr-only">Actions</span></th></tr>
      </template>
      <tr v-for="c in data?.rows" :key="c.id">
        <td class="max-w-64">
          <NuxtLink :to="`/admin/customers/${c.id}`" class="block hover:text-primary">
            <span class="block truncate font-bold">{{ c.name || c.email }}</span>
            <span v-if="c.name" class="block truncate text-xs text-muted-foreground">{{ c.email }}</span>
          </NuxtLink>
        </td>
        <td :class="c.modules ? 'min-w-44' : 'whitespace-nowrap'">
          <!-- An account sold in modules shows what it holds, and under it what it will hold from its renewal. -->
          {{ planOrModules(c) }} <span class="text-xs text-muted-foreground">{{ c.cycle }}</span>
          <span v-if="c.pendingModules" class="block text-xs text-amber-700">From the renewal: {{ c.pendingModules }}</span>
          <AdminBadge v-if="staff?.billingProvider === 'stripe' && c.provider !== 'stripe'" class="ml-1" title="Not paid through Stripe: a test or manually added plan. Not counted in MRR when real payments are on.">Test</AdminBadge>
        </td>
        <td><AdminBadge :tone="accountBadge(c).tone">{{ accountBadge(c).label }}</AdminBadge></td>
        <td class="whitespace-nowrap" :class="nextDate(c).tone">
          <span class="block text-xs text-muted-foreground">{{ nextDate(c).label }}</span>
          <span class="font-semibold">{{ fmtDate(nextDate(c).date) }}</span>
        </td>
        <td class="whitespace-nowrap text-muted-foreground">{{ cardText(c.card) }}</td>
        <td v-if="money" class="num font-bold">{{ c.mrrCents === null ? '–' : adminUsd(c.mrrCents) }}</td>
        <td v-if="manage" class="whitespace-nowrap text-right">
          <template v-if="running(c)">
            <!-- An account sold in modules has no single plan to change. "Move a module down" is on its own page, which knows the websites and people on each module. -->
            <button v-if="!c.modules" type="button" :class="rowButton" @click="open(c, 'plan')">Change plan</button>
            <NuxtLink v-else :to="`/admin/customers/${c.id}`" :class="[rowButton, 'inline-block']">Modules</NuxtLink>
            <button v-if="c.status === 'trialing'" type="button" class="ml-1.5" :class="rowButton" @click="open(c, 'trial')">Extend trial</button>
            <button type="button" class="ml-1.5" :class="[rowButton, c.cancelAtPeriodEnd ? '' : 'hover:!border-rose-300 hover:!text-rose-700']" @click="open(c, 'cancel')">{{ c.cancelAtPeriodEnd ? 'Keep / cancel' : 'Cancel' }}</button>
          </template>
          <span v-else class="text-xs text-muted-foreground">No running plan</span>
        </td>
      </tr>
    </AdminTable>
    <AdminPager v-if="data" v-model:page="page" :page-size="data.pageSize" :total="data.total" />

    <AdminCustomerActions v-if="target" v-model:action="action" :customer="target" @done="done" />
  </div>
</template>
