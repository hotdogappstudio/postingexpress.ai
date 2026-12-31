<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
// Written new for PostingExpress on 31 December 2026 (the page before it explained SEO scans and is in the git
// history). Every step here is something the dashboard really does. What is not built yet is only in `coming`.
const steps = [
  {
    icon: 'tag',
    title: phrase('Teach it your brand'),
    body: phrase('Tell us what you sell, who buys it and how you like to sound. Or let the AI read your website and suggest the answers. You keep what is right.'),
    bullets: [phrase('Your products, facts and prices in one place'), phrase('Words you always use, and words you never use'), phrase('You do this once, and every post uses it')]
  },
  {
    icon: 'globe',
    title: phrase('Choose your markets'),
    body: phrase('Pick the countries you sell to. Each one gets its own language and its own style, so a post for Japan does not read like a post for Thailand.'),
    bullets: [phrase('One market or many for the same brand'), phrase('Ten languages to write in'), phrase('Set how friendly or formal each market sounds')]
  },
  {
    icon: 'pen',
    title: phrase('Give it one idea'),
    body: phrase('A new product, an offer or an event. Add your own photo, or let the AI make a picture. You get a separate post for each market and each social network.'),
    bullets: [phrase('No idea today? Ask the AI for some'), phrase('Written for Instagram, Facebook Pages, Threads and X'), phrase('Change any word, or ask for a new version')]
  },
  {
    icon: 'check',
    title: phrase('Check and approve'),
    body: phrase('Every post waits for your OK. We point out things worth a second look, such as a number that is not in your facts.'),
    bullets: [phrase('Nothing is approved without you'), phrase('If a post changes after your OK, it asks for your OK again'), phrase('Your team can help with the writing')]
  },
  {
    icon: 'calendar',
    title: phrase('Plan the day and post'),
    body: phrase('Give each post a day and a time on your calendar. When it is time, copy the text, save the picture and post it from your own account.'),
    bullets: [phrase('See the whole month at a glance'), phrase('See what is ready to post today'), phrase('Mark it as posted, so nothing goes out twice')]
  }
]

const today = [
  phrase('Your brand, filled in by hand or from your website'),
  phrase('Posts for each market and social network'),
  phrase('Pictures from your own photos or made by AI'),
  phrase('Approvals and a calendar'),
  phrase('Copy and post from your own accounts')
]
const coming = [
  phrase('Posting straight to Instagram, Facebook Pages, Threads and X'),
  phrase('Autopilot for the tasks you choose, and only if you turn it on')
]

const faqs = [
  { q: phrase('Do I need a website?'), a: phrase('No. A website only saves you typing, because the AI can read it. You can fill in everything by hand.') },
  { q: phrase('Will anything be posted without my OK?'), a: phrase('No. Every post waits until you approve it.') },
  { q: phrase('Does it post to my accounts for me?'), a: phrase('Not yet. Today you copy the finished post and publish it yourself. Posting straight to your accounts is coming.') },
  { q: phrase('Where do the facts in my posts come from?'), a: phrase('From what you tell us about your brand and your idea. The AI is told not to make up facts. It can still make mistakes, so please read each post.') }
]
useSeoPage({
  path: '/how-it-works',
  jsonLd: () => [faqLd(faqs.map(f => ({ q: tx(f.q), a: tx(f.a) })))]
})

