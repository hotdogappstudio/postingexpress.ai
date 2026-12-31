<script setup lang="ts">
/**
 * Featured Research & Insights overview: synthesises related HTTP pilots.
 */
import {
  researchInsightBySlug,
  researchPath,
  researchStudyBySlug
} from '#shared/utils/researchStudies'

const route = useRoute()
const slug = String(route.params.slug)
const insight = researchInsightBySlug(slug)
if (!insight) throw createError({ statusCode: 404, statusMessage: 'Research insight not found', fatal: true })

const related = insight.related
  .map(s => researchStudyBySlug(s))
  .filter((s): s is NonNullable<typeof s> => Boolean(s))

const site = useSiteUrl()
const language = useAddressLanguage().value
const home = language === UI_LANGUAGE_DEFAULT ? site : `${site}/${language}`
const path = `/research/${insight.slug}`

useSeoPage({
  path,
  everyLanguage: true,
  type: 'article',
  title: `${tx(insight.title)} — PostingExpress.ai`,
  description: tx(insight.blurb),
  jsonLd: [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: tx(insight.title),
      description: tx(insight.blurb),
      url: `${home}${path}`,
      hasPart: related.map(s => ({
        '@type': 'Article',
        headline: tx(s.title),
        url: `${home}${researchPath(s.slug)}`
      }))
    },
    breadcrumbLd(home, [
      { name: tx('Home'), path: '' },
      { name: tx('Research & Insights'), path: '/research' },
      { name: tx(insight.title), path }
    ])
  ]
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <nav class="text-xs font-semibold text-muted-foreground" :aria-label="tx('Breadcrumb')">
          <NuxtLinkLocale to="/" class="hover:text-primary">{{ tx('Home') }}</NuxtLinkLocale>
          <span class="mx-1.5">/</span>
          <NuxtLinkLocale to="/research" class="hover:text-primary">{{ tx('Research & Insights') }}</NuxtLinkLocale>
        </nav>
        <span class="mt-5 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Featured research') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx(insight.title) }}</h1>
        <p class="mx-auto mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">{{ tx(insight.blurb) }}</p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-3xl">
        <p class="text-base leading-relaxed text-muted-foreground sm:text-lg">{{ tx(insight.summary) }}</p>

        <h2 class="mt-10 text-2xl font-extrabold">{{ tx('Methodology') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx(insight.method) }}</p>
        <p class="mt-3 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/learn/how-we-benchmark" class="font-bold text-primary hover:underline">{{ tx('How we run benchmarks') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/learn/how-we-test" class="font-bold text-primary hover:underline">{{ tx('Editorial standards') }}</NuxtLinkLocale>
        </p>

        <h2 class="mt-10 text-2xl font-extrabold">{{ tx('Limitations') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx(insight.limitations) }}</p>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-12">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Related original research') }}</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{{ tx('Cite the individual pilot for sample size, figures and frozen aggregates.') }}</p>
        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <NuxtLinkLocale
            v-for="s in related"
            :key="s.slug"
            :to="researchPath(s.slug)"
            class="flex flex-col rounded-3xl border border-border bg-white p-6 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-soft"
          >
            <span class="text-xs font-bold uppercase tracking-wider text-primary">{{ s.sample }}</span>
            <h3 class="mt-2 text-lg font-extrabold leading-snug">{{ tx(s.title) }}</h3>
            <p class="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{{ tx(s.blurb) }}</p>
            <span class="mt-4 text-xs font-semibold text-muted-foreground">{{ tx('Published {date}', { date: formatDate(s.published) }) }}</span>
            <span class="mt-3 text-sm font-bold text-primary">{{ tx('Read the study') }} →</span>
          </NuxtLinkLocale>
        </div>

        <p class="mt-10 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/research" class="font-bold text-primary hover:underline">{{ tx('Browse Research & Insights') }}</NuxtLinkLocale>
        </p>
      </div>
    </section>

    <PageCta
      :eyebrow="tx('Check your own site')"
      :title="tx('See what AI crawlers can read on your domain')"
      :body="tx('Use the free robots.txt checker, then start a 7-day trial for a fuller AI visibility scan. $0 today.')"
      :cta-label="tx('Open the free checker')"
      cta-to="/tools/robots-checker"
    />
  </main>
</template>
