<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
const steps = [
  {
    num: '01',
    time: phrase('1 minute'),
    title: phrase('Add your website'),
    body: phrase('Paste your domain and we check your site. No code, no plugin and no developer needed. To publish articles to your Shopify, Wix or WordPress blog, connect it with a key from your store. We show you every step.'),
    outcome: phrase('Outcome: you see how Google and AI already see your site, with no developer help.'),
    bullets: [phrase('Reads your products, services, and brand voice'), phrase('Checks how Google and ChatGPT currently see you'), phrase('Finds quick wins that are holding your site back')],
    badge: 'bg-amber-100 text-amber-800'
  },
  {
    num: '02',
    time: phrase('60 seconds'),
    title: phrase('Get your custom growth plan'),
    body: phrase('PostingExpress.ai researches what your local customers actually search for on Google and ask ChatGPT, then builds a weekly publishing and fix plan.'),
    outcome: phrase('Outcome: a clear plan of articles and fixes tailored to your shop and language.'),
    bullets: [phrase('Local keyword & AI prompt research in your language'), phrase('Target audience personas tailored to your shop'), phrase('Prioritised to-do list with ready-to-paste fixes')],
    badge: 'bg-violet-100 text-violet-800'
  },
  {
    num: '03',
    time: phrase('Every week, on autopilot'),
    title: phrase('Articles & fixes run 24/7'),
    body: phrase('While you run your business, PostingExpress.ai writes natural, helpful articles, publishes them to your blog, and re-checks your AI mentions in every full scan.'),
    outcome: phrase('Outcome: new content and checks keep running while you run the business.'),
    bullets: [phrase('Weekly SEO + GEO articles published automatically'), phrase('Backlink analysis on every full scan'), phrase('Plain-English morning reports in your inbox')],
    badge: 'bg-emerald-100 text-emerald-800'
  }
]

const faqs = [
  { q: phrase('How long does setup take?'), a: phrase('About 2 minutes to paste your website and start. Connecting Shopify, Wix or WordPress with a key from your store usually takes a few more minutes; we show each step.') },
  { q: phrase('Do I need a developer?'), a: phrase('No. There is no plugin to install and no code to touch. You connect your blog with a key from your store admin, or copy articles into any other site.') },
  { q: phrase('Which AI assistants do you check?'), a: phrase('ChatGPT, Gemini, Perplexity, Claude, DeepSeek, Meta AI and Grok. How many you can include in each full scan depends on your plan.') },
  { q: phrase('Why do I need a monthly plan instead of a one-time SEO check?'), a: phrase('SEO and GEO are ongoing. Rankings and AI answers keep changing, so you scan your position, apply fixes, publish good articles, then scan again. Even when the work is done well, obvious results still take months. A monthly plan runs that loop on Autopilot so the work stays steady and easy.') },
  { q: phrase('Can I try before paying?'), a: phrase('Yes. Every plan starts with a 7-day free trial. Today\'s charge is $0; cancel before day 7 and you pay nothing.') }
]

const whyMonthlyPoints = [
  {
    icon: 'alert',
    title: phrase('Not a one-shot job'),
    body: phrase('A one-time scan and a few hand-written articles fade fast. Competitors move, and Google and AI answers keep changing — so the work has to keep going.')
  },
  {
    icon: 'hourglass',
    title: phrase('Months, not days'),
    body: phrase('Even when everything is done well, obvious results still take months. SEO and GEO reward steady work, not a single push.')
  },
  {
    icon: 'refresh',
    title: phrase('Autopilot keeps the loop running'),
    body: phrase('PostingExpress.ai runs Scan → Fix → Articles on a steady schedule, so you get consistent progress without building the workflow yourself.')
  }
]
// Once the product is sold in modules (SEO & GEO Scan, AI Content), two answers speak of them: how big a full scan
// is follows the size of SEO & GEO Scan, and the trial is of the plans that were picked. The other answers stay.
const modules = useModuleSales()
const MODULE_ANSWERS: Record<number, string> = {
  2: phrase('ChatGPT, Gemini, Perplexity, Claude, DeepSeek, Meta AI and Grok. How many you can include in each full scan depends on the size of SEO & GEO Scan you pick.'),
  4: phrase('Yes. You start with a 7-day free trial of the plans you pick. Today\'s charge is $0; cancel before day 7 and you pay nothing.')
}
const moduleFaqs = computed(() => faqs.map((f, i) => ({ q: tx(f.q), a: tx(MODULE_ANSWERS[i] ?? f.a) })))
useSeoPage({
  path: '/how-it-works',
  jsonLd: () => [faqLd(modules.value ? moduleFaqs.value : faqs.map(f => ({ q: tx(f.q), a: tx(f.a) })))]
})

