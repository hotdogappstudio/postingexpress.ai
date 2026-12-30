<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
const domain = ref('')
const error = ref('')
const checking = ref(false)
const previewDomain = computed(() => cleanDomain(domain.value) || 'bloomandco.hk')
const personal = computed(() => !!cleanDomain(domain.value))

// How big the full report is. Both come from the one list of report sections (shared/utils/reportSections.ts), which
// the real report page is also built from, so this page never promises more than the report has.
const allSections: readonly ReportSection[] = REPORT_SECTIONS
const sectionCount = allSections.length
const reportFigures = computed(() => [
  { value: String(sectionCount), label: tx('sections in your full report') },
  { value: tx('~{minutes} min', { minutes: REPORT_READ_MINUTES }), label: tx('to read it all. Less for a small website.') },
  { value: '16', label: tx('checks, the same for every website') }
])

type Part = 'scores' | 'fixes' | 'checks' | 'ai' | 'rag'
// {count} in a blurb is the number of sections in the full report.
const reportTabs: { id: Part; label: string; icon: string; blurb: string }[] = [
  { id: 'scores', label: phrase('Your scores'), icon: 'target', blurb: phrase('Two simple scores out of 100: how well Google finds you, and how often AI recommends you. Plus a short summary in plain words. They are the first page of a {count}-section report.') },
  { id: 'checks', label: phrase('16 checks'), icon: 'shield', blurb: phrase('The same 8 Google and 8 AI checks for every website, each scored out of 10, so you know exactly where you stand.') },
  { id: 'ai', label: phrase('AI visibility'), icon: 'sparkle', blurb: phrase('We ask the AI assistants you choose (ChatGPT, Gemini, Perplexity, DeepSeek, Claude, Meta AI or Grok) real customer questions, then show who they recommend instead of you.') },
  { id: 'rag', label: phrase('AI readability'), icon: 'news', blurb: phrase('We cut your landing pages into passages the way an AI assistant does, then show which ones it can quote, which customer questions they answer, and a rewrite for the weakest ones.') },
  // Last, as in the report: first what we measured, then what to do about it.
  { id: 'fixes', label: phrase('What to fix'), icon: 'list', blurb: phrase('A to-do list sorted by impact. Each fix says why it matters and how to do it on your platform. Many come written for you, ready to paste.') }
]
const activeTab = ref<Part>('scores')
const activeBlurb = computed(() => tx(reportTabs.find(t => t.id === activeTab.value)!.blurb, { count: sectionCount }))

