<script setup lang="ts">
import { homeText } from '#shared/pages/home'
import { SCAN_ENGINES } from '#shared/utils/scanSurvey'
import { AI_BRAND_LOGOS } from '~/utils/aiBrandLogos'

// The words of this page are written in shared/pages/home.ts, and staff can change them in the admin area
// (Website → Pages → Text). What is left in this file is the design: layout, icons, colours, pictures and charts.
// `t('…')` is one line or paragraph, `rows('…')` a list, `lines('…')` a list of single lines.
// The customer reviews staff ticked for the home page (admin area, Website → Reviews), with the score counted from
// all published reviews. Nothing about reviews is shown until there are real ones: no row of faces and stars at the
// top, and no Reviews section. The photos and videos of reviews are only on the Reviews page.
const { data: reviewData } = await useFetch<SiteReviews>('/api/site/reviews', {
  key: 'home-reviews',
  query: { where: 'home' },
  default: () => ({ summary: { count: 0, average: 0, faces: [] }, reviews: [] })
})
const reviewSummary = computed(() => reviewData.value.summary)
const homeReviews = computed(() => reviewData.value.reviews)

const { localPrice } = useUiLanguage()
// USD amounts shown in the visitor's local currency (same rates as the plan cards). English shows the US$ figure.
const localMoney = (usd: number) => localPrice(usd) ?? formatUsd(usd, uiTag())
// Once the product is sold in modules (SEO & GEO Scan, AI Content), the lines that name a price or a plan are the
// module ones: the fields of shared/pages/home.ts whose id ends in "Modules", and the lowest module price.
const modules = useModuleSales()
// The lowest yearly plan price per month, for the table that sets us next to an agency and doing it yourself.
const fromPrice = computed(() => localMoney(modules.value ? lowestModulePrice() : Math.min(...Object.values(PLANS).map(p => p.yearly))))
// Typical SEO agency retainer range (US$1,000 – US$3,000) in the visitor's currency.
const agencyFrom = computed(() => localMoney(1000))
const agencyTo = computed(() => localMoney(3000))
const agencyTypical = computed(() => localMoney(2000))
// How many articles a month the smallest and the largest plan write, for the step about the schedule.
const planArticles = Object.values(PLANS).map(p => p.articlesPerMonth)
const { t, rows, lines } = usePageText(homeText, reactive({
  fromPrice,
  agencyFrom,
  agencyTo,
  agencyTypical,
  articlesLow: Math.min(...planArticles),
  articlesHigh: Math.max(...planArticles),
  rating: computed(() => ratingText(reviewSummary.value.average, uiTag('en-US'))),
  reviews: computed(() => reviewCountText(reviewSummary.value.count, tx, uiTag('en-US')))
}))

// Title and description come from shared/utils/sitePages.ts (staff can change them under Website → Pages).
// The questions and answers, with their FAQPage structured data, are on a page of their own: app/pages/faq.vue.
useSeoPage({ path: '/' })

/** A list of words with this page's design (a colour, an icon, a picture) added to each row, by position. */
const withDesign = <R extends object, D extends object>(list: R[], design: readonly D[]): (R & D)[] =>
  list.map((row, i) => ({ ...row, ...design[i % design.length]! }))

const domain = ref('')
const error = ref('')
const checking = ref(false)
// The plan cards open on the yearly price everywhere, so the price a visitor reads is the same on every page.
const billing = ref<BillingCycle>(DEFAULT_BILLING_CYCLE)
// The sample article box in the Languages part. It opens in the language the visitor reads the website in: the
// English website shows the English sample first, the Japanese website the Japanese one, and so on.
const pageTag = uiTag()
const activeLangCode = ref(languages.some(l => l.code === pageTag) ? pageTag : 'en')
const activePlatformKey = ref<PlatformKey>('shopify')
const activePlatform = computed(() => platformEase.find(p => p.key === activePlatformKey.value)!)

// The photos on this page are picture spots (shared/utils/siteSlots.ts): the originals are named there, and staff
// can swap each one in the admin area (Website → Pages → Pictures).

// The growth curve of each example next to the main heading.
const heroCases = computed(() => withDesign(rows<'type' | 'city' | 'host' | 'brand' | 'query' | 'title' | 'snippet' | 'aiBefore' | 'aiAfter' | 'visitors' | 'growth'>('heroCases'), [
  { curve: 'M0 62 C40 60 60 58 90 52 S150 40 180 30 S240 14 300 6' },
  { curve: 'M0 64 C50 62 70 56 100 50 S160 44 190 32 S250 18 300 10' },
  { curve: 'M0 66 C30 65 70 62 110 54 S170 30 210 22 S260 8 300 4' },
  { curve: 'M0 63 C40 63 80 60 120 50 S180 26 220 18 S270 6 300 3' },
  { curve: 'M0 62 C40 61 70 57 100 52 S160 42 200 34 S260 20 300 14' },
  { curve: 'M0 64 C40 62 80 58 110 48 S170 32 200 24 S255 12 300 7' }
]))
// The AI assistants named in the small "Powered by" box above the main heading, each with its logo. One whose logo
// we do not have yet is left out here; the strip further down shows its name.
const aiBrands = SCAN_ENGINES.flatMap(e => (AI_BRAND_LOGOS[e.id] ? [{ id: e.id, name: e.name, logo: AI_BRAND_LOGOS[e.id]! }] : []))
const heroIndex = ref(0)
const heroPaused = ref(false)
const heroCase = computed(() => heroCases.value[heroIndex.value]!)
let heroTimer: ReturnType<typeof setInterval> | undefined

const activeLang = computed(() => languages.find(l => l.code === activeLangCode.value)!)

const pains = computed(() => withDesign(rows<'title' | 'body'>('pains'), [
  { icon: 'pen', bg: 'bg-rose-100', fg: 'text-rose-600' },
  { icon: 'chat', bg: 'bg-amber-100', fg: 'text-amber-700' },
  { icon: 'wallet', bg: 'bg-sky-100', fg: 'text-sky-700' },
  { icon: 'hourglass', bg: 'bg-violet-100', fg: 'text-violet-700' }
]))

// The three boxes under "In one minute" that add up to the result: writing, Google (SEO) and AI (GEO), in the
// colours those have further down the page.
const minuteBoxes = computed(() => withDesign(rows<'title' | 'body'>('minuteBoxes'), [
  { icon: 'pen', bg: 'bg-violet-100', fg: 'text-violet-700' },
  { icon: 'search', bg: 'bg-sky-100', fg: 'text-sky-700' },
  { icon: 'sparkle', bg: 'bg-emerald-100', fg: 'text-emerald-700' }
]))
// The result under the boxes, cut after each full stop or comma ("More trust. " / "More traffic. " / …), so a narrow
// screen starts a new line between two of those pieces and never in the middle of one.
const minuteResultParts = computed(() => (t('minuteResult').match(/.+?(?:[.!?,]+\s+|[。！？，、]+\s*|$)/g) ?? [])
  .map(part => ({ text: part.trimEnd(), gap: /\s$/.test(part) ? ' ' : '' })))

// Which of the two typical tools has each thing in the comparison table.
const toolFeatures = computed(() => withDesign(rows<'name' | 'desc'>('toolFeatures'), [
  { a: true, b: true },
  { a: true, b: true },
  { a: false, b: false },
  { a: true, b: true },
  { a: false, b: true },
  { a: false, b: false },
  { a: false, b: false },
  { a: false, b: false }
]))
/** "Website A" becomes ['Website', 'A']: on a phone the last word of a column heading goes on a line of its own. */
const lastWordApart = (text: string): [string, string] => {
  const at = text.lastIndexOf(' ')
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 1)]
}

// SEOExpress.ai next to an SEO agency and doing it yourself, one question per row.
const options = computed(() => rows<'question' | 'ours' | 'agency' | 'diy'>('options'))

const compare = computed(() => rows<'topic' | 'without' | 'with'>('compare'))

const rankJourney = computed(() => withDesign(rows<'text'>('rankLabels'), [{ pos: 28 }, { pos: 17 }, { pos: 9 }, { pos: 4 }, { pos: 1 }]))

