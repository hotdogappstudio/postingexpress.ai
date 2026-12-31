<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
// This page is the company's own account of who it is, and it says so to search engines (shared/utils/company.ts).
import { EDITORIAL_TEAM, personLd } from '#shared/utils/editorial'

const site = useSiteUrl()
const address = pageAddress(site, '/about', useAddressLanguage().value)
useSeoPage({
  path: '/about',
  jsonLd: seo => [
    companyPageLd(site, 'AboutPage', address, seo),
    ...EDITORIAL_TEAM.map(p => ({ '@context': 'https://schema.org', ...personLd(site, p) }))
  ]
})
const people = EDITORIAL_TEAM

const values = [
  { icon: 'chat', title: phrase('Plain English first'), body: phrase('No jargon, no 50-page reports. If a shop owner cannot understand it in 30 seconds, we rewrite it.') },
  { icon: 'globe', title: phrase('Local, not translated'), body: phrase('We use the words your customers use when they search online.') },
  { icon: 'shield', title: phrase('Honest results'), body: phrase('No fake traffic, no spammy links, no tricks that get you penalised. Just steady, real growth.') },
  { icon: 'wallet', title: phrase('Fair for small businesses'), body: phrase('Agency-level work at a price a café or a one-person online shop can afford.') }
]

const stats = [
  { value: COMPANY.founded, label: phrase('Founded in Hong Kong') },
  { value: languages.length.toLocaleString(uiTag()), label: phrase('Article language options') },
  { value: '8', label: phrase('Cities with local support') },
  { value: '24/7', label: phrase('Working on your growth') }
]

