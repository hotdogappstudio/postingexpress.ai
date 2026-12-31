<script setup lang="ts">
import type { ShareBarRow } from '~/components/admin/ShareBars.vue'

definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Subscription analysis — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

/**
 * How people behave on their plans over a period: do trials turn into subscribers, do subscribers stay, do they move
 * to a higher or lower plan, and do they buy extra scans and AI articles. Meant for deciding on prices and bundles.
 */
const { can } = useStaff()
const money = computed(() => can('revenue.view'))
const r = useAdminRange()

const { data, status, error, refresh } = useLazyFetch<AdminSubscriptionAnalysis>('/api/admin/subscriptions/analysis', { query: r.query })
const loading = computed(() => status.value === 'pending')
const d = computed(() => data.value)
const b = computed(() => data.value?.before ?? null)

const count = (n: number | null | undefined) => (n ?? 0).toLocaleString('en')
const outOf = (part: number, whole: number) => `${count(part)} of ${count(whole)}`
const nobody = 'nobody was paying in this period'
/** "was 25.0%" for the period before, when it is being compared and had something to measure. */
const was = (pct: number | null | undefined) => (b.value && pct !== null && pct !== undefined ? ` · was ${pctText(pct)}` : '')

// ---------- Free trials ----------
const trials = computed(() => d.value?.trials)
const trialRate = computed(() => (trials.value ? trialRates(trials.value) : null))
const trialRateBefore = computed(() => (b.value ? trialRates(b.value.trials) : null))
const trialFunnel = computed<ShareBarRow[]>(() => {
  const t = trials.value
  const rate = trialRate.value
  if (!t || !rate) return []
  return [
    { key: 'started', label: 'Free trials started', value: t.started },
    { key: 'converted', label: 'Became subscribers', value: t.converted, color: '#059669', detail: rate.success === null ? '' : `${pctText(rate.success)} of the ${count(rate.over)} trials that are over` },
    { key: 'dropped', label: 'Left without paying', value: t.dropped, color: '#e11d48', detail: rate.dropOut === null ? '' : `${pctText(rate.dropOut)} of the ${count(rate.over)} trials that are over` },
    { key: 'running', label: 'Still on trial', value: t.running, color: '#0284c7', muted: !t.running, detail: t.running ? 'Not decided yet, so not counted in the rates' : '' }
  ]
})

// ---------- Staying and leaving ----------
const churn = computed(() => d.value?.churn)
const subscribers = computed(() => churn.value?.subscribers ?? 0)
const dropOut = computed(() => (churn.value ? ratio(churn.value.left, churn.value.subscribers) : null))
const dropOutBefore = computed(() => (b.value ? ratio(b.value.churn.left, b.value.churn.subscribers) : null))
const kept = (c: AdminChurn | undefined) => (c ? ratio(Math.max(0, c.subscribers - c.left), c.subscribers) : null)
const lifetimeEach = computed(() => {
  const l = churn.value?.lifetime
  return l && l.accounts ? Math.round(l.netCents / l.accounts) : null
})

const reasonRows = (list: AdminReasonCount[]): ShareBarRow[] =>
  list.map(x => ({ key: x.reason, label: cancelReasonLabel(x.reason) || 'No reason given', value: x.n }))

// ---------- Plan changes ----------
const moves = computed(() => d.value?.moves)
const share = (accounts: number) => ratio(accounts, subscribers.value)
const moveTiles = computed(() => {
  const m = moves.value
  if (!m) return []
  return [
    { key: 'up', label: 'To a higher plan', tone: 'text-emerald-700', ...m.up },
    { key: 'down', label: 'To a lower plan', tone: 'text-rose-700', ...m.down },
    { key: 'yearly', label: 'Monthly to yearly', tone: 'text-emerald-700', ...m.toYearly },
    { key: 'monthly', label: 'Yearly to monthly', tone: 'text-amber-700', ...m.toMonthly }
  ]
})
function moveKind(m: AdminPlanMoves['moves'][number]) {
  const step = planStep(m.fromPlan, m.plan)
  if (step > 0) return { label: 'Higher plan', tone: adminTones.good }
  if (step < 0) return { label: 'Lower plan', tone: adminTones.bad }
  if (m.fromCycle === 'monthly' && m.cycle === 'yearly') return { label: 'To yearly', tone: adminTones.good }
  if (m.fromCycle === 'yearly' && m.cycle === 'monthly') return { label: 'To monthly', tone: adminTones.warn }
  return { label: 'Same plan', tone: adminTones.off }
}

