<script setup lang="ts">
const site = useSiteUrl()
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/learn/how-we-test',
  jsonLd: [breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Learn about SEO & GEO', path: '/learn' }, { name: 'How we test', path: '/learn/how-we-test' }])]
})

const principles = [
  { title: phrase('Primary sources first'), body: phrase('Claims about how Google, ChatGPT, Claude, Perplexity or Bing work come from the companies\' own documentation (for example Google Search Central and the crawler pages of each AI provider), not from other blogs.') },
  { title: phrase('Every number has a source'), body: phrase('A statistic appears only with the name of its source and, where possible, a link. If we cannot find a reliable figure, we say it varies and explain why, instead of inventing one.') },
  { title: phrase('We separate fact from opinion'), body: phrase('Rankings such as "link-building tactics ranked" are labelled as our editorial assessment and show the criteria we used. They are not presented as measured data.') },
  { title: phrase('We say what is uncertain'), body: phrase('AI search changes quickly and providers rarely publish how answers are chosen. Where something is unconfirmed (for example llms.txt), the guide says so plainly.') },
  { title: phrase('Dates are visible'), body: phrase('Every guide shows when it was published and last updated. Guides are reviewed when a provider changes its documentation or at least every six months.') },
  { title: phrase('Advice we can stand behind'), body: phrase('We do not recommend tactics that risk a penalty, such as buying links or mass-producing thin pages. We run our own tools on real sites before describing how to use them.') }
]

const table = [
  { what: phrase('How a search engine or AI crawler behaves'), how: phrase('Provider documentation, robots.txt rules read with the same logic crawlers use, and our free robots.txt checker.') },
  { what: phrase('Technical recommendations (schema, speed, crawling)'), how: phrase('Google Search Central, schema.org and web.dev, then tested with Google\'s Rich Results Test and PageSpeed Insights.') },
  { what: phrase('Statistics'), how: phrase('Named studies and official figures, with dates. Studies by software vendors are labelled as such.') },
  { what: phrase('AI assistant behaviour'), how: phrase('Provider statements plus our own prompts. We note that answers differ by day, location and wording.') }
]

// This sentence has a " in it, so it is written here and not in the page below. {link} is where the link to the contact page goes.
const mistake = computed(() => tx('Tell us through the {link} or the help bubble. We correct errors quickly and update the "last updated" date on the guide.'))
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Editorial standards') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('How we {mark} and write our guides')"><template #mark><span class="squiggle">{{ tx('test') }}</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('SEO and GEO advice is only useful if you can trust it. This is how we try to earn that.') }}</p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-3xl">
        <div class="grid gap-4 sm:grid-cols-2">
          <div v-for="p in principles" :key="p.title" class="rounded-2xl border border-border bg-white p-5">
            <h2 class="font-extrabold">{{ tx(p.title) }}</h2>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(p.body) }}</p>
          </div>
        </div>

        <h2 class="mt-12 text-2xl font-extrabold">{{ tx('Where each kind of claim comes from') }}</h2>
        <div class="learn-table">
          <table>
            <thead><tr><th>{{ tx('Kind of claim') }}</th><th>{{ tx('How we check it') }}</th></tr></thead>
            <tbody><tr v-for="r in table" :key="r.what"><td>{{ tx(r.what) }}</td><td>{{ tx(r.how) }}</td></tr></tbody>
          </table>
        </div>

        <h2 class="mt-12 text-2xl font-extrabold">{{ tx('Who writes the guides') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('Guides are edited by the PostingExpress research team. We use AI tools to research and draft, and a person on the team checks each guide before it is published. Our commercial interest is clear: we sell an SEO and AI-visibility product. Guides explain how to do things yourself, and we mention our product only where it is relevant.') }}
        </p>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <NuxtLinkLocale to="/about" class="font-semibold text-primary underline">{{ tx('About the research team') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/research" class="font-semibold text-primary underline">{{ tx('Research & Insights') }}</NuxtLinkLocale>
          ·
          <NuxtLinkLocale to="/learn/how-we-benchmark" class="font-semibold text-primary underline">{{ tx('How we run benchmarks') }}</NuxtLinkLocale>
        </p>

        <LearnPrimarySources />

        <h2 class="mt-12 text-2xl font-extrabold">{{ tx('Found a mistake?') }}</h2>
        <TextParts tag="p" class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base" :text="mistake">
          <template #link><NuxtLinkLocale to="/contact" class="font-semibold text-primary underline">{{ tx('contact page') }}</NuxtLinkLocale></template>
        </TextParts>
      </div>
    </section>
  </main>
</template>
