<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Discount codes — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

/**
 * Discount codes for plans. Staff make a code here; a customer types it when they start a plan (the sign-up box and
 * Plan & billing). What a code gives cannot be changed afterwards, only its name, its last day and whether it is on.
 */
const { say } = useAdminNotice()
const { data, status, error, refresh } = useLazyFetch<AdminDiscountCode[]>('/api/admin/discounts')
const codes = computed(() => data.value ?? [])

const STATES: Record<DiscountState, AdminTone> = {
  active: { label: 'Active', tone: adminTones.good },
  expired: { label: 'Expired', tone: adminTones.warn },
  off: { label: 'Switched off', tone: adminTones.off }
}
const stateOf = (c: AdminDiscountCode) => STATES[discountState(c)]

// ---------- Days ----------
// Staff pick a day. The code can be used until the end of that day where they are.
const pad = (n: number) => String(n).padStart(2, '0')
const dayOf = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const endOfDay = (day: string): string | null => {
  const [y, m, d] = day.split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString()
}
const today = () => dayOf(new Date().toISOString())

// ---------- Create ----------
interface Form { name: string; code: string; kind: DiscountKind; value: string | number; duration: DiscountDuration; months: string | number; lastDay: string }
const form = ref<Form | null>(null)
const busy = ref(false)
const formError = ref('')
function add() {
  formError.value = ''
  form.value = { name: '', code: '', kind: 'percent', value: '', duration: 'once', months: 3, lastDay: '' }
}

/** What the form would make, once it is filled in well enough to say. */
const draft = computed<DiscountTerms | null>(() => {
  const f = form.value
  if (!f) return null
  const value = Number(String(f.value ?? '').trim() || NaN)
  const months = Number(String(f.months ?? '').trim() || NaN)
  if (f.kind === 'percent' ? !(Number.isInteger(value) && value >= 1 && value <= 100) : !(value > 0 && value * 100 <= DISCOUNT_LIMITS.amountMaxCents)) return null
  if (f.duration === 'repeating' && !(Number.isInteger(months) && months >= 1 && months <= DISCOUNT_LIMITS.monthsMax)) return null
  return {
    kind: f.kind, percentOff: f.kind === 'percent' ? value : null, amountOffCents: f.kind === 'amount' ? Math.round(value * 100) : null,
    duration: f.duration, durationMonths: f.duration === 'repeating' ? months : null
  }
})
/** What each plan's monthly payment comes to with the code, so a too generous code is seen before it is made. */
const examples = computed(() => {
  const terms = draft.value
  if (!terms) return []
  return (Object.keys(PLANS) as PlanId[]).map((id) => {
    const full = chargeAmount(id, 'monthly') * 100
    return { name: PLANS[id].name, full: adminUsd(full), now: adminUsd(discountedCents(full, terms)), free: discountedCents(full, terms) === 0 }
  })
})
/**
 * The plans sold in modules only take a code that lowers the first payment: any other code is refused there (see
 * firstPaymentCodeOnly in server/services/billing/picks.ts). So this page never shows what such a code would give on them.
 */
const forModules = (c: { duration: DiscountDuration }) => c.duration === 'once'
/** The same for each module on sale, for a code the plans sold in modules take. A customer who buys two pays both, less the code once. */
const moduleExamples = computed(() => {
  const terms = draft.value
  if (!terms || !forModules(terms)) return []
  return MODULES_ON_SALE.flatMap(module => (Object.keys(PLANS) as PlanId[]).map((size) => {
    const full = modulePrice(module, size, 'monthly') * 100
    return { name: modulePartName(module, size), full: adminUsd(full), now: adminUsd(discountedCents(full, terms)), free: discountedCents(full, terms) === 0 }
  }))
})

