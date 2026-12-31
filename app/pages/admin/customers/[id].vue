<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Customer — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { staff, can } = useStaff()
const { say } = useAdminNotice()

const { data, status, error, refresh } = useLazyFetch<AdminCustomerDetail>(() => `/api/admin/customers/${route.params.id}`)
const c = computed(() => data.value?.customer)
const badge = computed(() => (c.value ? accountBadge(c.value) : null))
const running = computed(() => !!c.value && ['active', 'trialing', 'past_due'].includes(c.value.status))

const tabs = computed(() => [
  { id: 'overview', label: 'Overview', n: null },
  ...(data.value?.payments ? [{ id: 'billing', label: 'Billing', n: data.value.payments.length }] : []),
  ...(data.value?.articles ? [{ id: 'articles', label: 'Articles', n: data.value.articles.length }] : []),
  { id: 'activity', label: 'Staff activity', n: data.value?.activity.length ?? null }
])
const tab = ref('overview')

const action = ref<AdminAction | null>(null)
const payment = ref<AdminPayment | null>(null)
function refund(p: AdminPayment) {
  payment.value = p
  action.value = 'refund'
}
function done(message: string) {
  say(message)
  refresh()
}
/** The payment whose receipt is being sent again. */
const resend = ref<AdminPayment | null>(null)
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary'

