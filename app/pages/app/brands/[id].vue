<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })

// The Brand Brain of one brand, filled in by hand: Basics, Products and facts, Voice, Rules, Markets (see
// shared/utils/brandBrain.ts). ?part=voice in the address opens a part, so Home can lead straight to it.
const route = useRoute()
const id = String(route.params.id)
const { can } = useCan()

const { data, error: loadError, refresh } = await useFetch<BrandBrain>(`/api/brands/${encodeURIComponent(id)}/brain`)
useSeoMeta({ title: () => tx('{brand} — PostingExpress.ai', { brand: data.value?.brand.name ?? tx('Brands') }), robots: 'noindex' })
// Home, the Brands page and the bell show how far a brand is filled in: they are told after every change.
const list = useBrandList({ lazy: true, server: false, immediate: false })

const missing = computed(() => loadError.value?.statusCode === 404)
const archived = computed(() => !!data.value?.brand.archivedAt)
const mayEdit = computed(() => can('brands.edit') && !archived.value)
const part = computed<BrandPart>(() => BRAND_PARTS.find(p => p.id === route.query.part)?.id ?? 'basics')
const filled = computed(() => data.value?.brand.parts ?? [])

const notice = ref('')
const error = ref('')
const busy = ref('')
watch(part, () => { notice.value = ''; error.value = '' })
async function run(key: string, fn: () => Promise<unknown>, done: string) {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    await fn()
    await Promise.all([refresh(), list.refresh()])
    notice.value = done
    return true
  } catch (err) {
    error.value = apiErrorMessage(err)
    return false
  } finally {
    busy.value = ''
  }
}
/** What a form's own check says about a box that is filled in wrongly. */
const refuse = (message: string) => { notice.value = ''; error.value = tx(message) }

// ---------- Basics and Voice: two forms that start from what is saved ----------
const savedBasics = () => ({
  name: data.value?.brand.name ?? '', website: data.value?.brand.website ?? '', description: data.value?.brand.description ?? '',
  audience: data.value?.audience ?? '', difference: data.value?.difference ?? '', howToBuy: data.value?.howToBuy ?? ''
})
const savedVoice = () => ({
  tones: [...(data.value?.tones ?? [])], emoji: data.value?.emoji ?? 'few' as BrandEmoji, voiceNotes: data.value?.voiceNotes ?? '',
  // Always one empty box to type the next post in, while there is room.
  samples: data.value?.samples.length ? [...data.value.samples] : ['']
})
const basics = reactive(savedBasics())
const voice = reactive(savedVoice())
async function saveBasics() {
  const parsed = brandBasicsSchema.safeParse(basics)
  if (!parsed.success) return refuse(parsed.error.issues[0]!.message)
  if (await run('basics', () => $fetch(`/api/brands/${id}`, { method: 'PATCH', body: basics }), tx('The basics were saved.'))) Object.assign(basics, savedBasics())
}
async function saveVoice() {
  const parsed = brandVoiceSchema.safeParse(voice)
  if (!parsed.success) return refuse(parsed.error.issues[0]!.message)
  if (await run('voice', () => $fetch(`/api/brands/${id}/voice`, { method: 'PUT', body: voice }), tx('The voice was saved.'))) Object.assign(voice, savedVoice())
}
/** The website reader filled in these boxes: the forms show them, and keep what is typed in the other boxes. */
function filledFromWebsite(kinds: BrandSuggestionKind[]) {
  for (const s of BRAND_SUGGESTIONS) {
    if (!kinds.includes(s.id) || !s.field) continue
    if (s.field === 'voiceNotes') voice.voiceNotes = savedVoice().voiceNotes
    else basics[s.field] = savedBasics()[s.field]
  }
}
const toneFull = (tone: BrandTone) => voice.tones.length >= MAX_BRAND_TONES && !voice.tones.includes(tone)