async function create() {
  const f = form.value
  if (!f) return
  const code = normalizeCode(f.code)
  if (!f.name.trim()) { formError.value = 'Please give the code a name, for example "Black Friday 2027".'; return }
  if (!DISCOUNT_CODE_PATTERN.test(code)) { formError.value = 'A code is 3 to 24 letters and digits. A dash or underscore may sit inside it, like WELCOME-2027.'; return }
  if (!draft.value) {
    formError.value = f.duration === 'repeating' && !(Number(f.months) >= 1)
      ? `Please enter for how many months, from 1 to ${DISCOUNT_LIMITS.monthsMax}.`
      : f.kind === 'percent' ? 'Please enter a percentage: a whole number from 1 to 100.' : 'Please enter the amount in US dollars, for example 10.'
    return
  }
  if (f.lastDay && f.lastDay < today()) { formError.value = 'The last day is already over. Pick today or a later day, or leave it empty.'; return }
  busy.value = true
  formError.value = ''
  try {
    const made = await $fetch<AdminDiscountCode>('/api/admin/discounts', {
      method: 'POST',
      body: { name: f.name, code, kind: f.kind, value: Number(f.value), duration: f.duration, months: f.duration === 'repeating' ? Number(f.months) : undefined, expiresAt: f.lastDay ? endOfDay(f.lastDay) : null }
    })
    say(`Created ${made.code}: ${discountLabel(made)}.`)
    form.value = null
    await refresh()
  } catch (err) {
    formError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Change the name or the last day ----------
const editing = ref<AdminDiscountCode | null>(null)
const edit = ref({ name: '', lastDay: '' })
const editError = ref('')
function change(c: AdminDiscountCode) {
  editError.value = ''
  editing.value = c
  edit.value = { name: c.name, lastDay: dayOf(c.expiresAt) }
}
async function saveChange() {
  const c = editing.value
  if (!c) return
  const name = edit.value.name.trim()
  if (!name) { editError.value = 'Please give the code a name.'; return }
  // Only what was changed is sent, so an expired code can still be renamed.
  const body: { name?: string; expiresAt?: string | null } = {}
  if (name !== c.name) body.name = name
  if (edit.value.lastDay !== dayOf(c.expiresAt)) {
    if (edit.value.lastDay && edit.value.lastDay < today()) { editError.value = 'The last day is already over. Pick today or a later day, or leave it empty.'; return }
    body.expiresAt = edit.value.lastDay ? endOfDay(edit.value.lastDay) : null
  }
  if (!Object.keys(body).length) { editing.value = null; return }
  busy.value = true
  editError.value = ''
  try {
    await $fetch(`/api/admin/discounts/${c.id}`, { method: 'PATCH', body })
    say(`Saved ${c.code}.`)
    editing.value = null
    await refresh()
  } catch (err) {
    editError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Switch off and on (asks first) ----------
const switching = ref<AdminDiscountCode | null>(null)
const switchError = ref('')
async function flip() {
  const c = switching.value
  if (!c) return
  busy.value = true
  switchError.value = ''
  try {
    await $fetch(`/api/admin/discounts/${c.id}`, { method: 'PATCH', body: { active: !c.active } })
    say(c.active ? `${c.code} is switched off. Nobody new can use it.` : `${c.code} is switched on again.`)
    switching.value = null
    await refresh()
  } catch (err) {
    switchError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const copied = ref('')
async function copy(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    copied.value = code
    setTimeout(() => { if (copied.value === code) copied.value = '' }, 1500)
  } catch { /* The code can still be selected and copied by hand. */ }
}

const field = 'mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-medium text-foreground outline-none focus:border-primary disabled:bg-muted/60 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
const small = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary'
</script>

<template>
  <div>
    <AdminPageHeader title="Discount codes" description="Promo codes for plans. A customer types one code when they start a plan, on the sign-up box or on Plan & billing. Each customer can use one code, once: a second one is refused, also after they used up or cancelled the first.">
      <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110" @click="add"><AppIcon name="plus" class="h-4 w-4" />New discount code</button>
    </AdminPageHeader>

    <AdminTable :loading="status === 'pending'" :empty="!codes.length" :error="error ? apiErrorMessage(error) : null" empty-text="No discount codes yet. Make the first one with “New discount code”.">
      <template #head><tr><th>Name</th><th>Code</th><th>Discount</th><th>Lasts for</th><th>Can be used until</th><th class="num">Times used</th><th>Status</th><th>Made by</th><th><span class="sr-only">Actions</span></th></tr></template>
      <tr v-for="c in codes" :key="c.id">
        <td class="max-w-56 font-semibold [overflow-wrap:anywhere]">{{ c.name }}</td>
        <td class="whitespace-nowrap">
          <code class="rounded-md bg-muted px-1.5 py-0.5 text-[13px] font-bold">{{ c.code }}</code>
          <button type="button" class="ml-1 inline-grid h-7 w-7 place-items-center rounded-full align-middle hover:bg-muted" :aria-label="`Copy the code ${c.code}`" @click="copy(c.code)"><AppIcon :name="copied === c.code ? 'check' : 'copy'" class="h-3.5 w-3.5" /></button>
        </td>
        <td class="whitespace-nowrap font-bold">{{ discountValueText(c) }}</td>
        <td class="whitespace-nowrap"><span class="inline-block first-letter:uppercase">{{ discountDurationText(c) }}</span><span v-if="!forModules(c)" class="block text-xs text-muted-foreground">Not for plans sold in modules</span></td>
        <td class="whitespace-nowrap" :class="c.expiresAt ? '' : 'text-muted-foreground'">{{ c.expiresAt ? fmtDate(c.expiresAt) : 'No last day' }}</td>
        <td class="num">{{ c.timesUsed.toLocaleString('en') }}</td>
        <td><AdminBadge :tone="stateOf(c).tone">{{ stateOf(c).label }}</AdminBadge></td>
        <td class="whitespace-nowrap text-xs text-muted-foreground">{{ c.createdBy || '–' }}<span class="block">{{ fmtDate(c.createdAt) }}</span></td>
        <td class="whitespace-nowrap text-right">
          <button type="button" :class="small" :aria-label="`Change the name or last day of ${c.code}`" @click="change(c)">Change</button>
          <button type="button" class="ml-1.5" :class="small" :aria-label="`${c.active ? 'Switch off' : 'Switch on'} ${c.code}`" @click="switchError = ''; switching = c">{{ c.active ? 'Switch off' : 'Switch on' }}</button>
        </td>
      </tr>
    </AdminTable>
    <p class="mt-3 max-w-3xl text-xs text-muted-foreground">Codes are for plans only (monthly and yearly). Extra credit packs are always full price. A code counts as used once the customer has started a plan with it, also when that plan begins with a free trial.</p>
    <p class="mt-2 max-w-3xl text-xs text-muted-foreground">On the plans sold in modules ({{ MODULES_ON_SALE.map(m => MODULES[m].name).join(', ') }}) a code only ever lowers the first payment. A code made for a number of months, or for every payment, is refused there: it works on the plans sold before the modules only.</p>

    <AdminDialog v-if="form" title="New discount code" confirm-label="Create the code" :busy="busy" :error="formError" @close="form = null" @confirm="create">
      <div class="grid grid-cols-2 gap-3">
        <label :class="label" class="col-span-2">Name (only staff see it)
          <input v-model="form.name" type="text" :maxlength="DISCOUNT_LIMITS.nameMax" placeholder="Black Friday 2027" required :class="field" />
        </label>
        <div class="col-span-2">
          <label :class="label" for="discount-code">Code (what the customer types)</label>
          <div class="flex gap-2">
            <input id="discount-code" v-model="form.code" type="text" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SAVE20" required class="font-mono uppercase placeholder:normal-case" :class="field" />
            <button type="button" class="mt-1 h-10 shrink-0 rounded-xl border border-border bg-white px-3 text-sm font-bold hover:border-primary/50 hover:text-primary" @click="form.code = newDiscountCode()">Generate</button>
          </div>
        </div>
        <label :class="label">Type
          <select v-model="form.kind" :class="field">
            <option value="percent">Percent off</option>
            <option value="amount">Fixed amount off</option>
          </select>
        </label>
        <label :class="label">{{ form.kind === 'percent' ? 'Percent (1 to 100)' : 'Amount (US dollars)' }}
          <input v-model="form.value" type="number" :inputmode="form.kind === 'percent' ? 'numeric' : 'decimal'" min="0" :max="form.kind === 'percent' ? 100 : undefined" :step="form.kind === 'percent' ? 1 : 0.01" :placeholder="form.kind === 'percent' ? '20' : '10'" required :class="field" />
        </label>
        <label :class="label" class="col-span-2 sm:col-span-1">The discount lasts for
          <select v-model="form.duration" :class="field">
            <option value="once">The first payment only</option>
            <option value="repeating">A number of months</option>
            <option value="forever">Every payment</option>
          </select>
        </label>
        <label v-if="form.duration === 'repeating'" :class="label" class="col-span-2 sm:col-span-1">Months (1 to {{ DISCOUNT_LIMITS.monthsMax }})
          <input v-model="form.months" type="number" inputmode="numeric" min="1" :max="DISCOUNT_LIMITS.monthsMax" step="1" required :class="field" />
        </label>
        <label :class="label" class="col-span-2">Last day customers can use it (optional)
          <input v-model="form.lastDay" type="date" :min="today()" :class="field" />
        </label>
      </div>
      <p class="text-xs text-muted-foreground">{{ form.lastDay ? 'After that day nobody new can use the code. Plans started with it before keep their discount.' : 'With no last day the code works until you switch it off.' }}</p>
      <div v-if="draft" class="rounded-xl bg-muted/50 px-3.5 py-2.5">
        <p class="font-bold">Customers get {{ discountLabel(draft) }}.</p>
        <ul class="mt-1 text-xs text-muted-foreground">
          <li v-for="e in examples" :key="e.name">{{ e.name }} monthly: {{ e.full }} becomes <b :class="e.free ? 'text-rose-700' : 'text-foreground'">{{ e.now }}</b><span v-if="e.free" class="font-semibold text-rose-700"> (free)</span></li>
        </ul>
        <p v-if="form.duration === 'repeating'" class="mt-1 text-xs text-muted-foreground">The months count from the day the plan starts, the free trial included. A yearly plan is paid once a year, so it gets the discount on the payments that fall in those months.</p>
        <template v-if="moduleExamples.length">
          <p class="mt-2 text-xs font-bold text-muted-foreground">On the plans sold in modules, on the first payment:</p>
          <ul class="mt-0.5 text-xs text-muted-foreground">
            <li v-for="e in moduleExamples" :key="e.name">{{ e.name }} monthly: {{ e.full }} becomes <b :class="e.free ? 'text-rose-700' : 'text-foreground'">{{ e.now }}</b><span v-if="e.free" class="font-semibold text-rose-700"> (free)</span></li>
          </ul>
        </template>
      </div>
      <p v-if="form.duration !== 'once'" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
        This code will only work on the plans sold before the modules. The plans sold in modules refuse it: there a code only ever lowers the first payment. For those, pick "The first payment only".
      </p>
      <p class="text-xs font-semibold text-amber-800">Check it before you create it: what a code gives cannot be changed afterwards. You can only rename it, move its last day, or switch it off.</p>
    </AdminDialog>

    <AdminDialog v-if="editing" :title="`Change ${editing.code}`" confirm-label="Save" :busy="busy" :error="editError" @close="editing = null" @confirm="saveChange">
      <p class="text-muted-foreground">{{ discountValueText(editing) }}, {{ discountDurationText(editing) }}. This cannot be changed: make a new code for another discount.</p>
      <label :class="label">Name (only staff see it)
        <input v-model="edit.name" type="text" :maxlength="DISCOUNT_LIMITS.nameMax" required :class="field" />
      </label>
      <label :class="label">Last day customers can use it
        <input v-model="edit.lastDay" type="date" :class="field" />
      </label>
      <p class="text-xs text-muted-foreground">Leave the day empty for a code that never expires. Plans already started with the code keep their discount whatever you pick.</p>
    </AdminDialog>

    <AdminDialog v-if="switching" :title="switching.active ? 'Switch this code off?' : 'Switch this code on again?'" :confirm-label="switching.active ? 'Switch off' : 'Switch on'" :danger="switching.active" :busy="busy" :error="switchError" @close="switching = null" @confirm="flip">
      <p v-if="switching.active"><b>{{ switching.code }}</b> ({{ switching.name }}) can no longer be used to start a plan. Customers who already started a plan with it keep their discount.</p>
      <p v-else><b>{{ switching.code }}</b> ({{ switching.name }}) can be used again: {{ discountLabel(switching) }}.</p>
      <p v-if="!switching.active && discountState({ active: true, expiresAt: switching.expiresAt }) === 'expired'" class="font-semibold text-amber-800">Its last day ({{ fmtDate(switching.expiresAt) }}) is over, so it stays unusable until you also move that day.</p>
    </AdminDialog>
  </div>
</template>