// The flower shop of the home page: one idea, and the posts made from it (app/utils/homeExamples.ts).
const posts = homeSamplePosts[1]!
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="sparkle" class="h-3.5 w-3.5" /> {{ tx('How PostingExpress.ai works') }}
        </span>
        <h1 class="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('From one idea to posts for every market') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg">{{ tx('You bring the idea. PostingExpress.ai writes the posts, and you decide what goes out.') }}</p>
      </div>
    </section>

    <!-- ================= The five steps ================= -->
    <section class="px-4 py-16">
      <!-- On wide screens the mascot pops straight out horizontally from behind the right side of the first step. -->
      <div class="relative mx-auto max-w-5xl">
        <MascotPeek
          from="right"
          flat
          :rise="70"
          :every="22"
          sizes="(min-width: 1536px) 176px, (min-width: 1440px) 144px, 96px"
          class="top-14 hidden w-24 xl:block min-[1440px]:top-9 min-[1440px]:w-36 2xl:top-7 2xl:w-44"
        />
        <ol class="relative z-10 space-y-5">
          <li v-for="(s, i) in steps" :key="s.title" class="grid gap-6 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8 lg:grid-cols-12 lg:items-center">
            <div class="lg:col-span-7">
              <div class="flex items-center gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-sm font-extrabold text-white">{{ (i + 1).toLocaleString(uiTag()) }}</span>
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="s.icon" class="h-5 w-5" /></span>
              </div>
              <h2 class="mt-4 text-2xl font-extrabold">{{ tx(s.title) }}</h2>
              <p class="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx(s.body) }}</p>
            </div>
            <ul class="space-y-2.5 rounded-2xl bg-muted/60 p-5 text-sm lg:col-span-5">
              <li v-for="b in s.bullets" :key="b" class="flex items-start gap-2.5 font-medium">
                <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{{ tx(b) }}</span>
              </li>
            </ul>
          </li>
        </ol>
      </div>
    </section>

    <!-- ================= An example ================= -->
    <section class="border-t border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-balance text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('See it with a flower shop') }}</h2>
        <div class="mt-10 grid gap-5 lg:grid-cols-12">
          <div class="overflow-hidden rounded-3xl bg-gradient-to-br from-violet-700 via-primary to-fuchsia-500 p-1 shadow-pop lg:col-span-4">
            <div class="flex h-full flex-col overflow-hidden rounded-[1.35rem] bg-white">
              <SitePicture spot="home-photo-article-cover" sizes="(min-width: 1024px) 420px, 100vw" class="h-56 w-full object-cover lg:h-auto lg:min-h-64 lg:flex-1" />
              <div class="p-5">
                <p class="text-xs font-bold uppercase tracking-wider text-primary">{{ tx('Your idea') }}</p>
                <p class="mt-1.5 text-lg font-extrabold leading-snug">{{ tx('Order a bouquet before noon and get it the same day.') }}</p>
              </div>
            </div>
          </div>
          <ul class="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            <li v-for="post in posts" :key="post.tag" class="rounded-3xl border border-border bg-white p-5 shadow-soft">
              <p class="flex flex-wrap items-center gap-x-2 text-sm">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="post.network === 'Instagram' ? 'bg-pink-500' : 'bg-blue-600'"></span>
                <b>{{ post.network }}</b><span class="text-muted-foreground" :lang="post.tag">{{ post.language }}</span>
              </p>
              <p class="mt-3 text-base leading-relaxed" :lang="post.tag">{{ post.text }}</p>
            </li>
          </ul>
        </div>
        <p class="mt-6 text-center text-sm text-muted-foreground">{{ tx('These are examples, not posts by real customers.') }}</p>
      </div>
    </section>

    <!-- ================= What works today, and what does not yet ================= -->
    <section class="border-t border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-balance text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('What you can do today, and what is next') }}</h2>
        <div class="mt-10 grid gap-5 md:grid-cols-2">
          <div class="rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8">
            <h3 class="flex flex-wrap items-center gap-2 text-xl font-extrabold">{{ tx('Today') }}<span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></h3>
            <ul class="mt-5 space-y-3">
              <li v-for="line in today" :key="line" class="flex items-start gap-2.5 text-sm font-medium sm:text-base"><AppIcon name="check" class="mt-1 h-4 w-4 shrink-0 text-emerald-600" /><span>{{ tx(line) }}</span></li>
            </ul>
          </div>
          <div class="rounded-3xl bg-muted p-6 sm:p-8">
            <h3 class="flex flex-wrap items-center gap-2 text-xl font-extrabold">{{ tx('Next') }}<span class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Coming soon') }}</span></h3>
            <ul class="mt-5 space-y-3">
              <li v-for="line in coming" :key="line" class="flex items-start gap-2.5 text-sm font-medium sm:text-base"><AppIcon name="clock" class="mt-1 h-4 w-4 shrink-0 text-muted-foreground" /><span>{{ tx(line) }}</span></li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 px-4 py-16">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('How it works questions') }}</h2>
        <div class="mt-8 space-y-4">
          <div v-for="f in faqs" :key="f.q" class="rounded-2xl border border-border bg-white p-5 shadow-soft">
            <h3 class="font-bold">{{ tx(f.q) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(f.a) }}</p>
          </div>
        </div>
      </div>
    </section>

    <PageCta />
  </main>
</template>
