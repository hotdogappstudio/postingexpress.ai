<script setup lang="ts">
/**
 * Ad spend, typed in by the marketing team: one amount per month, channel, platform and country. The Marketing
 * report divides it by sign-ups and revenue. `changed` tells the page to load its numbers again.
 */
const emit = defineEmits<{ changed: [] }>()

const { can } = useStaff()
const { say } = useAdminNotice()
const mayEdit = computed(() => can('marketing.manage'))

const { data, status, error, refresh } = useLazyFetch<AdminSpendEntry[]>('/api/admin/marketing/spend')
const showAll = ref(false)
const SHOWN = 12
const entries = computed(() => data.value ?? [])
const visible = computed(() => (showAll.value ? entries.value : entries.value.slice(0, SHOWN)))
const place = (code: string) => (code ? countryName(code) : 'Not one country')

// ---------- Add or change ----------
interface Form { month: string; channel: MarketingChannelId; source: string; country: string; amount: string | number; note: string }
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const form = ref<Form | null>(null)
/** Set while an entry is being changed: what it is for stays as it is, only the amount and the note change. */
const editing = ref<AdminSpendEntry | null>(null)
const busy = ref(false)
const formError = ref('')
const platforms = computed(() => (form.value ? channelSources(form.value.channel) : []))
const platformList = useId()

function add() {
  editing.value = null
  formError.value = ''
  form.value = { month: thisMonth(), channel: 'paid_search', source: '', country: '', amount: '', note: '' }
}
function change(e: AdminSpendEntry) {
  editing.value = e
  formError.value = ''
  form.value = { month: e.month.slice(0, 7), channel: e.channel, source: e.source, country: e.country, amount: (e.amountCents / 100).toFixed(2), note: e.note }
}
/** The entry that is already there for the same month, channel, platform and country: saving replaces its amount. */
const existing = computed(() => {
  const f = form.value
  if (!f || editing.value) return null
  return entries.value.find(e => e.month.slice(0, 7) === f.month && e.channel === f.channel && e.country === f.country && e.source === sourceName(f.source)) ?? null
})