const activePlatformKey = ref<PlatformKey>('shopify')
const activePlatform = computed(() => platformEase.find(p => p.key === activePlatformKey.value)!)

// Each platform's `menuLike` (app/utils/platformEase.ts) is looked up by the English label, whatever language is shown.
const dashMenu = [
  { label: phrase('Overview'), icon: 'home' }, { label: phrase('Articles'), icon: 'pen' }, { label: phrase('Google ranking'), icon: 'chart' },
  { label: phrase('AI mentions'), icon: 'sparkle' }, { label: phrase('Backlinks'), icon: 'link' }, { label: phrase('To-do list'), icon: 'list' }, { label: phrase('Settings'), icon: 'settings' }
]

// A night of full autopilot, with only things Autopilot really does. The same five lines as "Last night's work" on
// the homepage (shared/pages/home.ts).
const nightShift = [
  { time: phrase('11:30 PM'), text: phrase('AI wrote a new article: “Best flowers for a first date”. It is ready for you to read.'), dot: 'bg-primary' },
  { time: phrase('01:20 AM'), text: phrase('AI published “Same-day flower delivery in Kowloon” on your blog, on its scheduled date'), dot: 'bg-sky-500' },
  { time: phrase('03:20 AM'), text: phrase('AI added 4 new article ideas to your calendar'), dot: 'bg-rose-500' },
  { time: phrase('05:20 AM'), text: phrase('AI finished your monthly check-up: website health 82, up 4 points'), dot: 'bg-emerald-500' },
  { time: phrase('08:00 AM'), text: phrase('AI sent your morning report. Enjoy the beach!'), dot: 'bg-amber-400' }
]

/** How many AI assistants each plan may pick in a full scan (see AI_SCAN_LIMITS). */
const planAiRows = (Object.keys(PLANS) as PlanId[]).map(id => ({
  id,
  name: PLANS[id].name,
  engines: AI_SCAN_LIMITS[id].engines
}))