const supportCities = [
  { city: phrase('Hong Kong'), lang: phrase('Traditional Chinese & English') },
  { city: phrase('Taipei'), lang: phrase('Traditional Chinese') },
  { city: phrase('Tokyo'), lang: phrase('Japanese') },
  { city: phrase('Seoul'), lang: phrase('Korean') },
  { city: phrase('Bangkok'), lang: phrase('Thai') },
  { city: phrase('Ho Chi Minh City'), lang: phrase('Vietnamese') },
  { city: phrase('Singapore'), lang: phrase('English & Mandarin') },
  { city: phrase('Kuala Lumpur'), lang: phrase('Malay & English') }
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('About PostingExpress.ai') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Marketing help for the {mark}')"><template #mark><span class="squiggle">{{ tx('shops we love') }}</span></template></TextParts>
        <p class="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
          {{ tx('We started PostingExpress.ai because the flower shops, coffee roasters and family brands around us were great at what they do — and invisible online.') }}
        </p>
      </div>
    </section>

    <section class="border-b border-border/70 px-4 py-10">
      <div class="mx-auto max-w-3xl text-center">
        <h2 class="text-xl font-extrabold sm:text-2xl">{{ tx('Registered office') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('PostingExpress.ai is based in Hong Kong. Our registered office address is:') }}
        </p>
        <p class="mt-2 text-base font-semibold text-foreground">{{ companyAddressLine() }}</p>
        <p class="mt-4 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/contact" class="font-bold text-primary hover:underline">{{ tx('Contact us') }}</NuxtLinkLocale>
          {{ tx('or call') }}
          <a :href="`tel:${COMPANY.phone.replace(/\s/g, '')}`" class="font-bold text-primary hover:underline">{{ COMPANY.phone }}</a>
        </p>
      </div>
    </section>

    <section class="px-4 py-14">
      <div class="mx-auto grid max-w-5xl gap-6 lg:grid-cols-5">
        <div class="flex flex-col rounded-3xl border border-border bg-white p-8 lg:col-span-3">
          <h2 class="text-2xl font-extrabold">{{ tx('Our story') }}</h2>
          <p class="mt-4 text-base leading-relaxed text-muted-foreground">
            {{ tx('Our founders spent years running SEO for big brands. Meanwhile, friends with small businesses kept asking the same question: "Why does nobody find my website?" Agencies wanted thousands of dollars a month, and English-only tools did not understand their customers.') }}
          </p>
          <p class="mt-4 text-base leading-relaxed text-muted-foreground">
            {{ tx('Then AI assistants arrived, and the problem got bigger: now customers ask ChatGPT for recommendations, and small shops were not part of the answer. So we built PostingExpress.ai — an autopilot that does the work of a whole marketing team, in the languages Asia actually speaks.') }}
          </p>
        </div>
        <div class="flex flex-col rounded-3xl border border-border bg-primary p-8 text-white lg:col-span-2">
          <h2 class="text-2xl font-extrabold">{{ tx('Our mission') }}</h2>
          <p class="mt-4 text-base leading-relaxed text-white/90">
            {{ tx('Help every small business in Asia get found on Google and recommended by AI — without needing time, money, or a marketing degree.') }}
          </p>
          <div class="mt-auto grid grid-cols-2 gap-3 pt-6">
            <div v-for="s in stats" :key="s.label" class="rounded-2xl bg-white/10 p-3.5">
              <p class="text-xl font-extrabold text-amber-200">{{ s.value }}</p>
              <p class="mt-0.5 text-xs font-semibold leading-snug text-white/80">{{ tx(s.label) }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- About the SEO guides: switched off with them (shared/utils/seoFeatures.ts). -->
    <section v-if="SEO_FEATURES_LIVE" class="border-y border-border/70 bg-cream/40 px-4 py-14">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-center text-3xl font-extrabold">{{ tx('Who stands behind the guides') }}</h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-sm text-muted-foreground sm:text-base">{{ tx('Learn guides and research pilots are edited by a named person on our team — not an anonymous blog account.') }}</p>
        <div class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="p in people" :key="p.id" class="rounded-3xl border border-border bg-white p-6 shadow-soft">
            <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-sm font-extrabold text-primary">SEO</div>
            <h3 class="mt-4 text-xl font-extrabold">{{ p.name }}</h3>
            <p class="mt-1 text-sm font-bold text-primary">{{ tx(p.jobTitle) }}</p>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(p.bio) }}</p>
            <p class="mt-4 text-sm">
              <NuxtLinkLocale to="/learn/how-we-test" class="font-bold text-primary hover:underline">{{ tx('Editorial standards') }}</NuxtLinkLocale>
              ·
              <NuxtLinkLocale to="/research" class="font-bold text-primary hover:underline">{{ tx('Research & Insights') }}</NuxtLinkLocale>
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="border-b border-border/70 bg-white px-4 py-14">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-center text-3xl font-extrabold">{{ tx('What we believe') }}</h2>
        <div class="mt-8 grid gap-5 sm:grid-cols-2">
          <div v-for="v in values" :key="v.title" class="rounded-3xl border border-border bg-cream/60 p-6">
            <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="v.icon" class="h-5 w-5" /></span>
            <h3 class="mt-4 text-lg font-extrabold">{{ tx(v.title) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(v.body) }}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <h2 class="text-2xl font-extrabold">{{ tx('Local support in your language') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('Our support team can help you in different languages, so when you need help you can talk to someone who speaks your language and understands your local market.') }}
        </p>
        <div class="mt-6 flex flex-wrap justify-center gap-2.5">
          <div v-for="c in supportCities" :key="c.city" class="rounded-2xl border border-border bg-white px-4 py-2.5 text-left">
            <p class="text-sm font-extrabold">{{ tx(c.city) }}</p>
            <p class="text-xs text-muted-foreground">{{ tx(c.lang) }}</p>
          </div>
        </div>
        <NuxtLinkLocale to="/careers" class="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
          {{ tx('We are hiring') }} <AppIcon name="arrow" class="h-4 w-4" />
        </NuxtLinkLocale>
      </div>
    </section>

    <PageCta />
  </main>
</template>
