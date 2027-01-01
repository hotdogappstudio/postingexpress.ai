<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
// The prices of PostingExpress are not decided yet (31 December 2026), so this page says what is included and names no
// price, no plan and no free trial. The SEO plans it used to sell are in components/SeoPricing.vue, closed.
useSeoPage({ path: '/pricing' })

const included = [
  { icon: 'tag', title: phrase('Your brand in one place'), body: phrase('Products, facts, tone and rules, filled in by hand or from your website.') },
  { icon: 'globe', title: phrase('Your markets'), body: phrase('A language and a style for each country you sell to.') },
  { icon: 'pen', title: phrase('Posts and pictures'), body: phrase('From one idea, for Instagram, Facebook Pages, Threads, X, LinkedIn and Pinterest.') },
  { icon: 'check', title: phrase('Approvals'), body: phrase('Every post waits for your OK.') },
  { icon: 'calendar', title: phrase('Calendar'), body: phrase('See what goes out on which day.') },
  { icon: 'users', title: phrase('Your team'), body: phrase('Invite people and choose what each of them may do.') }
]
</script>

<template>
  <main>
    <SeoPricing v-if="SEO_FEATURES_LIVE" />
    <template v-else>
      <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
        <div class="mx-auto max-w-3xl text-center">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary"><AppIcon name="wallet" class="h-3.5 w-3.5" /> {{ tx('Pricing') }}</span>
          <h1 class="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('We are still setting our prices') }}</h1>
          <p class="mx-auto mt-4 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg">{{ tx('You will see them on this page before anyone is asked to pay. Leave your email and we will tell you first.') }}</p>
          <NuxtLinkLocale to="/start" class="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-8 font-bold text-white shadow-pop transition hover:-translate-y-0.5">{{ tx('Tell me first') }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLinkLocale>
        </div>
      </section>
      <section class="px-4 py-16">
        <div class="mx-auto max-w-5xl">
          <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('What PostingExpress.ai includes') }}</h2>
          <ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <li v-for="p in included" :key="p.title" class="rounded-3xl border border-border bg-white p-6 shadow-soft">
              <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="p.icon" class="h-5 w-5" /></span>
              <h3 class="mt-4 font-extrabold">{{ tx(p.title) }}</h3>
              <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(p.body) }}</p>
            </li>
          </ul>
        </div>
      </section>
    </template>
  </main>
</template>
