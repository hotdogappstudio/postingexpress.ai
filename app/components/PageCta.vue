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
  ctaTo: '/start'
})
</script>

<template>
  <section class="px-4 py-16">
    <div class="mx-auto max-w-5xl">
      <slot name="above" />
      <div class="overflow-hidden rounded-3xl bg-primary px-6 py-12 text-center text-white shadow-pop sm:px-12">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
          <AppIcon name="sparkle" class="h-3.5 w-3.5" />{{ eyebrow ?? tx('Made for Asia') }}
        </span>
        <h2 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ title ?? tx('Your next post starts with one idea') }}</h2>
        <p class="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">{{ body ?? tx('Tell us what is new in your business, and get posts for every market you sell to. You approve each one.') }}</p>
        <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
          <NuxtLinkLocale :to="ctaTo" class="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-extrabold text-primary shadow-soft transition hover:-translate-y-0.5">
            {{ ctaLabel ?? tx('Get started') }}
            <AppIcon name="arrow" class="h-4 w-4" />
          </NuxtLinkLocale>
          <NuxtLinkLocale to="/how-it-works" class="inline-flex h-12 items-center rounded-full border border-white/30 px-6 text-sm font-bold text-white transition hover:bg-white/10">
            {{ tx('See how it works') }}
          </NuxtLinkLocale>
        </div>
      </div>
    </div>
  </section>
</template>