// ---------- Products and facts ----------
const editing = ref<'' | 'new' | string>('')
const fact = reactive({ kind: 'product' as BrandFactKind, title: '', details: '', sourceUrl: '' })
const titleInput = ref<HTMLInputElement | null>(null)
function openFact(kind: BrandFactKind, saved?: BrandFact) {
  Object.assign(fact, { kind, title: saved?.title ?? '', details: saved?.details ?? '', sourceUrl: saved?.sourceUrl ?? '' })
  editing.value = saved?.id ?? 'new'
  notice.value = ''
  error.value = ''
  nextTick(() => titleInput.value?.focus())
}
async function saveFact() {
  const parsed = brandFactSchema.safeParse(fact)
  if (!parsed.success) return refuse(parsed.error.issues[0]!.message)
  const at = editing.value
  const saved = await run('fact', () => at === 'new'
    ? $fetch(`/api/brands/${id}/facts`, { method: 'POST', body: fact })
    : $fetch(`/api/brands/${id}/facts/${at}`, { method: 'PATCH', body: fact }), tx('{name} was saved.', { name: parsed.data.title }))
  if (saved) editing.value = ''
}
function removeFact(f: BrandFact) {
  if (!confirm(tx('Remove "{name}"? This cannot be undone.', { name: f.title }))) return
  if (editing.value === f.id) editing.value = ''
  return run(f.id, () => $fetch(`/api/brands/${id}/facts/${f.id}`, { method: 'DELETE' }), tx('{name} was removed.', { name: f.title }))
}
const factGroups = computed(() => [
  { kind: 'product' as const, title: tx('Products and services'), empty: tx('No products yet.'), add: tx('Add a product') },
  { kind: 'fact' as const, title: tx('Facts'), empty: tx('No facts yet. A fact is something true about your business, such as "Made in Hong Kong" or "Free delivery over $300".'), add: tx('Add a fact') }
].map(g => ({ ...g, items: data.value?.facts.filter(f => f.kind === g.kind) ?? [] })))
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
const shortLink = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

// ---------- Rules ----------
const newRule = reactive<Record<BrandRuleKind, string>>({ never_word: '', never_claim: '', keep: '', always: '' })
const rulesOf = (kind: BrandRuleKind) => data.value?.rules.filter(r => r.kind === kind) ?? []
async function addRule(kind: BrandRuleKind) {
  const parsed = brandRuleSchema.safeParse({ kind, text: newRule[kind] })
  if (!parsed.success) return refuse(parsed.error.issues[0]!.message)
  if (await run(kind, () => $fetch(`/api/brands/${id}/rules`, { method: 'POST', body: parsed.data }), tx('The rule was added.'))) newRule[kind] = ''
}
const removeRule = (r: BrandRule) => run(r.id, () => $fetch(`/api/brands/${id}/rules/${r.id}`, { method: 'DELETE' }), tx('The rule was removed.'))

// ---------- Markets (components/dash/BrandMarkets.vue) ----------
const marketTyped = ref(false)

// ---------- Leaving with something typed and not saved ----------
const unsaved = computed(() => mayEdit.value && (
  JSON.stringify(basics) !== JSON.stringify(savedBasics())
  || JSON.stringify({ ...voice, samples: voice.samples.filter(s => s.trim()) }) !== JSON.stringify({ ...savedVoice(), samples: data.value?.samples ?? [] })
  || marketTyped.value || !!editing.value || Object.values(newRule).some(v => v.trim())
))
onBeforeRouteLeave(() => !unsaved.value || confirm(tx('You have changes that are not saved. Leave this page?')))

const field = 'mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary disabled:opacity-70'
const label = 'text-xs font-bold text-muted-foreground'
const primary = 'inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60'
const small = 'inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
const spinner = 'h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white'
</script>

