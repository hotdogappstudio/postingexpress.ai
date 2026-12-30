<script setup lang="ts">
import { caseStudyBySlug } from '#shared/utils/caseStudies'
import { articleAuthorLd } from '#shared/utils/editorial'
import { organizationId } from '#shared/utils/company'

const route = useRoute()
const slug = String(route.params.slug)
const study = caseStudyBySlug(slug)
if (!study) throw createError({ statusCode: 404, statusMessage: 'Case study not found', fatal: true })

const site = useSiteUrl()
const language = useAddressLanguage().value
const home = language === UI_LANGUAGE_DEFAULT ? site : `${site}/${language}`
const path = `/customer-stories/${study.slug}`

useSeoPage({
  path,
  everyLanguage: true,
  type: 'article',
  title: tx(study.title),
  description: tx(study.summary),
  published: study.published,
  updated: study.published,
  jsonLd: [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: tx(study.title),
      description: tx(study.summary),
      datePublished: study.published,
      author: articleAuthorLd(site),
      publisher: { '@id': organizationId(site) },
      mainEntityOfPage: `${home}${path}`
    },
    breadcrumbLd(home, [
      { name: tx('Home'), path: '' },
      { name: tx('Customer reviews'), path: '/customer-stories' },
      { name: tx(study.title), path }
    ])
  ]
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 pb-12 pt-10">
      <div class="mx-auto max-w-3xl">
        <nav class="text-xs font-semibold text-muted-foreground" :aria-label="tx('Breadcrumb')">
          <NuxtLinkLocale to="/" class="hover:text-primary">{{ tx('Home') }}</NuxtLinkLocale>
          <span class="mx-1.5">/</span>
          <NuxtLinkLocale to="/customer-stories" class="hover:text-primary">{{ tx('Customer reviews') }}</NuxtLinkLocale>
        </nav>
        <span class="mt-5 inline-flex rounded-full px-3 py-1 text-xs font-bold"
          :class="study.kind === 'research' ? 'bg-secondary text-primary' : 'bg-emerald-50 text-emerald-700'">
          {{ study.kind === 'research' ? tx('Research finding') : tx('Customer case study') }}
        </span>
        <h1 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx(study.title) }}</h1>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx(study.summary) }}</p>
        <p class="mt-4 text-xs text-muted-foreground">
          {{ tx(study.subject) }}
          <template v-if="study.platform"> · {{ study.platform }}</template>
          <template v-if="study.region"> · {{ tx(study.region) }}</template>
          · {{ study.period }}
        </p>
        <p v-if="study.kind === 'research'" class="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {{ tx('This is an industry finding from an SEOExpress.ai pilot with named sources — not a paid customer testimonial.') }}
        </p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-3xl">
        <div class="grid gap-3 sm:grid-cols-3">
          <div v-for="m in study.metrics" :key="m.label" class="rounded-2xl border border-border bg-white p-4">
            <p class="text-2xl font-extrabold text-primary">{{ m.value }}</p>
            <p class="mt-1 text-sm font-bold">{{ tx(m.label) }}</p>
            <p class="mt-2 text-xs text-muted-foreground">{{ m.source }}</p>
          </div>
        </div>

        <div class="mt-10 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <p v-for="(p, i) in study.body" :key="i">{{ tx(p) }}</p>
        </div>

        <h2 class="mt-12 text-xl font-extrabold">{{ tx('Read more') }}</h2>
        <ul class="mt-3 space-y-2">
          <li v-for="r in study.related" :key="r.to">
            <NuxtLinkLocale :to="r.to" class="font-semibold text-primary hover:underline">{{ tx(r.label) }}</NuxtLinkLocale>
          </li>
        </ul>
      </div>
    </section>
  </main>
</template>
