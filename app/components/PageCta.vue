<script setup lang="ts">
// A page hands over its own words already in the reader's language: <PageCta :title="tx('…')" />.
// What it leaves out gets the usual words, which are written in the template below so they are translated too.
withDefaults(defineProps<{
  eyebrow?: string
  title?: string
  body?: string
  ctaLabel?: string
  ctaTo?: string
}>(), {
  ctaTo: '/free-check'
})
// Once the product is sold in modules (SEO & GEO Scan, AI Content), the usual words under the heading say so: what
// a trial includes depends on what is picked.
const modules = useModuleSales()
</script>

<template>
  <section class="px-4 py-16">
    <div class="mx-auto max-w-5xl">
      <slot name="above" />
      <div class="overflow-hidden rounded-3xl bg-primary px-6 py-12 text-center text-white shadow-pop sm:px-12">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
          <AppIcon name="sparkle" class="h-3.5 w-3.5" />{{ eyebrow ?? tx('7-day free trial') }}
        </span>
        <h2 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ title ?? tx('Ready to get found on Google & AI?') }}</h2>
        <p v-if="modules" class="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">{{ body ?? tx('Paste your website link, pick SEO & GEO Scan, AI Content or both, and start your 7-day free trial. $0 today, cancel anytime.') }}</p>
        <p v-else class="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">{{ body ?? tx('Paste your website link and start your 7-day free trial: a health check, article plan and AI visibility score. $0 today, cancel anytime.') }}</p>
        <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
          <NuxtLinkLocale :to="ctaTo" class="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-extrabold text-primary shadow-soft transition hover:-translate-y-0.5">
            {{ ctaLabel ?? tx('Try PostingExpress.ai free') }}
            <AppIcon name="arrow" class="h-4 w-4" />
          </NuxtLinkLocale>
          <NuxtLinkLocale to="/pricing" class="inline-flex h-12 items-center rounded-full border border-white/30 px-6 text-sm font-bold text-white transition hover:bg-white/10">
            {{ tx('See pricing') }}
          </NuxtLinkLocale>
        </div>
      </div>
    </div>
  </section>
</template>
