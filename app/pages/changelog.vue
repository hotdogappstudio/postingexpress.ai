<script setup lang="ts">
const site = useSiteUrl()
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/changelog',
  jsonLd: [breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Changelog', path: '/changelog' }])]
})

// Newest first. Only things customers can see or use. Add a new entry at the top whenever something ships.
const releases = [
  { date: '2026-12-28', title: phrase('The AI (GEO) score counts structured data and llms.txt differently'), items: [
    phrase('Structured data now counts half as much towards your AI (GEO) score. Microsoft says it helps its AI read a page, Google says its AI answers do not need it, and the other AI assistants have not said.'),
    phrase('An llms.txt file no longer adds a point to your score, because Google Search does not use it. Your report now lists it as an optional extra.'),
    phrase('Your next scan uses the new rules, so its AI (GEO) score can differ by a few points from the scan before it with no change on your website. Earlier reports keep their score.')
  ] },
  { date: '2026-12-26', title: phrase('A new layout for the full scan report'), items: [
    phrase('The report now shows what we measured first, then your fixes in three levels, each with step-by-step guidance.'),
    phrase('Level 1: fixes you can make today in your website\'s settings. Level 2: fixes that need a code change. Level 3: work to keep up over time, such as content, links and reviews.')
  ] },
  { date: '2026-12-21', title: phrase('New AI models for reports, articles and pictures'), items: [
    phrase('These jobs now use the models below.'),
    phrase('Each new cover picture now uses a different setting, colour and camera, so a blog does not repeat the same photo.')
  ], models: [
    { task: phrase('SEO and GEO report'), model: 'GPT-6.3 Astra' },
    { task: phrase('Quick refresh summary'), model: 'GPT-6.3 Astra' },
    { task: phrase('Reading your website'), model: 'GPT-6.3 Astra' },
    { task: phrase('Article topic suggestions'), model: 'GPT-6.3 Astra' },
    { task: phrase('Writing an article'), model: 'GPT-6.3 Astra' },
    { task: phrase('Article cover picture'), model: 'Nano Banana 3' },
    { task: phrase('Free check sample article'), model: 'GPT-6.3 Astra' },
    { task: phrase('Free check sample picture'), model: 'Nano Banana 3' }
  ] },
  { date: '2026-12-14', title: phrase('Step-by-step guides for Google Search Console and Google Analytics 4'), items: [
    phrase('Two new Learn guides: how to set up Google Search Console and Google Analytics 4 for your website, with the steps for Shopify, Wix and WordPress.'),
    phrase('Before you connect Google in your dashboard, a "See how" link opens the guide for anyone who has not set these tools up yet.')
  ] },
  { date: '2026-12-08', title: phrase('Learn about SEO & GEO, free tools and newsletter'), items: [
    phrase('New Learn hub with free guides on SEO and GEO, from beginner to advanced, with comparison tables and checklists.'),
    phrase('Free AI-crawler robots.txt checker, schema markup generator and llms.txt generator.'),
    phrase('A public sitemap, robots.txt and llms.txt, plus structured data on our own pages.'),
    phrase('Newsletter signup with email confirmation.'),
    phrase('Our main guides now run 1,200 to 1,900 words, with new comparison and ranking tables, sourced figures and worked examples.'),
    phrase('A "Read" badge appears on a guide\'s card once you have opened it (saved in your own browser only).'),
    phrase('Sign in with Naver.')
  ] },
  { date: '2026-12-07', title: phrase('Help bubble, more sign-in options and free-trial limits'), items: [
    phrase('Help bubble on every page: pick a topic and your question goes to the right inbox, with a ticket number.'),
    phrase('Sign in with Facebook and LINE, and a new Data deletion page.'),
    phrase('Clear free-trial limits, an AI readiness label and Subscribe buttons.')
  ] },
  { date: '2026-12-06', title: phrase('Credits and Google accounts'), items: [
    phrase('Extra scan and AI article credits you can top up at any time.'),
    phrase('A scan bar, and Plan and billing merged into one page.'),
    phrase('Choose which Google account to connect, with clear steps if a connection needs attention.')
  ] },
  { date: '2026-12-05', title: phrase('Autopilot articles and team settings'), items: [
    phrase('Autopilot article calendar with an AI writer, cover pictures and a fix pack.'),
    phrase('Team settings, so you can invite colleagues with the permissions you choose.'),
    phrase('Password reset by email.')
  ] },
  { date: '2026-12-04', title: phrase('Real scans and the dashboard'), items: [
    phrase('Real website scans for SEO and AI visibility.'),
    phrase('Your dashboard shows real scan and Google Search Console data.'),
    phrase('Free trial and full scans with monthly quotas.')
  ] }
]
</script>

<template>
  <main>
    <section class="dots relative border-b border-border/70 px-4 py-14">
      <!-- The mascot looks over the line under this top part, beside the words. -->
      <MascotPeek class="bottom-0 left-4 w-14 sm:left-8 lg:left-6 lg:w-20" />
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Changelog') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('What is {mark}')"><template #mark><span class="squiggle">{{ tx('new') }}</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('Everything we ship, with dates. No hype, just what changed.') }}</p>
      </div>
    </section>
    <section class="px-4 py-12">
      <ol class="mx-auto max-w-3xl space-y-5">
        <li v-for="r in releases" :key="r.date + r.title" class="rounded-3xl border border-border bg-white p-6 sm:p-7">
          <time :datetime="r.date" class="text-xs font-bold uppercase tracking-wider text-primary">{{ formatDate(r.date) }}</time>
          <h2 class="mt-1 text-xl font-extrabold">{{ tx(r.title) }}</h2>
          <ul class="mt-3 space-y-2 text-sm leading-relaxed sm:text-[15px]">
            <li v-for="i in r.items" :key="i" class="flex items-start gap-2.5"><AppIcon name="check" class="mt-1 h-4 w-4 shrink-0 text-primary" /><span>{{ tx(i) }}</span></li>
          </ul>
          <div v-if="r.models" class="mt-4 overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead>
                <tr class="border-b border-border text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <th class="py-2 pr-4">{{ tx('Task') }}</th>
                  <th class="py-2">{{ tx('AI model') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in r.models" :key="row.task" class="border-b border-border/70">
                  <td class="py-2 pr-4">{{ tx(row.task) }}</td>
                  <td class="py-2 font-semibold">{{ row.model }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </li>
      </ol>
    </section>
  </main>
</template>
