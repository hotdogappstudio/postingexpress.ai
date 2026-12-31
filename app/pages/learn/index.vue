<script setup lang="ts">
import type { LearnArticleCard, LearnLevel, LearnTopic } from '~/utils/learn'

const route = useRoute()
const site = useSiteUrl()

// The language of the address: /jp/learn lists the guides in Japanese.
const language = useAddressLanguage().value

// Guides come from two places: the files in content/learn, and the ones the team publishes from the admin area
// (Editor articles). If the second list cannot be loaded, the page still shows the first. Each guide is listed in
// the page's language when it has a translation, and in English otherwise (see app/composables/useLearnGuides.ts).
const { data } = await useAsyncData(`learn-index-${language}`, () => learnCards(language))
const articles = computed(() => (data.value ?? []) as LearnArticleCard[])

// What search engines are told, in the page's language. The names are looked up here, while the page is set up:
// later, when the page's <head> is put together, the server no longer knows the reader's language.
const home = language === UI_LANGUAGE_DEFAULT ? site : `${site}/${language}`
const names = { home: tx('Home'), learn: tx('Learn about SEO & GEO') }

// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area
// (Website → Pages). "{guides}" in them is the number of guides, filled in here. Filtered links
// (/learn?level=beginner|intermediate|advanced) keep /learn as canonical while using a distinct title and summary.
const LEVEL_SEO: Record<LearnLevel, { title: string; description: string }> = {
  beginner: {
    title: phrase('Beginner SEO & AI Search Guides — PostingExpress.ai'),
    description: phrase('Start with beginner SEO and AI search guides: plain-English basics, glossaries and checklists for small-business websites.')
  },
  intermediate: {
    title: phrase('Intermediate SEO & AI Search Guides — PostingExpress.ai'),
    description: phrase('Build stronger Google and AI search visibility with intermediate guides on schema markup, platform setup and content strategy.')
  },
  advanced: {
    title: phrase('Advanced SEO & AI Search Guides — PostingExpress.ai'),
    description: phrase('Explore advanced SEO and AI search guides covering AI crawlers, citation audits, query fan-out and original visibility research.')
  }
}
const rawLevel = typeof route.query.level === 'string' ? route.query.level : ''
const levelSeo = rawLevel === 'beginner' || rawLevel === 'intermediate' || rawLevel === 'advanced' ? LEVEL_SEO[rawLevel] : undefined

useSeoPage({
  path: '/learn',
  ...(levelSeo ? { title: tx(levelSeo.title), description: tx(levelSeo.description) } : {}),
  values: { guides: articles.value.length },
  jsonLd: ({ description }) => [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: names.learn,
      description,
      url: `${home}/learn`,
      hasPart: articles.value.map(a => ({ '@type': 'Article', headline: a.title, url: `${home}${a.path}` }))
    },
    breadcrumbLd(home, [{ name: names.home, path: '' }, { name: names.learn, path: '/learn' }])
  ]
})

const level = ref<LearnLevel | ''>(((route.query.level as string) || '') as LearnLevel | '')
// A filtered address keeps /learn as the search address, and names the level in the heading visitors see.
const LEVEL_HEADING: Record<LearnLevel, string> = {
  beginner: phrase('Beginner SEO and AI search guides'),
  intermediate: phrase('Intermediate SEO and AI search guides'),
  advanced: phrase('Advanced SEO and AI search guides')
}
const levelHeading = computed(() => (level.value === 'beginner' || level.value === 'intermediate' || level.value === 'advanced') ? tx(LEVEL_HEADING[level.value]) : '')
const topic = ref<LearnTopic | ''>('')
const q = ref('')

watch(() => route.query.level, v => { level.value = ((v as string) || '') as LearnLevel | '' })

const filtered = computed(() => {
  const term = q.value.trim().toLowerCase()
  return articles.value.filter(a =>
    (!level.value || a.level === level.value)
    && (!topic.value || a.topic === topic.value)
    && (!term || `${a.title} ${a.description ?? ''}`.toLowerCase().includes(term))
  )
})
const filtering = computed(() => !!(level.value || topic.value || q.value.trim()))

const countByLevel = (k: string) => articles.value.filter(a => a.level === k).length
const byLevel = (k: string) => filtered.value.filter(a => a.level === k)
const recent = computed(() => [...articles.value].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 4))
const pathArticles = (key: string) => articlesInPath(articles.value, key)

