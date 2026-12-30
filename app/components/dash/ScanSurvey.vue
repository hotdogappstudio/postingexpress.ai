<script setup lang="ts">
// Asked before every full scan, so the scan measures the owner's real business: who its direct competitors or similar
// shops are (share of voice is measured against them), and which AI assistants to ask. Nothing is sent until they
// press "Start scan". How many assistants can be ticked follows the plan (see AI_SCAN_LIMITS). The server checks the
// same number again.
// Where the business is and where it serves customers is no longer a question here: it is asked once, when the
// website is added (WebsiteForm.vue), and the scan reads it from there. This form only shows it in one line with a
// "Change" link. The boxes come back by themselves for a website that was never asked (added before that, or at
// sign-up), because the scan cannot run without knowing the country.
const props = defineProps<{ open: boolean; domain: string; busy?: boolean; error?: string; note?: string }>()
const emit = defineEmits<{ close: []; start: [survey: ScanSurvey] }>()

const { account } = useAuth()
const plan = computed<PlanId>(() => account.value?.plan ?? 'starter')
const limits = computed(() => AI_SCAN_LIMITS[plan.value])
const maxEngines = computed(() => limits.value.engines)
const canPickAll = computed(() => maxEngines.value >= SCAN_ENGINES.length)
const bigger = computed(() => biggerAiChecks(limits.value, tx))

const ENGINE_IDS = SCAN_ENGINES.map(e => e.id)
/** The ticked assistants in the usual order, never more than the plan allows. */
const fit = (ids: readonly string[]) => ENGINE_IDS.filter(id => ids.includes(id)).slice(0, maxEngines.value)

const engines = ref<string[]>([])
/** The owner changed a tick since the form opened, so what the server remembers must not undo it. */
const touched = ref(false)
const rivals = ref<string[]>(Array.from({ length: MAX_COMPETITORS }, () => ''))
const problem = ref('')

// ---------- Where the business is: saved with the website, not asked here ----------
/** What is saved for this website. Null until it has loaded, or when nothing is saved. */
const saved = ref<BusinessInfo | null>(null)
/** Still looking up what is saved, so we can't tell yet whether the place has to be asked. */
const placeLoading = ref(false)
/** The owner pressed "Change" to scan for a different place. */
const changing = ref(false)
const country = ref('')
const city = ref('')
const serviceArea = ref('')
/** The place boxes are shown: this website was never asked, or the owner wants to change the answer. */
const askPlace = computed(() => changing.value || (!placeLoading.value && !saved.value?.country))

// The competitors are asked for as website addresses (set by the owner on 28 December 2026): a website can be
// compared on Google (Competitor gap, see shared/utils/rivalGap.ts), a name cannot. A name is still accepted, for a
// competitor without a website, and then counts for the AI answers only.
// Examples from different markets, so owners in any country see what a good answer looks like. Addresses are not translated.
const examples = ['mannings.com.hk', 'donki.com', 'oliveyoung.co.kr']
/** The plan compares the competitors on Google too (see PLAN_EXTRAS). */
const gapInPlan = computed(() => planIncludes(plan.value, 'rivals'))
/** What was typed as a name and not as a website address. */
const namesTyped = computed(() => rivals.value.map(r => r.trim()).filter(r => r && !isWebsiteAddress(r)))

const storageKey = computed(() => `scan-survey:${props.domain}`)

/** Starts from what this website's owner answered last time, then fills any gaps from what the server remembers. */
function restore() {
  problem.value = ''
  changing.value = false
  touched.value = false
  // Until the owner chooses, the first assistants the plan allows are ticked. A choice saved on a bigger plan is cut to fit.
  engines.value = fit(ENGINE_IDS)
  if (import.meta.client) {
    try {
      const last = JSON.parse(localStorage.getItem(storageKey.value) ?? 'null') as Partial<ScanSurvey> | null
      const kept = fit(last?.engines ?? [])
      if (kept.length) engines.value = kept
      const names = last?.competitors ?? []
      rivals.value = Array.from({ length: MAX_COMPETITORS }, (_, i) => names[i] ?? '')
    } catch { /* a saved answer we can't read is ignored */ }
  }
  void loadFromServer()
}

/**
 * What the owner already told us: where the business is (from adding the website), and the competitors and the AI
 * assistants of the website's last full scan. Those assistants are ticked again, also on a device that never ran a
 * scan of this website. A choice saved on a bigger plan is cut to fit.
 */
