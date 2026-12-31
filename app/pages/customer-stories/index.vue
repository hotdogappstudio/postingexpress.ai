<script setup lang="ts">
/**
 * The Reviews page: every customer review staff approved, in the order staff gave them in the admin area
 * (Website → Reviews). Customers write them in their dashboard (Write a review).
 *
 * Also lists research-backed results stories (shared/utils/caseStudies.ts) — labelled as findings, not fake testimonials.
 *
 * The page stays light however many reviews have photos or a video: photos are small copies that are only fetched
 * when they scroll into view, and of a video only a still picture is shown until the visitor presses play.
 * Only real reviews are shown. While there are none, the page says so and invites customers to write the first.
 */
import { CASE_STUDIES } from '#shared/utils/caseStudies'

// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/customer-stories' })

const resultsStories = CASE_STUDIES

const { data } = await useFetch<SiteReviews>('/api/site/reviews', {
  key: 'site-reviews',
  default: () => ({ summary: { count: 0, average: 0, faces: [] }, reviews: [] })
})
const summary = computed(() => data.value.summary)
const reviews = computed(() => data.value.reviews)
// How many customers wrote a review, in the same words as the home page: "2,300 customers", with the number
// written the way the reader's language writes numbers.
const reviewCount = computed(() => reviewCountText(summary.value.count, tx, uiTag('en-US')))

// A long list is shown a part at a time.
const STEP = 12
const shown = ref(STEP)
const visible = computed(() => reviews.value.slice(0, shown.value))

