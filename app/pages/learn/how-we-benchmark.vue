<script setup lang="ts">
/**
 * Methodology companion for the /research hub: how HTTP pilots are run and cited.
 */
import { PRIMARY_SOURCES } from '#shared/utils/primarySources'

const site = useSiteUrl()
useSeoPage({
  path: '/learn/how-we-benchmark',
  jsonLd: [breadcrumbLd(site, [
    { name: 'Home', path: '' },
    { name: 'Learn about SEO & GEO', path: '/learn' },
    { name: 'How we run benchmarks', path: '/learn/how-we-benchmark' }
  ])]
})

const steps = [
  { title: phrase('Pick a public sampling frame'), body: phrase('Directory country lists, curated publisher sets or platform-tagged candidates — always named in the study.') },
  { title: phrase('HTTP-only checks'), body: phrase('Homepage, robots.txt, llms.txt, light sitemap and language probes. No paid AI calls and no full customer GEO report for the pilot numbers.') },
  { title: phrase('Confirm platform when claimed'), body: phrase('Shopify, WordPress and Wix samples use the same detectors as the product scan before they enter an n.') },
  { title: phrase('Freeze the aggregates'), body: phrase('summary.json locks the percentages used in the article. Re-crawls resume safely; published figures do not silently drift.') },
  { title: phrase('Publish with limits'), body: phrase('Every study states readable-sample bias, rate limits and what we did not measure (mentions, content quality, full-site crawls).') }
]

const sources = PRIMARY_SOURCES
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Research methodology') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('How we run {mark}')">
          <template #mark><span class="squiggle">{{ tx('benchmarks') }}</span></template>
        </TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('The same polite HTTP checks behind our free tools, run in batches and frozen for citation.') }}</p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-3xl">
        <ol class="space-y-4">
          <li v-for="(s, i) in steps" :key="s.title" class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-primary">{{ tx('Step {n}', { n: i + 1 }) }}</p>
            <h2 class="mt-1 font-extrabold">{{ tx(s.title) }}</h2>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(s.body) }}</p>
          </li>
        </ol>

        <h2 class="mt-12 text-2xl font-extrabold">{{ tx('What we do not measure in these pilots') }}</h2>
        <ul class="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <li>{{ tx('Whether ChatGPT, Claude, Perplexity or Google AI Overviews actually mentioned a brand') }}</li>
          <li>{{ tx('Full-site crawls, JavaScript-only content or logged-in pages') }}</li>
          <li>{{ tx('Content quality scores or backlink profiles') }}</li>
        </ul>

        <h2 class="mt-12 text-2xl font-extrabold">{{ tx('Independent references we rely on') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx('Crawler behaviour and schema claims start from provider documentation. Confirm the live docs before you change production robots.txt.') }}</p>
        <ul class="mt-4 space-y-2 text-sm sm:text-base">
          <li v-for="s in sources" :key="s.url">
            <a :href="s.url" class="font-semibold text-primary underline" rel="noopener noreferrer" target="_blank">{{ tx(s.name) }}</a>
            <span class="mt-0.5 block text-sm text-muted-foreground">{{ tx(s.note) }}</span>
          </li>
        </ul>

        <p class="mt-10 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/research" class="font-bold text-primary hover:underline">{{ tx('Browse Research & Insights') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/learn/primary-sources" class="font-bold text-primary hover:underline">{{ tx('Full primary-sources list') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/learn/how-we-test" class="font-bold text-primary hover:underline">{{ tx('Editorial standards') }}</NuxtLinkLocale>
        </p>
      </div>
    </section>
  </main>
</template>