async function loadFromServer() {
  const domain = props.domain
  saved.value = null
  country.value = ''
  city.value = ''
  serviceArea.value = ''
  placeLoading.value = true
  try {
    const { business } = await $fetch<ContentSetup>('/api/content-setup', { query: { domain } })
    if (props.domain !== domain) return
    saved.value = business
    country.value = business?.country ?? ''
    // A place typed before the country list existed is kept as the city or area, for the owner to tidy up.
    city.value = business?.city || (business?.country ? '' : business?.location ?? '')
    serviceArea.value = typedServiceArea(business)
    const lastPicked = fit(business?.engines ?? [])
    if (lastPicked.length && !touched.value) engines.value = lastPicked
    const names = business?.competitors ?? []
    if (rivals.value.every(r => !r) && names.length) rivals.value = Array.from({ length: MAX_COMPETITORS }, (_, i) => names[i] ?? '')
  } catch {
    // Nothing saved yet, or it could not be read: the place boxes are shown and the owner fills them in.
  } finally {
    if (props.domain === domain) placeLoading.value = false
  }
}
watch(() => props.open, open => open && restore(), { immediate: true })

const allPicked = computed(() => engines.value.length === SCAN_ENGINES.length)
function toggleAll() {
  touched.value = true
  engines.value = allPicked.value ? [] : fit(ENGINE_IDS)
}

const picked = (id: string) => engines.value.includes(id)
/** With every allowed tick used, the other assistants cannot be ticked until one is cleared. A plan with one pick swaps instead. */
const blocked = (id: string) => maxEngines.value > 1 && !picked(id) && engines.value.length >= maxEngines.value
function toggle(id: string) {
  touched.value = true
  if (maxEngines.value === 1) engines.value = [id]
  else if (picked(id)) engines.value = engines.value.filter(x => x !== id)
  else if (!blocked(id)) engines.value = fit([...engines.value, id])
}

