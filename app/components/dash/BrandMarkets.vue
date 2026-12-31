<script setup lang="ts">
// The Markets part of a brand's page (pages/app/brands/[id].vue): where the brand sells, in which language, and how
// it speaks there. The page does the saving (`run`) and shows the notices; `dirty` tells it that something is typed.
const props = defineProps<{
  brandId: string
  markets: readonly BrandMarket[]
  mayEdit: boolean
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
  refuse: (message: string) => void
}>()
const dirty = defineModel<boolean>('dirty', { default: false })
const base = computed(() => `/api/brands/${props.brandId}/markets`)
const marketName = (m: { country: string; language: string }) => `${countryLabel(m.country)} · ${marketLanguageName(m.language)}`

// ---------- Adding: a country and a language ----------
const adding = reactive<{ country: MarketCountry | ''; language: MarketLanguage | '' }>({ country: '', language: '' })
const taken = (country: string, language: string) => props.markets.some(m => m.country === country && m.language === language)
const languages = computed(() => adding.country ? MARKET_LANGUAGES[adding.country] : [])
// The usual language of the country is picked, or the next one that is still free.
watch(() => adding.country, (c) => { adding.language = c ? MARKET_LANGUAGES[c].find(l => !taken(c, l)) ?? '' : '' })
const full = (country: MarketCountry) => MARKET_LANGUAGES[country].every(l => taken(country, l))
async function add() {
  const parsed = brandMarketSchema.safeParse(adding)
  if (!parsed.success) return props.refuse(parsed.error.issues[0]!.message)
  let added: BrandMarket | undefined
  if (!await props.run('market', async () => { added = await $fetch<BrandMarket>(base.value, { method: 'POST', body: parsed.data }) }, tx('{name} was added.', { name: marketName(parsed.data) }))) return
  Object.assign(adding, { country: '', language: '' })
  if (added) open(added)
}

// ---------- How the brand speaks there ----------
const editing = ref('')
const styleOf = (m?: BrandMarket) => ({
  formality: m?.formality ?? 'polite' as MarketFormality, cantonese: m?.cantonese ?? false, audience: m?.audience ?? '', words: m?.words ?? '',
  callToAction: m?.callToAction ?? '', hashtags: m?.hashtags ?? '', avoid: m?.avoid ?? ''
})
const style = reactive(styleOf())
function open(m: BrandMarket) {
  Object.assign(style, styleOf(m))
  editing.value = m.id
}
const current = computed(() => props.markets.find(m => m.id === editing.value))
watchEffect(() => { dirty.value = !!adding.country || (!!current.value && JSON.stringify(style) !== JSON.stringify(styleOf(current.value))) })
async function save(m: BrandMarket) {
  const parsed = brandMarketStyleSchema.safeParse(style)
  if (!parsed.success) return props.refuse(parsed.error.issues[0]!.message)
  if (await props.run(m.id, () => $fetch(`${base.value}/${m.id}`, { method: 'PATCH', body: parsed.data }), tx('{name} was saved.', { name: marketName(m) }))) editing.value = ''
}
function remove(m: BrandMarket) {
  if (!confirm(tx('Remove "{name}"? This cannot be undone.', { name: marketName(m) }))) return
  if (editing.value === m.id) editing.value = ''
  return props.run(m.id, () => $fetch(`${base.value}/${m.id}`, { method: 'DELETE' }), tx('{name} was removed.', { name: marketName(m) }))
}

/** What is filled in for a market, for its row in the list. */
const filledIn = (m: BrandMarket) => [
  { label: tx('Who buys here'), text: m.audience }, { label: tx('Local words'), text: m.words }, { label: tx('How a post ends'), text: m.callToAction },
  { label: tx('Hashtags'), text: m.hashtags }, { label: tx('Never here'), text: m.avoid }
].filter(l => l.text)
const manner = (m: BrandMarket) => [tx(MARKET_FORMALITY.find(f => f.id === m.formality)!.label), ...(m.cantonese ? [tx('Spoken Cantonese')] : [])].join(' · ')

const field = 'mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 text-sm outline-none focus:border-primary disabled:opacity-70'
const label = 'text-xs font-bold text-muted-foreground'
const small = 'inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
const pill = 'inline-flex min-h-10 cursor-pointer items-center rounded-full border bg-white px-4 py-2 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-primary/40'
</script>

