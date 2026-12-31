<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Customers — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const billing = computed(() => can('billing.view'))

const typed = ref('')
const search = ref('')
const plan = ref('')
const status = ref('')
const sort = ref('newest')
const page = ref(1)

// Wait until typing stops before asking the server.
let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { search.value = v.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch([search, plan, status, sort], () => { page.value = 1 })

const query = computed(() => ({
  q: search.value || undefined, plan: plan.value || undefined, status: status.value || undefined, sort: sort.value, page: page.value, pageSize: 25
}))
const { data, status: state, error } = useLazyFetch<AdminPage<AdminCustomerRow>>('/api/admin/customers', { query })

const filtered = computed(() => !!(search.value || plan.value || status.value))
function clear() {
  typed.value = ''
  search.value = ''
  plan.value = ''
  status.value = ''
}

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
</script>

<template>
  <div>
    <AdminPageHeader title="Customers" description="Everyone with an account. Open a customer to see their plan, payments and articles." />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search customers</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="typed" type="search" maxlength="100" placeholder="Search by email, name or website" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <select v-model="plan" :class="select" aria-label="Plan">
        <option value="">All plans</option>
        <option v-for="(p, id) in PLANS" :key="id" :value="id">{{ p.name }}</option>
      </select>
      <select v-model="status" :class="select" aria-label="Status">
        <option value="">All statuses</option>
        <option value="active">Active (paying)</option>
        <option value="trialing">Free trial</option>
        <option value="past_due">Payment failed</option>
        <option value="canceling">Set to cancel</option>
        <option value="canceled">Canceled</option>
        <option value="free">Free (no plan)</option>
        <option value="suspended">Suspended</option>
      </select>
      <select v-model="sort" :class="select" aria-label="Sort by">
        <option value="newest">Newest first</option>
        <option value="last_seen">Last seen</option>
        <option v-if="billing" value="spend">Most paid</option>
        <option value="renewal">Next renewal</option>
      </select>
      <button v-if="filtered" type="button" class="h-10 px-2 text-sm font-bold text-primary hover:underline" @click="clear">Clear</button>
    </div>

    <AdminTable :loading="state === 'pending'" :empty="!data?.rows.length" :error="error ? apiErrorMessage(error) : null" :empty-text="filtered ? 'No customers match.' : 'No customers yet.'">
      <template #head>
        <tr><th>Customer</th><th>Plan</th><th>Status</th><th>Signed up</th><th>Last seen</th><th class="num">Sites</th><th class="num">Articles</th><th v-if="billing" class="num">Paid</th></tr>
      </template>
      <tr v-for="c in data?.rows" :key="c.id">
        <td class="max-w-72">
          <NuxtLink :to="`/admin/customers/${c.id}`" class="block hover:text-primary">
            <span class="block truncate font-bold">{{ c.name || c.email }}</span>
            <span v-if="c.name" class="block truncate text-xs text-muted-foreground">{{ c.email }}</span>
          </NuxtLink>
        </td>
        <td :class="c.modules && c.status !== 'free' ? 'min-w-44' : 'whitespace-nowrap'">
          <template v-if="c.status === 'free'"><span class="text-muted-foreground">–</span></template>
          <!-- An account sold in modules shows the modules it holds, with their sizes. -->
          <template v-else>{{ planOrModules(c) }} <span class="text-xs text-muted-foreground">{{ c.cycle }}</span></template>
        </td>
        <td><AdminBadge :tone="accountBadge(c).tone">{{ accountBadge(c).label }}</AdminBadge></td>
        <td class="whitespace-nowrap text-muted-foreground">{{ fmtDate(c.createdAt) }}</td>
        <td class="whitespace-nowrap text-muted-foreground">{{ fmtDate(c.lastSeenAt) }}</td>
        <td class="num">{{ c.sites }}</td>
        <td class="num">{{ c.articles }}</td>
        <td v-if="billing" class="num font-bold">{{ c.paidCents ? adminUsd(c.paidCents - (c.refundedCents ?? 0)) : '–' }}</td>
      </tr>
    </AdminTable>
    <AdminPager v-if="data" v-model:page="page" :page-size="data.pageSize" :total="data.total" />
  </div>
</template>