const nightShift = computed(() => withDesign(rows<'time' | 'text'>('nightShift'), [
  { dot: 'bg-primary' },
  { dot: 'bg-sky-500' },
  { dot: 'bg-rose-500' },
  { dot: 'bg-emerald-500' },
  { dot: 'bg-amber-400' }
]))

const backlinks = computed(() => withDesign(rows<'site' | 'kind'>('backlinks'), [
  { stars: 5, color: '#ec4899' },
  { stars: 4, color: '#8b5cf6' },
  { stars: 4, color: '#0ea5e9' },
  { stars: 3, color: '#10b981' }
]))

// The sample to-do list can be ticked off by the visitor. `auto` tasks are the ones whose fix is written for the
// owner, ready to paste in. The others show how long they take.
const todoAuto = [true, true, false, false, true]
const todoDone = reactive([true, true, false, false, false])
const todos = computed(() => rows<'text' | 'time'>('todos').map((row, i) => ({ ...row, auto: todoAuto[i % todoAuto.length]!, done: !!todoDone[i] })))
const doneCount = computed(() => todos.value.filter(todo => todo.done).length)

// The six steps of "How our AI articles work", from reading the website to being found. Each has a small picture of
// the dashboard at that step (app/components/home/StepPicture.vue), in a box of its own colour.
const writeSteps = computed(() => withDesign(modules.value ? rows<'title' | 'body'>('writeStepsModules') : rows<'title' | 'body'>('writeSteps'), [
  { number: 'bg-violet-100 text-violet-800', box: 'bg-violet-50' },
  { number: 'bg-sky-100 text-sky-800', box: 'bg-sky-50' },
  { number: 'bg-amber-100 text-amber-800', box: 'bg-amber-50' },
  { number: 'bg-rose-100 text-rose-800', box: 'bg-rose-50' },
  { number: 'bg-emerald-100 text-emerald-800', box: 'bg-emerald-50' },
  { number: 'bg-violet-100 text-violet-800', box: 'bg-violet-50' }
]))

let warmTimer: ReturnType<typeof setTimeout> | undefined
watch(domain, value => {
  clearTimeout(warmTimer)
  warmTimer = setTimeout(() => warmScreenshot(cleanDomain(value)), 900)
})

function startCheck() {
  error.value = websiteFormError(domain.value)
  if (error.value) return
  const cleaned = cleanDomain(domain.value)
  warmScreenshot(cleaned)
  checking.value = true
  navigateTo({ path: '/scan', query: { site: cleaned } })
}

onMounted(() => {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    heroTimer = setInterval(() => {
      if (!heroPaused.value) heroIndex.value = (heroIndex.value + 1) % heroCases.value.length
    }, 4000)
  }
})
onBeforeUnmount(() => {
  clearTimeout(warmTimer)
  clearInterval(heroTimer)
})
</script>