const reference = [
  { label: phrase('Research & Insights'), to: '/research', note: phrase('Featured overviews and citeable HTTP pilots') },
  { label: phrase('Primary sources for GEO'), to: '/learn/primary-sources', note: phrase('Provider docs we cite') },
  { label: phrase('SEO glossary'), to: '/learn/seo-glossary', note: phrase('Every term in plain English') },
  { label: phrase('GEO glossary'), to: '/learn/geo-glossary', note: phrase('AI search vocabulary') },
  { label: phrase('AI crawlers and robots.txt'), to: '/learn/ai-crawlers-robots-txt', note: phrase('Which bots to allow') },
  { label: phrase('Free tools'), to: '/tools', note: phrase('robots.txt checker, schema, llms.txt and internal link tools') }
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Free guides · updated regularly') }}</span>
        <h1 v-if="levelHeading" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ levelHeading }}</h1>
        <TextParts v-else tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Learn about {mark}')"><template #mark><span class="squiggle">{{ tx('SEO & GEO') }}</span></template></TextParts>
        <p class="mx-auto mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {{ tx('Plain-English guides on getting found on Google and recommended by ChatGPT, Gemini and Perplexity. From first steps to expert techniques, with comparison tables, rankings and checklists you can act on today.') }}
        </p>
        <div class="relative mx-auto mt-7 max-w-xl">
          <AppIcon name="search" class="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input v-model="q" type="search" :placeholder="tx('Search guides, e.g. schema, robots.txt, backlinks')" :aria-label="tx('Search guides')"
            class="h-12 w-full rounded-full border border-border bg-white pl-12 pr-4 text-sm shadow-soft outline-none focus:border-primary">
        </div>
      </div>
    </section>

    <section class="px-4 py-10">
      <div class="mx-auto max-w-6xl">
        <div class="grid gap-3 sm:grid-cols-3">
          <button v-for="l in LEARN_LEVELS" :key="l.key" type="button"
            class="rounded-2xl border bg-white p-5 text-left transition hover:-translate-y-0.5 hover:shadow-soft"
            :class="level === l.key ? 'border-primary ring-2 ring-primary/20' : 'border-border'"
            @click="level = level === l.key ? '' : l.key">
            <span class="flex items-center gap-2 text-sm font-extrabold"><span class="h-2.5 w-2.5 rounded-full" :class="l.dot" />{{ tx(l.label) }}</span>
            <span class="mt-1 block text-xs font-semibold text-primary">{{ tx('{count} guides', { count: countByLevel(l.key) }) }}</span>
            <span class="mt-2 block text-sm leading-relaxed text-muted-foreground">{{ tx(l.blurb) }}</span>
          </button>
        </div>

        <div class="mt-6 flex flex-wrap items-center gap-2" role="group" :aria-label="tx('Filter by topic')">
          <button type="button" class="rounded-full border px-3.5 py-1.5 text-xs font-bold transition" :class="!topic ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground hover:border-primary'" @click="topic = ''">{{ tx('All topics') }}</button>
          <button v-for="t in LEARN_TOPICS" :key="t.key" type="button" class="rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
            :class="topic === t.key ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground hover:border-primary'" @click="topic = topic === t.key ? '' : t.key">{{ tx(t.label) }}</button>
        </div>
      </div>
    </section>

    <section v-if="!filtering && articles.length" class="px-4 pb-10">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-2xl font-extrabold">{{ tx('Start here: pick a learning path') }}</h2>
        <div class="mt-5 grid gap-4 lg:grid-cols-3">
          <div v-for="p in LEARN_PATHS" :key="p.key" class="rounded-3xl border border-border bg-white p-6">
            <p class="font-extrabold">{{ tx(p.title) }}</p>
            <p class="mt-1 text-sm text-muted-foreground">{{ tx(p.blurb) }}</p>
            <ol class="mt-4 space-y-2.5">
              <li v-for="(a, i) in pathArticles(p.key)" :key="a.path" class="flex items-start gap-3 text-sm">
                <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-extrabold text-primary">{{ i + 1 }}</span>
                <NuxtLinkLocale :to="a.path" class="font-semibold hover:text-primary">{{ a.title }}</NuxtLinkLocale>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>

    <section class="px-4 pb-12">
      <div class="mx-auto max-w-6xl">
        <p v-if="filtering" class="mb-4 text-sm font-semibold text-muted-foreground">{{ filtered.length === 1 ? tx('{count} guide found', { count: filtered.length }) : tx('{count} guides found', { count: filtered.length }) }}</p>
        <h2 v-if="LEARN_LEVELS.some(l => byLevel(l.key).length)" class="mb-5 text-2xl font-extrabold">{{ tx('Choose your learning path') }}</h2>
        <template v-for="l in LEARN_LEVELS" :key="l.key">
          <div v-if="byLevel(l.key).length" class="mb-10">
            <h3 class="flex items-center gap-2 text-xl font-extrabold"><span class="h-2.5 w-2.5 rounded-full" :class="l.dot" />{{ tx(l.label) }}</h3>
            <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <LearnCard v-for="a in byLevel(l.key)" :key="a.path" :article="a" />
            </div>
          </div>
        </template>
        <p v-if="!filtered.length" class="rounded-2xl border border-border bg-white p-8 text-center text-muted-foreground">{{ tx('No guides match that yet. Try a different word, or clear the filters.') }}</p>
      </div>
    </section>

    <section v-if="!filtering && recent.length" class="border-y border-border/70 bg-white px-4 py-12">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-2xl font-extrabold">{{ tx('Recently updated') }}</h2>
        <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <LearnCard v-for="a in recent" :key="a.path" :article="a" />
        </div>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2">
        <div>
          <h2 class="text-2xl font-extrabold">{{ tx('Reference and free tools') }}</h2>
          <ul class="mt-5 grid gap-3 sm:grid-cols-2">
            <li v-for="r in reference" :key="r.to">
              <NuxtLinkLocale :to="r.to" class="block rounded-2xl border border-border bg-white p-4 transition hover:border-primary">
                <span class="font-bold">{{ tx(r.label) }}</span>
                <span class="mt-0.5 block text-xs text-muted-foreground">{{ tx(r.note) }}</span>
              </NuxtLinkLocale>
            </li>
          </ul>
          <!-- From reading to doing: the pages where a reader can try what the guides describe on their own website. -->
          <PageText tag="p" class="mt-5 text-sm leading-relaxed text-muted-foreground" link="font-semibold text-primary underline underline-offset-2" :text="tx('Ready to use a guide on your own website? Start with a [free website check](/free-check), look through the [sample SEO and GEO report](/results), see [which website platforms connect](/integrations), or compare [plans and pricing](/pricing).')" />
        </div>
        <NewsletterSignup source="learn-hub" />
      </div>
    </section>

    <PageCta :eyebrow="tx('Rather have it done for you?')" :title="tx('Learning is good. Autopilot is better.')" :body="tx('PostingExpress.ai checks your site, writes the content and fixes the issues these guides describe. Start with a 7-day free trial.')" />
  </main>
</template>