// ---------- Extra credits ----------
const ADDON_TITLES: Record<CreditKind, { title: string; short: string; icon: string }> = {
  scan_full: { title: 'Extra full scans', short: 'extra scans', icon: 'search' },
  article: { title: 'Extra AI articles', short: 'extra AI articles', icon: 'pen' }
}
const addonIn = (period: AdminSubscriptionPeriod | null | undefined, kind: CreditKind) => period?.addons.kinds.find(k => k.kind === kind)
const addon = (kind: CreditKind) => addonIn(d.value, kind)
const addonShare = (kind: CreditKind) => { const a = addon(kind); return a ? ratio(a.buyers, subscribers.value) : null }
const addonShareBefore = (kind: CreditKind) => { const a = addonIn(b.value, kind); return a && b.value ? ratio(a.buyers, b.value.churn.subscribers) : null }
const addonHint = (kind: CreditKind) => {
  const a = addon(kind)
  if (!a) return ''
  if (!subscribers.value) return nobody
  return `${outOf(a.buyers, subscribers.value)} subscribers${money.value && a.cents ? `, ${adminUsdShort(a.cents)}` : ''}${was(addonShareBefore(kind))}`
}
const perBuyer = (a: AdminAddon) => (a.cents === null || !a.buyers ? null : Math.round(a.cents / a.buyers))

// ---------- Month by month: the last 12 months, whatever period is picked ----------
const cohortQuery = computed(() => ({ tz: r.query.value.tz }))
const { data: cohorts, error: cohortError } = useLazyFetch<AdminMarketingCohorts>('/api/admin/subscriptions/cohorts', { query: cohortQuery })
const cohortRows = computed(() => (cohorts.value ? sumCohorts(cohorts.value.months, cohorts.value.channels.map(g => g.rows)) : []))

const tile = 'rounded-2xl bg-muted/40 p-3.5'
const tileLabel = 'text-xs font-semibold text-muted-foreground'
const tileValue = 'mt-1 text-xl font-extrabold tracking-tight tabular-nums'
const h3 = 'mb-2 text-sm font-extrabold tracking-tight'
const th = 'pb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground'
const empty = 'py-6 text-center text-sm text-muted-foreground'
</script>