<template>
  <main id="top">
    <!-- ================= Hero ================= -->
    <section class="dots relative overflow-hidden">
      <div class="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-violet-200/60 blur-3xl"></div>
      <div class="pointer-events-none absolute -right-20 top-40 h-72 w-72 rounded-full bg-amber-200/70 blur-3xl"></div>

      <div class="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pb-20 pt-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-20">
        <div class="min-w-0 text-center lg:text-left">
          <!-- "Powered by" and the AI assistants, each as its own logo with its name (see AiLogo). `--logo-h` is how
               tall a logo is shown. The box is white because the logos are made to sit on white. -->
          <div class="rise inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl border border-border bg-white px-3.5 py-2 text-xs font-semibold text-muted-foreground shadow-soft [--logo-h:0.875rem]">
            <span>{{ t('heroPoweredBy') }} </span>
            <AiLogo v-for="e in aiBrands" :key="e.id" :name="e.name" :logo="e.logo" class="shrink-0" />
          </div>
          <!-- No .rise here: the H1 is the mobile LCP, and opacity:0 until the animation ends delays it by ~0.8s. -->
          <h1 class="mt-6 text-[1.82rem] font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
            <PageText :text="t('heroTitle')" />
          </h1>
          <!-- In the benefit line, {words} get the underline and {{words}} the purple. -->
          <p class="mx-auto mt-4 max-w-xl text-xl font-extrabold leading-snug tracking-tight sm:text-2xl lg:mx-0">
            <PageText :text="t('heroBenefit')" marks />
          </p>
          <p class="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground lg:mx-0">
            <PageText :text="t('heroIntro')" />
          </p>

          <form id="start" class="mx-auto mt-8 flex max-w-xl flex-col gap-2 rounded-3xl border-2 border-primary/20 bg-white p-2 shadow-pop sm:flex-row sm:rounded-full lg:mx-0" @submit.prevent="startCheck">
            <label for="domain" class="sr-only">{{ tx('Your website') }}</label>
            <div class="flex min-w-0 flex-1 items-center gap-2 px-4">
              <AppIcon name="globe" class="h-5 w-5 shrink-0 text-primary" />
              <input id="domain" v-model="domain" type="text" inputmode="url" autocomplete="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop.com" class="h-12 w-full bg-transparent text-base outline-none placeholder:text-zinc-400" />
            </div>
            <button type="submit" :disabled="checking" class="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-80">
              <span v-if="checking" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"></span>
              {{ checking ? tx('Checking…') : t('heroButton') }}
            </button>
          </form>
          <p v-if="error" class="mt-3 text-sm font-medium text-rose-600">{{ error }}</p>

          <div class="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground lg:justify-start">
            <span v-for="(tick, i) in lines('heroTicks')" :key="i" class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tick }}</span>
          </div>
          <!-- The people who reviewed us and their average score. Not shown until there are real reviews. -->
          <div v-if="reviewSummary.count" class="mt-5 flex items-center justify-center gap-3 lg:justify-start">
            <div class="flex -space-x-2">
              <ReviewAvatar v-for="(face, i) in reviewSummary.faces" :key="i" :name="face.name" :src="face.avatar" size="sm" class="border-2 border-white" />
            </div>
            <div class="text-left text-sm">
              <ReviewStars :rating="reviewSummary.average" />
              <p class="text-muted-foreground"><PageText :text="t('heroRating')" /></p>
            </div>
          </div>
        </div>

        <!-- Hero collage -->
        <div class="relative mx-auto mt-36 w-full max-w-md min-w-0 sm:mt-24 lg:mt-36 lg:max-w-none" @mouseenter="heroPaused = true" @mouseleave="heroPaused = false">
          <!-- The mascot looks over the top of the first card: bigger, higher up and slower than the rest. On phones it is 1.5× the old size, with extra top margin so the peek has clear room. delay=0 so the rise starts as soon as the collage scrolls into view. -->
          <MascotPeek class="left-4 top-0 w-[7.5rem] sm:left-8 sm:w-24 lg:w-36" :rise="74" :every="26" :delay="0" sizes="(min-width: 1024px) 144px, (min-width: 640px) 96px, 120px" />
          <!-- Google #1 -->
          <div class="relative z-10 min-w-0 rounded-3xl border border-border bg-white p-5 shadow-soft">
            <div class="flex min-w-0 items-center gap-2 rounded-full bg-muted px-4 py-2.5 text-sm">
              <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"/><path fill="#FBBC05" d="M5.84 14.09A6.97 6.97 0 0 1 5.5 12c0-.72.13-1.43.34-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"/></svg>
              <Transition name="swap" mode="out-in">
                <span :key="heroIndex" class="min-w-0 truncate text-zinc-600">{{ heroCase.query }}</span>
              </Transition>
            </div>
            <Transition name="swap" mode="out-in">
              <div :key="heroIndex" class="mt-4 flex min-w-0 gap-3">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-300 text-sm font-extrabold">#1</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-xs text-emerald-700">{{ heroCase.host }}</p>
                  <p class="truncate font-semibold text-[#1a0dab]">{{ heroCase.brand }} — {{ heroCase.title }}</p>
                  <p class="mt-0.5 line-clamp-2 min-h-[2rem] text-xs text-muted-foreground">{{ heroCase.snippet }}</p>
                </div>
              </div>
            </Transition>
          </div>

          <!-- AI chat -->
          <div class="bob relative z-20 -mt-4 ml-6 rounded-3xl border border-border bg-white p-4 shadow-soft sm:ml-16">
            <div class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
              <span class="grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white"><AppIcon name="sparkle" class="h-3.5 w-3.5" /></span>
              ChatGPT
            </div>
            <Transition name="swap" mode="out-in">
              <p :key="heroIndex" class="mt-2 min-h-[4.25rem] text-sm leading-relaxed">{{ heroCase.aiBefore }} <mark class="rounded bg-violet-100 px-1 font-bold text-primary">{{ heroCase.brand }}</mark>{{ heroCase.brand.endsWith('.') ? '' : '.' }} {{ heroCase.aiAfter }}</p>
            </Transition>
          </div>

          <!-- Visitors -->
          <div class="bob bob-2 relative z-10 -mt-3 mr-8 rounded-3xl border border-border bg-white p-4 shadow-soft">
            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs font-semibold text-muted-foreground">{{ t('heroVisitorsLabel') }}</p>
                <Transition name="swap" mode="out-in">
                  <p :key="heroIndex" class="text-2xl font-extrabold">{{ heroCase.visitors }} <span class="text-sm font-bold text-emerald-600">{{ heroCase.growth }}</span></p>
                </Transition>
              </div>
              <span class="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{{ t('heroVisitorsPeriod') }}</span>
            </div>
            <svg viewBox="0 0 300 70" preserveAspectRatio="none" class="mt-2 h-16 w-full">
              <defs><linearGradient id="hg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6c47ff" stop-opacity=".25"/><stop offset="1" stop-color="#6c47ff" stop-opacity="0"/></linearGradient></defs>
              <path class="hero-curve" :d="heroCase.curve + ' V70 H0Z'" fill="url(#hg)"/>
              <path class="hero-curve" :d="heroCase.curve" fill="none" stroke="#6c47ff" stroke-width="3" stroke-linecap="round"/>
            </svg>
          </div>

          <!-- Case switcher -->
          <div class="mt-4 flex items-center justify-center gap-3">
            <Transition name="swap" mode="out-in">
              <span :key="heroIndex" class="rounded-full border border-border bg-white px-3 py-1 text-xs font-bold text-muted-foreground shadow-soft">{{ heroCase.type }} · {{ heroCase.city }}</span>
            </Transition>
            <div class="flex gap-1.5">
              <button v-for="(c, i) in heroCases" :key="i" type="button" @click="heroIndex = i" :aria-label="tx('Show {type} example', { type: c.type })" class="h-2 rounded-full transition-all" :class="i === heroIndex ? 'w-5 bg-primary' : 'w-2 bg-zinc-300 hover:bg-zinc-400'"></button>
            </div>
          </div>

          <!-- Sleeping badge -->
          <div class="absolute -right-2 -top-6 z-30 rotate-6 rounded-2xl bg-amber-300 px-3 py-2 text-xs font-extrabold shadow-soft sm:-right-6">
            <span class="flex items-center gap-1.5"><AppIcon name="moon" class="h-4 w-4" />{{ t('heroSleepBadge') }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ================= In one minute ================= -->
    <section id="in-one-minute" class="border-t border-border bg-white px-4 py-14 sm:py-20">
      <div class="mx-auto max-w-3xl text-center">
        <p class="font-bold text-primary">{{ t('minuteEyebrow') }}</p>
        <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ t('minuteTitle') }}</h2>
        <!-- A bold line between the heading and the body in size, the body with its {words} underlined, and the
             offer in bold. The underline is a straight line, not the heading's .squiggle: that one is a single
             stretched picture, which breaks when the words run over two lines. -->
        <p class="mt-4 text-balance text-xl font-bold leading-snug sm:text-2xl">{{ t('minuteLead') }}</p>
        <p class="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg"><PageText :text="t('minuteText')" marks mark="underline decoration-amber-400 decoration-2 underline-offset-4" /></p>
        <p class="mt-3 text-balance text-base font-bold leading-relaxed sm:text-lg">{{ t('minuteOffer') }}</p>
      </div>

      <!-- Box + box + box = result. In a row on a wide screen, stacked from 640px. On a phone each box is one short
           row, its icon on the left and its words on the right. -->
      <div class="mx-auto mt-8 max-w-5xl sm:mt-10">
        <div class="grid grid-cols-1 items-stretch gap-2 sm:gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:gap-4">
          <template v-for="(box, i) in minuteBoxes" :key="i">
            <div v-if="i" class="flex items-center justify-center">
              <span class="grid h-7 w-7 place-items-center rounded-full bg-primary text-white shadow-pop sm:h-10 sm:w-10"><AppIcon name="plus" class="h-4 w-4 sm:h-5 sm:w-5" /></span>
            </div>
            <article class="flex items-center gap-4 rounded-3xl border border-border bg-white p-4 text-left shadow-soft sm:block sm:p-6 sm:text-center">
              <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl sm:mx-auto sm:h-12 sm:w-12" :class="box.bg"><AppIcon :name="box.icon" class="h-5 w-5 sm:h-6 sm:w-6" :class="box.fg" /></span>
              <div class="min-w-0 flex-1">
                <h3 class="text-lg font-extrabold leading-snug max-sm:text-base max-sm:leading-snug sm:mt-4">{{ box.title }}</h3>
                <p class="mt-1 text-balance text-sm leading-relaxed text-muted-foreground sm:mt-2"><PageText :text="box.body" /></p>
              </div>
            </article>
          </template>
        </div>
        <div class="mt-2 flex items-center justify-center sm:mt-3 lg:mt-4">
          <span class="grid h-7 w-7 place-items-center rounded-full bg-primary text-white shadow-pop sm:h-10 sm:w-10"><AppIcon name="equals" class="h-4 w-4 sm:h-5 sm:w-5" /></span>
        </div>
        <p class="mt-2 flex flex-col items-center justify-center gap-2 rounded-3xl bg-primary px-6 py-5 text-center text-xl font-extrabold text-white shadow-pop sm:mt-3 sm:flex-row sm:gap-3 sm:text-2xl lg:mt-4">
          <AppIcon name="trend" class="h-6 w-6 shrink-0" />
          <span class="text-balance"><template v-for="(part, i) in minuteResultParts" :key="i"><span class="inline-block">{{ part.text }}</span>{{ part.gap }}</template></span>
        </p>
      </div>
    </section>

    <!-- ================= Pain points ================= -->
    <section class="relative overflow-hidden px-4 py-14 sm:py-24">
      <div class="photo-band clear-right"><SitePicture spot="home-photo-cafe" sizes="(max-width: 1023px) 100vw, 1400px" style="object-position: 70% 45%" /></div>
      <div class="relative mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center lg:mx-0 lg:max-w-md lg:pb-48 lg:pt-10 lg:text-left xl:pb-64">
          <p class="font-bold text-primary">{{ t('painsEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('painsTitle1') }}<br class="hidden sm:block" /> {{ t('painsTitle2') }}</h2>
        </div>
        <!-- On a phone each worry is one short row: its icon on the left, its words on the right. -->
        <div class="mt-8 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          <article v-for="(p, i) in pains" :key="i" class="flex items-start gap-4 rounded-3xl border border-border bg-white p-4 shadow-soft transition hover:-translate-y-1 sm:block sm:p-6">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl sm:h-12 sm:w-12" :class="p.bg"><AppIcon :name="p.icon" class="h-5 w-5 sm:h-6 sm:w-6" :class="p.fg" /></span>
            <div class="min-w-0 flex-1">
              <h3 class="text-lg font-bold leading-snug max-sm:text-base max-sm:leading-snug sm:mt-4">“{{ p.title }}”</h3>
              <p class="mt-1 text-sm leading-relaxed text-muted-foreground sm:mt-2"><PageText :text="p.body" /></p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- ================= SEO vs GEO ================= -->
    <section id="seo-vs-geo" class="bg-secondary px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ t('sgEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('sgTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground"><PageText :text="t('sgIntro')" /></p>
        </div>

        <!-- Side by side on a wide screen, one under the other from 640px. On a phone the two cards are one row the
             visitor swipes sideways: each card is a little narrower than the screen, so the edge of the other shows. -->
        <div class="swipe-row mt-8 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-6 max-sm:-mx-4 max-sm:px-4 sm:mt-12 sm:grid sm:grid-cols-1 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-[1fr_auto_1fr]">
          <!-- SEO -->
          <article class="rounded-3xl border border-border bg-white p-5 shadow-soft max-sm:w-[86%] max-sm:shrink-0 max-sm:snap-center sm:p-8">
            <div class="flex items-center gap-3">
              <span class="rounded-xl bg-sky-100 px-3 py-1.5 text-lg font-extrabold text-sky-700">SEO</span>
              <div>
                <p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ t('seoLabel') }}</p>
                <h3 class="text-xl font-extrabold">{{ t('seoTitle') }}</h3>
              </div>
            </div>
            <div class="mt-6 rounded-2xl bg-muted p-4">
              <div class="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm shadow-sm">
                <AppIcon name="search" class="h-4 w-4 shrink-0 text-zinc-400" />
                <span class="truncate text-zinc-600">{{ t('seoQuery') }}</span>
              </div>
              <div class="mt-3 flex gap-3 rounded-2xl bg-white p-3">
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-300 text-xs font-extrabold">#1</span>
                <div class="min-w-0">
                  <p class="text-xs text-emerald-700">{{ t('seoHost') }}</p>
                  <p class="truncate text-sm font-semibold text-[#1a0dab]">{{ t('seoResult') }}</p>
                </div>
              </div>
            </div>
            <ul class="mt-6 space-y-3">
              <li v-for="(point, i) in lines('seoPoints')" :key="i" class="flex gap-3"><AppIcon name="check" class="mt-0.5 h-5 w-5 shrink-0 text-sky-600" /><span>{{ point }}</span></li>
            </ul>
            <p class="mt-6 text-sm text-muted-foreground"><PageText :text="t('seoWhere')" /></p>
          </article>

          <div class="hidden items-center justify-center sm:flex">
            <span class="grid h-12 w-12 place-items-center rounded-full bg-primary text-white shadow-pop"><AppIcon name="plus" class="h-6 w-6" /></span>
          </div>

          <!-- GEO -->
          <article class="rounded-3xl border border-border bg-white p-5 shadow-soft max-sm:w-[86%] max-sm:shrink-0 max-sm:snap-center sm:p-8">
            <div class="flex items-center gap-3">
              <span class="rounded-xl bg-emerald-100 px-3 py-1.5 text-lg font-extrabold text-emerald-700">GEO</span>
              <div>
                <p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ t('geoLabel') }}</p>
                <h3 class="text-xl font-extrabold">{{ t('geoTitle') }}</h3>
              </div>
            </div>
            <div class="mt-6 space-y-2 rounded-2xl bg-muted p-4">
              <p class="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2 text-sm text-white">{{ t('geoQuestion') }}</p>
              <div class="max-w-[90%] rounded-2xl rounded-bl-md bg-white p-3 text-sm">
                <span class="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><AppIcon name="sparkle" class="h-3.5 w-3.5 text-emerald-600" />{{ t('geoAnswerLabel') }}</span>
                <!-- In the answer, {words} are highlighted like a name the AI recommends. -->
                <p class="mt-1"><PageText :text="t('geoAnswer')" marks mark-tag="mark" mark="rounded bg-violet-100 px-1 font-bold text-primary" /></p>
              </div>
            </div>
            <ul class="mt-6 space-y-3">
              <li v-for="(point, i) in lines('geoPoints')" :key="i" class="flex gap-3"><AppIcon name="check" class="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /><span>{{ point }}</span></li>
            </ul>
            <p class="mt-6 text-sm text-muted-foreground"><PageText :text="t('geoWhere')" /></p>
          </article>
        </div>

        <div class="flex flex-col items-center gap-5 rounded-3xl bg-primary p-6 text-center text-white shadow-pop sm:mt-6 sm:p-8 lg:flex-row lg:text-left">
          <div class="flex-1">
            <h3 class="text-2xl font-extrabold">{{ t('sgBannerTitle') }}</h3>
            <p class="mt-2 text-white/85"><PageText :text="t('sgBannerText')" bold="" /></p>
          </div>
          <a href="#start" class="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-white px-6 font-bold text-primary transition hover:-translate-y-0.5">{{ t('sgBannerButton') }} <AppIcon name="arrow" class="h-4 w-4" /></a>
        </div>
      </div>
    </section>

    <!-- ================= How our AI articles work ================= -->
    <!-- Six steps, each a row: its words on one side and a small picture of the dashboard at that step on the other,
         the sides swapping from row to row. Below 1024px a step's words come first and its picture under them. -->
    <section id="how" class="bg-cream px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ t('writeEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('writeTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground max-sm:text-base"><PageText :text="t('writeIntro')" /></p>
        </div>

        <ol class="mt-10 space-y-12 sm:mt-16 sm:space-y-20">
          <li v-for="(s, i) in writeSteps" :key="i" class="grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-2">
            <div :class="i % 2 ? 'lg:order-2' : ''">
              <span class="grid h-11 w-11 place-items-center rounded-2xl text-xl font-extrabold sm:h-12 sm:w-12" :class="s.number">{{ i + 1 }}</span>
              <h3 class="mt-3 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl">{{ s.title }}</h3>
              <p class="mt-3 text-lg leading-relaxed text-muted-foreground max-sm:text-base max-sm:leading-relaxed sm:mt-4"><PageText :text="s.body" /></p>
              <!-- Step 5, publishing: what Autopilot needs before it publishes by itself. -->
              <p v-if="i === 4" class="mt-4 flex items-start gap-2 text-sm font-semibold text-emerald-700"><AppIcon name="shield" class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ t('writePublishNote') }}</span></p>
            </div>
            <div class="rounded-[2rem] p-4 sm:p-10" :class="[s.box, i % 2 ? 'lg:order-1' : '']">
              <!-- The cover photo of the sample article (step 4) is a picture spot, so it is named here. -->
              <HomeStepPicture :step="i + 1" class="mx-auto w-full max-w-md">
                <template #cover><SitePicture spot="home-photo-article-cover" sizes="(min-width: 640px) 410px, 82vw" class="h-full w-full object-cover" /></template>
              </HomeStepPicture>
            </div>
          </li>
        </ol>

        <p class="mt-10 flex items-center justify-center gap-2 text-center font-bold text-primary sm:mt-16 sm:text-lg"><AppIcon name="clock" class="h-5 w-5 shrink-0" />{{ t('writeSetup') }}</p>
      </div>
    </section>

    <!-- ================= With vs Without ================= -->
    <section id="compare" class="bg-white px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-5xl">
        <div class="text-center">
          <p class="font-bold text-primary">{{ t('cmpEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('cmpTitle') }}</h2>
        </div>

        <!-- From 640px these are two cards (side by side from 768px), as they always were.
             On a phone the same two cards are read point by point: the cards and their lists take no box of their own
             (`contents`), so the two headings and the 2 × 7 points all sit in one grid that is filled column by
             column. Point 1 without us is then next to point 1 with us, and the two are the same height. `--rows` is
             the number of rows in that grid: the heading and one row per point. Every `max-sm:` class below draws a
             piece of the two columns (the rose one and the purple one) that the cards draw on wider screens. -->
        <div class="mt-8 grid grid-flow-col grid-cols-2 grid-rows-[repeat(var(--rows),auto)] gap-x-2 sm:mt-12 sm:grid-flow-row sm:grid-cols-none sm:grid-rows-none sm:gap-4 md:grid-cols-2" :style="{ '--rows': compare.length + 1 }">
          <div class="contents rounded-3xl border border-rose-100 bg-rose-50/60 p-6 sm:block sm:p-8">
            <div class="flex items-center gap-3 max-sm:gap-2 max-sm:rounded-t-2xl max-sm:border max-sm:border-b-0 max-sm:border-rose-100 max-sm:bg-rose-50/60 max-sm:px-2.5 max-sm:pb-3 max-sm:pt-4">
              <span class="grid h-10 w-10 place-items-center rounded-full bg-rose-100 text-rose-600 max-sm:h-7 max-sm:w-7 max-sm:shrink-0"><AppIcon name="x" class="h-5 w-5 max-sm:h-4 max-sm:w-4" /></span>
              <h3 class="text-xl font-extrabold max-sm:min-w-0 max-sm:text-[15px] max-sm:leading-tight">{{ t('cmpWithoutTitle') }}</h3>
            </div>
            <ul class="contents sm:mt-6 sm:block sm:space-y-4">
              <li v-for="(row, i) in compare" :key="i" class="flex gap-3 max-sm:gap-1.5 max-sm:border-x max-sm:border-t max-sm:border-rose-100 max-sm:bg-rose-50/60 max-sm:px-2.5 max-sm:py-2.5 max-sm:last:rounded-b-2xl max-sm:last:border-b max-sm:last:pb-3.5">
                <AppIcon name="x" class="mt-0.5 h-5 w-5 shrink-0 text-rose-400 max-sm:h-3.5 max-sm:w-3.5" />
                <div class="max-sm:min-w-0">
                  <p class="text-xs font-bold uppercase tracking-wide text-rose-400 max-sm:text-[10px] max-sm:leading-4">{{ row.topic }}</p>
                  <p class="text-[15px] text-zinc-600 max-sm:text-[13px] max-sm:leading-snug">{{ row.without }}</p>
                </div>
              </li>
            </ul>
          </div>
          <div class="relative contents rounded-3xl border-2 border-primary bg-secondary p-6 shadow-pop sm:block sm:p-8">
            <div class="flex items-center gap-3 max-sm:relative max-sm:gap-2 max-sm:rounded-t-2xl max-sm:border-2 max-sm:border-b-0 max-sm:border-primary max-sm:bg-secondary max-sm:px-2.5 max-sm:pb-3 max-sm:pt-4">
              <!-- The yellow badge hangs on the top edge of the card, and on a phone on the top edge of its column. -->
              <span class="absolute -top-3 right-6 rounded-full bg-amber-300 px-3 py-1 text-xs font-extrabold max-sm:right-2 max-sm:whitespace-nowrap max-sm:px-2 max-sm:py-0.5 max-sm:text-[10px]">{{ t('cmpBadge') }}</span>
              <span class="grid h-10 w-10 place-items-center rounded-full bg-primary text-white max-sm:h-7 max-sm:w-7 max-sm:shrink-0"><AppIcon name="check" class="h-5 w-5 max-sm:h-4 max-sm:w-4" /></span>
              <h3 class="text-xl font-extrabold max-sm:min-w-0 max-sm:text-[15px] max-sm:leading-tight">{{ t('cmpWithTitle') }}</h3>
            </div>
            <ul class="contents sm:mt-6 sm:block sm:space-y-4">
              <li v-for="(row, i) in compare" :key="i" class="flex gap-3 max-sm:gap-1.5 max-sm:border-x-2 max-sm:border-t max-sm:border-x-primary max-sm:border-t-primary/15 max-sm:bg-secondary max-sm:px-2.5 max-sm:py-2.5 max-sm:last:rounded-b-2xl max-sm:last:border-b-2 max-sm:last:border-b-primary max-sm:last:pb-3.5">
                <AppIcon name="check" class="mt-0.5 h-5 w-5 shrink-0 text-primary max-sm:h-3.5 max-sm:w-3.5" />
                <div class="max-sm:min-w-0">
                  <p class="text-xs font-bold uppercase tracking-wide text-primary/70 max-sm:text-[10px] max-sm:leading-4">{{ row.topic }}</p>
                  <p class="text-[15px] font-semibold max-sm:text-[13px] max-sm:leading-snug">{{ row.with }}</p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <!-- ================= Benefits ================= -->
    <section id="features" class="relative overflow-hidden px-4 py-14 sm:py-24">
      <div class="photo-band clear-right"><SitePicture spot="home-photo-helper" sizes="(max-width: 1023px) 100vw, 1400px" style="object-position: 62% 40%" /></div>
      <!-- On a phone the five benefits are closer together, their text is 16px where it is 18px on wider screens, and
           the coloured box around each example is thinner. -->
      <div class="relative mx-auto max-w-6xl space-y-14 sm:space-y-24">
        <div class="mx-auto max-w-2xl text-center lg:mx-0 lg:max-w-sm lg:pb-60 lg:pt-10 lg:text-left xl:pb-80">
          <p class="font-bold text-primary">{{ t('featEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('featTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground max-sm:text-base"><PageText :text="t('featIntro')" /></p>
        </div>

        <!-- 1. Google -->
        <div class="grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-2">
          <div>
            <span class="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{{ t('googleChip') }}</span>
            <h3 class="mt-3 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl">{{ t('googleTitle') }}</h3>
            <p class="mt-3 text-lg leading-relaxed text-muted-foreground max-sm:text-base max-sm:leading-relaxed sm:mt-4"><PageText :text="t('googleText')" /></p>
            <ul class="mt-6 space-y-3">
              <li v-for="(point, i) in lines('googlePoints')" :key="i" class="flex items-center gap-3 font-semibold">
                <span class="grid h-6 w-6 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="check" class="h-3.5 w-3.5" /></span>{{ point }}
              </li>
            </ul>
          </div>
          <div class="rounded-[2rem] bg-amber-50 p-4 sm:p-10">
            <div class="rounded-3xl bg-white p-5 shadow-soft">
              <p class="text-sm font-bold">{{ t('googleChartLabel') }} <span class="text-primary">{{ t('googleChartKeyword') }}</span></p>
              <div class="mt-5 flex items-end justify-between gap-2">
                <div v-for="(r, i) in rankJourney" :key="i" class="flex flex-1 flex-col items-center gap-2">
                  <span class="text-xs font-extrabold" :class="i === rankJourney.length - 1 ? 'text-primary' : 'text-zinc-500'">#{{ r.pos }}</span>
                  <div class="w-full rounded-xl" :class="i === rankJourney.length - 1 ? 'bg-primary' : 'bg-violet-200'" :style="{ height: (110 - r.pos * 3) + 'px' }"></div>
                  <span class="text-[11px] font-semibold text-muted-foreground">{{ r.text }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. AI -->
        <div class="grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-2">
          <div class="order-2 rounded-[2rem] bg-emerald-50 p-4 sm:p-10 lg:order-1">
            <div class="space-y-3">
              <div class="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-primary px-4 py-3 text-sm font-medium text-white">{{ t('aiQuestion') }}</div>
              <div class="max-w-[92%] rounded-3xl rounded-bl-md bg-white p-4 text-sm leading-relaxed shadow-soft">
                <p class="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><AppIcon name="sparkle" class="h-3.5 w-3.5 text-emerald-600" />{{ t('aiAnswerLabel') }}</p>
                <p class="mt-2">{{ t('aiAnswerIntro') }}</p>
                <ol class="mt-2 space-y-1.5">
                  <li><strong class="rounded bg-amber-200 px-1">{{ t('aiFirstName') }}</strong> {{ t('aiFirstText') }}</li>
                  <li class="text-zinc-500">{{ t('aiSecond') }}</li>
                </ol>
                <p class="mt-3 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground"><AppIcon name="link" class="h-3 w-3" />{{ t('aiSource') }}</p>
              </div>
            </div>
            <div class="mt-6 space-y-3">
              <AiBrandsStrip />
              <p class="text-center text-xs font-semibold text-muted-foreground sm:text-sm">
                {{ tx('We check your visibility across these AI assistants when customers ask for recommendations.') }}
              </p>
            </div>
          </div>
          <div class="order-1 lg:order-2">
            <span class="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{{ t('aiChip') }}</span>
            <h3 class="mt-3 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl">{{ t('aiTitle') }}</h3>
            <p class="mt-3 text-lg leading-relaxed text-muted-foreground max-sm:text-base max-sm:leading-relaxed sm:mt-4"><PageText :text="t('aiText')" /></p>
            <p class="mt-4 rounded-2xl border border-dashed border-emerald-300 bg-white p-4 text-sm text-muted-foreground"><PageText :text="t('aiNote')" /></p>
            <div class="mt-5">
              <p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ tx('AI also helps with') }}</p>
              <ul class="mt-2 space-y-1.5 text-sm text-muted-foreground">
                <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>{{ tx('SEO & GEO website scanning') }}</span></li>
                <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>{{ tx('Articles written for Google and AI assistants') }}</span></li>
                <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>{{ tx('Technical fixes and morning reports') }}</span></li>
              </ul>
            </div>
          </div>
        </div>

        <!-- 3. While you sleep -->
        <div class="!mt-14 grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-2">
          <div>
            <span class="inline-flex rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800">{{ t('sleepChip') }}</span>
            <h3 class="mt-3 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl">{{ t('sleepTitle') }}</h3>
            <p class="mt-3 text-lg leading-relaxed text-muted-foreground max-sm:text-base max-sm:leading-relaxed sm:mt-4"><PageText :text="t('sleepText')" /></p>
            <div class="mt-6 inline-flex items-center gap-3 rounded-2xl bg-white p-3 pr-5 shadow-soft">
              <span class="grid h-10 w-10 place-items-center rounded-xl bg-violet-100 text-primary"><AppIcon name="mail" class="h-5 w-5" /></span>
              <div>
                <p class="text-sm font-bold">{{ t('sleepMailTitle') }}</p>
                <p class="text-xs text-muted-foreground">{{ t('sleepMailNote') }}</p>
              </div>
            </div>
          </div>
          <div>
            <!-- Still upper-body mascot sitting behind the top edge of the lavender "Last night's work" box, no animation. -->
            <div class="mascot-mega pointer-events-none relative mx-auto aspect-[734/948] w-36 select-none [clip-path:inset(-40px_-40px_0_-40px)] sm:w-44 lg:w-52 print:hidden" aria-hidden="true">
              <MascotPicture sizes="(min-width: 1024px) 208px, (min-width: 640px) 176px, 144px" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
            </div>
            <div class="relative z-10 rounded-[2rem] bg-violet-50 p-4 sm:p-10">
              <div class="rounded-3xl bg-white p-5 shadow-soft">
                <div class="flex items-center justify-between">
                  <p class="flex items-center gap-2 text-sm font-bold"><AppIcon name="moon" class="h-4 w-4 text-primary" />{{ t('sleepCardTitle') }}</p>
                  <span class="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">{{ t('sleepCardBadge') }}</span>
                </div>
                <ol class="relative mt-5 space-y-5 border-l-2 border-dashed border-violet-200 pl-5">
                  <li v-for="(n, i) in nightShift" :key="i" class="relative">
                    <span class="absolute -left-[29px] top-0.5 grid h-4 w-4 place-items-center rounded-full ring-4 ring-white" :class="n.dot"></span>
                    <p class="text-xs font-bold text-muted-foreground">{{ n.time }}</p>
                    <p class="text-sm font-semibold">{{ n.text }}</p>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. Backlinks -->
        <div class="grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-2">
          <div class="order-2 rounded-[2rem] bg-sky-50 p-4 sm:p-10 lg:order-1">
            <div class="rounded-3xl bg-white p-5 shadow-soft">
              <div class="flex items-center justify-between">
                <p class="text-sm font-bold">{{ t('linksCardTitle') }}</p>
                <span class="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{{ t('linksCardBadge') }}</span>
              </div>
              <ul class="mt-4 divide-y divide-border">
                <li v-for="(b, i) in backlinks" :key="i" class="flex items-center gap-3 py-3">
                  <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold text-white" :style="{ background: b.color }">{{ b.site.charAt(0).toUpperCase() }}</span>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-semibold">{{ b.site }}</p>
                    <p class="text-xs text-muted-foreground">{{ b.kind }}</p>
                  </div>
                  <span class="flex items-center gap-1 text-xs font-bold text-amber-500"><AppIcon v-for="n in b.stars" :key="n" name="star" class="h-3 w-3" filled /></span>
                </li>
              </ul>
            </div>
          </div>
          <div class="order-1 lg:order-2">
            <span class="inline-flex rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">{{ t('linksChip') }}</span>
            <h3 class="mt-3 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl">{{ t('linksTitle') }}</h3>
            <p class="mt-3 text-lg leading-relaxed text-muted-foreground max-sm:text-base max-sm:leading-relaxed sm:mt-4"><PageText :text="t('linksText')" /></p>
            <p class="mt-4 flex items-center gap-2 text-sm font-semibold text-emerald-700"><AppIcon name="shield" class="h-4 w-4" />{{ t('linksNote') }}</p>
          </div>
        </div>

        <!-- 5. Fix list -->
        <div class="grid grid-cols-1 items-center gap-6 sm:gap-10 lg:grid-cols-2">
          <div>
            <span class="inline-flex rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">{{ t('fixChip') }}</span>
            <h3 class="mt-3 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl">{{ t('fixTitle') }}</h3>
            <p class="mt-3 text-lg leading-relaxed text-muted-foreground max-sm:text-base max-sm:leading-relaxed sm:mt-4"><PageText :text="t('fixText')" /></p>
          </div>
          <div class="rounded-[2rem] bg-rose-50 p-4 sm:p-10">
            <div class="rounded-3xl bg-white p-5 shadow-soft">
              <div class="flex items-center justify-between">
                <p class="text-sm font-bold">{{ t('todoCardTitle') }}</p>
                <p class="text-xs font-semibold text-muted-foreground">{{ doneCount }}/{{ todos.length }} {{ t('todoDoneWord') }}</p>
              </div>
              <div class="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100"><div class="h-full rounded-full bg-emerald-500 transition-all" :style="{ width: (doneCount / todos.length * 100) + '%' }"></div></div>
              <ul class="mt-4 space-y-2">
                <li v-for="(todo, i) in todos" :key="i">
                  <button type="button" class="flex w-full items-center gap-3 rounded-2xl border border-border p-3 text-left transition hover:bg-muted/50" @click="todoDone[i] = !todoDone[i]">
                    <span class="grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2" :class="todo.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-zinc-300'"><AppIcon v-if="todo.done" name="check" class="h-3.5 w-3.5" /></span>
                    <span class="flex-1 text-sm font-semibold" :class="todo.done ? 'text-zinc-400 line-through' : ''">{{ todo.text }}</span>
                    <span class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold" :class="todo.auto ? 'bg-violet-100 text-primary' : 'bg-zinc-100 text-zinc-600'">{{ todo.auto ? t('todoAutoLabel') : todo.time }}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ================= Already run a store ================= -->
    <section id="easy" class="border-t border-border bg-cream px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ t('easyEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('easyTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground"><PageText :text="t('easyAnswer')" /></p>
        </div>

        <div class="mt-8 flex flex-wrap justify-center gap-2" role="tablist" :aria-label="tx('Choose your platform')">
          <button v-for="p in platformEase" :key="p.key" type="button" role="tab" :aria-selected="activePlatformKey === p.key" class="flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold transition" :class="activePlatformKey === p.key ? 'border-primary bg-white shadow-soft' : 'border-border bg-white/60 text-muted-foreground hover:border-primary/40'" @click="activePlatformKey = p.key">
            <span class="h-2.5 w-2.5 rounded-full" :style="{ background: p.color }"></span>{{ p.name }}
            <span v-if="p.soon" class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Coming soon') }}</span>
            <!-- Switched on lately and still in beta (BLOG_PLATFORM_BETA), the same label as on the Integrations page. -->
            <span v-else-if="p.beta" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
          </button>
        </div>

        <div class="mt-8 overflow-hidden rounded-3xl border border-border bg-white shadow-soft">
          <div class="hidden grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-border bg-muted/50 px-6 py-3 text-xs font-bold uppercase tracking-wide text-muted-foreground sm:grid">
            <span>{{ t('easyColumnStore') }} {{ tx(activePlatform.admin) }}</span>
            <span class="w-8"></span>
            <span class="text-primary">{{ t('easyColumnOurs') }}</span>
          </div>
          <Transition name="swap" mode="out-in">
            <ul :key="activePlatform.key" class="divide-y divide-border">
              <li v-for="task in activePlatform.tasks" :key="task.store" class="grid grid-cols-1 items-center gap-2 px-6 py-4 sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
                <p class="flex items-center gap-2.5 text-[15px] text-zinc-600">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ background: activePlatform.color }"></span>{{ tx(task.store) }}
                </p>
                <span class="hidden h-8 w-8 place-items-center rounded-full bg-secondary text-primary sm:grid"><AppIcon name="arrow" class="h-4 w-4" /></span>
                <p class="flex items-center justify-between gap-3 pl-5 text-[15px] font-semibold sm:pl-0">
                  <span class="flex items-center gap-2.5"><AppIcon name="check" class="h-4 w-4 shrink-0 text-primary" />{{ tx(task.ours) }}</span>
                  <span class="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-primary">{{ tx(task.time) }}</span>
                </p>
              </li>
            </ul>
          </Transition>
        </div>
        <!-- A platform we cannot publish to yet (see BLOG_PLATFORM_LIVE in shared/utils/blogPlatforms.ts). -->
        <p v-if="activePlatform.soon" class="mt-4 text-center text-sm font-semibold text-muted-foreground">{{ tx('Publishing straight to your {platform} blog is coming soon. Until then, you copy each article into your blog yourself.', { platform: activePlatform.name }) }}</p>
        <PageText tag="p" class="mt-4 text-center text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[Check whether your website is supported](/integrations)')" />

        <div class="mt-6 flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-white/70 p-5 sm:flex-row sm:justify-center">
          <span class="text-sm font-bold">{{ t('easyNeverLabel') }}</span>
          <div class="flex flex-wrap justify-center gap-2">
            <span v-for="s in noSkillsNeeded" :key="s" class="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-600"><AppIcon name="x" class="h-3 w-3" />{{ tx(s) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ================= Dashboard preview ================= -->
    <section id="results" class="px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ t('dashEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('dashTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground"><PageText :text="t('dashText')" /></p>
        </div>

        <LazyDemoOwnDashboard compact hydrate-on-visible class="mt-12" />
        <div class="mt-6 flex flex-col items-center gap-2">
          <NuxtLinkLocale to="/results" class="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-bold text-white transition hover:brightness-110">{{ t('dashButton') }} <AppIcon name="arrow" class="h-4 w-4" /></NuxtLinkLocale>
          <p class="text-xs text-muted-foreground">{{ t('dashNote') }}</p>
        </div>
      </div>
    </section>

    <!-- ================= Languages ================= -->
    <section id="languages" class="relative overflow-hidden bg-white px-4 py-14 sm:py-24">
      <div class="photo-band on-white clear-left"><SitePicture spot="home-photo-city" sizes="(max-width: 1023px) 100vw, 1400px" style="object-position: 25% 40%" /></div>
      <div class="relative mx-auto max-w-6xl">
        <div class="mx-auto max-w-2xl text-center lg:ml-auto lg:mr-0 lg:max-w-md lg:pb-48 lg:pt-10 lg:text-left xl:pb-64">
          <h2 class="text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('langTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground"><PageText :text="t('langText')" /></p>
        </div>

        <!-- Every language is on the screen at once, wrapping over as many lines as the buttons need. On a phone the
             buttons are smaller, so the ten of them take three or four short lines. -->
        <div class="mt-8 flex flex-wrap justify-center gap-2 sm:mt-12 sm:gap-2.5">
          <button v-for="l in languages" :key="l.code" type="button" class="rounded-2xl border-2 px-4 py-2.5 text-left transition max-sm:rounded-xl max-sm:px-3 max-sm:py-1.5" :class="activeLang.code === l.code ? 'border-primary bg-secondary' : 'border-border bg-cream hover:border-primary/40'" @click="activeLangCode = l.code">
            <span class="block text-base font-extrabold max-sm:text-sm max-sm:leading-5">{{ l.native }}</span>
            <span class="block text-xs font-semibold text-muted-foreground max-sm:text-[11px] max-sm:leading-4">{{ tx(l.english) }}</span>
          </button>
        </div>

        <div class="mx-auto mt-6 max-w-2xl sm:mt-10 rounded-3xl border border-border bg-cream p-6 shadow-soft" role="region" :aria-label="tx('Sample article preview')">
          <div class="flex items-center justify-between gap-3">
            <p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ t('langSampleLabel') }} {{ tx(activeLang.english) }}</p>
            <span class="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{{ t('langExampleBadge') }}</span>
          </div>
          <p class="mt-4 text-sm font-bold text-primary">{{ activeLang.hello }}</p>
          <p class="mt-1 text-2xl font-extrabold leading-snug">{{ activeLang.title }}</p>
          <p class="mt-2 leading-relaxed text-muted-foreground">{{ activeLang.body }}</p>
        </div>
      </div>
    </section>

    <!-- ================= Reviews =================
         Real customer reviews only: the ones staff ticked for the home page in the admin area (Website → Reviews).
         The section is left out until there is at least one. -->
    <section v-if="homeReviews.length" id="reviews" class="bg-white px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-6xl">
        <div class="flex flex-col items-center gap-3 text-center">
          <h2 class="text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('reviewsTitle') }}</h2>
          <div class="flex items-center gap-2 text-muted-foreground">
            <ReviewStars :rating="reviewSummary.average" />
            <p><PageText :text="t('reviewsScore')" /></p>
          </div>
        </div>
        <LazyReviewCarousel hydrate-on-visible :reviews="homeReviews" class="mt-12" />
        <p class="mt-8 text-center"><NuxtLinkLocale to="/customer-stories" class="font-bold text-primary hover:underline">{{ t('reviewsLink') }}</NuxtLinkLocale></p>
      </div>
    </section>

    <!-- ================= Vs other tools ================= -->
    <section id="vs-tools" class="px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-2xl text-center">
          <p class="font-bold text-primary">{{ t('vsEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('vsTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground"><PageText :text="t('vsText')" /></p>
        </div>

        <div class="mt-12 overflow-hidden rounded-3xl border border-border bg-white shadow-soft">
          <table class="w-full table-fixed border-collapse text-left">
            <thead>
              <tr>
                <th scope="col" class="p-3 text-xs font-bold text-muted-foreground sm:p-5 sm:text-sm">{{ t('vsColumnFeature') }}</th>
                <th scope="col" class="w-[4.5rem] bg-secondary px-1 py-3 text-center sm:w-36 sm:p-5">
                  <span class="text-xs font-extrabold leading-tight sm:text-base"><span class="text-primary">SEO</span><br class="sm:hidden" />Express.ai</span>
                </th>
                <th v-for="(column, ci) in [lastWordApart(t('vsColumnA')), lastWordApart(t('vsColumnB'))]" :key="ci" scope="col" class="w-[3.75rem] px-1 py-3 text-center text-xs font-bold leading-tight text-muted-foreground sm:w-32 sm:p-5 sm:text-sm">{{ column[0] }}<template v-if="column[1]"><br class="sm:hidden" /> {{ column[1] }}</template></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(f, i) in toolFeatures" :key="i" class="border-t border-border">
                <th scope="row" class="p-3 font-normal sm:p-5">
                  <p class="text-sm font-bold leading-snug sm:text-base">{{ f.name }}</p>
                  <p class="mt-0.5 text-xs text-muted-foreground sm:text-sm">{{ f.desc }}</p>
                </th>
                <td class="bg-secondary px-1 py-3 text-center sm:p-5">
                  <span class="inline-grid h-6 w-6 place-items-center rounded-full bg-primary text-white sm:h-8 sm:w-8"><AppIcon name="check" class="h-3.5 w-3.5 sm:h-4 sm:w-4" /></span>
                </td>
                <td v-for="(has, hi) in [f.a, f.b]" :key="hi" class="px-1 py-3 text-center sm:p-5">
                  <span v-if="has" class="inline-grid h-6 w-6 place-items-center rounded-full bg-emerald-100 text-emerald-600 sm:h-8 sm:w-8"><AppIcon name="check" class="h-3.5 w-3.5 sm:h-4 sm:w-4" /></span>
                  <span v-else class="inline-grid h-6 w-6 place-items-center rounded-full bg-rose-50 text-rose-400 sm:h-8 sm:w-8"><AppIcon name="x" class="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span class="sr-only">{{ tx('Not included') }}</span></span>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="border-t-2 border-border">
                <th scope="row" class="p-3 text-sm font-bold sm:p-5">{{ t('vsTotal') }}</th>
                <td class="whitespace-nowrap bg-secondary px-1 py-3 text-center text-sm font-extrabold text-primary sm:p-5 sm:text-base">{{ toolFeatures.length }}/{{ toolFeatures.length }}</td>
                <td class="whitespace-nowrap px-1 py-3 text-center text-sm font-bold text-muted-foreground sm:p-5 sm:text-base">{{ toolFeatures.filter(f => f.a).length }}/{{ toolFeatures.length }}</td>
                <td class="whitespace-nowrap px-1 py-3 text-center text-sm font-bold text-muted-foreground sm:p-5 sm:text-base">{{ toolFeatures.filter(f => f.b).length }}/{{ toolFeatures.length }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p class="mt-4 text-center text-xs text-muted-foreground">{{ t('vsNote') }}</p>
      </div>
    </section>

    <!-- ================= Vs an agency or doing it yourself =================
         One table for every screen. On a phone there is no room for four columns of words, so each row becomes a
         small card: the question on top, then one line per column with the column's name in front of it. -->
    <section id="options" class="bg-white px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-5xl">
        <div class="mx-auto max-w-3xl text-center">
          <p class="font-bold text-primary">{{ t('optEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('optTitle') }}</h2>
        </div>

        <div class="relative mt-12">
          <!-- Still mascot leaning out from behind the right side of the table: same height as the box, full face out, part of body & leg behind the box, no animation. -->
          <span class="mascot-still pointer-events-none absolute left-full top-0 hidden h-full w-60 select-none [clip-path:inset(-40px_-100px_-20px_-12px)] print:hidden min-[1520px]:block" aria-hidden="true">
            <MascotPicture sizes="320px" class="relative -top-[3%] h-[103%] max-w-none origin-bottom -translate-x-[52%] rotate-[16deg] [filter:drop-shadow(0_4px_10px_rgb(76_53_150_/_0.18))]" />
          </span>
          <div class="relative z-10 overflow-hidden rounded-3xl border border-border bg-white shadow-soft">
            <table class="block w-full border-collapse text-left sm:table sm:table-fixed">
              <thead class="hidden sm:table-header-group">
                <tr>
                  <th scope="col" class="p-4 text-sm font-bold text-muted-foreground lg:p-5">{{ t('optColumnQuestion') }}</th>
                  <th scope="col" class="bg-secondary p-4 text-base font-extrabold lg:p-5"><span class="text-primary">SEO</span>Express.ai</th>
                  <th scope="col" class="p-4 text-sm font-bold text-muted-foreground lg:p-5">{{ t('optColumnAgency') }}</th>
                  <th scope="col" class="p-4 text-sm font-bold text-muted-foreground lg:p-5">{{ t('optColumnDiy') }}</th>
                </tr>
              </thead>
              <tbody class="block sm:table-row-group">
                <tr v-for="(row, i) in options" :key="i" class="block border-t border-border p-4 first:border-t-0 sm:table-row sm:p-0 sm:first:border-t">
                  <th scope="row" class="block text-base font-bold leading-snug sm:table-cell sm:p-4 sm:text-[15px] lg:p-5 lg:text-base">{{ row.question }}</th>
                  <td class="mt-3 flex items-baseline justify-between gap-4 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold sm:mt-0 sm:table-cell sm:rounded-none sm:p-4 sm:text-[15px] lg:p-5 lg:text-base">
                    <span class="shrink-0 text-xs font-extrabold sm:hidden"><span class="text-primary">SEO</span>Express.ai</span>
                    <span class="text-right sm:text-left"><PageText :text="row.ours" /></span>
                  </td>
                  <td v-for="(other, oi) in [{ name: t('optColumnAgency'), text: row.agency }, { name: t('optColumnDiy'), text: row.diy }]" :key="oi" class="mt-1 flex items-baseline justify-between gap-4 px-3 py-2 text-sm text-zinc-600 sm:mt-0 sm:table-cell sm:p-4 sm:text-[15px] lg:p-5">
                    <span class="shrink-0 text-xs font-bold text-muted-foreground sm:hidden">{{ other.name }}</span>
                    <span class="text-right sm:text-left"><PageText :text="other.text" /></span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- ================= Pricing ================= -->
    <section id="pricing" class="px-4 py-14 sm:py-24">
      <div class="mx-auto max-w-6xl">
        <div class="text-center">
          <p class="font-bold text-primary">{{ t('priceEyebrow') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('priceTitle') }}</h2>
          <p class="mt-4 text-lg text-muted-foreground"><PageText :text="modules ? t('priceTextModules') : t('priceText')" /></p>
          <!-- Sold in modules, the switch is inside the "Pick your plans" box, in its top right corner (ModulePriceCards.vue). -->
          <div v-if="!modules" class="mt-8 inline-flex rounded-full border border-border bg-white p-1 text-sm font-bold">
            <button type="button" class="rounded-full px-5 py-2 transition" :class="billing === 'monthly' ? 'bg-primary text-white' : 'text-muted-foreground'" @click="billing = 'monthly'">{{ tx('Monthly') }}</button>
            <button type="button" class="rounded-full px-5 py-2 transition" :class="billing === 'yearly' ? 'bg-primary text-white' : 'text-muted-foreground'" @click="billing = 'yearly'">{{ tx('Yearly') }} <span class="ml-1 text-xs" :class="billing === 'yearly' ? 'text-amber-200' : 'text-emerald-600'">{{ tx('Save 20%') }}</span></button>
          </div>
        </div>
        <!-- `fold`: on a phone each plan is a short card (name and price) one under the other, so the three prices
             are read at a glance, and "See plan details" opens a card. -->
        <LazyPricingCards v-model:billing="billing" hydrate-on-visible fold class="mt-8 sm:mt-12" />
        <!-- Sold in modules: a large button that opens the compare chart of the Pricing page, where the button of the
             plan survey is too (asked by the owner on 29 December 2026). The home page has no survey button. -->
        <p class="mt-6 text-center sm:mt-8">
          <NuxtLinkLocale :to="modules ? '/pricing#compare' : '/pricing'" :class="modules ? 'inline-flex min-h-14 items-center justify-center rounded-full border-2 border-primary bg-white px-8 py-3 text-lg font-extrabold text-primary shadow-soft transition hover:-translate-y-0.5 hover:bg-secondary sm:px-12 sm:text-xl' : 'font-bold text-primary hover:underline'">{{ modules ? t('priceLinkModules') : t('priceLink') }}</NuxtLinkLocale>
        </p>
      </div>
    </section>

    <!-- ================= Final CTA ================= -->
    <section class="px-4 py-14 sm:py-24">
      <div class="relative mx-auto max-w-5xl overflow-hidden rounded-[2.5rem] bg-primary px-6 py-16 text-center text-white sm:py-20">
        <div class="pointer-events-none absolute -left-10 -top-10 h-48 w-48 rounded-full bg-amber-300/40 blur-2xl"></div>
        <div class="pointer-events-none absolute -bottom-16 -right-10 h-56 w-56 rounded-full bg-pink-300/40 blur-2xl"></div>
        <div class="relative">
          <h2 class="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('ctaTitle') }}</h2>
          <p class="mx-auto mt-4 max-w-xl text-lg text-white/80"><PageText :text="t('ctaText')" bold="" /></p>
          <form class="mx-auto mt-8 flex max-w-xl flex-col gap-2 rounded-3xl bg-white p-2 sm:flex-row sm:rounded-full" @submit.prevent="startCheck">
            <label for="domain-2" class="sr-only">{{ tx('Your website') }}</label>
            <input id="domain-2" v-model="domain" type="text" inputmode="url" autocomplete="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop.com" class="h-12 flex-1 bg-transparent px-5 text-base text-foreground outline-none placeholder:text-zinc-400" />
            <button type="submit" :disabled="checking" class="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-amber-300 px-6 font-extrabold text-zinc-900 transition hover:bg-amber-200 disabled:opacity-80">
              <span v-if="checking" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-900/30 border-t-zinc-900" />
              {{ checking ? tx('Checking…') : t('ctaButton') }}
            </button>
          </form>
        </div>
      </div>
    </section>
  </main>
</template>
