<script setup lang="ts">
/**
 * Citeable list of independent primary docs for GEO / SEO claims — companion to how-we-test.
 */
import { PRIMARY_SOURCES } from '#shared/utils/primarySources'

const site = useSiteUrl()
useSeoPage({
  path: '/learn/primary-sources',
  jsonLd: [breadcrumbLd(site, [
    { name: 'Home', path: '' },
    { name: 'Learn about SEO & GEO', path: '/learn' },
    { name: 'Primary sources', path: '/learn/primary-sources' }
  ])]
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('References') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Primary {mark}')">
          <template #mark><span class="squiggle">{{ tx('sources for GEO') }}</span></template>
        </TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">
          {{ tx('Provider documentation and independent research we start from when we write about AI crawlers, schema and generative engine optimization.') }}
        </p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-3xl">
        <p class="text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('Prefer these outbound links when you cite crawler behaviour or structured data. Our own pilots live on the research hub and are labelled as SEOExpress.ai studies.') }}
        </p>
        <ul class="mt-8 space-y-5">
          <li v-for="s in PRIMARY_SOURCES" :key="s.url" class="rounded-2xl border border-border bg-white p-5">
            <a :href="s.url" class="text-base font-extrabold text-primary underline underline-offset-2" rel="noopener noreferrer" target="_blank">{{ tx(s.name) }}</a>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ tx(s.note) }}</p>
          </li>
        </ul>
        <p class="mt-10 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/research" class="font-bold text-primary hover:underline">{{ tx('Research & Insights') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/learn/how-we-benchmark" class="font-bold text-primary hover:underline">{{ tx('How we run benchmarks') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/learn/how-we-test" class="font-bold text-primary hover:underline">{{ tx('Editorial standards') }}</NuxtLinkLocale>
        </p>
      </div>
    </section>
  </main>
</template>