<template>
  <div class="space-y-6">
    <p class="text-sm text-muted-foreground">{{ tx('Each market gets its own version of a post, in its own language. Your products, facts and rules stay the same everywhere.') }}</p>

    <DashCard v-if="mayEdit" :title="tx('Add a market')">
      <form class="flex max-w-2xl flex-wrap items-end gap-3" novalidate @submit.prevent="add">
        <label class="min-w-0 flex-1 basis-48"><span :class="label">{{ tx('Country or region') }}</span>
          <select v-model="adding.country" :disabled="!!busy" :class="field" class="h-11">
            <option value="" disabled>{{ tx('Choose one') }}</option>
            <option v-for="c in MAIN_MARKETS" :key="c" :value="c" :disabled="full(c)">{{ countryLabel(c) }}</option>
          </select></label>
        <label class="min-w-0 flex-1 basis-48"><span :class="label">{{ tx('Language of the posts') }}</span>
          <select v-model="adding.language" :disabled="!!busy || !adding.country" :class="field" class="h-11">
            <option v-for="l in languages" :key="l" :value="l" :disabled="taken(adding.country, l)">{{ marketLanguageName(l) }}</option>
          </select></label>
        <button type="submit" :disabled="!!busy || !adding.language || markets.length >= MAX_BRAND_MARKETS" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-50">{{ busy === 'market' ? tx('Saving…') : tx('Add') }}</button>
      </form>
    </DashCard>

    <DashCard :title="tx('Your markets')">
      <p v-if="!markets.length" class="text-sm text-muted-foreground">{{ tx('No markets yet.') }}</p>
      <ul v-else class="divide-y divide-border">
        <li v-for="m in markets" :key="m.id" class="py-4 first:pt-0 last:pb-0">
          <div class="flex flex-wrap items-start gap-3">
            <div class="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
              <p class="text-sm font-bold">{{ marketName(m) }}</p>
              <template v-if="editing !== m.id">
                <p class="mt-0.5 text-xs text-muted-foreground">{{ manner(m) }}</p>
                <p v-for="l in filledIn(m)" :key="l.label" class="mt-1 whitespace-pre-line text-sm text-muted-foreground"><span class="font-semibold text-foreground">{{ l.label }}</span>: {{ l.text }}</p>
              </template>
            </div>
            <div v-if="mayEdit && editing !== m.id" class="flex gap-1">
              <button type="button" :disabled="!!busy || !!editing" :class="small" @click="open(m)">{{ tx('Edit') }}</button>
              <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="remove(m)">{{ tx('Remove') }}</button>
            </div>
          </div>

          <form v-if="mayEdit && editing === m.id" class="mt-3 max-w-2xl rounded-2xl bg-muted/40 p-4" novalidate @submit.prevent="save(m)">
            <fieldset :disabled="!!busy" class="space-y-4">
              <fieldset>
                <legend :class="label">{{ tx('How do you speak to customers here?') }}</legend>
                <div class="mt-2 flex flex-wrap gap-2">
                  <label v-for="f in MARKET_FORMALITY" :key="f.id" :class="[pill, style.formality === f.id ? 'border-primary !bg-secondary text-primary' : 'border-border hover:border-primary']">
                    <input v-model="style.formality" type="radio" :name="`formality-${m.id}`" :value="f.id" class="sr-only">{{ tx(f.label) }}
                  </label>
                </div>
              </fieldset>
              <label v-if="mayBeCantonese(m.country, m.language)" class="flex items-start gap-2.5 text-sm">
                <input v-model="style.cantonese" type="checkbox" class="mt-0.5 h-4 w-4 accent-primary">
                <span><span class="font-semibold">{{ tx('Write the way people speak (Cantonese)') }}</span><span class="block text-xs text-muted-foreground">{{ tx('Off: standard written Chinese.') }}</span></span>
              </label>
              <label class="block"><span :class="label">{{ tx('Who buys from you here?') }} {{ tx('(optional)') }}</span>
                <textarea v-model="style.audience" rows="2" maxlength="600" :placeholder="tx('Leave empty if it is the same as in Basics')" :class="field" class="py-2.5" /></label>
              <label class="block"><span :class="label">{{ tx('Local words to use') }} {{ tx('(optional)') }}</span>
                <textarea v-model="style.words" rows="2" maxlength="600" :placeholder="tx('Words your customers here use for your products')" :class="field" class="py-2.5" /></label>
              <label class="block"><span :class="label">{{ tx('How should a post end?') }} {{ tx('(optional)') }}</span>
                <input v-model="style.callToAction" type="text" maxlength="200" :placeholder="tx('e.g. Send us a message to order')" :class="field" class="h-11"></label>
              <label class="block"><span :class="label">{{ tx('Hashtags you like here') }} {{ tx('(optional)') }}</span>
                <input v-model="style.hashtags" type="text" maxlength="300" autocapitalize="none" spellcheck="false" placeholder="#yourbrand" :class="field" class="h-11"></label>
              <label class="block"><span :class="label">{{ tx('What should we never say or show here?') }} {{ tx('(optional)') }}</span>
                <textarea v-model="style.avoid" rows="2" maxlength="600" :placeholder="tx('e.g. The gift set is not sold here')" :class="field" class="py-2.5" /></label>
            </fieldset>
            <div class="mt-4 flex flex-wrap items-center gap-2">
              <button type="submit" :disabled="!!busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">{{ busy === m.id ? tx('Saving…') : tx('Save') }}</button>
              <button type="button" :disabled="!!busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="editing = ''">{{ tx('Cancel') }}</button>
            </div>
          </form>
        </li>
      </ul>
    </DashCard>
  </div>
</template>
