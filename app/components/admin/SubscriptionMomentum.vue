<script setup lang="ts">
/**
 * The two boxes at the top of the Subscriptions page. Left: the income that may come (free trials running now and
 * what they are worth if they stay). Right: the income that is here (paying subscribers and what they bring if
 * nobody leaves). `money` is whether this staff member may see company revenue: without it only the counts show.
 */
const props = defineProps<{ data: AdminMomentum | null | undefined; money: boolean; loading?: boolean; error?: string | null }>()
/** `show`: list the plans with this status in the table below. */
defineEmits<{ retry: []; show: [status: 'trialing'] }>()

const t = computed(() => props.data?.trials)
const p = computed(() => props.data?.paying)
const count = (n: number | undefined) => (n ?? 0).toLocaleString('en')
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`

/** Trials that are not set to cancel: the ones the values are worked out for. */
const staying = computed(() => (t.value ? t.value.total - t.value.canceling : 0))
const finished = computed(() => (t.value ? t.value.recent.converted + t.value.recent.dropped : 0))
const secureCents = computed(() => (p.value?.mrrCents == null || p.value.atRiskMrrCents == null ? null : p.value.mrrCents - p.value.atRiskMrrCents))
const perSubscriber = computed(() => (p.value?.mrrCents == null || !p.value.total ? null : Math.round(p.value.mrrCents / p.value.total)))
const atRiskText = computed(() => {
  if (!p.value) return ''
  const parts = [
    p.value.pastDue ? plural(p.value.pastDue, 'failed payment', 'failed payments') : '',
    p.value.canceling ? `${p.value.canceling.toLocaleString('en')} set to cancel` : ''
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'none'
})

const box = 'flex flex-col rounded-3xl border bg-white p-5 shadow-soft sm:p-6'
const row = 'flex items-baseline justify-between gap-4 py-2 text-sm'
const th = 'pb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground'
</script>

<template>
  <section class="mb-6" aria-label="Sales momentum">
    <p v-if="error" role="alert" class="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {{ error }}
      <button type="button" class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700" @click="$emit('retry')">Try again</button>
    </p>
    <div v-else class="grid gap-4 lg:grid-cols-2" :class="loading && data ? 'opacity-60' : ''">
      <!-- What may come -->
      <article :class="[box, 'border-sky-200']">
        <header class="flex items-center gap-2.5">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-800"><AppIcon name="hourglass" class="h-4 w-4" /></span>
          <div>
            <h2 class="text-base font-extrabold tracking-tight">Coming: free trials</h2>
            <p class="text-xs text-muted-foreground">What we gain if the people on trial now stay and become subscribers.</p>
          </div>
        </header>

        <div v-if="!t" class="mt-5 animate-pulse text-3xl font-extrabold text-muted-foreground/40">–</div>
        <template v-else>
          <div class="mt-5 grid grid-cols-2 gap-4">
            <div>
              <p class="text-xs font-semibold text-muted-foreground">On free trial now</p>
              <p class="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">{{ count(t.total) }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ t.canceling ? `${count(staying)} staying so far, ${count(t.canceling)} set to cancel` : t.total ? 'none set to cancel' : 'nobody right now' }}</p>
            </div>
            <div v-if="money">
              <p class="text-xs font-semibold text-muted-foreground">Monthly income if they all stay</p>
              <p class="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-sky-800">+{{ adminUsdShort(t.potentialMrrCents) }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ t.potentialMrrCents ? `${adminUsdShort(t.potentialMrrCents * 12)} a year` : 'added to MRR' }}</p>
            </div>
          </div>

          <dl class="mt-4 divide-y divide-border border-t border-border">
            <div v-if="money" :class="row">
              <dt class="text-muted-foreground">
                Likely, at our recent trial success rate
                <span class="block text-xs">
                  <template v-if="t.recent.rate !== null">{{ pctText(t.recent.rate, 0) }}: {{ count(t.recent.converted) }} of the {{ count(finished) }} trials from the last {{ t.recent.days }} days that are over became subscribers</template>
                  <template v-else>Shown once at least {{ MIN_TRIALS_FOR_RATE }} trials from the last {{ t.recent.days }} days are over ({{ count(finished) }} so far)</template>
                </span>
              </dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ t.expectedMrrCents === null ? '–' : `+${adminUsdShort(t.expectedMrrCents)}` }}<span v-if="t.expectedMrrCents !== null" class="text-xs font-semibold text-muted-foreground"> / month</span></dd>
            </div>
            <div v-else :class="row">
              <dt class="text-muted-foreground">Recent trial success rate<span class="block text-xs">Trials from the last {{ t.recent.days }} days that are over: {{ count(t.recent.converted) }} of {{ count(finished) }} became subscribers</span></dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ t.recent.rate === null ? '–' : pctText(t.recent.rate, 0) }}</dd>
            </div>
            <div v-if="money" :class="row">
              <dt class="text-muted-foreground">First payments when these trials end<span class="block text-xs">A yearly plan pays 12 months at once</span></dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ adminUsdShort(t.firstPaymentsCents) }}</dd>
            </div>
            <div :class="row">
              <dt class="text-muted-foreground">Ending within {{ t.soonDays }} days</dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ count(t.endingSoon) }}</dd>
            </div>
            <div :class="row">
              <dt class="text-muted-foreground">Already set to cancel<span v-if="money" class="block text-xs">Not counted in the amounts above</span></dt>
              <dd class="shrink-0 font-extrabold tabular-nums" :class="t.canceling ? 'text-amber-700' : ''">{{ count(t.canceling) }}</dd>
            </div>
          </dl>

          <table v-if="t.byPlan.length" class="mt-4 w-full text-sm">
            <thead><tr class="text-left"><th :class="th">Plan</th><th :class="[th, 'text-right']">Trials</th><th :class="[th, 'text-right']">Set to cancel</th><th v-if="money" :class="[th, 'text-right']">Monthly if they stay</th></tr></thead>
            <tbody class="tabular-nums">
              <tr v-for="r in t.byPlan" :key="`${r.plan}/${r.cycle}`" class="border-t border-border">
                <td class="py-1.5 font-semibold">{{ planName(r.plan) }} <span class="text-xs font-normal text-muted-foreground">{{ r.cycle }}</span></td>
                <td class="py-1.5 text-right font-bold">{{ count(r.n) }}</td>
                <td class="py-1.5 text-right" :class="r.atRisk ? 'text-amber-700' : 'text-muted-foreground'">{{ count(r.atRisk) }}</td>
                <td v-if="money" class="py-1.5 text-right font-bold">{{ adminUsdShort(r.mrrCents) }}</td>
              </tr>
            </tbody>
          </table>
          <button type="button" class="mt-auto inline-flex items-center gap-1 self-start pt-4 text-xs font-bold text-primary hover:underline" @click="$emit('show', 'trialing')">See who is on trial<AppIcon name="arrow" class="h-3 w-3" /></button>
        </template>
      </article>

      <!-- What is here -->
      <article :class="[box, 'border-emerald-200']">
        <header class="flex items-center gap-2.5">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800"><AppIcon name="users" class="h-4 w-4" /></span>
          <div>
            <h2 class="text-base font-extrabold tracking-tight">Now: paying subscribers</h2>
            <p class="text-xs text-muted-foreground">What our current customers bring in if none of them leave.</p>
          </div>
        </header>

        <div v-if="!p" class="mt-5 animate-pulse text-3xl font-extrabold text-muted-foreground/40">–</div>
        <template v-else>
          <div class="mt-5 grid grid-cols-2 gap-4">
            <div>
              <p class="text-xs font-semibold text-muted-foreground">Paying subscribers now</p>
              <p class="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">{{ count(p.total) }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ p.pastDue || p.canceling ? `at risk: ${atRiskText}` : p.total ? 'none at risk' : 'nobody yet' }}</p>
            </div>
            <div v-if="money">
              <p class="text-xs font-semibold text-muted-foreground">Monthly income (MRR)</p>
              <p class="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-emerald-800">{{ adminUsdShort(p.mrrCents) }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ p.mrrCents ? `${adminUsdShort(p.mrrCents * 12)} a year if nobody leaves` : 'from plans, every month' }}</p>
            </div>
          </div>

          <dl class="mt-4 divide-y divide-border border-t border-border">
            <template v-if="money">
              <div :class="row">
                <dt class="text-muted-foreground">Secure<span class="block text-xs">Plans that are paid and not set to cancel</span></dt>
                <dd class="shrink-0 font-extrabold tabular-nums">{{ adminUsdShort(secureCents) }}<span class="text-xs font-semibold text-muted-foreground"> / month</span></dd>
              </div>
              <div :class="row">
                <dt class="text-muted-foreground">At risk<span class="block text-xs">{{ atRiskText === 'none' ? 'No failed payments, no plans set to cancel' : atRiskText }}</span></dt>
                <dd class="shrink-0 font-extrabold tabular-nums" :class="p.atRiskMrrCents ? 'text-amber-700' : ''">{{ adminUsdShort(p.atRiskMrrCents) }}<span class="text-xs font-semibold text-muted-foreground"> / month</span></dd>
              </div>
            </template>
            <template v-else>
              <div :class="row"><dt class="text-muted-foreground">With a failed payment</dt><dd class="shrink-0 font-extrabold tabular-nums" :class="p.pastDue ? 'text-rose-700' : ''">{{ count(p.pastDue) }}</dd></div>
              <div :class="row"><dt class="text-muted-foreground">Set to cancel</dt><dd class="shrink-0 font-extrabold tabular-nums" :class="p.canceling ? 'text-amber-700' : ''">{{ count(p.canceling) }}</dd></div>
            </template>
            <div :class="row">
              <dt class="text-muted-foreground">Renewals due in the next {{ p.renewals.days }} days<span class="block text-xs">{{ plural(p.renewals.n, 'plan', 'plans') }} will be charged again</span></dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ money ? adminUsdShort(p.renewals.cents) : count(p.renewals.n) }}</dd>
            </div>
            <div v-if="money" :class="row">
              <dt class="text-muted-foreground">Average per subscriber</dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ adminUsdShort(perSubscriber) }}<span v-if="perSubscriber !== null" class="text-xs font-semibold text-muted-foreground"> / month</span></dd>
            </div>
            <div :class="row">
              <dt class="text-muted-foreground">Extra credits bought, last {{ p.addons.days }} days<span class="block text-xs">{{ plural(p.addons.buyers, 'customer', 'customers') }} bought extra scans or AI articles</span></dt>
              <dd class="shrink-0 font-extrabold tabular-nums">{{ money ? adminUsdShort(p.addons.cents) : count(p.addons.buyers) }}</dd>
            </div>
          </dl>

          <table v-if="p.byPlan.length" class="mt-4 w-full text-sm">
            <thead><tr class="text-left"><th :class="th">Plan</th><th :class="[th, 'text-right']">Subscribers</th><th :class="[th, 'text-right']">At risk</th><th v-if="money" :class="[th, 'text-right']">MRR</th></tr></thead>
            <tbody class="tabular-nums">
              <tr v-for="r in p.byPlan" :key="`${r.plan}/${r.cycle}`" class="border-t border-border">
                <td class="py-1.5 font-semibold">{{ planName(r.plan) }} <span class="text-xs font-normal text-muted-foreground">{{ r.cycle }}</span></td>
                <td class="py-1.5 text-right font-bold">{{ count(r.n) }}</td>
                <td class="py-1.5 text-right" :class="r.atRisk ? 'text-amber-700' : 'text-muted-foreground'">{{ count(r.atRisk) }}</td>
                <td v-if="money" class="py-1.5 text-right font-bold">{{ adminUsdShort(r.mrrCents) }}</td>
              </tr>
            </tbody>
          </table>
          <NuxtLink to="/admin/subscriptions/analysis" class="mt-auto inline-flex items-center gap-1 self-start pt-4 text-xs font-bold text-primary hover:underline">How long they stay, and who moves up or down<AppIcon name="arrow" class="h-3 w-3" /></NuxtLink>
        </template>
      </article>
    </div>
  </section>
</template>
