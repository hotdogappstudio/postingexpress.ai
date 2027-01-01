<script setup lang="ts">
import { homeText } from '#shared/pages/home'

// The words of this page are written in shared/pages/home.ts, and staff can change them in the admin area
// (Website → Pages → Text). What is left in this file is the design: layout, icons, colours and pictures.
// The layout (centred, short, one large "one idea, many posts" picture) was asked for by the owner on 31 December 2026.

// The customer reviews staff ticked for the home page (admin area, Website → Reviews), with the score counted from
// all published reviews. The Reviews section is not there at all until there are real ones.
const { data: reviewData } = await useFetch<SiteReviews>('/api/site/reviews', {
  key: 'home-reviews',
  query: { where: 'home' },
  default: () => ({ summary: { count: 0, average: 0, faces: [] }, reviews: [] })
})
const reviewSummary = computed(() => reviewData.value.summary)
const homeReviews = computed(() => reviewData.value.reviews)

const { listed } = useUiLanguage()
const spoken = computed(() => listed.value.filter(l => l.ready))

const { t, rows } = usePageText(homeText, reactive({
  languages: computed(() => spoken.value.length.toLocaleString(uiTag())),
  rating: computed(() => ratingText(reviewSummary.value.average, uiTag('en-US'))),
  reviews: computed(() => reviewCountText(reviewSummary.value.count, tx, uiTag('en-US')))
}))

// Title and description come from shared/utils/sitePages.ts (staff can change them under Website → Pages).
useSeoPage({ path: '/' })

// ---------- One idea turns into many posts ----------
// The photos are picture spots (shared/utils/siteSlots.ts): staff can swap each one under Website → Pages → Pictures.
const PHOTOS = [
  { spot: 'home-photo-cafe', position: '78% 45%' },
  { spot: 'home-photo-article-cover', position: '68% 50%' },
  { spot: 'home-photo-city', position: '28% 40%' }
]
const examples = computed(() => rows<'name' | 'idea'>('showExamples').map((row, i) => ({ ...row, ...PHOTOS[i % PHOTOS.length]!, posts: homeSamplePosts[i % homeSamplePosts.length]! })))
const shown = ref(0)
const example = computed(() => examples.value[shown.value]!)

// The examples take turns until the visitor picks one, points at them, or asks their device for less motion.
const paused = ref(false)
let turn: ReturnType<typeof setInterval> | undefined
const stopTurning = () => clearInterval(turn)
function pick(i: number) {
  stopTurning()
  shown.value = i
}
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  turn = setInterval(() => { if (!paused.value && !document.hidden) shown.value = (shown.value + 1) % examples.value.length }, 6000)
})
onBeforeUnmount(stopTurning)

/** Where each post sits around the idea on a wide screen: two on its left, two on its right, the outer ones smaller. */
const FAN = [
  'lg:order-1 lg:mr-1 lg:scale-90 lg:-rotate-3',
  'lg:order-2 lg:-mr-3 lg:z-[1]',
  'lg:order-4 lg:-ml-3 lg:z-[1]',
  'lg:order-5 lg:ml-1 lg:scale-90 lg:rotate-3'
]

const STEP_ICONS = ['tag', 'pen', 'check', 'calendar']
const steps = computed(() => rows<'title' | 'body'>('howSteps').map((row, i) => ({ ...row, icon: STEP_ICONS[i % STEP_ICONS.length]! })))
const faqs = computed(() => rows<'q' | 'a'>('faqs'))
const colour = 'bg-gradient-to-r from-violet-700 via-primary to-fuchsia-500 bg-clip-text text-transparent'
</script>

