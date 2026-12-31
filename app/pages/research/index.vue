<script setup lang="ts">
/**
 * PostingExpress Research & Insights hub: featured thematic overviews plus
 * original HTTP pilots (Editor Learn guides) for citation.
 */
import { COMPANY } from '#shared/utils/company'
import {
  RESEARCH_INSIGHTS,
  RESEARCH_STUDIES,
  researchInsightPath,
  researchPath
} from '#shared/utils/researchStudies'

const site = useSiteUrl()
const language = useAddressLanguage().value
const home = language === UI_LANGUAGE_DEFAULT ? site : `${site}/${language}`

useSeoPage({
  path: '/research',
  jsonLd: ({ description }) => [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: tx('PostingExpress Research & Insights'),
      description,
      url: `${home}/research`,
      hasPart: [
        ...RESEARCH_INSIGHTS.map(i => ({
          '@type': 'Article',
          headline: tx(i.title),
          url: `${home}${researchInsightPath(i.slug)}`
        })),
        ...RESEARCH_STUDIES.map(s => ({
          '@type': 'Article',
          headline: tx(s.title),
          url: `${home}${researchPath(s.slug)}`
        }))
      ]
    },
    breadcrumbLd(home, [
      { name: tx('Home'), path: '' },
      { name: tx('Research & Insights'), path: '/research' }
    ])
  ]
})

const insights = RESEARCH_INSIGHTS
const studies = RESEARCH_STUDIES
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Research & Insights') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('PostingExpress {mark}')">
          <template #mark><span class="squiggle">{{ tx('Research & Insights') }}</span></template>
        </TextParts>
        <p class="mx-auto mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {{ tx('Independent-minded research into SEO, AI search and digital visibility across Asia.') }}
        </p>
        <div class="mt-6 flex flex-wrap justify-center gap-3">
          <NuxtLinkLocale to="/learn/how-we-benchmark" class="inline-flex h-11 items-center rounded-full border border-border bg-white px-5 text-sm font-bold shadow-soft hover:border-primary">{{ tx('How we run benchmarks') }}</NuxtLinkLocale>
          <NuxtLinkLocale to="/learn/how-we-test" class="inline-flex h-11 items-center rounded-full border border-border bg-white px-5 text-sm font-bold shadow-soft hover:border-primary">{{ tx('Editorial standards') }}</NuxtLinkLocale>
          <NuxtLinkLocale to="/tools" class="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-white">{{ tx('Free tools') }}</NuxtLinkLocale>
        </div>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Featured research') }}</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{{ tx('Thematic overviews that pull related pilots into one place you can cite.') }}</p>
        <div class="mt-6 grid gap-4 sm:grid-cols-2">
          <NuxtLinkLocale
            v-for="i in insights"
            :key="i.slug"
            :to="researchInsightPath(i.slug)"
            class="flex flex-col rounded-3xl border border-border bg-white p-6 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-soft"
          >
            <span class="text-xs font-bold uppercase tracking-wider text-primary">{{ tx('Featured') }}</span>
            <h3 class="mt-2 text-xl font-extrabold leading-snug">{{ tx(i.title) }}</h3>
            <p class="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{{ tx(i.blurb) }}</p>
            <span class="mt-4 text-sm font-bold text-primary">{{ tx('Read the overview') }} →</span>
          </NuxtLinkLocale>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-12">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Original research') }}</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
          {{ tx('{count} published pilots', { count: studies.length }) }}
          · {{ tx('December 2026 crawl window') }}
          · {{ tx('Next scheduled pilot: Q1 2027') }}
        </p>
        <p class="mt-1 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/learn/how-we-benchmark" class="font-semibold text-primary hover:underline">{{ tx('How we run benchmarks') }}</NuxtLinkLocale>
          — {{ tx('sample sizes, methods and limits for every pilot.') }}
        </p>
        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <NuxtLinkLocale
            v-for="s in studies"
            :key="s.slug"
            :to="researchPath(s.slug)"
            class="flex flex-col rounded-3xl border border-border bg-white p-6 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-soft"
          >
            <span class="text-xs font-bold uppercase tracking-wider text-primary">{{ s.sample }}</span>
            <h3 class="mt-2 text-lg font-extrabold leading-snug">{{ tx(s.title) }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ tx(s.blurb) }}</p>
            <dl class="mt-4 space-y-2 text-xs leading-relaxed text-muted-foreground">
              <div>
                <dt class="font-bold uppercase tracking-wider text-foreground/70">{{ tx('Methodology') }}</dt>
                <dd class="mt-0.5">{{ tx(s.method) }}</dd>
              </div>
              <div>
                <dt class="font-bold uppercase tracking-wider text-foreground/70">{{ tx('Limitations') }}</dt>
                <dd class="mt-0.5">{{ tx(s.limitations) }}</dd>
              </div>
            </dl>
            <span class="mt-4 text-xs font-semibold text-muted-foreground">{{ tx('Published {date}', { date: formatDate(s.published) }) }}</span>
            <span class="mt-3 text-sm font-bold text-primary">{{ tx('Read the study') }} →</span>
          </NuxtLinkLocale>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 px-4 py-12">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-2xl font-extrabold">{{ tx('How to cite these studies') }}</h2>
        <ul class="mt-4 space-y-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <li>{{ tx('Name the study title, the month (December 2026), and the n printed next to the figure.') }}</li>
          <li>{{ tx('Link the Learn URL of the study, not only the PostingExpress.ai homepage.') }}</li>
          <li>{{ tx('Readable pilots are not a census: hosts that rate-limit never enter the denominator.') }}</li>
          <li>
            <TextParts :text="tx('Press and partnerships: {email}.')">
              <template #email><a :href="`mailto:${COMPANY.salesEmail}`" class="font-semibold text-primary underline">{{ COMPANY.salesEmail }}</a></template>
            </TextParts>
          </li>
        </ul>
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