// ---------- Staff remarks: notes about this customer, for the team only ----------
const remarkText = ref('')
const remarkBusy = ref(false)
const remarkError = ref('')
const remarkLeft = computed(() => STAFF_REMARK_MAX - remarkText.value.length)
async function addRemark() {
  const body = remarkText.value.trim()
  if (!body) { remarkError.value = 'Please write the remark first.'; return }
  if (!data.value || remarkBusy.value) return
  remarkBusy.value = true
  remarkError.value = ''
  try {
    const added = await $fetch<AdminRemark>(`/api/admin/customers/${route.params.id}/remarks`, { method: 'POST', body: { body } })
    data.value = { ...data.value, remarks: [added, ...data.value.remarks] }
    remarkText.value = ''
    say('Remark saved.')
  } catch (err) {
    remarkError.value = apiErrorMessage(err)
  } finally {
    remarkBusy.value = false
  }
}
const remarkToDelete = ref<AdminRemark | null>(null)
const deleteBusy = ref(false)
const deleteError = ref('')
function askDeleteRemark(r: AdminRemark) {
  deleteError.value = ''
  remarkToDelete.value = r
}
async function deleteRemark() {
  const r = remarkToDelete.value
  if (!r || !data.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try {
    await $fetch(`/api/admin/customers/${route.params.id}/remarks/${r.id}`, { method: 'DELETE' })
    remarkToDelete.value = null
    // Reloads the page's data, so the deletion also shows under "Staff activity".
    done('Remark deleted.')
  } catch (err) {
    deleteError.value = apiErrorMessage(err)
  } finally {
    deleteBusy.value = false
  }
}

const nextDate = computed(() => {
  const x = c.value
  if (!x || x.status === 'free') return null
  if (x.status === 'canceled') return { label: 'Ended', date: x.periodEnd }
  if (x.status === 'past_due') return { label: 'Will be canceled if unpaid by', date: x.graceUntil ?? x.periodEnd }
  if (x.cancelAtPeriodEnd) return { label: 'Ends on', date: x.periodEnd }
  if (x.status === 'trialing') return { label: 'Trial ends', date: x.trialEnd ?? x.periodEnd }
  // A smaller plan the customer (or staff) asked for: it starts at the renewal, until then they keep what they paid for.
  if (x.pendingPlan) return { label: `Renews as ${planName(x.pendingPlan)} on`, date: x.periodEnd }
  // The same for an account sold in modules: what it holds from that day is listed under the modules.
  if (x.pendingModules) return { label: 'Renews with a change on', date: x.periodEnd }
  return { label: 'Renews on', date: x.periodEnd }
})

// ---------- An account sold in modules ----------
const modules = computed(() => data.value?.modules ?? null)
/**
 * Why "Move a module down" is not offered right now, or '' when it is. A move down waits for the renewal, so it
 * needs a paid plan that will be renewed (the server checks the same, see moveDownTarget).
 */
const moveDownWhyNot = computed(() => {
  const x = c.value
  if (!x || !modules.value) return ''
  if (x.status === 'trialing') return 'During the free trial the customer can pick a smaller size themselves, and it starts at once.'
  if (x.status === 'past_due') return 'A module can be moved down once the failed payment has gone through.'
  if (x.status !== 'active') return 'There is no running plan.'
  if (x.cancelAtPeriodEnd) return 'The plan is set to end, so there is no renewal for a smaller size to start at.'
  return ''
})
const useText = (n: number, limit: number, one: string, many: string) => `${n} of ${limit} ${limit === 1 ? one : many}`
const comingText = (coming: AdminCustomerModule['coming']) => (coming === 'removed' ? 'Removed at the renewal' : coming ? `Changes to ${PLANS[coming].name} at the renewal` : '')
const LOGIN_NAMES: Record<string, string> = { email: 'Email and password', google: 'Google', facebook: 'Facebook', linkedin_oidc: 'LinkedIn' }
const loginName = (id: string) => LOGIN_NAMES[id] ?? id.replace(/^custom:/, '').replace(/^\w/, ch => ch.toUpperCase())
const monthLabel = (m: string) => new Date(`${m.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const costMonth = computed(() => (data.value?.cost ? monthLabel(data.value.cost.month) : ''))
// Newest first, and only the months in which something was spent.
const costHistory = computed(() => [...(data.value?.cost?.history ?? [])].reverse().filter(h => h.totalCostUsd > 0))
const articleCount = (s: string) => data.value?.usage.articlesByStatus[s] ?? 0

const button = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50 hover:text-primary'
const dt = 'text-xs font-semibold text-muted-foreground'

// The country the customer chose wins; where they signed up from is only an estimate.
const place = computed(() => {
  const i = data.value?.insights
  if (i?.country) return { name: countryName(i.country), confirmed: true }
  return i?.signupCountry ? { name: countryName(i.signupCountry), confirmed: false } : null
})
const signupPlace = computed(() => (data.value?.insights.signupCountry ? countryName(data.value.insights.signupCountry) : ''))
/** Under a website's address: what kind of business it is and the country it serves, as far as we know. */
const siteLine = (s: AdminCustomerDetail['sites'][number]) => [
  s.category ? siteCategoryLabel(s.category) : 'No category yet',
  s.sellingModel ? sellingModelLabel(s.sellingModel) : '',
  s.country ? 'serves ' + countryName(s.country) : 'country not asked yet'
].filter(Boolean).join(' · ')
</script>

<template>
  <div>
    <NuxtLink to="/admin/customers" class="mb-3 inline-flex items-center gap-1 text-sm font-bold text-muted-foreground hover:text-primary">
      <AppIcon name="chevron" class="h-4 w-4 rotate-90" />Customers
    </NuxtLink>

    <p v-if="error" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm font-semibold text-rose-800">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!data" class="py-20 text-center text-sm text-muted-foreground">{{ status === 'pending' ? 'Loading…' : '' }}</p>

    <template v-else-if="c && badge">
      <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <h1 class="flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight">
            <span class="truncate">{{ c.name || c.email }}</span>
            <AdminBadge :tone="badge.tone">{{ badge.label }}</AdminBadge>
          </h1>
          <p class="mt-1 text-sm text-muted-foreground">
            <template v-if="c.name"><a :href="`mailto:${c.email}`" class="hover:text-primary hover:underline">{{ c.email }}</a> · </template>Customer since {{ fmtDate(c.createdAt) }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <template v-if="can('subscriptions.manage') && running">
            <!-- An account sold in modules has no single plan to change: staff can only move one of its modules down. -->
            <button v-if="!modules" type="button" :class="button" @click="action = 'plan'">Change plan</button>
            <button v-else-if="!moveDownWhyNot" type="button" :class="button" @click="action = 'module_down'">Move a module down</button>
            <button v-if="c.status === 'trialing'" type="button" :class="button" @click="action = 'trial'">Extend trial</button>
            <button type="button" :class="button" @click="action = 'cancel'">{{ c.cancelAtPeriodEnd ? 'Keep or cancel plan' : 'Cancel plan' }}</button>
          </template>
          <button v-if="can('credits.adjust')" type="button" :class="button" @click="action = 'credits'">Credits</button>
          <button v-if="can('customers.suspend')" type="button" :class="[button, c.suspended ? '' : 'hover:!border-rose-300 hover:!text-rose-700']" @click="action = 'suspend'">{{ c.suspended ? 'Lift suspension' : 'Suspend' }}</button>
        </div>
      </div>

      <p v-if="data.suspension" class="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
        <b>Suspended on {{ fmtDate(data.suspension.at) }}.</b> {{ data.suspension.reason }}
      </p>

      <div class="mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border" role="tablist">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          class="-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-bold transition"
          :class="tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'"
          @click="tab = t.id"
        >
          {{ t.label }} <span v-if="t.n" class="ml-0.5 text-xs font-semibold tabular-nums opacity-70">{{ t.n }}</span>
        </button>
      </div>

      <!-- Overview -->
      <div v-if="tab === 'overview'" class="grid gap-5 lg:grid-cols-3">
        <DashCard class="lg:col-span-3" title="Staff remarks" subtitle="Notes about this customer, for the team only. The customer never sees them.">
          <form novalidate @submit.prevent="addRemark">
            <label for="remark-box" class="sr-only">Write a remark</label>
            <textarea
              id="remark-box"
              v-model="remarkText"
              rows="3"
              :maxlength="STAFF_REMARK_MAX"
              placeholder="Write a remark, for example: asked for an invoice in HKD, call back after the trial."
              class="block w-full resize-y rounded-2xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary"
              @keydown.ctrl.enter.prevent="addRemark"
              @keydown.meta.enter.prevent="addRemark"
            />
            <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-muted-foreground" :class="remarkLeft < 100 ? 'font-semibold text-amber-700' : ''">
                <template v-if="remarkLeft < 100">{{ remarkLeft }} characters left.</template>
                <template v-else>Saved with your name and the time.</template>
              </p>
              <button type="submit" class="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50" :disabled="remarkBusy || !remarkText.trim()">
                <span v-if="remarkBusy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Add remark
              </button>
            </div>
            <p v-if="remarkError" role="alert" class="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ remarkError }}</p>
          </form>

          <ul v-if="data.remarks.length" class="mt-4 divide-y divide-border border-t border-border text-sm">
            <li v-for="r in data.remarks" :key="r.id" class="py-3">
              <p class="whitespace-pre-line [overflow-wrap:anywhere]">{{ r.body }}</p>
              <p class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span>{{ r.author }}{{ r.role ? ` (${STAFF_ROLES[r.role].label})` : '' }} · {{ fmtDateTime(r.createdAt) }}</span>
                <button v-if="r.canDelete" type="button" class="font-bold hover:text-rose-700 hover:underline" @click="askDeleteRemark(r)">Delete</button>
              </p>
            </li>
          </ul>
          <p v-else class="mt-3 text-sm text-muted-foreground">No remarks yet.</p>
        </DashCard>

        <DashCard title="Plan">
          <!-- Sold in modules: each module with its size, and the websites and people on it against what the size allows. -->
          <template v-if="modules && c.status !== 'free'">
            <p class="text-2xl font-extrabold tracking-tight">Modules <span class="text-sm font-semibold text-muted-foreground">{{ c.cycle }}</span></p>
            <ul class="mt-3 space-y-2 text-sm">
              <li v-for="p in modules.parts" :key="p.module" class="rounded-2xl bg-muted/50 px-3 py-2">
                <p class="flex items-baseline justify-between gap-3">
                  <b>{{ p.name }}</b>
                  <span class="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{{ adminUsdShort(p.monthlyCents) }} a month</span>
                </p>
                <!-- Social Publish works on the websites of AI Content, so only its people are its own. -->
                <p class="mt-0.5 text-xs text-muted-foreground">
                  <template v-if="p.module !== 'social'"><span :title="p.sites.join(', ')">{{ useText(p.sites.length, p.siteLimit, 'website', 'websites') }}</span> · </template><span :title="p.people.join(', ')">{{ useText(p.people.length, p.seatLimit, 'seat', 'seats') }} in use</span>
                </p>
                <p v-if="p.coming" class="mt-1 text-xs font-bold text-amber-800">{{ comingText(p.coming) }}</p>
              </li>
            </ul>
            <p v-if="modules.waiting" class="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              From {{ fmtDate(modules.waiting.from) }} the account holds {{ modules.waiting.name }}, at a list price of {{ adminUsdShort(modules.waiting.monthlyCents) }} a month. Until then it keeps what it paid for.
            </p>
            <p v-if="moveDownWhyNot && can('subscriptions.manage') && running" class="mt-2 text-xs text-muted-foreground">A module cannot be moved down right now. {{ moveDownWhyNot }}</p>
          </template>
          <p v-else class="text-2xl font-extrabold tracking-tight">{{ c.status === 'free' ? 'No plan' : planName(c.plan) }} <span v-if="c.status !== 'free'" class="text-sm font-semibold text-muted-foreground">{{ c.cycle }}</span></p>
          <dl class="mt-3 space-y-2 text-sm">
            <div v-if="modules && running" class="flex justify-between gap-3"><dt :class="dt">Price per month, before any discount</dt><dd class="font-semibold tabular-nums">{{ adminUsd(modules.monthlyCents) }}</dd></div>
            <div v-if="nextDate" class="flex justify-between gap-3"><dt :class="dt">{{ nextDate.label }}</dt><dd class="font-semibold">{{ fmtDate(nextDate.date) }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Card</dt><dd class="font-semibold">{{ cardText(c.card) }}</dd></div>
            <div v-if="c.status !== 'free'" class="flex justify-between gap-3"><dt :class="dt">Paid through</dt><dd class="font-semibold">{{ c.provider === 'stripe' ? 'Stripe' : 'Test mode (no real card)' }}</dd></div>
            <div v-if="c.mrrCents !== null" class="flex justify-between gap-3"><dt :class="dt">Adds to MRR</dt><dd class="font-semibold tabular-nums">{{ adminUsd(c.mrrCents) }}</dd></div>
          </dl>
        </DashCard>

        <DashCard v-if="c.paidCents !== null" title="Payments">
          <p class="text-2xl font-extrabold tracking-tight tabular-nums">{{ adminUsd(c.paidCents - (c.refundedCents ?? 0)) }}</p>
          <p class="text-xs font-semibold text-muted-foreground">paid in total, after refunds</p>
          <dl class="mt-3 space-y-2 text-sm">
            <div class="flex justify-between gap-3"><dt :class="dt">Paid</dt><dd class="font-semibold tabular-nums">{{ adminUsd(c.paidCents) }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Refunded</dt><dd class="font-semibold tabular-nums">{{ c.refundedCents ? adminUsd(-c.refundedCents) : '–' }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Last payment</dt><dd class="font-semibold">{{ fmtDate(c.lastPaidAt) }}</dd></div>
          </dl>
          <button type="button" class="mt-3 text-xs font-bold text-primary hover:underline" @click="tab = 'billing'">See every payment</button>
        </DashCard>

        <DashCard title="Account">
          <dl class="space-y-2 text-sm">
            <div class="flex justify-between gap-3"><dt :class="dt">Signed up</dt><dd class="font-semibold">{{ fmtDate(c.createdAt) }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Last login</dt><dd class="font-semibold">{{ fmtDateTime(c.lastSeenAt) }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Logs in with</dt><dd class="text-right font-semibold">{{ data.loginMethods.map(loginName).join(', ') || '–' }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Customer ID</dt><dd class="truncate font-mono text-xs" :title="c.id">{{ c.id }}</dd></div>
          </dl>
        </DashCard>

        <DashCard title="Where they are and how they found us">
          <dl class="space-y-2 text-sm">
            <div class="flex justify-between gap-3">
              <dt :class="dt">Country</dt>
              <dd class="text-right font-semibold">
                <template v-if="place">{{ place.name }} <AdminBadge :tone="place.confirmed ? adminTones.good : undefined">{{ place.confirmed ? 'Chosen by the customer' : 'Estimated from sign-up' }}</AdminBadge></template>
                <template v-else>Not known yet</template>
              </dd>
            </div>
            <div v-if="place?.confirmed && signupPlace && signupPlace !== place.name" class="flex justify-between gap-3"><dt :class="dt">Signed up from</dt><dd class="text-right font-semibold">{{ signupPlace }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Found us through</dt><dd class="text-right font-semibold">{{ data.insights.source ? sourceText(data.insights.source) : 'Not recorded' }}</dd></div>
            <div v-if="data.insights.source?.landing" class="flex justify-between gap-3"><dt :class="dt">First page opened</dt><dd class="min-w-0 truncate font-mono text-xs" :title="data.insights.source.landing">{{ data.insights.source.landing }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Last active</dt><dd class="font-semibold">{{ data.insights.lastActiveOn ? fmtDate(data.insights.lastActiveOn) : 'Not recorded' }}</dd></div>
          </dl>
          <div v-if="data.insights.cancel" class="mt-3 border-t border-border pt-3 text-sm">
            <p class="flex justify-between gap-3"><span :class="dt">Why they canceled</span><span class="text-right font-semibold">{{ cancelReasonLabel(data.insights.cancel.reason) }}</span></p>
            <p v-if="data.insights.cancel.comment" class="mt-1.5 whitespace-pre-line rounded-xl bg-muted/50 px-3 py-2 text-xs">{{ data.insights.cancel.comment }}</p>
            <p class="mt-1 text-xs text-muted-foreground">Answered on {{ fmtDate(data.insights.cancel.at) }}</p>
          </div>
        </DashCard>

        <DashCard title="Extra credits" subtitle="Pay-as-you-go credits the account holds now.">
          <template v-if="can('credits.adjust')" #action><button type="button" class="text-xs font-bold text-primary hover:underline" @click="action = 'credits'">Add or take back</button></template>
          <dl class="grid grid-cols-2 gap-3">
            <div class="rounded-2xl bg-muted/50 p-3"><dt :class="dt">AI articles</dt><dd class="text-2xl font-extrabold tabular-nums">{{ data.credits.article }}</dd></div>
            <div class="rounded-2xl bg-muted/50 p-3"><dt :class="dt">Full scans</dt><dd class="text-2xl font-extrabold tabular-nums">{{ data.credits.scan_full }}</dd></div>
          </dl>
        </DashCard>

        <DashCard title="Usage" subtitle="Since they signed up.">
          <dl class="space-y-2 text-sm">
            <div class="flex justify-between gap-3"><dt :class="dt">Articles written</dt><dd class="font-semibold tabular-nums">{{ c.articles }} <span class="font-medium text-muted-foreground">({{ articleCount('published') }} published)</span></dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Articles failed</dt><dd class="font-semibold tabular-nums" :class="articleCount('failed') ? 'text-rose-700' : ''">{{ articleCount('failed') }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Articles planned</dt><dd class="font-semibold tabular-nums">{{ articleCount('planned') }}</dd></div>
            <div class="flex justify-between gap-3"><dt :class="dt">Scans</dt><dd class="font-semibold tabular-nums">{{ data.usage.scans }}</dd></div>
            <div class="flex justify-between gap-3 border-t border-border pt-2"><dt :class="dt">AI cost to us</dt><dd class="font-semibold tabular-nums">{{ adminCost(data.usage.articleCostUsd + data.usage.scanCostUsd) }}</dd></div>
          </dl>
        </DashCard>

        <DashCard v-if="data.cost" title="AI cost this month" :subtitle="`${costMonth}. The budget is ${Math.round(COST_SHARE * 100)}% of what the plan brings in per month.`">
          <template v-if="can('costs.view')" #action><NuxtLink to="/admin/costs#budget" class="text-xs font-bold text-primary hover:underline">All customers</NuxtLink></template>
          <template v-if="data.cost.budget">
            <div class="flex items-baseline justify-between gap-3">
              <p class="text-2xl font-extrabold tracking-tight tabular-nums">{{ adminCostFine(data.cost.budget.planCostUsd) }} <span v-if="data.cost.budget.budgetUsd" class="text-sm font-semibold text-muted-foreground">of {{ adminCost(data.cost.budget.budgetUsd) }}</span></p>
              <AdminBadge :tone="budgetTones[data.cost.budget.state].tone">{{ budgetTones[data.cost.budget.state].label }}</AdminBadge>
            </div>
            <div v-if="data.cost.budget.share !== null" class="mt-2 flex items-center gap-2">
              <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div class="h-full rounded-full" :style="{ width: `${Math.min(100, Math.round(data.cost.budget.share * 100))}%`, backgroundColor: data.cost.budget.state === 'over' ? '#e11d48' : data.cost.budget.state === 'watch' ? '#f59e0b' : '#10b981' }" /></div>
              <span class="text-xs font-bold tabular-nums">{{ pctText(data.cost.budget.share * 100, 0) }} of budget</span>
            </div>
            <p v-else class="mt-1 text-xs text-muted-foreground">No paid plan this month, so there is no budget to compare with.</p>
          </template>
          <p v-else class="text-sm text-muted-foreground">Nothing spent this month.</p>
          <dl class="mt-3 space-y-2 text-sm">
            <div v-for="s in data.cost.sections" :key="s.section" class="flex justify-between gap-3">
              <dt :class="dt"><span class="mr-1.5 inline-block h-2 w-2 rounded-full" :style="{ backgroundColor: USAGE_SECTIONS[s.section].color }" />{{ USAGE_SECTIONS[s.section].label }}</dt>
              <dd class="font-semibold tabular-nums">{{ adminCostFine(s.costUsd) }}</dd>
            </div>
            <div v-for="f in data.cost.features" :key="f.feature" class="flex justify-between gap-3 text-xs">
              <dt class="text-muted-foreground">{{ usageFeatureLabel(f.feature) }}<template v-if="f.units"> × {{ f.units }}</template></dt>
              <dd class="tabular-nums text-muted-foreground">{{ adminCostFine(f.costUsd) }}</dd>
            </div>
            <div v-if="data.cost.budget?.creditCostUsd" class="flex justify-between gap-3 border-t border-border pt-2"><dt :class="dt">Paid for with extra credits</dt><dd class="font-semibold tabular-nums">{{ adminCostFine(data.cost.budget.creditCostUsd) }}</dd></div>
            <div v-if="data.cost.budget?.trialCostUsd" class="flex justify-between gap-3"><dt :class="dt">During the free trial</dt><dd class="font-semibold tabular-nums">{{ adminCostFine(data.cost.budget.trialCostUsd) }}</dd></div>
            <div v-if="data.cost.failedCostUsd" class="flex justify-between gap-3"><dt :class="dt">Spent on failed calls</dt><dd class="font-semibold tabular-nums text-rose-700">{{ adminCostFine(data.cost.failedCostUsd) }}</dd></div>
          </dl>
          <template v-if="costHistory.length">
            <h3 class="mt-4 border-t border-border pt-3 text-xs font-bold uppercase tracking-wide text-muted-foreground">Earlier months</h3>
            <ul class="mt-1 text-sm">
              <li v-for="h in costHistory" :key="h.month" class="flex items-center justify-between gap-3 py-1">
                <span class="text-muted-foreground">{{ monthLabel(h.month) }}</span>
                <span class="tabular-nums" :class="h.budgetUsd && h.planCostUsd > h.budgetUsd ? 'font-bold text-rose-700' : 'font-semibold'">{{ adminCostFine(h.planCostUsd) }}<template v-if="h.budgetUsd"> of {{ adminCost(h.budgetUsd) }}</template></span>
              </li>
            </ul>
          </template>
        </DashCard>

        <DashCard title="Websites">
          <ul class="divide-y divide-border text-sm">
            <li v-for="s in data.sites" :key="s.id" class="flex items-center justify-between gap-3 py-2">
              <div class="min-w-0">
                <a :href="`https://${s.domain}`" target="_blank" rel="noopener noreferrer nofollow" class="block truncate font-semibold hover:text-primary">{{ s.domain }}</a>
                <p class="truncate text-xs text-muted-foreground">{{ siteLine(s) }}</p>
              </div>
              <AdminBadge :tone="s.autopilot ? adminTones.good : undefined">{{ s.autopilot ? (s.autoPublish ? 'Autopilot + auto-publish' : 'Autopilot on') : 'Autopilot off' }}</AdminBadge>
            </li>
          </ul>
          <p v-if="!data.sites.length" class="py-4 text-center text-sm text-muted-foreground">No website added yet.</p>
          <template v-if="data.team.length">
            <h3 class="mt-4 border-t border-border pt-3 text-xs font-bold uppercase tracking-wide text-muted-foreground">Team</h3>
            <ul class="mt-1 text-sm">
              <li v-for="m in data.team" :key="m.email" class="flex items-center justify-between gap-3 py-1.5">
                <span class="min-w-0 truncate">{{ m.email }}</span>
                <span class="shrink-0 text-xs text-muted-foreground">{{ m.role }}{{ m.status === 'active' ? '' : `, ${m.status}` }}</span>
              </li>
            </ul>
          </template>
        </DashCard>

        <DashCard title="Customer activity" subtitle="What they did in the customer dashboard. Footprint only — no private content.">
          <ul v-if="data.customerActivity.length" class="max-h-80 divide-y divide-border overflow-y-auto text-sm">
            <li v-for="a in data.customerActivity" :key="a.id" class="py-2.5">
              <p class="font-semibold">{{ customerActivityLabel(a.action) }}</p>
              <p v-if="customerActivityDetail(a.action, a.detail)" class="text-muted-foreground [overflow-wrap:anywhere]">{{ customerActivityDetail(a.action, a.detail) }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ a.actor ? `${a.actor} · ` : '' }}{{ fmtDateTime(a.createdAt) }}</p>
            </li>
          </ul>
          <p v-else class="py-4 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>
        </DashCard>
      </div>

      <!-- Billing -->
      <div v-else-if="tab === 'billing' && data.payments">
        <AdminTable :empty="!data.payments.length" empty-text="No payments or plan changes yet.">
          <template #head><tr><th>Date</th><th>Type</th><th>What</th><th>Invoice</th><th>Card</th><th class="num">Amount</th><th><span class="sr-only">Actions</span></th></tr></template>
          <tr v-for="p in data.payments" :key="p.id">
            <td class="whitespace-nowrap text-muted-foreground">{{ fmtDateTime(p.createdAt) }}</td>
            <td><AdminBadge :tone="paymentLabels[p.type].tone">{{ paymentLabels[p.type].label }}</AdminBadge></td>
            <td class="text-muted-foreground">{{ p.detail || planName(p.plan) }}</td>
            <td class="whitespace-nowrap text-xs text-muted-foreground">{{ p.invoiceNumber ?? '–' }}</td>
            <td class="whitespace-nowrap text-xs text-muted-foreground">{{ p.cardLast4 ? `·· ${p.cardLast4}` : '–' }}</td>
            <td class="num font-bold" :class="p.type === 'refunded' ? 'text-amber-700' : p.type === 'payment_failed' ? 'text-rose-700' : ''">{{ p.type === 'payment_failed' && p.amountCents ? adminUsd(p.amountCents) : paymentAmount(p) }}</td>
            <td class="whitespace-nowrap text-right">
              <div class="inline-flex gap-1.5">
                <button v-if="can('refunds.issue') && p.refundable" type="button" :class="[rowButton, 'hover:!border-rose-300 hover:!text-rose-700']" @click="refund(p)">Refund</button>
                <!-- Only real card payments have a Stripe invoice to send or download. -->
                <template v-if="p.viaStripe">
                  <button v-if="can('invoices.resend')" type="button" :class="rowButton" @click="resend = p">Send receipt</button>
                  <a :href="`/api/admin/payments/${p.id}/invoice`" download :class="rowButton">Invoice PDF</a>
                </template>
              </div>
            </td>
          </tr>
        </AdminTable>
        <p class="mt-2 text-xs text-muted-foreground">The latest 200 entries. Times are in your own time zone.</p>
      </div>

      <!-- Articles -->
      <div v-else-if="tab === 'articles' && data.articles">
        <AdminTable :empty="!data.articles.length" empty-text="No articles yet.">
          <template #head><tr><th>Article</th><th>Website</th><th>Status</th><th>Made by</th><th>Date</th><th class="num">AI cost</th></tr></template>
          <tr v-for="a in data.articles" :key="a.id">
            <td class="max-w-md">
              <span class="block truncate font-semibold">{{ a.title || a.topic }}</span>
              <span v-if="a.error" class="block truncate text-xs text-rose-700" :title="a.error">{{ a.error }}</span>
            </td>
            <td class="whitespace-nowrap text-muted-foreground">{{ a.domain }}</td>
            <td><AdminBadge :tone="articleStatuses[a.status].tone">{{ articleStatuses[a.status].label }}</AdminBadge></td>
            <td class="whitespace-nowrap text-muted-foreground">{{ a.source === 'autopilot' ? 'Autopilot' : 'By hand' }}</td>
            <td class="whitespace-nowrap text-muted-foreground">{{ fmtDate(a.writingStartedAt ?? a.createdAt) }}</td>
            <td class="num">{{ a.costUsd ? adminCost(a.costUsd) : '–' }}</td>
          </tr>
        </AdminTable>
        <p class="mt-2 text-xs text-muted-foreground">The latest 50. Find the rest, and retry or delete, under <NuxtLink :to="{ path: '/admin/articles', query: { q: c.email } }" class="font-bold text-primary hover:underline">AI articles</NuxtLink>.</p>
      </div>

      <!-- Staff activity -->
      <DashCard v-else-if="tab === 'activity'" title="What staff did on this account">
        <ul class="divide-y divide-border text-sm">
          <li v-for="a in data.activity" :key="a.id" class="py-2.5">
            <p class="font-semibold">{{ auditLabel(a.action) }}</p>
            <p v-if="auditDetail(a)" class="text-muted-foreground [overflow-wrap:anywhere]">{{ auditDetail(a) }}</p>
            <p class="mt-0.5 text-xs text-muted-foreground">{{ a.actor }}{{ a.role && isStaffRole(a.role) ? ` (${STAFF_ROLES[a.role].label})` : '' }} · {{ fmtDateTime(a.createdAt) }}</p>
          </li>
        </ul>
        <p v-if="!data.activity.length" class="py-6 text-center text-sm text-muted-foreground">Nothing yet. Every change staff make here is listed with who did it.</p>
      </DashCard>

      <AdminCustomerActions v-model:action="action" :customer="c" :credits="data.credits" :payment="payment" :modules="modules" @done="done" />
      <!-- Sending a receipt is noted under Staff activity, so the page is loaded again. -->
      <AdminInvoiceResend :payment="resend" @close="resend = null" @done="done" />

      <AdminDialog v-if="remarkToDelete" title="Delete this remark?" confirm-label="Delete remark" danger :busy="deleteBusy" :error="deleteError" @close="remarkToDelete = null" @confirm="deleteRemark">
        <p class="max-h-48 overflow-y-auto whitespace-pre-line rounded-xl bg-muted/50 px-3 py-2 [overflow-wrap:anywhere]">{{ remarkToDelete.body }}</p>
        <p class="text-muted-foreground">Written by {{ remarkToDelete.author }} on {{ fmtDateTime(remarkToDelete.createdAt) }}. It cannot be brought back; the deletion is noted under Staff activity.</p>
      </AdminDialog>
    </template>
  </div>
</template>