function submit() {
  if (askPlace.value && !isCountry(country.value)) {
    problem.value = tx('Please choose the country your company or store is in.')
    return
  }
  if (!engines.value.length) {
    problem.value = tx('Pick at least one AI assistant to ask.')
    return
  }
  problem.value = ''
  const survey: ScanSurvey = { engines: fit(engines.value), competitors: cleanCompetitors(rivals.value) }
  // The assistants and competitors are remembered on this device for next time. The place is saved with the website.
  if (import.meta.client) localStorage.setItem(storageKey.value, JSON.stringify(survey))
  // Only sent when it was asked or changed here; otherwise the scan uses what is saved for the website.
  if (askPlace.value) {
    const where = placeText(country.value, city.value.slice(0, 120))
    Object.assign(survey, { country: country.value, city: city.value.trim().slice(0, 120), location: where, serviceArea: serviceArea.value.trim().slice(0, 300) || where })
  }
  emit('start', survey)
}
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="scan-survey-title" @click.self="!busy && emit('close')">
      <form class="mx-auto my-6 w-full max-w-xl rounded-3xl bg-white p-6 shadow-pop sm:p-7" novalidate @submit.prevent="submit">
        <div class="flex items-start justify-between">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="sparkle" class="h-5 w-5" /></span>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="busy" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <h2 id="scan-survey-title" class="mt-4 text-lg font-extrabold leading-snug [overflow-wrap:anywhere] sm:text-xl"><TextParts :text="tx('Before we scan {domain}')"><template #domain><span class="break-all">{{ domain }}</span></template></TextParts></h2>
        <p class="mt-1 text-sm text-muted-foreground">{{ tx('Two quick questions, so the AI check compares you with the right competitors.') }}</p>

        <!-- Where the business is: one line from what was saved with the website. The boxes only show when it was never asked, or to change it. -->
        <div v-if="askPlace" class="mt-6 rounded-2xl border border-border bg-cream/40 p-4">
          <p v-if="!saved?.country" class="mb-4 text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]">{{ tx('First, tell us where this business is. We ask once and remember it for every scan of {domain}.', { domain }) }}</p>
          <DashLocationFields v-model:country="country" v-model:city="city" v-model:service-area="serviceArea" :invalid="!!problem" :disabled="busy" />
        </div>
        <p v-else class="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-xs text-secondary-foreground">
          <AppIcon name="pin" class="h-3.5 w-3.5 shrink-0" />
          <template v-if="placeLoading">{{ tx('Checking where this business is…') }}</template>
          <template v-else-if="saved">
            <TextParts tag="span" :text="typedServiceArea(saved) ? tx('Scanning for a business in {place}, serving {area}.') : tx('Scanning for a business in {place}.')"><template #place><b>{{ saved.location || countryLabel(saved.country) }}</b></template><template #area><b>{{ saved.serviceArea }}</b></template></TextParts>
            <button type="button" class="font-bold text-primary hover:underline" :disabled="busy" @click="changing = true">{{ tx('Change') }}</button>
          </template>
        </p>

        <fieldset class="mt-6">
          <legend class="text-sm font-extrabold">{{ tx('1. Who are your direct competitors, or similar shops?') }}</legend>
          <p class="mt-0.5 text-xs text-muted-foreground">
            {{ tx('Give the website address of up to {count} shops, services or businesses your customers compare you with, ideally ones in your own city or country.', { count: MAX_COMPETITORS }) }}
            {{ gapInPlan
              ? tx('We count how often AI recommends each of them next to you (your share of voice), and find the Google keywords they are found for and you are not (your competitor gap).')
              : tx('We count how often AI recommends each of them next to you (your share of voice).') }}
            {{ tx('A competitor without a website? Write its name the way customers do, in any language.') }}
          </p>
          <div class="mt-3 space-y-2">
            <input v-for="(_, i) in rivals" :key="i" v-model="rivals[i]" type="text" maxlength="80" autocapitalize="off" autocomplete="off" spellcheck="false" :placeholder="examples[i] ? tx('e.g. {address}', { address: examples[i]! }) : tx('e.g. the website of a shop near you')" :aria-label="tx('Competitor {n}', { n: i + 1 })" class="h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary">
          </div>
          <p v-if="gapInPlan && namesTyped.length" role="status" class="mt-2 rounded-xl bg-amber-50 px-3.5 py-2 text-xs text-amber-900 [overflow-wrap:anywhere]">{{ tx('{names}: without a website address, this is compared in the AI answers only, not on Google.', { names: listInWords(namesTyped, tx) }) }}</p>
          <p class="mt-2 text-xs text-muted-foreground">{{ tx('Leave them blank and AI picks the rivals itself, which is less accurate for local businesses.') }}</p>
        </fieldset>

        <fieldset class="mt-6">
          <div class="flex items-center justify-between gap-3">
            <legend class="text-sm font-extrabold">{{ maxEngines === 1 ? tx('2. Which AI assistant should we ask?') : tx('2. Which AI assistants should we ask?') }}</legend>
            <button v-if="canPickAll" type="button" class="text-xs font-bold text-primary hover:underline" @click="toggleAll">{{ allPicked ? tx('Clear all') : tx('Select all') }}</button>
            <span v-else-if="maxEngines > 1" class="shrink-0 text-xs font-bold text-muted-foreground">{{ tx('{count} of {limit} picked', { count: engines.length, limit: maxEngines }) }}</span>
          </div>
          <p class="mt-0.5 text-xs text-muted-foreground">
            <template v-if="maxEngines === 1">{{ tx('Your {plan} plan asks 1 AI assistant {questions} customer questions in each full scan. Pick the one your customers use most.', { plan: PLANS[plan].name, questions: limits.questions }) }}</template>
            <template v-else-if="canPickAll">{{ tx('Your {plan} plan asks all {count} AI assistants {questions} customer questions each. We only ask the ones you tick.', { plan: PLANS[plan].name, count: maxEngines, questions: limits.questions }) }}</template>
            <template v-else>{{ tx('Your {plan} plan asks up to {count} AI assistants {questions} customer questions each in a full scan. Tick up to {count}.', { plan: PLANS[plan].name, count: maxEngines, questions: limits.questions }) }}</template>
          </p>
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            <label v-for="e in SCAN_ENGINES" :key="e.id" class="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition" :class="[picked(e.id) ? 'border-primary bg-secondary/60' : 'border-border', blocked(e.id) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer', !picked(e.id) && !blocked(e.id) ? 'hover:bg-muted/60' : '']">
              <input :type="maxEngines === 1 ? 'radio' : 'checkbox'" name="scan-engine" :value="e.id" :checked="picked(e.id)" :disabled="blocked(e.id)" class="h-4 w-4 shrink-0 accent-primary" @change="toggle(e.id)">
              <span class="min-w-0"><b class="flex items-center gap-1.5">{{ e.name }}<span v-if="SCAN_ENGINE_BETA.includes(e.id)" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{{ tx('Beta') }}</span></b><span class="text-xs text-muted-foreground">{{ e.owner }}</span></span>
            </label>
          </div>
          <p v-if="bigger.length" class="mt-2 text-xs text-muted-foreground">
            {{ tx('Want a bigger AI check?') }} {{ bigger.join('. ') }}.
            <NuxtLink to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
          </p>
        </fieldset>

        <p v-if="note" role="status" class="mt-6 rounded-xl bg-secondary px-3.5 py-2.5 text-sm font-semibold text-secondary-foreground">{{ note }}</p>
        <p v-if="problem || error" role="alert" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ problem || error }}</p>
        <button type="submit" :disabled="busy || placeLoading" class="mt-6 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60">
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {{ busy ? tx('Starting…') : tx('Start scan') }}<AppIcon v-if="!busy" name="arrow" class="h-4 w-4" />
        </button>
        <p class="mt-2 text-center text-xs text-muted-foreground">{{ tx('A full scan takes {time}. You can leave this page while it runs.', { time: fullScanTime(plan, tx) }) }}</p>
      </form>
    </div>
  </Transition>
</template>
