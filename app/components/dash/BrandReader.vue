<script setup lang="ts">
// "Fill it in from your website" on a brand's page (pages/app/brands/[id].vue): starts the reading, waits for it, and
// shows what was found. The AI only suggests: each line is used only after the owner says yes (`filled` then tells the
// page which boxes changed).
const props = defineProps<{
  brain: BrandBrain
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const emit = defineEmits<{ filled: [kinds: BrandSuggestionKind[]] }>()
const base = computed(() => `/api/brands/${props.brain.brand.id}`)

const { data, error, refresh } = await useFetch<BrandReading>(() => `${base.value}/reading`)
const reading = computed(() => data.value?.last?.status === 'running')

// While it runs, the page asks again every few seconds. It stops when the page is left.
let timer: ReturnType<typeof setTimeout> | undefined
function wait() {
  clearTimeout(timer)
  if (reading.value) timer = setTimeout(async () => { await refresh(); wait() }, 4000)
}
onMounted(() => watch(reading, wait, { immediate: true }))
onBeforeUnmount(() => clearTimeout(timer))

const start = () => props.run('reading', async () => { await $fetch(`${base.value}/reading`, { method: 'POST' }); await refresh() }, '')

const groups = computed(() => BRAND_SUGGESTIONS.map(s => ({ ...s, items: data.value?.suggestions.filter(x => x.kind === s.id) ?? [] })).filter(g => g.items.length))
const now = (field: string | null) => field ? String((field === 'description' ? props.brain.brand.description : props.brain[field as 'audience' | 'difference' | 'howToBuy' | 'voiceNotes']) ?? '') : ''
async function answer(yes: boolean, items: readonly BrandSuggestion[]) {
  const done = yes ? (items.length === 1 ? tx('Added to your brand.') : tx('{count} lines were added to your brand.', { count: items.length })) : tx('The suggestion was removed.')
  if (await props.run(items.length === 1 ? items[0]!.id : 'all', async () => {
    await $fetch(`${base.value}/suggestions/${yes ? 'accept' : 'dismiss'}`, { method: 'POST', body: { ids: items.map(i => i.id) } })
    await refresh()
  }, done) && yes) emit('filled', items.map(i => i.kind))
}
const lines = computed(() => data.value?.suggestions.filter(s => s.kind === 'product' || s.kind === 'fact') ?? [])
const addAll = () => { if (confirm(tx('Have you checked these {count} products and facts? Posts may say everything that is in them.', { count: lines.value.length }))) return answer(true, lines.value) }

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
const shortLink = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
const yes = 'inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60'
const no = 'inline-flex h-9 shrink-0 items-center rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted disabled:opacity-60'
</script>

<template>
  <DashCard :title="tx('Fill it in from your website')" class="mb-6">
    <p v-if="error || !data" role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load what was found on your website. Please refresh the page.') }}</p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p class="min-w-0 flex-1 basis-64 text-sm text-muted-foreground [overflow-wrap:anywhere]">
          <template v-if="reading">{{ tx('Reading {website}… This takes about a minute. You can leave this page and come back.', { website: data.last!.website }) }}</template>
          <template v-else-if="!data.ready">{{ tx('Our AI will read your website and suggest what to fill in. This is not switched on yet.') }}</template>
          <template v-else-if="!brain.brand.website">{{ tx('Add your website in Basics, and our AI can read it and suggest what to fill in.') }}</template>
          <template v-else>{{ tx('Our AI reads {website} and suggests what to fill in. You check every line before it is used.', { website: brain.brand.website }) }}</template>
        </p>
        <span v-if="reading" class="h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />
        <button v-else-if="data.ready && brain.brand.website" type="button" :disabled="!!busy || !data.left" class="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-60" @click="start"><AppIcon name="sparkle" class="h-4 w-4" />{{ data.last ? tx('Read it again') : tx('Read my website') }}</button>
      </div>
      <p v-if="data.last?.status === 'failed'" role="alert" class="mt-3 text-sm font-semibold text-rose-600">{{ tx(data.last.error ?? 'Something went wrong while the AI was working. Please try again.') }}</p>
      <p v-if="data.ready && !data.left" class="mt-2 text-xs text-muted-foreground">{{ tx('You have used this {limit} times this month. It opens again on the 1st.', { limit: data.limit }) }}</p>

      <div v-if="groups.length && !reading" class="mt-5 border-t border-border pt-5">
        <div class="mb-4 flex flex-wrap items-center gap-3">
          <p class="min-w-0 flex-1 basis-64 text-sm font-semibold"><span class="mr-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Please check') }}</span>{{ tx('Nothing here is used until you say yes.') }}</p>
          <button v-if="lines.length > 1" type="button" :disabled="!!busy" class="inline-flex h-9 items-center rounded-full border border-border bg-white px-4 text-xs font-bold hover:border-primary hover:text-primary disabled:opacity-60" @click="addAll">{{ tx('Add all products and facts') }}</button>
        </div>
        <section v-for="g in groups" :key="g.id" class="mb-5 last:mb-0">
          <h3 class="text-xs font-bold text-muted-foreground">{{ tx(g.label) }}</h3>
          <ul class="divide-y divide-border">
            <li v-for="s in g.items" :key="s.id" class="flex flex-wrap items-start gap-x-3 gap-y-2 py-3">
              <div class="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">
                <p v-if="s.title" class="text-sm font-bold">{{ s.title }}</p>
                <p v-if="s.details" class="whitespace-pre-line text-sm" :class="s.title ? 'mt-0.5 text-muted-foreground' : ''">{{ s.details }}</p>
                <p v-if="s.sourceUrl" class="mt-1 text-xs text-muted-foreground">“{{ s.quote }}” · <a :href="s.sourceUrl" target="_blank" rel="noopener noreferrer nofollow" class="font-semibold text-primary hover:underline">{{ shortLink(s.sourceUrl) }}</a> · {{ day(s.readOn) }}</p>
                <p v-else class="mt-1 text-xs text-muted-foreground">{{ tx('The AI\'s own words, from what your pages say.') }}</p>
                <p v-if="now(g.field)" class="mt-1 text-xs text-amber-800">{{ tx('This replaces: {text}', { text: now(g.field) }) }}</p>
              </div>
              <div class="flex gap-1">
                <button type="button" :disabled="!!busy" :class="yes" @click="answer(true, [s])">{{ now(g.field) ? tx('Replace') : tx('Add') }}</button>
                <button type="button" :disabled="!!busy" :class="no" @click="answer(false, [s])">{{ tx('No') }}</button>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </DashCard>
</template>
