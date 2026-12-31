<script setup lang="ts">
// The words are in i18n/locales/<language>/footer.json: a column's title under `columns`, a link's words under `links`.
// Links to switched-off pages are left out (shared/utils/seoFeatures.ts), and so is a column with no links left.
const columns = [
  {
    id: 'product',
    title: phrase('Product'),
    links: [
      { label: phrase('How it works'), to: '/how-it-works' },
      { label: phrase('Pricing'), to: '/pricing' },
      { label: phrase('Languages'), to: '/languages' },
      { label: phrase('Integrations'), to: '/integrations' },
      { label: phrase('FAQ'), to: '/faq' }
    ]
  },
  {
    id: 'learn',
    title: phrase('Learn'),
    links: [
      { label: phrase('All guides'), to: '/learn' },
      { label: phrase('Beginner guides'), to: '/learn?level=beginner' },
      { label: phrase('Intermediate guides'), to: '/learn?level=intermediate' },
      { label: phrase('Advanced guides'), to: '/learn?level=advanced' },
      { label: phrase('What is SEO?'), to: '/learn/what-is-seo' },
      { label: phrase('What is GEO?'), to: '/learn/what-is-geo' },
      { label: phrase('What is AEO?'), to: '/learn/what-is-aeo' },
      { label: phrase('SEO glossary'), to: '/learn/seo-glossary' },
      { label: phrase('Free tools'), to: '/tools' },
      { label: phrase('Research & Insights'), to: '/research' },
      { label: phrase('How we test'), to: '/learn/how-we-test' },
      { label: phrase('Changelog'), to: '/changelog' }
    ]
  },
  {
    id: 'company',
    title: phrase('Company'),
    links: [
      { label: phrase('About us'), to: '/about' },
      { label: phrase('Customer reviews'), to: '/customer-stories' },
      { label: phrase('Job Opportunities'), to: '/careers' },
      { label: phrase('Contact'), to: '/contact' },
      { label: phrase('Privacy'), to: '/privacy' },
      { label: phrase('Terms'), to: '/terms' },
      { label: phrase('Cancellation Policy'), to: '/cancellation-policy' },
      { label: phrase('Data Deletion'), to: '/data-deletion' }
    ]
  }
].map(c => ({ ...c, links: c.links.filter(l => !seoPageClosed(l.to)) })).filter(c => c.links.length)

const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-border bg-white px-4 py-14">
    <!-- On a phone the links sit in two columns, so the footer is about half as long: Product and Company on the
         left, Learn (the longest list) down the right beside both of them. Wider screens keep one box per group. -->
    <div class="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 sm:gap-x-10 lg:grid-cols-5">
      <div class="col-span-2 sm:col-span-1 lg:col-span-2">
        <NuxtLinkLocale to="/" class="flex items-center gap-2">
          <LogoWord class="text-2xl" />
        </NuxtLinkLocale>
        <p class="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">{{ SEO_FEATURES_LIVE ? tx('Your autopilot for Google and AI. Made with love for small businesses across Asia.') : tx('Your AI marketing team for Asia. Made with love for small businesses.') }}</p>
        <!-- Name, address and phone: the same facts search engines read in the company schema (shared/utils/company.ts). -->
        <p class="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
          <span class="font-bold text-foreground">{{ COMPANY.name }}</span>{{ ' ' }}<span class="font-normal text-foreground">by Popcorn App Studio Limited</span><br>
          <span class="font-bold text-foreground">{{ tx('Address:') }}</span> {{ companyAddressLine() }}<br>
          <span class="font-bold text-foreground">{{ tx('T:') }}</span>
          <a :href="`tel:${COMPANY.phone.replace(/\s/g, '')}`" class="hover:text-primary hover:underline">{{ COMPANY.phone }}</a>
        </p>
        <!-- The languages the website can be read in (the same list as the language picker), each in its own name: never translated. -->
        <div class="mt-4 flex flex-wrap gap-1.5">
          <span v-for="l in liveUiLanguages()" :key="l.code" class="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">{{ l.own }}</span>
        </div>
        <!-- Share buttons (WhatsApp, LINE, Facebook, …). They share the page being read, in the reader's language. -->
        <h3 class="mt-7 font-bold">{{ tx('Share PostingExpress.ai') }}</h3>
        <ShareLinks class="mt-3" />
      </div>
      <div v-for="c in columns" :key="c.id" class="min-w-0" :class="c.id === 'learn' ? 'row-span-2 sm:row-span-1' : ''">
        <h3 class="font-bold">{{ tx(c.title) }}</h3>
        <ul class="mt-4 space-y-2.5 text-sm text-muted-foreground">
          <li v-for="l in c.links" :key="l.to"><NuxtLinkLocale :to="l.to" class="hover:text-primary">{{ tx(l.label) }}</NuxtLinkLocale></li>
        </ul>
      </div>
    </div>
    <div class="mx-auto mt-12 flex max-w-6xl flex-col items-center justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
      <p>{{ tx('© {year} PostingExpress.ai. All rights reserved.', { year }) }}</p>
      <p>{{ tx('Hong Kong · Taipei · Tokyo · Seoul · Bangkok · Ho Chi Minh City · Singapore') }}</p>
    </div>
  </footer>
</template>
