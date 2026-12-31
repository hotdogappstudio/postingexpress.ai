<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/careers' })

const perks = [
  { icon: 'globe', title: phrase('Remote across Asia'), body: phrase('Work from anywhere in our time zones, with optional co-working in our hub cities.') },
  { icon: 'wallet', title: phrase('Fair pay & equity'), body: phrase('Competitive local salaries plus stock options for every full-time team member.') },
  { icon: 'clock', title: phrase('Flexible hours'), body: phrase('We care about outcomes, not when you are online. Core overlap is just 3 hours a day.') },
  { icon: 'sparkle', title: phrase('Learning budget'), body: phrase('US$1,000 a year for courses, books, conferences and AI tools.') }
]

const roles = [
  { title: phrase('Senior Full-stack Engineer (Nuxt / Node)'), team: phrase('Engineering'), location: phrase('Remote · Asia'), type: phrase('Full-time') },
  { title: phrase('Machine Learning Engineer — Content Quality'), team: phrase('Engineering'), location: phrase('Remote · Asia'), type: phrase('Full-time') },
  { title: phrase('Customer Success Manager — Southeast Asia'), team: phrase('Customer'), location: phrase('Singapore / Bangkok'), type: phrase('Full-time') },
  { title: phrase('Customer Service Representative — Southeast Asia'), team: phrase('Customer'), location: phrase('Singapore / Malaysia / Indonesia / Thailand'), type: phrase('Full-time') },
  { title: phrase('Customer Service Representative — Japan'), team: phrase('Customer'), location: phrase('Japan'), type: phrase('Full-time') },
  { title: phrase('Customer Service Representative — South Korea'), team: phrase('Customer'), location: phrase('South Korea'), type: phrase('Full-time') },
  { title: phrase('Partnerships Manager (Shopify & SHOPLINE)'), team: phrase('Growth'), location: phrase('Hong Kong'), type: phrase('Full-time') }
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Careers') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Help small businesses {mark}')"><template #mark><span class="squiggle">{{ tx('get found') }}</span></template></TextParts>
        <p class="mt-4 text-base text-muted-foreground sm:text-lg">{{ tx('We are a small, remote-friendly team building the marketing autopilot Asia deserves. Come build it with us.') }}</p>
      </div>
    </section>

    <section class="px-4 py-14">
      <div class="mx-auto grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="p in perks" :key="p.title" class="rounded-3xl border border-border bg-white p-6">
          <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="p.icon" class="h-5 w-5" /></span>
          <h3 class="mt-4 font-extrabold">{{ tx(p.title) }}</h3>
          <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(p.body) }}</p>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-14">
      <div class="mx-auto max-w-4xl">
        <h2 class="text-2xl font-extrabold sm:text-3xl">{{ tx('Open roles') }}</h2>
        <div class="mt-6 space-y-3">
          <div v-for="r in roles" :key="r.title" class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-cream/50 p-5">
            <div>
              <h3 class="font-extrabold">{{ tx(r.title) }}</h3>
              <p class="mt-1 text-xs font-semibold text-muted-foreground">{{ tx(r.team) }} · {{ tx(r.location) }} · {{ tx(r.type) }}</p>
            </div>
            <a :href="`mailto:careers@postingexpress.ai?subject=${encodeURIComponent('Application: ' + r.title)}`" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5">
              {{ tx('Apply') }} <AppIcon name="arrow" class="h-4 w-4" />
            </a>
          </div>
        </div>
        <TextParts tag="p" class="mt-8 text-center text-sm text-muted-foreground" :text="tx('Don\'t see your role? Send your CV and a short note to {email}.')">
          <template #email><a href="mailto:careers@postingexpress.ai" class="font-bold text-primary hover:underline">careers@postingexpress.ai</a></template>
        </TextParts>
      </div>
    </section>
  </main>
</template>
