<script setup lang="ts">
/**
 * The homepage and its ranking keyword can be in a different language. Keep the localized introduction
 * until the sample for this site and language is ready.
 */
const props = defineProps<{
  facts: QuickFacts
}>()
const emit = defineEmits<{ 'start-trial': [] }>()
const { current: uiLanguage } = useUiLanguage()

const sample = ref<ScanPreviewArticle | null>(null)
const writing = ref(false)

const title = computed(() => sample.value?.title || tx('How customers find {site}', { site: props.facts.host }))
const opening = computed(() => sample.value?.body || tx('This article tells customers what {site} offers, who it is for, and why they should choose you.', { site: props.facts.host }))

const rest = [
  phrase('The next paragraphs would walk a customer through what you sell, who it is for, and the questions they ask before they buy.'),
  phrase('Your trial writes this article for real, from your website, so you can edit it and publish it.'),
  phrase('After that, a paid plan keeps writing articles while you sleep.')
]

// What a visitor gets after the sample, shown under the trial button.
const highlights = [
  { label: phrase('Written in your brand\'s voice'), text: phrase('We learn your Brand DNA from your website, so every article sounds like you.') },
  { label: phrase('Aimed at what customers search'), text: phrase('Each article targets a keyword your customers type into Google.') },
  { label: phrase('Topics and drafts done for you'), text: phrase('Autopilot plans your month and writes each article before its date.') },
  { label: phrase('Published to your website'), text: phrase('Connect Shopify, Wix or WordPress once, and articles go live on their date.') },
  { label: phrase('In-depth articles that help readers, Google and AI choose you'), text: phrase('We aim for 1,900–2,500 words per article. Clear answers and comparison tables make key facts easy for readers, Google and AI assistants to find.') }
]

// The sample is kept in the visitor's browser for 7 days, like the rest of the free check (app/utils/scanKeep.ts):
// coming back to the page shows it again without asking for a new one.
const cacheKey = computed(() => `sx_article${PREVIEW_CACHE_VERSION}:${props.facts.host}:${uiLanguage.value}`)
/** True for a sample that came out of the browser's store: it is not kept again, so its 7 days do not start over. */
let fromKept = false

// Cache only after the browser has decoded the generated cover, never the local illustration.
function rememberSample() {
  if (!sample.value?.image || fromKept) return
  keepScan(cacheKey.value, sample.value)
}

function discardCover() {
  if (sample.value) sample.value.image = null
  dropScan(cacheKey.value)
}

// Browser only: server rendering must not start a paid job. Invalidate even if the next language is cached.
onMounted(() => watch(cacheKey, async (key, _, onCleanup) => {
  let stale = false
  onCleanup(() => { stale = true })
  sample.value = null
  writing.value = false
  fromKept = false
  const saved = keptScan<ScanPreviewArticle>(key)?.value
  if (saved?.title && saved.body && saved.image) {
    fromKept = true
    sample.value = saved
    return
  }

  writing.value = true
  try {
    const { preview } = await $fetch<{ preview: ScanPreviewArticle | null }>('/api/site/quick-article', {
      query: { domain: props.facts.host, lang: uiLanguage.value, v: PREVIEW_CACHE_VERSION },
      // Homepage read, two 45s writing attempts, one 60s image and processing. Never resubmit a paid job.
      timeout: 180_000,
      retry: 0
    })
    if (!stale && preview?.title && preview.body) sample.value = preview
  } catch { /* keep the localized introduction */
  } finally {
    if (!stale) writing.value = false
  }
}, { immediate: true }))
</script>

<template>
  <section class="rounded-3xl border border-primary/30 bg-white p-5 shadow-soft ring-2 ring-primary/10 sm:p-6">
    <p class="text-xs font-bold uppercase tracking-wide text-primary">{{ tx('Your first AI article') }}</p>
    <div class="mt-3 aspect-video w-full max-w-[320px] overflow-hidden rounded-2xl bg-secondary">
      <img
        v-if="sample?.image"
        :key="cacheKey"
        :src="sample.image"
        :alt="sample.imageAlt"
        width="320"
        height="180"
        class="h-full w-full object-cover"
        @load="rememberSample"
        @error="discardCover"
      >
      <img v-else src="/images/article-preview.svg" alt="" width="320" height="180" class="w-full" :class="{ 'motion-safe:animate-pulse': writing }">
    </div>
    <h2 class="mt-2 text-lg font-extrabold leading-snug [overflow-wrap:anywhere]">{{ title }}</h2>
    <p class="mt-3 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{{ opening }}</p>
    <p v-if="writing" class="mt-2 text-xs font-semibold text-primary">{{ tx('Writing a short sample for your website…') }}</p>
    <div v-if="!sample" class="relative mt-3">
      <div class="locked-blur space-y-2" aria-hidden="true">
        <p v-for="line in rest" :key="line" class="text-sm leading-relaxed text-muted-foreground">{{ tx(line) }}</p>
      </div>
      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent" />
    </div>
    <p class="mt-4 text-center text-sm text-muted-foreground">{{ tx('The trial writes 3 real AI articles for your website. $0 today.') }}</p>
    <button type="button" class="mt-3 inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop transition hover:brightness-110" @click="emit('start-trial')">
      {{ tx('Start your 7-day free trial') }} <AppIcon name="arrow" class="h-4 w-4" />
    </button>
    <TrialCancelLine tone="dark" class="mt-2 text-center" />
    <div class="mt-5 border-t border-border pt-5">
      <h3 class="text-sm font-extrabold">{{ tx('How your articles bring visitors') }}</h3>
      <ul class="mt-3 space-y-3">
        <li v-for="item in highlights" :key="item.label" class="flex items-start gap-3">
          <span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true"><AppIcon name="check" class="h-3.5 w-3.5" /></span>
          <span class="min-w-0">
            <span class="block text-sm font-bold leading-snug text-foreground">{{ tx(item.label) }}</span>
            <span class="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{{ tx(item.text) }}</span>
          </span>
        </li>
      </ul>
      <p class="mt-4 rounded-2xl bg-secondary px-4 py-3 text-[13px] font-semibold leading-snug text-foreground">{{ tx('Every article is one more page Google and ChatGPT can show to your customers.') }}</p>
    </div>
  </section>
</template>