<template>
  <div>
    <AdminPageHeader title="Subscriptions" description="Do trials become subscribers, do subscribers stay, and what else do they buy. Use it to decide on prices and bundles.">
      <AdminRangePicker comparing />
    </AdminPageHeader>

    <AdminSubscriptionTabs />

    <p v-if="error" role="alert" class="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ apiErrorMessage(error) }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="refresh()">Try again</button>
    </p>

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Rates in this period">
      <AdminKpiCard label="Trial success rate" icon="check" tone="bg-emerald-100 text-emerald-800" :value="pctText(trialRate?.success ?? null)" :hint="trialRate?.over ? `${outOf(trials!.converted, trialRate.over)} trials that are over${was(trialRateBefore?.success)}` : 'no trial from this period is over yet'" :loading="loading" />
      <AdminKpiCard label="Trial drop-out rate" icon="x" tone="bg-rose-100 text-rose-800" :value="pctText(trialRate?.dropOut ?? null)" :hint="trialRate?.over ? `${outOf(trials!.dropped, trialRate.over)} trials that are over${was(trialRateBefore?.dropOut)}` : 'left without paying'" :loading="loading" />
      <AdminKpiCard label="Subscribers kept" icon="users" tone="bg-emerald-100 text-emerald-800" :value="pctText(kept(churn))" :hint="subscribers ? `${outOf(Math.max(0, subscribers - churn!.left), subscribers)} subscribers${was(kept(b?.churn))}` : nobody" :loading="loading" />
      <AdminKpiCard label="Subscriber drop-out rate" icon="alert" tone="bg-rose-100 text-rose-800" :value="pctText(dropOut)" :hint="subscribers ? `${outOf(churn!.left, subscribers)} subscribers left${was(dropOutBefore)}` : 'canceled, or never fixed a failed payment'" :loading="loading" />
      <AdminKpiCard label="Moved to a higher plan" icon="trend" tone="bg-emerald-100 text-emerald-800" :value="pctText(moves ? share(moves.up.accounts) : null)" :hint="subscribers ? `${outOf(moves!.up.accounts, subscribers)} subscribers${was(b ? ratio(b.moves.up.accounts, b.churn.subscribers) : null)}` : nobody" :loading="loading" />
      <AdminKpiCard label="Moved to a lower plan" icon="chart" tone="bg-amber-100 text-amber-800" :value="pctText(moves ? share(moves.down.accounts) : null)" :hint="subscribers ? `${outOf(moves!.down.accounts, subscribers)} subscribers${was(b ? ratio(b.moves.down.accounts, b.churn.subscribers) : null)}` : nobody" :loading="loading" />
      <AdminKpiCard label="Bought extra scans" icon="search" :value="pctText(addonShare('scan_full'))" :hint="addonHint('scan_full')" :loading="loading" />
      <AdminKpiCard label="Bought extra AI articles" icon="pen" :value="pctText(addonShare('article'))" :hint="addonHint('article')" :loading="loading" />
    </section>

    <div v-if="d" class="mt-6 space-y-6" :class="loading ? 'opacity-60' : ''">
      <!-- Free trials -->
      <DashCard id="trials" title="Free trials" :subtitle="`Trials started ${fmtRange(d.range)}, and what has become of them since.`">
        <p v-if="!d.trials.started" :class="empty">No free trial was started in this period.</p>
        <div v-else class="grid gap-8 lg:grid-cols-2">
          <div>
            <AdminShareBars :rows="trialFunnel" :percent="false" label="Free trials started, and how they ended" />
            <p class="mt-4 text-sm text-muted-foreground">
              <template v-if="d.trials.avgDaysToPay !== null">On average, the first payment came <b class="text-foreground">{{ stayText(d.trials.avgDaysToPay) }}</b> after the trial started.</template>
              <template v-else>Nobody from these trials has paid yet.</template>
            </p>
            <template v-if="d.trials.reasons.length">
              <h3 :class="[h3, 'mt-5 border-t border-border pt-4']">Why they left during the trial</h3>
              <AdminShareBars :rows="reasonRows(d.trials.reasons)" label="Reasons given for canceling during the free trial" />
              <p class="mt-2 text-xs text-muted-foreground">Giving a reason is optional: {{ outOf(d.trials.reasons.reduce((n, x) => n + x.n, 0), d.trials.dropped) }} who left gave one.</p>
            </template>
          </div>
          <div>
            <h3 :class="h3">By the plan the trial was started on</h3>
            <div class="-mx-2 overflow-x-auto px-2">
              <table class="w-full text-sm">
                <thead><tr class="text-left"><th :class="th">Plan</th><th :class="[th, 'text-right']">Started</th><th :class="[th, 'text-right']">Subscribed</th><th :class="[th, 'text-right']">Left</th><th :class="[th, 'text-right']">On trial</th><th :class="[th, 'text-right']">Success rate</th></tr></thead>
                <tbody class="tabular-nums">
                  <tr v-for="p in d.trials.byPlan" :key="`${p.plan}/${p.cycle}`" class="border-t border-border">
                    <td class="py-1.5 font-semibold">{{ planName(p.plan) }} <span class="text-xs font-normal text-muted-foreground">{{ p.cycle }}</span></td>
                    <td class="py-1.5 text-right">{{ count(p.started) }}</td>
                    <td class="py-1.5 text-right text-emerald-700">{{ count(p.converted) }}</td>
                    <td class="py-1.5 text-right text-rose-700">{{ count(p.dropped) }}</td>
                    <td class="py-1.5 text-right text-muted-foreground">{{ count(p.running) }}</td>
                    <td class="py-1.5 text-right font-bold">{{ pctText(trialRates(p).success, 0) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="mt-3 text-xs text-muted-foreground">A plan with a low success rate may be priced too high for what the trial shows of it. A plan nobody tries may need a clearer reason to pick it.</p>
          </div>
        </div>
      </DashCard>

      <!-- Staying and leaving -->
      <DashCard id="staying" title="Staying and leaving" :subtitle="`Paying subscribers, ${fmtRange(d.range)}.`">
        <p v-if="!d.churn.subscribers" :class="empty">Nobody was paying for a plan in this period.</p>
        <template v-else>
          <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div :class="tile"><p :class="tileLabel">Paying at the start</p><p :class="tileValue">{{ count(d.churn.payingStart) }}</p></div>
            <div :class="tile"><p :class="tileLabel">+ Joined</p><p :class="[tileValue, 'text-emerald-700']">{{ count(d.churn.joined) }}</p><p class="text-xs text-muted-foreground">{{ d.churn.joinedBack ? `${count(d.churn.joinedBack)} came back after canceling` : 'all paying for the first time' }}</p></div>
            <div :class="tile"><p :class="tileLabel">− Left</p><p :class="[tileValue, 'text-rose-700']">{{ count(d.churn.left) }}</p><p class="text-xs text-muted-foreground">{{ d.churn.left ? `${count(d.churn.left - d.churn.leftFailed)} chose to cancel, ${count(d.churn.leftFailed)} lost to a failed payment` : 'nobody' }}</p></div>
            <div :class="tile"><p :class="tileLabel">= Paying at the end</p><p :class="tileValue">{{ count(d.churn.payingEnd) }}</p><p v-if="b" class="text-xs text-muted-foreground">{{ count(b.churn.payingEnd) }} at the end of the period before</p></div>
          </div>

          <div class="mt-6 grid gap-8 lg:grid-cols-2">
            <div>
              <h3 :class="h3">How long they stay</h3>
              <dl class="divide-y divide-border border-y border-border text-sm">
                <div class="flex items-baseline justify-between gap-4 py-2"><dt class="text-muted-foreground">Those who left had been paying for<span class="block text-xs">Average{{ d.churn.stay.leftMedianDays !== null ? `; half of them left within ${stayText(d.churn.stay.leftMedianDays)}` : '' }}</span></dt><dd class="shrink-0 font-extrabold tabular-nums">{{ stayText(d.churn.stay.leftAvgDays) }}</dd></div>
                <div class="flex items-baseline justify-between gap-4 py-2"><dt class="text-muted-foreground">Those still paying have been with us for<span class="block text-xs">Average, at the end of the period</span></dt><dd class="shrink-0 font-extrabold tabular-nums">{{ stayText(d.churn.stay.currentAvgDays) }}</dd></div>
                <div v-if="d.churn.lifetime" class="flex items-baseline justify-between gap-4 py-2"><dt class="text-muted-foreground">Paid per customer so far<span class="block text-xs">Everything the {{ count(d.churn.lifetime.accounts) }} accounts that ever paid have paid, after refunds: {{ adminUsdShort(d.churn.lifetime.netCents) }}</span></dt><dd class="shrink-0 font-extrabold tabular-nums">{{ adminUsdShort(lifetimeEach) }}</dd></div>
              </dl>

              <h3 :class="[h3, 'mt-5']">How many last this long</h3>
              <div class="grid grid-cols-4 gap-2">
                <div v-for="k in d.churn.stay.kept" :key="k.months" :class="[tile, 'text-center']">
                  <p :class="tileLabel">{{ k.months }} {{ k.months === 1 ? 'month' : 'months' }}</p>
                  <p :class="tileValue">{{ pctText(ratio(k.kept, k.reached), 0) }}</p>
                  <p class="text-xs text-muted-foreground">{{ k.reached ? outOf(k.kept, k.reached) : 'too early' }}</p>
                </div>
              </div>
              <p class="mt-2 text-xs text-muted-foreground">Of everyone who started paying at least that long ago, the share who were still paying after that time. Counted over all time, not only this period.</p>
            </div>
            <div>
              <h3 :class="h3">By plan</h3>
              <div class="-mx-2 overflow-x-auto px-2">
                <table class="w-full text-sm">
                  <thead><tr class="text-left"><th :class="th">Plan</th><th :class="[th, 'text-right']">Subscribers</th><th :class="[th, 'text-right']">Left</th><th :class="[th, 'text-right']">Drop-out rate</th></tr></thead>
                  <tbody class="tabular-nums">
                    <tr v-for="p in d.churn.byPlan" :key="`${p.plan}/${p.cycle}`" class="border-t border-border">
                      <td class="py-1.5 font-semibold">{{ planName(p.plan) }} <span class="text-xs font-normal text-muted-foreground">{{ p.cycle }}</span></td>
                      <td class="py-1.5 text-right">{{ count(p.subscribers) }}</td>
                      <td class="py-1.5 text-right" :class="p.left ? 'text-rose-700' : 'text-muted-foreground'">{{ count(p.left) }}</td>
                      <td class="py-1.5 text-right font-bold">{{ pctText(ratio(p.left, p.subscribers), 0) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="mt-2 text-xs text-muted-foreground">A subscriber is counted under the plan they left on, or the plan they are on now.</p>

              <template v-if="d.churn.reasons.length">
                <h3 :class="[h3, 'mt-5 border-t border-border pt-4']">Why paying customers canceled</h3>
                <AdminShareBars :rows="reasonRows(d.churn.reasons)" label="Reasons paying customers gave for canceling" />
                <p class="mt-2 text-xs text-muted-foreground">Giving a reason is optional. Someone who canceled and then stayed is included.</p>
              </template>
            </div>
          </div>
        </template>
      </DashCard>

      <!-- Plan changes -->
      <DashCard id="moves" title="Moving between plans" :subtitle="`Plan changes by paying subscribers, ${fmtRange(d.range)}.`">
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div v-for="m in moveTiles" :key="m.key" :class="tile">
            <p :class="tileLabel">{{ m.label }}</p>
            <p :class="[tileValue, m.accounts ? m.tone : '']">{{ count(m.accounts) }}</p>
            <p class="text-xs text-muted-foreground">{{ subscribers ? `${pctText(share(m.accounts))} of subscribers` : 'subscribers' }}{{ m.events > m.accounts ? `, ${count(m.events)} changes` : '' }}</p>
          </div>
        </div>
        <p v-if="!d.moves.moves.length" :class="empty">No paying subscriber changed plan in this period.</p>
        <div v-else class="-mx-2 mt-5 overflow-x-auto px-2">
          <table class="w-full text-sm">
            <thead><tr class="text-left"><th :class="th">From</th><th :class="th">To</th><th :class="th">Kind</th><th :class="[th, 'text-right']">Times</th></tr></thead>
            <tbody class="tabular-nums">
              <tr v-for="m in d.moves.moves" :key="`${m.fromPlan}/${m.fromCycle}/${m.plan}/${m.cycle}`" class="border-t border-border">
                <td class="py-1.5 font-semibold">{{ planName(m.fromPlan) }} <span class="text-xs font-normal text-muted-foreground">{{ m.fromCycle }}</span></td>
                <td class="py-1.5 font-semibold">{{ planName(m.plan) }} <span class="text-xs font-normal text-muted-foreground">{{ m.cycle }}</span></td>
                <td class="py-1.5"><AdminBadge :tone="moveKind(m).tone">{{ moveKind(m).label }}</AdminBadge></td>
                <td class="py-1.5 text-right font-bold">{{ count(m.n) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="d.moves.duringTrial || d.moves.unknown" class="mt-3 text-xs text-muted-foreground">
          <template v-if="d.moves.duringTrial">{{ count(d.moves.duringTrial) }} more {{ d.moves.duringTrial === 1 ? 'change was' : 'changes were' }} made during a free trial: those cost nothing, so they are not counted here. </template>
          <template v-if="d.moves.unknown">{{ count(d.moves.unknown) }} older {{ d.moves.unknown === 1 ? 'change is' : 'changes are' }} left out because the plan it came from was not recorded at the time.</template>
        </p>

        <!-- The plans sold in modules. A switch to them is a plan change, never a customer lost and a new one won. -->
        <div v-if="d.moves.switched.events || d.moves.moduleChanges.events" class="mt-5 border-t border-border pt-4">
          <h3 :class="h3">Plans sold in modules</h3>
          <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div :class="tile">
              <p :class="tileLabel">Switched to modules</p>
              <p :class="tileValue">{{ count(d.moves.switched.accounts) }}</p>
              <p class="text-xs text-muted-foreground">{{ subscribers ? `${pctText(share(d.moves.switched.accounts))} of subscribers` : 'subscribers' }}{{ b ? `, ${count(b.moves.switched.accounts)} in the period before` : '' }}</p>
            </div>
            <div :class="tile">
              <p :class="tileLabel">Changed their modules</p>
              <p :class="tileValue">{{ count(d.moves.moduleChanges.accounts) }}</p>
              <p class="text-xs text-muted-foreground">{{ d.moves.moduleChanges.events > d.moves.moduleChanges.accounts ? `${count(d.moves.moduleChanges.events)} changes: ` : '' }}a module added or removed, or a size changed</p>
            </div>
          </div>
          <table v-if="d.moves.switched.from.length" class="mt-4 w-full text-sm sm:max-w-md">
            <thead><tr class="text-left"><th :class="th">Switched from</th><th :class="[th, 'text-right']">Times</th></tr></thead>
            <tbody class="tabular-nums">
              <tr v-for="s in d.moves.switched.from" :key="`${s.fromPlan}/${s.fromCycle}`" class="border-t border-border">
                <td class="py-1.5 font-semibold">{{ s.fromPlan ? planName(s.fromPlan) : 'Not recorded' }} <span class="text-xs font-normal text-muted-foreground">{{ s.fromCycle }}</span></td>
                <td class="py-1.5 text-right font-bold">{{ count(s.n) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-3 text-xs text-muted-foreground">
            An account that switches from a plan sold before the modules keeps paying without a break, so it is not counted as left and joined under "Staying and leaving", and not in the four boxes above, which compare one plan with another.
          </p>
        </div>
      </DashCard>

      <!-- Extra credits -->
      <div id="addons" class="grid scroll-mt-24 gap-6 lg:grid-cols-2">
        <DashCard v-for="a in d.addons.kinds" :key="a.kind" :title="ADDON_TITLES[a.kind].title" :subtitle="`Packs bought on top of the plan, ${fmtRange(d.range)}.`">
          <div class="grid grid-cols-2 gap-3" :class="money ? 'sm:grid-cols-3' : ''">
            <div :class="tile"><p :class="tileLabel">Customers who bought</p><p :class="tileValue">{{ count(a.buyers) }}</p><p class="text-xs text-muted-foreground">{{ subscribers ? `${pctText(ratio(a.buyers, subscribers))} of subscribers` : '' }}</p></div>
            <div v-if="money" :class="tile"><p :class="tileLabel">They paid</p><p :class="tileValue">{{ adminUsdShort(a.cents) }}</p><p class="text-xs text-muted-foreground">{{ a.refundedCents ? `${adminUsdShort(a.refundedCents)} refunded` : 'nothing refunded' }}</p></div>
            <div v-if="money" :class="tile"><p :class="tileLabel">Per buyer</p><p :class="tileValue">{{ adminUsdShort(perBuyer(a)) }}</p><p class="text-xs text-muted-foreground">on average</p></div>
            <div :class="tile"><p :class="tileLabel">Packs sold</p><p :class="tileValue">{{ count(a.packs) }}</p><p class="text-xs text-muted-foreground">{{ creditName(a.kind, a.units) }}</p></div>
            <div :class="tile"><p :class="tileLabel">Bought more than once</p><p :class="tileValue">{{ count(a.repeatBuyers) }}</p><p class="text-xs text-muted-foreground">{{ a.buyers ? `${pctText(ratio(a.repeatBuyers, a.buyers), 0)} of buyers` : '' }}</p></div>
            <div :class="tile"><p :class="tileLabel">Used in this period</p><p :class="tileValue">{{ count(a.used) }}</p><p class="text-xs text-muted-foreground">{{ count(a.held) }} unused in wallets now</p></div>
          </div>

          <p v-if="!a.packs" :class="empty">Nobody bought {{ ADDON_TITLES[a.kind].short }} in this period.</p>
          <template v-else>
            <h3 :class="[h3, 'mt-5']">By pack size</h3>
            <table class="w-full text-sm">
              <thead><tr class="text-left"><th :class="th">Pack</th><th :class="[th, 'text-right']">Sold</th><th :class="[th, 'text-right']">Share</th><th v-if="money" :class="[th, 'text-right']">Paid</th><th v-if="money" :class="[th, 'text-right']">Per pack</th></tr></thead>
              <tbody class="tabular-nums">
                <tr v-for="s in a.bySize" :key="s.qty" class="border-t border-border">
                  <td class="py-1.5 font-semibold">{{ creditName(a.kind, s.qty) }}</td>
                  <td class="py-1.5 text-right">{{ count(s.packs) }}</td>
                  <td class="py-1.5 text-right text-muted-foreground">{{ pctText(ratio(s.packs, a.packs), 0) }}</td>
                  <td v-if="money" class="py-1.5 text-right font-bold">{{ adminUsdShort(s.cents) }}</td>
                  <td v-if="money" class="py-1.5 text-right text-muted-foreground">{{ s.cents === null || !s.packs ? '–' : adminUsdShort(Math.round(s.cents / s.packs)) }}</td>
                </tr>
              </tbody>
            </table>

            <h3 :class="[h3, 'mt-5']">By the plan the buyer was on</h3>
            <table class="w-full text-sm">
              <thead><tr class="text-left"><th :class="th">Plan</th><th :class="[th, 'text-right']">Buyers</th><th :class="[th, 'text-right']">Of that plan</th><th :class="[th, 'text-right']">Packs</th><th v-if="money" :class="[th, 'text-right']">Paid</th></tr></thead>
              <tbody class="tabular-nums">
                <tr v-for="p in a.byPlan" :key="p.plan" class="border-t border-border">
                  <td class="py-1.5 font-semibold">{{ p.plan ? planName(p.plan) : 'Plan not recorded' }}</td>
                  <td class="py-1.5 text-right">{{ count(p.buyers) }}</td>
                  <td class="py-1.5 text-right text-muted-foreground" :title="p.subscribers ? `${outOf(p.buyers, p.subscribers)} subscribers on this plan` : ''">{{ pctText(ratio(p.buyers, p.subscribers), 0) }}</td>
                  <td class="py-1.5 text-right">{{ count(p.packs) }}</td>
                  <td v-if="money" class="py-1.5 text-right font-bold">{{ adminUsdShort(p.cents) }}</td>
                </tr>
              </tbody>
            </table>
          </template>
        </DashCard>
      </div>
    </div>
    <p v-else-if="!error" class="mt-10 text-center text-sm text-muted-foreground">Loading…</p>

    <!-- Month by month -->
    <section id="cohorts" class="mt-10 scroll-mt-24">
      <h2 class="text-base font-extrabold tracking-tight">Do subscribers stay, month by month?</h2>
      <p class="mb-3 mt-1 max-w-3xl text-sm text-muted-foreground">The last 12 months, whatever period is picked above. Each row is everyone who made their first plan payment in that month.</p>
      <p v-if="cohortError" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ apiErrorMessage(cohortError) }}</p>
      <DashCard v-else>
        <AdminCohortGrid v-if="cohorts" :months="cohorts.months" :rows="cohortRows" basis="paid" />
        <p v-else :class="empty">Loading…</p>
      </DashCard>
    </section>

    <DashCard class="mt-10" title="How these numbers are counted" collapsible :open="false">
      <ul class="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li><b class="text-foreground">A free trial</b> counts in the period it was started in. It <b class="text-foreground">became a subscriber</b> when a plan payment followed, and <b class="text-foreground">left</b> when it was canceled or ended without one. A trial that is still running is in neither rate, so the two rates always add up to 100%.</li>
        <li><b class="text-foreground">A subscriber</b> is an account from its first plan payment until the plan is canceled or ends. An account that comes back later starts again and is counted under "came back".</li>
        <li><b class="text-foreground">The drop-out rate</b> is the subscribers who left in the period out of everyone who was paying at some point in it. "Subscribers kept" is the rest. A plan that is only set to cancel has not left yet.</li>
        <li><b class="text-foreground">Lost to a failed payment</b> means the card was declined and never fixed, so the plan ended. Everyone else who left chose to cancel.</li>
        <li><b class="text-foreground">Plan changes</b> count only for accounts that had already paid. The rates count each account once, however often it changed. A change of both plan and billing cycle counts in both.</li>
        <li><b class="text-foreground">Extra credits</b> are packs bought on top of the plan. "Of that plan" compares the buyers with everyone who was paying for that plan in the period.</li>
        <li><b class="text-foreground">Older history:</b> the billing cycle and the plan a change came from have been recorded since this page was added. For earlier events they were worked out from the payments around them, and the few that could not be are shown as not recorded.</li>
        <li><b class="text-foreground">Test plans:</b> with real payments on, plans that were not paid through Stripe are left out of everything on this page.</li>
      </ul>
    </DashCard>
  </div>
</template>
