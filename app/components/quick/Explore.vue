<script setup lang="ts">
/**
 * Under the result of the free homepage check (/scan): two large links to the pages that explain the product,
 * "How it works" and "Results". On a phone the menu is folded away, so a visitor who is not ready to start the
 * trial would otherwise not find them. They open in the same tab: the trial bar on those pages leads back to this
 * check (see useTrialBar), and the result is still here (app/utils/scanKeep.ts).
 */
const cards = [
  {
    to: '/how-it-works',
    icon: 'play',
    title: phrase('See how PostingExpress.ai works'),
    text: phrase('Three simple steps, from your first check to articles on autopilot.'),
    look: 'bg-primary text-white shadow-pop',
    textLook: 'text-white/85',
    iconLook: 'bg-white/20 text-white'
  },
  {
    to: '/results',
    icon: 'report',
    title: phrase('See what you get in your 7-day free trial'),
    text: phrase('The dashboard and a sample report, before you start.'),
    look: 'bg-amber-300 text-zinc-900 shadow-soft',
    textLook: 'text-zinc-800',
    iconLook: 'bg-white/60 text-zinc-900'
  }
].filter(c => !seoPageClosed(c.to))
</script>

<template>
  <section aria-labelledby="quick-explore-title">
    <h2 id="quick-explore-title" class="text-center text-lg font-extrabold tracking-tight sm:text-xl">{{ tx('Not sure yet? Take a look around first.') }}</h2>
    <div class="mt-3 grid gap-3">
      <NuxtLinkLocale v-for="c in cards" :key="c.to" :to="c.to" class="group flex items-center gap-3.5 rounded-3xl p-5 transition hover:-translate-y-0.5 hover:brightness-105" :class="c.look">
        <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" :class="c.iconLook"><AppIcon :name="c.icon" class="h-6 w-6" /></span>
        <span class="min-w-0 flex-1">
          <span class="block text-base font-extrabold leading-snug">{{ tx(c.title) }}</span>
          <span class="mt-1 block text-[13px] leading-snug" :class="c.textLook">{{ tx(c.text) }}</span>
        </span>
        <AppIcon name="arrow" class="h-5 w-5 shrink-0 transition group-hover:translate-x-1" />
      </NuxtLinkLocale>
    </div>
  </section>
</template>