<template>
  <div>
    <NuxtLink to="/app/brands" class="mb-3 inline-flex items-center gap-1 text-sm font-bold text-muted-foreground hover:text-primary"><AppIcon name="arrow" class="h-4 w-4 rotate-180" />{{ tx('Brands') }}</NuxtLink>
    <DashPageHeader hub="brands" :title="data?.brand.name ?? tx('Brand')" :description="tx('The Brand Brain: what your posts may say, and how they should sound. You fill it in once and can change it any time.')" />

    <DashCard v-if="loadError || !data">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ missing ? tx('We could not find this brand.') : tx('We could not load this brand. Please refresh the page.') }}</p>
    </DashCard>

    <template v-else>
      <nav class="mb-5 flex flex-wrap gap-1.5" :aria-label="tx('Parts of the Brand Brain')">
        <NuxtLink
          v-for="p in BRAND_PARTS" :key="p.id" :to="{ query: { part: p.id } }" replace
          class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition"
          :class="part === p.id ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground hover:border-primary hover:text-primary'"
          :aria-current="part === p.id ? 'page' : undefined"
        >
          {{ tx(p.label) }}
          <template v-if="filled.includes(p.id)"><AppIcon name="check" class="h-3.5 w-3.5" :class="part === p.id ? '' : 'text-emerald-600'" /><span class="sr-only">{{ tx('Filled in') }}</span></template>
        </NuxtLink>
      </nav>

      <p v-if="archived" class="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{{ tx('This brand is archived. Restore it before you change it.') }}</p>
      <p v-else-if="!mayEdit" class="mb-4 rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{{ tx('You can look at this brand. Ask the account owner if you need to change it.') }}</p>
      <p v-if="notice" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 [overflow-wrap:anywhere]">{{ notice }}</p>
      <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>

      <DashBrandReader v-if="mayEdit" :brain="data" :busy="busy" :run="run" @filled="filledFromWebsite" />

      <!-- Basics -->
      <DashCard v-if="part === 'basics'" :title="tx('Basics')" :subtitle="tx('Who you are and who you sell to.')">
        <form class="max-w-2xl" novalidate @submit.prevent="saveBasics">
          <fieldset :disabled="!mayEdit || !!busy" class="space-y-4">
            <label class="block"><span :class="label">{{ tx('Brand name') }}</span>
              <input v-model="basics.name" type="text" maxlength="80" autocomplete="off" :class="field" class="h-11"></label>
            <label class="block"><span :class="label">{{ tx('Website') }} {{ tx('(optional)') }}</span>
              <input v-model="basics.website" type="text" inputmode="url" autocapitalize="none" spellcheck="false" placeholder="yourshop.com" :class="field" class="h-11"></label>
            <label class="block"><span :class="label">{{ tx('What does this brand sell?') }}</span>
              <textarea v-model="basics.description" rows="3" maxlength="600" :placeholder="tx('e.g. Handmade candles and gift sets for new homes')" :class="field" class="py-2.5" /></label>
            <label class="block"><span :class="label">{{ tx('Who buys from you?') }}</span>
              <textarea v-model="basics.audience" rows="3" maxlength="600" :placeholder="tx('e.g. Young couples in Hong Kong who just moved into their first home')" :class="field" class="py-2.5" /></label>
            <label class="block"><span :class="label">{{ tx('What makes you different?') }} {{ tx('(optional)') }}</span>
              <textarea v-model="basics.difference" rows="3" maxlength="600" :placeholder="tx('e.g. Every candle is poured by hand in our own studio')" :class="field" class="py-2.5" /></label>
            <label class="block"><span :class="label">{{ tx('How do customers buy?') }} {{ tx('(optional)') }}</span>
              <textarea v-model="basics.howToBuy" rows="2" maxlength="300" :placeholder="tx('e.g. On our website, or by message on Instagram')" :class="field" class="py-2.5" /></label>
          </fieldset>
          <button v-if="mayEdit" type="submit" :disabled="!!busy" :class="primary" class="mt-5"><span v-if="busy === 'basics'" :class="spinner" />{{ busy === 'basics' ? tx('Saving…') : tx('Save') }}</button>
        </form>
      </DashCard>

      <!-- Products and facts -->
      <div v-else-if="part === 'facts'" class="space-y-6">
        <p class="text-sm text-muted-foreground">{{ tx('Posts may only say what is written here. Leave out anything you are not sure about.') }}</p>
        <DashCard v-for="g in factGroups" :key="g.kind" :title="g.title">
          <template v-if="mayEdit && !editing" #action>
            <button type="button" :disabled="!!busy || data.facts.length >= MAX_BRAND_FACTS" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold hover:border-primary hover:text-primary disabled:opacity-50" @click="openFact(g.kind)"><AppIcon name="plus" class="h-3.5 w-3.5" />{{ g.add }}</button>
          </template>
          <form v-if="editing && fact.kind === g.kind" class="mb-5 max-w-2xl space-y-4 rounded-2xl bg-muted/40 p-4" novalidate @submit.prevent="saveFact">
            <label class="block"><span :class="label">{{ g.kind === 'product' ? tx('Name of the product or service') : tx('The fact') }}</span>
              <input :ref="(el) => { titleInput = el as HTMLInputElement | null }" v-model="fact.title" type="text" maxlength="120" autocomplete="off" :class="field" class="h-11 !bg-white"></label>
            <label class="block"><span :class="label">{{ tx('Details') }} {{ tx('(optional)') }}</span>
              <textarea v-model="fact.details" rows="4" maxlength="1000" :placeholder="g.kind === 'product' ? tx('What it is, what is in it, sizes, price') : ''" :class="field" class="!bg-white py-2.5" /></label>
            <label class="block"><span :class="label">{{ tx('Link where this can be read') }} {{ tx('(optional)') }}</span>
              <input v-model="fact.sourceUrl" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" placeholder="yourshop.com/product" :class="field" class="h-11 !bg-white"></label>
            <div class="flex flex-wrap items-center gap-2">
              <button type="submit" :disabled="!!busy" :class="primary"><span v-if="busy === 'fact'" :class="spinner" />{{ busy === 'fact' ? tx('Saving…') : tx('Save') }}</button>
              <button type="button" :disabled="!!busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="editing = ''; error = ''">{{ tx('Cancel') }}</button>
            </div>
          </form>
          <ul v-if="g.items.length" class="divide-y divide-border">
            <li v-for="f in g.items" :key="f.id" class="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
              <div class="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
                <p class="text-sm font-bold">{{ f.title }}</p>
                <p v-if="f.details" class="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{{ f.details }}</p>
                <p class="mt-1 text-xs text-muted-foreground">
                  <template v-if="f.sourceUrl">{{ tx('Source:') }} <a :href="f.sourceUrl" target="_blank" rel="noopener noreferrer nofollow" class="font-semibold text-primary hover:underline">{{ shortLink(f.sourceUrl) }}</a> · {{ day(f.sourceCheckedOn!) }}</template>
                  <template v-else>{{ tx('Source: you') }}</template>
                </p>
              </div>
              <div v-if="mayEdit" class="flex gap-1">
                <button type="button" :disabled="!!busy" :class="small" @click="openFact(f.kind, f)">{{ tx('Edit') }}</button>
                <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="removeFact(f)">{{ tx('Remove') }}</button>
              </div>
            </li>
          </ul>
          <p v-else-if="!(editing && fact.kind === g.kind)" class="text-sm text-muted-foreground">{{ g.empty }}</p>
        </DashCard>
      </div>

      <!-- Voice -->
      <DashCard v-else-if="part === 'voice'" :title="tx('Voice')" :subtitle="tx('How your posts should sound.')">
        <form class="max-w-2xl" novalidate @submit.prevent="saveVoice">
          <fieldset :disabled="!mayEdit || !!busy" class="space-y-6">
            <fieldset>
              <legend :class="label">{{ tx('Choose up to {count}', { count: MAX_BRAND_TONES }) }}</legend>
              <div class="mt-2 flex flex-wrap gap-2">
                <label v-for="t in BRAND_TONES" :key="t.id" class="inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-primary/40" :class="voice.tones.includes(t.id) ? 'border-primary bg-secondary text-primary' : toneFull(t.id) ? 'cursor-not-allowed border-border text-muted-foreground/50' : 'border-border hover:border-primary'">
                  <input v-model="voice.tones" type="checkbox" :value="t.id" :disabled="toneFull(t.id)" class="sr-only">{{ tx(t.label) }}
                </label>
              </div>
            </fieldset>
            <fieldset>
              <legend :class="label">{{ tx('Emoji') }}</legend>
              <div class="mt-2 flex flex-wrap gap-2">
                <label v-for="e in BRAND_EMOJI" :key="e.id" class="inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-primary/40" :class="voice.emoji === e.id ? 'border-primary bg-secondary text-primary' : 'border-border hover:border-primary'">
                  <input v-model="voice.emoji" type="radio" name="emoji" :value="e.id" class="sr-only">{{ tx(e.label) }}
                </label>
              </div>
            </fieldset>
            <label class="block"><span :class="label">{{ tx('Anything else about how you speak?') }} {{ tx('(optional)') }}</span>
              <textarea v-model="voice.voiceNotes" rows="3" maxlength="600" :placeholder="tx('e.g. Short sentences. We talk to customers like friends.')" :class="field" class="py-2.5" /></label>
            <div>
              <p :class="label">{{ tx('Posts you like') }} {{ tx('(optional)') }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ tx('Paste 5 to 10 of your own posts. They show better than any description how you sound.') }}</p>
              <div v-for="(_, i) in voice.samples" :key="i" class="flex items-start gap-1">
                <textarea v-model="voice.samples[i]" rows="3" maxlength="2000" :aria-label="tx('Post {n}', { n: i + 1 })" :class="field" class="py-2.5" />
                <button v-if="mayEdit && voice.samples.length > 1" type="button" class="mt-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted" :aria-label="tx('Remove post {n}', { n: i + 1 })" @click="voice.samples.splice(i, 1)"><AppIcon name="x" class="h-4 w-4" /></button>
              </div>
              <button v-if="mayEdit && voice.samples.length < MAX_BRAND_SAMPLES" type="button" class="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold hover:border-primary hover:text-primary" @click="voice.samples.push('')"><AppIcon name="plus" class="h-3.5 w-3.5" />{{ tx('Add another post') }}</button>
            </div>
          </fieldset>
          <button v-if="mayEdit" type="submit" :disabled="!!busy" :class="primary" class="mt-5"><span v-if="busy === 'voice'" :class="spinner" />{{ busy === 'voice' ? tx('Saving…') : tx('Save') }}</button>
        </form>
      </DashCard>

      <!-- Markets. Kept while another part is open, so nothing typed is lost. -->
      <DashBrandMarkets v-show="part === 'markets'" v-model:dirty="marketTyped" :brand-id="id" :markets="data.markets" :may-edit="mayEdit" :busy="busy" :run="run" :refuse="refuse" />

      <!-- Rules -->
      <div v-if="part === 'rules'" class="space-y-6">
        <p class="text-sm text-muted-foreground">{{ tx('Rules always win, whatever the AI suggests.') }}</p>
        <DashCard v-for="r in BRAND_RULES" :key="r.id" :title="tx(r.label)">
          <ul v-if="rulesOf(r.id).length" class="mb-4 flex flex-wrap gap-2">
            <li v-for="x in rulesOf(r.id)" :key="x.id" class="inline-flex max-w-full items-center gap-1 rounded-2xl bg-muted/70 py-1 pl-3.5 text-sm font-semibold" :class="mayEdit ? 'pr-1' : 'pr-3.5'">
              <span class="min-w-0 py-1 [overflow-wrap:anywhere]">{{ x.text }}</span>
              <button v-if="mayEdit" type="button" :disabled="!!busy" class="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-white disabled:opacity-60" :aria-label="tx('Remove {name}', { name: x.text })" @click="removeRule(x)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
            </li>
          </ul>
          <p v-else-if="!mayEdit" class="text-sm text-muted-foreground">{{ tx('No rules here yet.') }}</p>
          <form v-if="mayEdit" class="flex max-w-xl flex-wrap items-center gap-2" novalidate @submit.prevent="addRule(r.id)">
            <input v-model="newRule[r.id]" type="text" maxlength="200" autocomplete="off" :disabled="!!busy" :placeholder="tx(r.hint)" :aria-label="tx(r.label)" :class="field" class="!mt-0 h-11 min-w-0 flex-1 basis-56">
            <button type="submit" :disabled="!!busy || !newRule[r.id].trim() || data.rules.length >= MAX_BRAND_RULES" class="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-white px-5 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-50">{{ tx('Add') }}</button>
          </form>
        </DashCard>
      </div>
    </template>
  </div>
</template>