async function save() {
  const f = form.value
  if (!f) return
  // A number field hands back a number once something is typed, and an empty text when it is cleared.
  const typed = String(f.amount ?? '').trim()
  const amount = Number(typed)
  if (!/^\d{4}-\d{2}$/.test(f.month)) { formError.value = 'Please pick a month.'; return }
  if (typed === '' || !Number.isFinite(amount) || amount < 0) { formError.value = 'Please enter the amount in US dollars, for example 1500.'; return }
  busy.value = true
  formError.value = ''
  try {
    await $fetch('/api/admin/marketing/spend', { method: 'POST', body: { month: f.month, channel: f.channel, source: f.source, country: f.country, amount, note: f.note } })
    say(`Saved: ${adminUsd(Math.round(amount * 100))} on ${channelLabel(f.channel)} in ${spendMonthName(f.month)}.`)
    form.value = null
    await refresh()
    emit('changed')
  } catch (err) {
    formError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Delete ----------
const removing = ref<AdminSpendEntry | null>(null)
const removeError = ref('')
async function remove() {
  const e = removing.value
  if (!e) return
  busy.value = true
  removeError.value = ''
  try {
    await $fetch(`/api/admin/marketing/spend/${e.id}`, { method: 'DELETE' })
    say('Deleted the ad spend entry.')
    removing.value = null
    await refresh()
    emit('changed')
  } catch (err) {
    removeError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const field = 'mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-medium text-foreground outline-none focus:border-primary disabled:bg-muted/60 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
</script>

<template>
  <section id="spend" class="scroll-mt-24">
    <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-base font-extrabold tracking-tight">Ad spend</h2>
        <p class="mt-1 max-w-3xl text-sm text-muted-foreground">What was spent each month, per channel, platform and country, in US dollars. The report spreads a month's amount evenly over its days, so a period of 10 days counts a third of a 30-day month.</p>
      </div>
      <button v-if="mayEdit" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110" @click="add"><AppIcon name="plus" class="h-4 w-4" />Add ad spend</button>
    </div>

    <AdminTable :loading="status === 'pending'" :empty="!entries.length" :error="error ? apiErrorMessage(error) : null" :empty-text="mayEdit ? 'No ad spend entered yet. Add what was spent, and the report shows the cost per sign-up and the return on ad spend.' : 'No ad spend entered yet.'">
      <template #head><tr><th>Month</th><th>Channel</th><th>Platform</th><th>Country</th><th class="num">Amount</th><th>Note</th><th>Entered by</th><th v-if="mayEdit"><span class="sr-only">Actions</span></th></tr></template>
      <tr v-for="e in visible" :key="e.id">
        <td class="whitespace-nowrap font-semibold">{{ spendMonthName(e.month) }}</td>
        <td class="whitespace-nowrap"><span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-full" :style="{ backgroundColor: channelColor(e.channel) }" />{{ channelLabel(e.channel) }}</span></td>
        <td :class="e.source ? '' : 'text-muted-foreground'">{{ e.source || 'Not one platform' }}</td>
        <td :class="e.country ? '' : 'text-muted-foreground'">{{ place(e.country) }}</td>
        <td class="num font-bold">{{ adminUsd(e.amountCents) }}</td>
        <td class="max-w-xs truncate text-muted-foreground" :title="e.note">{{ e.note || '–' }}</td>
        <td class="whitespace-nowrap text-xs text-muted-foreground">{{ e.updatedBy }}<span class="block">{{ fmtDate(e.updatedAt) }}</span></td>
        <td v-if="mayEdit" class="whitespace-nowrap text-right">
          <button type="button" class="inline-grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="`Change the amount for ${channelLabel(e.channel)}, ${spendMonthName(e.month)}`" @click="change(e)"><AppIcon name="pen" class="h-4 w-4" /></button>
          <button type="button" class="inline-grid h-8 w-8 place-items-center rounded-full text-rose-700 hover:bg-rose-50" :aria-label="`Delete the entry for ${channelLabel(e.channel)}, ${spendMonthName(e.month)}`" @click="removeError = ''; removing = e"><AppIcon name="trash" class="h-4 w-4" /></button>
        </td>
      </tr>
    </AdminTable>
    <button v-if="entries.length > SHOWN" type="button" class="mt-3 text-xs font-bold text-primary hover:underline" @click="showAll = !showAll">{{ showAll ? 'Show fewer' : `Show all ${entries.length}` }}</button>

    <AdminDialog v-if="form" :title="editing ? 'Change ad spend' : 'Add ad spend'" :confirm-label="editing || existing ? 'Save the new amount' : 'Add ad spend'" :busy="busy" :error="formError" @close="form = null" @confirm="save">
      <p v-if="editing" class="text-muted-foreground">To move this amount to another month, channel, platform or country, delete it and add it again.</p>
      <div class="grid grid-cols-2 gap-3">
        <label :class="label">Month
          <input v-model="form.month" type="month" required :disabled="!!editing" :class="field" />
        </label>
        <label :class="label">Amount (US dollars)
          <input v-model="form.amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="1500" required :class="field" />
        </label>
        <label :class="label">Channel
          <select v-model="form.channel" :disabled="!!editing" :class="field">
            <option v-for="id in SPEND_CHANNEL_IDS" :key="id" :value="id">{{ channelLabel(id) }}</option>
          </select>
        </label>
        <label :class="label">Platform (optional)
          <input v-model="form.source" type="text" maxlength="100" :list="platformList" :placeholder="platforms.includes('Google') ? 'Google' : platforms[0] ?? 'Name'" :disabled="!!editing" :class="field" />
          <datalist :id="platformList"><option v-for="p in platforms" :key="p" :value="p" /></datalist>
        </label>
        <label :class="label" class="col-span-2">Country the money was spent on
          <select v-model="form.country" :disabled="!!editing" :class="field">
            <option value="">Not one country (worldwide, or several at once)</option>
            <optgroup label="Main markets"><option v-for="c in MAIN_COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option></optgroup>
            <optgroup label="Other countries"><option v-for="c in OTHER_COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option></optgroup>
          </select>
        </label>
        <label :class="label" class="col-span-2">Note (optional)
          <input v-model="form.note" type="text" maxlength="300" placeholder="For example: brand keywords, invoice 1042" :class="field" />
        </label>
      </div>
      <p v-if="existing" class="rounded-xl bg-amber-50 px-3.5 py-2.5 font-semibold text-amber-900">There is already {{ adminUsd(existing.amountCents) }} entered for this month, channel, platform and country. Saving replaces it: enter the month's total.</p>
      <p v-else-if="!form.country" class="text-muted-foreground">Spend that is not for one country only counts when no country is picked in the report.</p>
    </AdminDialog>

    <AdminDialog v-if="removing" title="Delete this ad spend?" confirm-label="Delete" danger :busy="busy" :error="removeError" @close="removing = null" @confirm="remove">
      <p><b>{{ adminUsd(removing.amountCents) }}</b> on {{ channelLabel(removing.channel) }}{{ removing.source ? ` (${removing.source})` : '' }}, {{ removing.country ? countryName(removing.country) : 'not for one country' }}, {{ spendMonthName(removing.month) }}.</p>
      <p class="text-muted-foreground">The report will count this channel without it.</p>
    </AdminDialog>
  </section>
</template>