// The sample report above the list shows the scores and a few of the sections. Those sections link to their sample.
const hasSample = (id: string): id is Part => reportTabs.some(t => t.id === id)
const sampleCount = allSections.filter(s => hasSample(s.id)).length
// The box after the list of sections fills what is left of its last row: the list is 2 columns wide on a tablet
// and 3 on a wide screen. The class names are written out in full so Tailwind keeps them.
const lastRowFill = [
  sectionCount % 2 ? 'sm:col-span-1' : 'sm:col-span-2',
  ['lg:col-span-3', 'lg:col-span-2', 'lg:col-span-1'][sectionCount % 3]
]
function showSample(part: Part) {
  activeTab.value = part
  document.getElementById('report-sample')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const callouts = [
  { icon: 'target', title: phrase('Your scores at a glance'), body: phrase('Google (SEO) and AI (GEO) scores out of 100, updated with every scan.') },
  { icon: 'bolt', title: phrase('Fixes sorted for you'), body: phrase('The biggest wins first, each with simple steps for your platform.') },
  { icon: 'sparkle', title: phrase('Who AI recommends'), body: phrase('See which AI assistants mention you, and which ones don\'t yet.') },
  { icon: 'moon', title: phrase('Autopilot switch'), body: phrase('One switch keeps articles, fixes and links running every week.') }
]

const trialDays = [
  { day: phrase('Day 0'), title: phrase('Connect & get your full scan'), body: phrase('Type your website, connect what you want, and run your full scan. About 50% of each section is readable during the trial.'), icon: 'bolt', tone: 'bg-amber-100 text-amber-800' },
  { day: phrase('Day 1–6'), title: phrase('Explore your dashboard'), body: phrase('Read your scores, tick off the readable fixes and see which AI assistants know you.'), icon: 'chart', tone: 'bg-violet-100 text-violet-800' },
  { day: phrase('Day 7'), title: phrase('You decide'), body: phrase('Keep growing on your plan, or cancel with one click before day 7 and pay nothing.'), icon: 'check', tone: 'bg-emerald-100 text-emerald-800' }
]

// {count} and {minutes} in an answer are the size of the full report: its sections and the most it takes to read.
const faqValues = { count: sectionCount, minutes: REPORT_READ_MINUTES }
const faqs = [
  { q: phrase('Do I pay anything to start?'), a: phrase('No. You add a card, Apple Pay or Google Pay to start the trial, but today\'s charge is $0. You are only charged when the 7 days end.') },
  { q: phrase('What will I see during the trial?'), a: phrase('Your own dashboard and a full scan of your website. About 50% of each section is readable and the rest is blurred, just like the sample above. All of it opens with your first payment: when your free trial ends, or sooner if you pay now. The full report has {count} sections and takes up to about {minutes} minutes to read, depending on your website.') },
  { q: phrase('Can I cancel before I\'m charged?'), a: phrase('Yes. Cancel with one click in Plan & billing any time before day 7 and you pay nothing.') },
  { q: phrase('What happens on day 7?'), a: phrase('Your plan starts and you get the full report, full scans, weekly articles and autopilot. Cancel anytime, with no contracts.') }
]
const openFaq = ref(0)

// Once the product is sold in modules (SEO & GEO Scan, AI Content), the lines about the trial say which module gives
// what: the scan and its report come with SEO & GEO Scan, and the report opens when that module is paid. The rows
// below replace the rows of the same position above; the others stay as they are.
const modules = useModuleSales()
const MODULE_TRIAL_DAYS: Record<number, string> = {
  0: phrase('Type your website, pick SEO & GEO Scan, AI Content or both, and connect what you want. With SEO & GEO Scan you run your full scan, and about half of each section is readable during the trial.')
}
const MODULE_FAQ_ANSWERS: Record<number, string> = {
  1: phrase('Your own dashboard. With SEO & GEO Scan you get a full scan of your website: about half of each section is readable and the rest is blurred, just like the sample above. All of it opens once SEO & GEO Scan is paid: when your free trial ends, or sooner if you pay now. The full report has {count} sections and takes up to about {minutes} minutes to read, depending on your website.'),
  3: phrase('The plans you picked start. With SEO & GEO Scan the full report opens and your monthly scans start. With AI Content your monthly articles and Autopilot start. Cancel anytime, with no contracts.')
}
const shownTrialDays = computed(() => (modules.value ? trialDays.map((d, i) => ({ ...d, body: MODULE_TRIAL_DAYS[i] ?? d.body })) : trialDays))
const shownFaqs = computed(() => (modules.value ? faqs.map((f, i) => ({ ...f, a: MODULE_FAQ_ANSWERS[i] ?? f.a })) : faqs))
useSeoPage({
  path: '/results',
  jsonLd: () => [faqLd(shownFaqs.value.map(f => ({ q: tx(f.q), a: tx(f.a, faqValues) })))]
})

function startTrial() {
  error.value = websiteFormError(domain.value)
  if (error.value) {
    document.getElementById('results-domain')?.focus()
    return
  }
  const cleaned = cleanDomain(domain.value)
  warmScreenshot(cleaned)
  checking.value = true
  navigateTo({ path: '/scan', query: { site: cleaned } })
}
const scrollToStart = () => {
  document.getElementById('results-start')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  document.getElementById('results-domain')?.focus({ preventScroll: true })
}

const trialBar = useTrialBar()
const showSticky = ref(false)
const onScroll = () => { showSticky.value = window.scrollY > 700 }
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <main>
    <!-- Hero -->
    <section class="dots relative overflow-hidden px-4 pb-12 pt-14 sm:pt-20">
      <div class="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-violet-200/60 blur-3xl" />
      <div class="pointer-events-none absolute -right-20 top-32 h-72 w-72 rounded-full bg-amber-200/70 blur-3xl" />
      <div class="relative mx-auto max-w-3xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary"><AppIcon name="eye" class="h-3.5 w-3.5" />{{ tx('No surprises') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-6xl">{{ tx('Explore a sample SEO and AI visibility report') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">{{ tx('We practice what we sell: below is our own account with our real SEO and GEO scores. Type your website to preview the sample report with your name on it, then try it all free for 7 days.') }}</p>
        <PageText tag="p" class="mt-3 text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[Check your own website](/free-check)')" />

        <form id="results-start" class="mx-auto mt-8 flex max-w-xl flex-col gap-2 rounded-3xl border-2 border-primary/20 bg-white p-2 shadow-pop sm:flex-row sm:rounded-full" @submit.prevent="startTrial">
          <label for="results-domain" class="sr-only">{{ tx('Your website') }}</label>
          <div class="flex min-w-0 flex-1 items-center gap-2 px-4">
            <AppIcon name="globe" class="h-5 w-5 shrink-0 text-primary" />
            <input id="results-domain" v-model="domain" type="text" inputmode="url" autocomplete="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop.com" class="h-12 w-full bg-transparent text-base outline-none placeholder:text-zinc-400" />
          </div>
          <button type="submit" :disabled="checking" class="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-80">
            <span v-if="checking" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ checking ? tx('Starting…') : tx('Start my 7-day free trial') }}
          </button>
        </form>
        <p v-if="error" class="mt-3 text-sm font-medium text-rose-600">{{ error }}</p>
        <p v-else-if="personal" class="mt-3 text-sm font-semibold text-emerald-700">{{ tx('Previewing for {domain}. Scroll down to the sample report.', { domain: previewDomain }) }}</p>
        <div class="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('$0 today') }}</span>
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('Cancel anytime before day 7') }}</span>
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('Set up in 2 minutes') }}</span>
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('{count}-section full report', { count: sectionCount }) }}</span>
        </div>
      </div>
    </section>

    <!-- Dashboard -->
    <section id="dashboard" class="px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ tx('We practice what we sell') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Our actual SEO & GEO scores') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground">{{ tx('This is a full scan of seoexpress.ai — Google (SEO) {seo}/100 and AI (GEO) {geo}/100. We use SEOExpress.ai to scan and improve our own web SEO and GEO results.', { seo: ownReport.scores.seo, geo: ownReport.scores.geo }) }}</p>
        </div>
        <!-- On wide screens the mascot looks over the top of the first box, left of the words above. -->
        <div class="relative mt-10">
          <MascotPeek class="left-2 top-0 hidden w-32 lg:block xl:left-6 xl:w-36" sizes="(min-width: 1280px) 144px, 128px" :delay="1" />
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div v-for="(c, i) in callouts" :key="c.title" class="flex gap-3 rounded-2xl border border-border bg-white p-4 shadow-soft">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-extrabold text-white">{{ i + 1 }}</span>
              <div>
                <p class="text-sm font-extrabold">{{ tx(c.title) }}</p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">{{ tx(c.body) }}</p>
              </div>
            </div>
          </div>
        </div>
        <DemoOwnDashboard compact class="mt-8" />
        <p class="mt-4 text-center text-xs text-muted-foreground">{{ tx('Live full-scan scores for seoexpress.ai: Google (SEO) {seo}/100 and AI (GEO) {geo}/100. Your dashboard will show your own website\'s numbers.', { seo: ownReport.scores.seo, geo: ownReport.scores.geo }) }}</p>
      </div>
    </section>

    <!-- Report -->
    <section id="report" class="bg-white px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ tx('Your report') }}</p>
          <TextParts tag="h2" class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Far more than {mark}')"><template #mark><span class="squiggle">{{ tx('two scores') }}</span></template></TextParts>
          <PageText tag="p" class="mt-4 text-lg text-muted-foreground" :text="tx('Your Google (SEO) and AI (GEO) scores are only the first page. The full report has **{count} sections** and takes **up to about {minutes} minutes** to read, depending on your website.', { count: sectionCount, minutes: REPORT_READ_MINUTES })" />
        </div>
        <ul class="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-3">
          <!-- On a phone each figure is one line (number, then words), so the three do not push the sample far down. -->
          <li v-for="f in reportFigures" :key="f.label" class="flex items-center gap-4 rounded-3xl border border-border bg-cream px-5 py-3 sm:block sm:py-4 sm:text-center">
            <p class="w-24 shrink-0 whitespace-nowrap text-2xl font-extrabold tracking-tight text-primary sm:w-auto sm:text-4xl">{{ f.value }}</p>
            <p class="text-sm leading-snug text-muted-foreground sm:mt-1">{{ f.label }}</p>
          </li>
        </ul>

        <!-- The sample -->
        <div id="report-sample" class="mx-auto mt-14 max-w-2xl scroll-mt-24 text-center">
          <h3 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('A report you can actually understand') }}</h3>
          <p v-if="modules" class="mt-3 text-muted-foreground">{{ tx('This is what the report of your free trial looks like with SEO & GEO Scan. The blurred parts open once SEO & GEO Scan is paid. The sample shows your scores and {shown} of the {count} sections.', { shown: sampleCount, count: sectionCount }) }}</p>
          <p v-else class="mt-3 text-muted-foreground">{{ tx('This is what your free-trial report looks like. The blurred parts unlock when you subscribe. The sample shows your scores and {shown} of the {count} sections.', { shown: sampleCount, count: sectionCount }) }}</p>
        </div>
        <div class="mt-6 flex flex-wrap justify-center gap-2" role="tablist" :aria-label="tx('Report sections')">
          <button v-for="t in reportTabs" :key="t.id" type="button" role="tab" :aria-selected="activeTab === t.id" class="flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold transition" :class="activeTab === t.id ? 'border-primary bg-secondary text-primary' : 'border-border bg-white text-muted-foreground hover:border-primary/40'" @click="activeTab = t.id">
            <AppIcon :name="t.icon" class="h-4 w-4" />{{ tx(t.label) }}
          </button>
        </div>
        <Transition name="swap" mode="out-in">
          <p :key="activeTab" class="mx-auto mt-4 max-w-2xl text-center text-sm text-muted-foreground">{{ activeBlurb }}</p>
        </Transition>
        <Transition name="swap" mode="out-in">
          <DemoReport :key="activeTab" :domain="previewDomain" :parts="[activeTab]" class="mt-6" @unlock="scrollToStart" />
        </Transition>
        <p class="mt-4 text-center text-xs text-muted-foreground">{{ tx('Sample report for illustration. Your report is built from a real scan of your website.') }}</p>

        <!-- Everything in the full report -->
        <div class="mt-14">
          <div class="mx-auto max-w-2xl text-center">
            <h3 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('All {count} sections of your full report', { count: sectionCount }) }}</h3>
            <p v-if="modules" class="mt-3 text-muted-foreground">{{ tx('Every section is written in plain words about your own website. The full report opens once SEO & GEO Scan is paid.') }}</p>
            <p v-else class="mt-3 text-muted-foreground">{{ tx('Every section is written in plain words about your own website. The full report opens with your first payment.') }}</p>
          </div>
          <!-- The list and the box after it share one grid, so the box fills the cells the last row leaves empty. -->
          <div class="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <ol role="list" class="contents">
              <li v-for="(s, i) in allSections" :key="s.id" class="flex gap-3 rounded-2xl border border-border bg-cream p-4">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-primary shadow-soft"><AppIcon :name="s.icon" class="h-4 w-4" /></span>
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-extrabold"><span class="text-primary">{{ i + 1 }}.</span> {{ tx(s.title) }}</p>
                  <p class="mt-0.5 text-xs leading-relaxed text-muted-foreground">{{ tx(s.blurb) }}</p>
                  <p v-if="s.extra && modules" class="mt-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{{ tx('{module}: {sizes}', { module: MODULES[EXTRA_MODULE[s.extra]].name, sizes: plansWith(s.extra, tx) }) }}</p>
                  <p v-else-if="s.extra" class="mt-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{{ tx('{plans} plans', { plans: plansWith(s.extra, tx) }) }}</p>
                  <button v-if="hasSample(s.id)" type="button" class="mt-2 flex items-center gap-1 text-xs font-bold text-primary hover:underline" @click="showSample(s.id)">{{ tx('See the sample') }}<AppIcon name="arrow" class="h-3 w-3" /></button>
                </div>
              </li>
            </ol>
            <div class="flex flex-col justify-between gap-3 rounded-2xl bg-primary p-4 text-white lg:flex-row lg:items-center" :class="lastRowFill">
              <div>
                <p class="text-sm font-extrabold">{{ tx('Curious what yours says?') }}</p>
                <p class="mt-0.5 text-xs leading-relaxed text-white/80">{{ tx('Type your website to start. $0 today, cancel anytime before day 7.') }}</p>
              </div>
              <button type="button" class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-amber-300 px-5 text-sm font-extrabold text-zinc-900 transition hover:bg-amber-200" @click="scrollToStart">{{ tx('Start my free trial') }}<AppIcon name="arrow" class="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 7 days -->
    <section id="trial" class="px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ tx('Your free trial') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ tx('What happens in your 7 days') }}</h2>
        </div>
        <ol class="mt-10 grid gap-4 md:grid-cols-3">
          <li v-for="(d, i) in shownTrialDays" :key="d.day" class="relative rounded-3xl border border-border bg-white p-6 shadow-soft">
            <div class="flex items-center gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-2xl" :class="d.tone"><AppIcon :name="d.icon" class="h-5 w-5" /></span>
              <span class="rounded-full bg-muted px-3 py-1 text-xs font-extrabold">{{ tx(d.day) }}</span>
            </div>
            <h3 class="mt-4 text-lg font-extrabold">{{ tx(d.title) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(d.body) }}</p>
            <AppIcon v-if="i < trialDays.length - 1" name="arrow" class="absolute -right-3.5 top-1/2 hidden h-6 w-6 -translate-y-1/2 rounded-full bg-white p-1 text-primary shadow-soft md:block" />
          </li>
        </ol>
      </div>
    </section>

    <!-- FAQ -->
    <section id="trial-faq" class="bg-white px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('Questions about the trial') }}</h2>
        <div class="mt-8 space-y-3">
          <!-- On wide screens the mascot leans out from the left side of the question that is open. -->
          <div v-for="(f, i) in shownFaqs" :key="f.q" class="relative">
            <MascotPeek v-if="openFaq === i" from="left" class="left-0 top-0 hidden w-[4.5rem] lg:block" :delay="0.2" />
            <div class="overflow-hidden rounded-3xl border border-border bg-cream">
              <button type="button" class="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[17px] font-bold" :aria-expanded="openFaq === i" @click="openFaq = openFaq === i ? -1 : i">
                {{ tx(f.q) }}
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full transition" :class="openFaq === i ? 'rotate-45 bg-primary text-white' : 'bg-white'"><AppIcon name="plus" class="h-4 w-4" /></span>
              </button>
              <p v-show="openFaq === i" class="px-6 pb-6 leading-relaxed text-muted-foreground">{{ tx(f.a, faqValues) }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Final CTA -->
    <section class="px-4 py-20">
      <div class="relative mx-auto max-w-5xl overflow-hidden rounded-[2.5rem] bg-primary px-6 py-14 text-center text-white sm:py-16">
        <div class="pointer-events-none absolute -left-10 -top-10 h-48 w-48 rounded-full bg-amber-300/40 blur-2xl" />
        <div class="pointer-events-none absolute -bottom-16 -right-10 h-56 w-56 rounded-full bg-pink-300/40 blur-2xl" />
        <div class="relative">
          <h2 class="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">{{ tx('See your own report in about a minute') }}</h2>
          <p class="mx-auto mt-4 max-w-xl text-lg text-white/80">{{ tx('7 days free. $0 today. Cancel anytime before day 7.') }}</p>
          <form class="mx-auto mt-8 flex max-w-xl flex-col gap-2 rounded-3xl bg-white p-2 sm:flex-row sm:rounded-full" @submit.prevent="startTrial">
            <label for="results-domain-2" class="sr-only">{{ tx('Your website') }}</label>
            <input id="results-domain-2" v-model="domain" type="text" inputmode="url" autocomplete="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop.com" class="h-12 flex-1 bg-transparent px-5 text-base text-foreground outline-none placeholder:text-zinc-400" />
            <button type="submit" :disabled="checking" class="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-amber-300 px-6 font-extrabold text-zinc-900 transition hover:bg-amber-200 disabled:opacity-80">
              <span v-if="checking" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-900/30 border-t-zinc-900" />
              {{ checking ? tx('Starting…') : tx('Start my 7-day free trial') }}
            </button>
          </form>
        </div>
      </div>
    </section>

    <!-- The trial bar on phones, once the website box at the top is out of sight: it scrolls back up to that box.
         A visitor who already did a free check gets the layout's bar instead, which leads back to their check. -->
    <Transition name="fade">
      <TrialBar v-if="showSticky && !trialBar.show.value" phone @start="scrollToStart" />
    </Transition>
  </main>
</template>