const otherAiHelp = [
  phrase('SEO & GEO website scanning'),
  phrase('Articles written for Google and AI assistants'),
  phrase('Technical fixes and morning reports')
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="sparkle" class="h-3.5 w-3.5" /> {{ tx('How PostingExpress.ai works') }}
        </span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('How PostingExpress.ai improves your search visibility in 3 steps') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {{ tx('No confusing dashboards, no 50-page agency PDFs. Connect your site once and let PostingExpress.ai grow your Google rankings and AI mentions while you sleep.') }}
        </p>
      </div>
    </section>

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
        <div class="relative z-10 space-y-6">
          <div v-for="s in steps" :key="s.num" class="grid gap-6 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8 lg:grid-cols-12 lg:items-center">
            <div class="lg:col-span-7">
              <div class="flex items-center gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-sm font-extrabold text-white">{{ s.num }}</span>
                <span class="rounded-full px-3 py-1 text-xs font-bold" :class="s.badge">{{ tx(s.time) }}</span>
              </div>
              <h2 class="mt-4 text-2xl font-extrabold">{{ tx(s.title) }}</h2>
              <p class="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx(s.body) }}</p>
              <p class="mt-3 text-sm font-semibold text-foreground">{{ tx(s.outcome) }}</p>
            </div>
            <ul class="space-y-2.5 rounded-2xl bg-muted/60 p-5 text-sm lg:col-span-5">
              <li v-for="b in s.bullets" :key="b" class="flex items-start gap-2.5 font-medium">
                <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{{ tx(b) }}</span>
              </li>
            </ul>
          </div>
        </div>
        <PageText v-if="SEO_FEATURES_LIVE" tag="p" class="mt-8 text-center text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[See what your website report includes](/results)')" />
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
            <AppIcon name="home" class="h-3.5 w-3.5" /> {{ tx('Foundation first') }}
          </span>
          <h2 class="mt-3 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('Scan and fix is the foundation. AI content is the house.') }}</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {{ tx('Getting Google and AI to recommend your website is like building a house. First you need a good, solid foundation. Then you build on it, week after week.') }}
          </p>
        </div>

        <div class="mt-10">
          <FoundationHouse />
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
            <AppIcon name="refresh" class="h-3.5 w-3.5" /> {{ tx('Why a monthly plan') }}
          </span>
          <h2 class="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('SEO and GEO are a loop, not a one-time job') }}</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {{ tx('A one-time scan and a few hand-written articles are not enough. Rankings and AI mentions move every month — so you scan, fix, publish, then scan again.') }}
          </p>
        </div>

        <div class="mt-10">
          <GrowthLoop />
        </div>

        <ul class="mt-8 grid gap-4 sm:grid-cols-3">
          <li v-for="p in whyMonthlyPoints" :key="p.title" class="rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
            <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary">
              <AppIcon :name="p.icon" class="h-5 w-5" />
            </span>
            <h3 class="mt-4 text-base font-extrabold">{{ tx(p.title) }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ tx(p.body) }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
            <AppIcon name="sparkle" class="h-3.5 w-3.5" /> {{ tx('Seven AI assistants') }}
          </span>
          <h2 class="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('We check you across the AI brands customers use') }}</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {{ tx('Each full scan asks real customer questions to the AI assistants you choose, then shows whether they recommend you — and who they name instead.') }}
          </p>
        </div>

        <div class="mt-8 space-y-3">
          <AiBrandsStrip />
          <p class="text-center text-xs font-semibold text-muted-foreground sm:text-sm">
            {{ tx('We check your visibility across these AI assistants when customers ask for recommendations.') }}
          </p>
        </div>

        <div class="mt-10 grid gap-6 lg:grid-cols-2">
          <div class="rounded-3xl border border-border bg-cream/60 p-6 sm:p-7">
            <template v-if="modules">
              <h3 class="text-lg font-extrabold">{{ tx('Choose by the size of SEO & GEO Scan') }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
                {{ tx('You pick which assistants each full scan asks. How many you can include depends on the size of SEO & GEO Scan you pick.') }}
              </p>
            </template>
            <template v-else>
            <h3 class="text-lg font-extrabold">{{ tx('Choose by your plan') }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
              {{ tx('You pick which assistants each full scan asks. How many you can include depends on your plan.') }}
            </p>
            </template>
            <ul class="mt-4 space-y-2.5 text-sm font-semibold">
              <li v-for="row in planAiRows" :key="row.id" class="flex items-start gap-2.5">
                <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{{ tx('{plan}: {assistants} per check', { plan: row.name, assistants: aiAssistantsText(row.engines, tx) }) }}</span>
              </li>
            </ul>
            <TextParts tag="p" class="mt-4 text-sm text-muted-foreground" :text="tx('See every limit on the {pricing} page.')">
              <template #pricing>
                <NuxtLinkLocale to="/pricing" class="font-bold text-primary underline underline-offset-2">{{ tx('Pricing') }}</NuxtLinkLocale>
              </template>
            </TextParts>
          </div>

          <div class="rounded-3xl border border-border bg-cream/60 p-6 sm:p-7">
            <h3 class="text-lg font-extrabold">{{ tx('AI also helps with') }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">
              {{ tx('These jobs use AI inside PostingExpress.ai too. You do not pick a brand for them — they run on the models we connect for you.') }}
            </p>
            <ul class="mt-4 space-y-2.5 text-sm font-semibold">
              <li v-for="item in otherAiHelp" :key="item" class="flex items-start gap-2.5">
                <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{{ tx(item) }}</span>
              </li>
            </ul>
          </div>
        </div>

        <div class="mt-8 flex flex-col gap-5 rounded-3xl bg-primary p-6 text-white shadow-pop sm:flex-row sm:items-start sm:gap-6 sm:p-9">
          <!-- A plane circling the globe: nothing in its way. It stands still for visitors who ask for less motion. -->
          <span class="relative grid h-20 w-20 shrink-0 place-items-center rounded-full bg-white/15 text-amber-200 sm:h-24 sm:w-24" aria-hidden="true">
            <AppIcon name="globe" class="h-9 w-9 sm:h-11 sm:w-11" />
            <span class="absolute inset-2 rounded-full border border-dashed border-white/40" />
            <span class="absolute inset-2 animate-[spin_8s_linear_infinite] motion-reduce:animate-none">
              <AppIcon name="plane" filled class="absolute left-1/2 top-0 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rotate-45 text-white sm:h-6 sm:w-6" />
            </span>
          </span>
          <div>
            <h3 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Works even where some AI apps are blocked') }}</h3>
            <p class="mt-3 text-sm leading-relaxed text-white/85 sm:text-base">
              {{ tx('If you live in a country where some of these AI apps are hard to open (for example Hong Kong), you can still use them inside PostingExpress.ai for the functions we provide. Our servers call those assistants from a place where the APIs are available — so your scans and AI checks still run. This is only for what PostingExpress.ai does for you, not a full replacement for the consumer apps themselves.') }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <section id="familiar" class="scroll-mt-20 border-t border-border/70 bg-white px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
            <AppIcon name="clock" class="h-3.5 w-3.5" /> {{ tx('Your first 10 minutes') }}
          </span>
          <h2 class="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('Feels just like your {admin}', { admin: tx(activePlatform.admin) }) }}</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx('Pick the platform you use. Every step below works like something you already do in your store.') }}</p>
        </div>

        <div class="mt-8 flex flex-wrap justify-center gap-2" role="tablist" :aria-label="tx('Choose your platform')">
          <button v-for="p in platformEase" :key="p.key" type="button" role="tab" :aria-selected="activePlatformKey === p.key" class="flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold transition" :class="activePlatformKey === p.key ? 'border-primary bg-white shadow-soft' : 'border-border bg-white/60 text-muted-foreground hover:border-primary/40'" @click="activePlatformKey = p.key">
            <span class="h-2.5 w-2.5 rounded-full" :style="{ background: p.color }"></span>{{ p.name }}
            <span v-if="p.soon" class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Coming soon') }}</span>
            <!-- Switched on lately and still in beta (BLOG_PLATFORM_BETA), the same label as on the Integrations page. -->
            <span v-else-if="p.beta" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
          </button>
        </div>

        <Transition name="swap" mode="out-in">
          <ol :key="activePlatform.key" class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <li v-for="(s, i) in activePlatform.firstSteps" :key="s.title" class="flex flex-col rounded-3xl border border-border bg-white p-5 shadow-soft">
              <span class="grid h-9 w-9 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">{{ i + 1 }}</span>
              <h3 class="mt-4 text-lg font-extrabold">{{ tx(s.title) }}</h3>
              <p class="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{{ tx(s.body) }}</p>
              <p class="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold" :style="{ background: activePlatform.color + '22', color: activePlatform.color }">
                <AppIcon name="check" class="h-3 w-3" />{{ tx(s.like) }}
              </p>
            </li>
          </ol>
        </Transition>

        <div class="mt-10 grid gap-8 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8 lg:grid-cols-2 lg:items-center">
          <div>
            <h3 class="text-2xl font-extrabold">{{ tx('You already know where everything is') }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx('Our menu matches the one in your {admin}, so nothing feels new. If you ever get stuck, our team helps on WhatsApp or LINE.', { admin: tx(activePlatform.admin) }) }}</p>
            <NuxtLinkLocale to="/free-check" class="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white transition hover:brightness-110">{{ tx('Try it free') }} <AppIcon name="arrow" class="h-4 w-4" /></NuxtLinkLocale>
          </div>
          <ul class="space-y-1.5 rounded-2xl bg-cream/70 p-3 text-sm font-semibold">
            <li v-for="m in dashMenu" :key="m.label" class="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2">
              <span class="flex items-center gap-2.5"><AppIcon :name="m.icon" class="h-4 w-4 text-primary" />{{ tx(m.label) }}</span>
              <span class="text-xs font-bold text-muted-foreground">{{ tx('like {menu}', { menu: tx(activePlatform.menuLike[m.label] ?? '') }) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="border-y border-border/70 bg-white px-4 py-16">
      <div class="mx-auto grid max-w-5xl gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
            <AppIcon name="moon" class="h-3.5 w-3.5" /> {{ tx('The night shift') }}
          </span>
          <h2 class="mt-3 text-3xl font-extrabold tracking-tight">{{ tx('What PostingExpress.ai does while you sleep') }}</h2>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {{ tx('PostingExpress.ai works in the background: planning topics, writing articles and publishing them to your blog. Once a month it re-checks your website. Each full scan also checks how AI assistants such as ChatGPT, Gemini and Perplexity talk about your business.') }}
          </p>
          <NuxtLink to="/dashboard" class="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
            {{ tx('Explore the dashboard') }} <AppIcon name="arrow" class="h-4 w-4" />
          </NuxtLink>
        </div>
        <div class="rounded-3xl border border-border bg-cream p-6">
          <ol class="space-y-4">
            <li v-for="item in nightShift" :key="item.time" class="flex items-start gap-3">
              <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" :class="item.dot" />
              <div>
                <p class="text-xs font-bold text-muted-foreground">{{ tx(item.time) }}</p>
                <p class="text-sm font-semibold">{{ tx(item.text) }}</p>
              </div>
            </li>
          </ol>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('How it works questions') }}</h2>
        <div v-if="modules" class="mt-8 space-y-4">
          <div v-for="f in moduleFaqs" :key="f.q" class="rounded-2xl border border-border bg-cream/60 p-5">
            <h3 class="font-bold">{{ f.q }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ f.a }}</p>
          </div>
        </div>
        <div v-else class="mt-8 space-y-4">
          <div v-for="f in faqs" :key="f.q" class="rounded-2xl border border-border bg-cream/60 p-5">
            <h3 class="font-bold">{{ tx(f.q) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(f.a) }}</p>
          </div>
        </div>
      </div>
    </section>

    <PageCta />
  </main>
</template>