// A link from the home page or the dashboard leads to one review ("#review-<id>"): make sure it is on the page,
// then scroll to it.
onMounted(async () => {
  const id = decodeURIComponent(location.hash.slice(1))
  if (!id.startsWith('review-')) return
  const at = reviews.value.findIndex(r => `review-${r.id}` === id)
  if (at < shown.value) return
  shown.value = Math.ceil((at + 1) / STEP) * STEP
  await nextTick()
  document.getElementById(id)?.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Customer reviews') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('What our {mark}')"><template #mark><span class="squiggle">{{ tx('customers say') }}</span></template></TextParts>
        <p class="mt-4 text-base text-muted-foreground sm:text-lg">{{ tx('Every review on this page comes from a real customer of PostingExpress.ai, in their own words.') }}</p>
        <p class="mt-2 text-sm text-muted-foreground">{{ tx('Where the writer shared it, you will see their role, business type and city next to their name — only details they approved.') }}</p>
        <div v-if="summary.count" class="mt-6 inline-flex items-center gap-3 rounded-full border border-border bg-white px-5 py-2.5 shadow-soft">
          <ReviewStars :rating="summary.average" />
          <p class="text-sm"><b>{{ ratingText(summary.average, uiTag('en-US')) }}/5</b> <span class="text-muted-foreground">{{ tx('from {customers}', { customers: reviewCount }) }}</span></p>
        </div>
      </div>
    </section>

    <!-- SEO studies: switched off with the rest (shared/utils/seoFeatures.ts). -->
    <section v-if="SEO_FEATURES_LIVE" class="border-b border-border/70 px-4 py-12">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-2xl font-extrabold">{{ tx('Results you can verify') }}</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{{ tx('Research findings from our HTTP pilots, with named sources. Customer case studies with permission appear here when we publish them.') }}</p>
        <PageText tag="p" class="mt-3 text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[See how website performance is measured](/results)')" />
        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <NuxtLinkLocale
            v-for="s in resultsStories"
            :key="s.slug"
            :to="`/customer-stories/${s.slug}`"
            class="rounded-3xl border border-border bg-white p-6 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-soft"
          >
            <span class="text-xs font-bold uppercase tracking-wider text-primary">{{ s.kind === 'research' ? tx('Research') : tx('Customer') }}</span>
            <h3 class="mt-2 font-extrabold leading-snug">{{ tx(s.title) }}</h3>
            <p class="mt-2 text-sm text-muted-foreground">{{ tx(s.summary) }}</p>
            <span class="mt-4 inline-block text-sm font-bold text-primary">{{ tx('Read the story') }} →</span>
          </NuxtLinkLocale>
        </div>
        <p class="mt-6 text-sm text-muted-foreground">
          <NuxtLinkLocale to="/research" class="font-bold text-primary hover:underline">{{ tx('Research & Insights') }}</NuxtLinkLocale>
          ·
          <a href="mailto:hello@postingexpress.ai?subject=Case%20study" class="font-bold text-primary hover:underline">{{ tx('Ask to be featured') }}</a>
        </p>
      </div>
    </section>

    <section class="px-4 py-14">
      <div v-if="reviews.length" class="mx-auto max-w-6xl">
        <!-- One or two reviews sit in the middle of the page instead of at its left edge. -->
        <div class="grid items-start gap-6" :class="reviews.length === 1 ? 'mx-auto max-w-md' : reviews.length === 2 ? 'mx-auto max-w-3xl sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'">
          <!-- White boxes with a soft shadow: the box's own cream is the colour of this page, so it would not stand out here. -->
          <ReviewCard v-for="r in visible" :id="`review-${r.id}`" :key="r.id" :review="r" class="scroll-mt-24 !bg-white shadow-soft target:border-primary">
            <ReviewVideo v-if="r.video" :video="r.video" :name="r.name" class="mt-4" />
            <ReviewPhotos v-else-if="r.photos.length" :photos="r.photos" :name="r.name" class="mt-4" />
          </ReviewCard>
        </div>
        <p v-if="shown < reviews.length" class="mt-10 text-center">
          <button type="button" class="inline-flex h-11 items-center rounded-full border border-border bg-white px-6 text-sm font-bold shadow-soft transition hover:border-primary hover:text-primary" @click="shown += STEP">{{ tx('Show more reviews') }}</button>
        </p>
        <p class="mt-10 text-center text-sm text-muted-foreground">
          {{ tx('Using PostingExpress.ai yourself?') }} <NuxtLink to="/app/review" class="font-bold text-primary hover:underline">{{ tx('Leave a review') }}</NuxtLink>
        </p>
      </div>

      <!-- No review yet: say so, rather than fill the page with anything that is not a customer's own words. -->
      <div v-else class="mx-auto max-w-xl rounded-3xl border border-border bg-white p-10 text-center shadow-soft">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-secondary text-primary"><AppIcon name="star" class="h-7 w-7" filled /></span>
        <h2 class="mt-5 text-2xl font-extrabold">{{ tx('The first reviews are on their way') }}</h2>
        <p class="mt-3 text-muted-foreground">{{ tx('We only show reviews written by our own customers, so this page fills up as they send theirs in.') }}</p>
        <p class="mt-6 font-semibold">{{ tx('Using PostingExpress.ai yourself? Be the first to tell others how it works for you.') }}</p>
        <NuxtLink to="/app/review" class="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white"><AppIcon name="pen" class="h-4 w-4" />{{ tx('Leave a review') }}</NuxtLink>
      </div>
    </section>

    <PageCta :title="tx('Your next post starts with one idea')" :body="tx('Tell us what is new in your business, and get posts for every market you sell to. You approve each one.')">
      <!-- The mascot says thank you only once there is a review to be thankful for. -->
      <template v-if="summary.count" #above>
        <!-- Extended empty space with a large upper-body mascot speaking a 5-star thank-you bubble above the purple box. -->
        <div class="mx-auto mt-12 flex flex-col items-center px-2 sm:mt-20 print:hidden">
          <div class="relative mb-5 max-w-sm rounded-3xl border border-border bg-white px-7 py-5 text-center shadow-soft sm:mb-6 sm:max-w-lg sm:px-10 sm:py-6">
            <div class="flex items-center justify-center gap-1.5" aria-hidden="true">
              <AppIcon v-for="n in 5" :key="n" name="star" filled class="h-6 w-6 text-amber-400 sm:h-8 sm:w-8" />
            </div>
            <p class="mt-2.5 text-base font-extrabold leading-snug text-foreground sm:text-2xl">{{ tx('Thank you for giving us a 5-star review!') }}</p>
            <span class="absolute -bottom-2.5 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-b border-r border-border bg-white" aria-hidden="true" />
          </div>
          <div class="mascot-mega pointer-events-none relative aspect-[734/948] w-[58%] select-none [clip-path:inset(-40px_-96px_0_-96px)] sm:w-[46%] print:hidden" aria-hidden="true">
            <MascotPicture sizes="(min-width: 1024px) 470px, 58vw" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
          </div>
        </div>
      </template>
    </PageCta>
  </main>
</template>