<template>
  <main class="overflow-x-clip bg-white">
    <!-- ================= Top ================= (`start`: the price cards lead here) -->
    <section id="start" class="px-4 pb-14 pt-16 text-center sm:pb-16 sm:pt-24">
      <h1 class="rise mx-auto max-w-4xl text-balance text-[2.4rem] font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
        <PageText :text="t('heroTitle')" marks :mark2="colour" />
      </h1>
      <p class="rise rise-2 mx-auto mt-5 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg"><PageText :text="t('heroIntro')" /></p>
      <div class="rise rise-3 mt-8 flex flex-wrap items-center justify-center gap-3">
        <NuxtLinkLocale to="/start" class="inline-flex h-12 items-center rounded-full bg-primary px-8 font-bold text-white shadow-pop transition hover:-translate-y-0.5 sm:px-10">{{ t('heroButton') }}</NuxtLinkLocale>
        <a href="#how" class="inline-flex h-12 items-center gap-2 rounded-full border border-border bg-white px-6 font-bold transition hover:bg-secondary">{{ t('heroHow') }}<AppIcon name="arrow" class="h-4 w-4" /></a>
      </div>
      <p class="mt-5 flex items-center justify-center gap-1.5 text-sm text-muted-foreground"><AppIcon name="shield" class="h-4 w-4 shrink-0 text-emerald-600" />{{ t('heroNote') }}</p>
    </section>

    <!-- ================= The languages, moving slowly ================= -->
    <section class="pb-12 text-center">
      <p class="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{{ t('langLabel') }}</p>
      <div class="marquee mx-auto mt-6 max-w-5xl">
        <!-- The second copy only makes the movement seamless: it is hidden from screen readers. -->
        <ul v-for="copy in 2" :key="copy" class="flex shrink-0 items-center" :aria-hidden="copy === 2 || undefined">
          <li v-for="l in spoken" :key="l.code" :lang="l.tag" class="whitespace-nowrap px-6 text-lg font-extrabold text-foreground/80 sm:px-9 sm:text-xl">{{ l.own }}</li>
        </ul>
      </div>
    </section>

    <!-- ================= Two boxes ================= -->
    <section class="px-4 pb-20 sm:pb-28">
      <div class="mx-auto grid max-w-3xl gap-3 sm:grid-cols-2">
        <div class="rounded-3xl bg-muted p-6 sm:p-7">
          <p class="text-3xl font-extrabold tracking-tight sm:text-4xl"><span :class="colour">{{ t('statLanguages') }}</span></p>
          <p class="mt-2 text-sm font-medium text-muted-foreground sm:text-base">{{ t('statLanguagesText') }}</p>
        </div>
        <div class="rounded-3xl bg-muted p-6 sm:p-7">
          <p class="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{{ t('statNetworks') }}</p>
          <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-muted-foreground sm:text-base">
            {{ t('statNetworksText') }}
            <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Automatic posting: coming soon') }}</span>
          </p>
        </div>
      </div>
    </section>

    <!-- ================= One idea turns into many posts ================= -->
    <section id="examples" class="px-4 pb-20 text-center sm:pb-28">
      <h2 class="mx-auto max-w-3xl text-balance text-3xl font-extrabold tracking-tight sm:text-5xl"><PageText :text="t('showTitle')" marks :mark2="colour" /></h2>
      <p class="mx-auto mt-4 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg"><PageText :text="t('showText')" /></p>

      <div class="mt-8 inline-flex max-w-full flex-wrap justify-center rounded-3xl border border-border bg-white p-1.5 shadow-soft sm:rounded-full">
        <button
          v-for="(e, i) in examples" :key="i" type="button" :aria-pressed="shown === i"
          class="h-10 rounded-full px-4 text-sm font-bold transition sm:px-5" :class="shown === i ? 'bg-foreground text-white' : 'text-muted-foreground hover:text-foreground'"
          @click="pick(i)"
        >{{ e.name }}</button>
      </div>

      <div class="relative mx-auto mt-14 max-w-6xl" @mouseenter="paused = true" @mouseleave="paused = false" @focusin="paused = true" @focusout="paused = false">
        <div class="pointer-events-none absolute left-1/2 top-1/2 h-72 w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-200/60 blur-3xl"></div>
        <Transition name="fade" mode="out-in">
          <div :key="shown" class="relative grid grid-cols-2 gap-3 sm:gap-4 lg:flex lg:items-center lg:justify-center lg:gap-0">
            <!-- The idea, in the middle -->
            <div class="relative z-10 col-span-2 mx-auto mb-3 w-60 shrink-0 rounded-[1.75rem] bg-gradient-to-br from-violet-700 via-primary to-fuchsia-500 p-1 shadow-pop sm:w-64 lg:order-3 lg:mb-0">
              <p class="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-4 py-1.5 text-sm font-bold text-white">{{ t('showIdeaLabel') }}</p>
              <div class="overflow-hidden rounded-[1.5rem] bg-white">
                <SitePicture :spot="example.spot" sizes="(min-width: 1024px) 600px, 480px" class="h-72 w-full object-cover sm:h-80" :style="{ objectPosition: example.position }" />
                <p class="flex min-h-24 items-center justify-center px-4 py-4 text-balance text-base font-bold leading-snug">{{ example.idea }}</p>
              </div>
            </div>
            <!-- The posts made from it -->
            <article v-for="(post, i) in example.posts" :key="post.tag" class="flex flex-col overflow-hidden rounded-2xl border border-border bg-white text-left shadow-soft lg:w-52 lg:shrink-0" :class="FAN[i]">
              <p class="flex flex-wrap items-center gap-x-1.5 px-3 py-2.5 text-xs">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="post.network === 'Instagram' ? 'bg-pink-500' : 'bg-blue-600'"></span>
                <b>{{ post.network }}</b><span class="text-muted-foreground" :lang="post.tag">{{ post.language }}</span>
              </p>
              <SitePicture :spot="example.spot" sizes="(min-width: 1024px) 420px, 50vw" class="h-32 w-full object-cover sm:h-44 lg:h-36" :style="{ objectPosition: example.position }" />
              <p class="px-3 py-3 text-[13px] leading-relaxed lg:min-h-[8.5rem]" :lang="post.tag">{{ post.text }}</p>
            </article>
          </div>
        </Transition>
      </div>
      <p class="mt-10 text-sm text-muted-foreground">{{ t('showNote') }}</p>
    </section>

    <!-- ================= How it works ================= -->
    <section id="how" class="scroll-mt-20 px-4 pb-20 sm:pb-28">
      <h2 class="text-balance text-center text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('howTitle') }}</h2>
      <div class="mx-auto mt-10 max-w-5xl rounded-[2rem] bg-gradient-to-br from-violet-700 via-primary to-fuchsia-500 p-[2px] shadow-soft sm:mt-12">
        <ol class="grid gap-px overflow-hidden rounded-[calc(2rem-2px)] bg-border sm:grid-cols-2 lg:grid-cols-4">
          <li v-for="(s, i) in steps" :key="i" class="flex gap-4 bg-white p-6 sm:block sm:p-7">
            <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="s.icon" class="h-6 w-6" /></span>
            <div>
              <h3 class="text-lg font-extrabold leading-snug sm:mt-5"><span class="text-primary">{{ (i + 1).toLocaleString(uiTag()) }}.</span> {{ s.title }}</h3>
              <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-base"><PageText :text="s.body" /></p>
            </div>
          </li>
        </ol>
      </div>
    </section>

    <!-- ================= Reviews (only once there are real ones) ================= -->
    <section v-if="homeReviews.length" id="reviews" class="px-4 pb-20 sm:pb-28">
      <div class="mx-auto max-w-6xl">
        <div class="text-center">
          <h2 class="text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('reviewsTitle') }}</h2>
          <div class="mt-4 flex items-center justify-center gap-3">
            <ReviewStars :rating="reviewSummary.average" />
            <p><PageText :text="t('reviewsScore')" /></p>
          </div>
        </div>
        <LazyReviewCarousel hydrate-on-visible :reviews="homeReviews" class="mt-12" />
        <p class="mt-8 text-center"><NuxtLinkLocale to="/customer-stories" class="font-bold text-primary hover:underline">{{ t('reviewsLink') }}</NuxtLinkLocale></p>
      </div>
    </section>

    <!-- ================= Questions ================= -->
    <section id="questions" class="px-4 pb-20 sm:pb-28">
      <h2 class="text-balance text-center text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('faqTitle') }}</h2>
      <div class="mx-auto mt-10 max-w-3xl space-y-2.5">
        <details v-for="(f, i) in faqs" :key="i" class="group rounded-2xl border border-border bg-white shadow-sm">
          <summary class="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-base font-bold [&::-webkit-details-marker]:hidden">
            {{ f.q }}
            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition group-open:rotate-45"><AppIcon name="plus" class="h-4 w-4" /></span>
          </summary>
          <p class="px-5 pb-5 leading-relaxed text-muted-foreground"><PageText :text="f.a" /></p>
        </details>
      </div>
    </section>

    <!-- ================= Last call ================= -->
    <section class="px-4 pb-20 sm:pb-28">
      <div class="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-zinc-950 px-6 py-16 text-center text-white sm:py-24">
        <SitePicture spot="home-photo-helper" sizes="100vw" class="absolute inset-0 -z-10 h-full w-full object-cover opacity-25" />
        <div class="absolute inset-0 -z-10 bg-gradient-to-t from-zinc-950 via-zinc-950/70 to-zinc-950/60"></div>
        <h2 class="mx-auto max-w-3xl text-balance text-3xl font-extrabold tracking-tight sm:text-5xl">{{ t('ctaTitle') }}</h2>
        <p class="mx-auto mt-4 max-w-xl text-base text-white/80 sm:text-lg"><PageText :text="t('ctaText')" bold="" /></p>
        <NuxtLinkLocale to="/start" class="mt-8 inline-flex h-12 items-center rounded-full bg-primary px-10 font-bold text-white shadow-pop transition hover:-translate-y-0.5">{{ t('ctaButton') }}</NuxtLinkLocale>
      </div>
    </section>
  </main>
</template>
