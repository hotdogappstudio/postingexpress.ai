<script setup lang="ts">
import { faqText } from '#shared/pages/faq'
import { resolvePageText } from '#shared/utils/pageText'

// The words of this page are written in shared/pages/faq.ts, and staff can change them in the admin area
// (Website → Pages → Text). These questions were the last section of the home page until December 2026; they have
// a page of their own so the home page is shorter on a phone.
// Once the product is sold in modules (SEO & GEO Scan, AI Content), the questions are the list "faqsModules" of
// shared/pages/faq.ts, and a full scan is as big as the size of SEO & GEO Scan.
const modules = useModuleSales()
const { t, rows } = usePageText(faqText, reactive({
  // What each plan's full scan asks, for the answer about AI assistants.
  aiChecks: computed(() => (Object.keys(PLANS) as PlanId[]).map(id => tx('{checks} on {plan}', { checks: aiCheckText(AI_SCAN_LIMITS[id], tx), plan: modules.value ? modulePartName('scan', id) : PLANS[id].name })).join('; ')),
  // What a free trial includes, for the module answer about the trial.
  trialFull: MODULE_TRIAL.full,
  trialLite: MODULE_TRIAL.lite,
  trialArticles: MODULE_TRIAL.articles,
  // The sizes by name, and how many team seats each has, for the module answers about taking one alone and about staff.
  sizes: computed(() => listInWords(Object.values(PLANS).map(p => p.name), tx)),
  seats: computed(() => Object.values(PLANS).map(p => tx('{checks} on {plan}', {
    checks: p.seatLimit > 1 ? tx('{count} team seats', { count: p.seatLimit }) : tx('{count} team seat', { count: p.seatLimit }),
    plan: p.name
  })).join('; '))
}))
const faqs = computed(() => modules.value ? rows<'q' | 'a'>('faqsModules') : rows<'q' | 'a'>('faqs'))
const savedFaq = useSitePageSaved('/faq')
// The English questions, so each one can sit under its heading even after the page is translated.
const englishFaqs = computed(() => {
  const published = resolvePageText(faqText, savedFaq.value?.text)
  const list = published[modules.value ? 'faqsModules' : 'faqs']
  return Array.isArray(list) ? list : []
})
// Headings a visitor can scan. A question staff rewrote, which no longer matches the original, stays below the groups.
const FAQ_SECTIONS = [
  { title: phrase('Setup'), questions: [
    "I'm not good with computers. Can I still use PostingExpress.ai?",
    'Is it harder to use than my Shopify or Wix admin?',
    'Do I need to install anything or touch any code?',
    "Can't I do this myself with Google, AI and free tools?",
    'Will PostingExpress.ai change my store design or products?',
    'Can my staff help manage it?',
    'How soon will I see more visitors?',
    'Will the articles sound like me? Can they be in my language?',
    'Do I have to approve every article?'
  ] },
  { title: phrase('Website platforms'), questions: [
    'Which website platforms do you support?'
  ] },
  { title: phrase('AI checks'), questions: [
    'What is SEO and GEO, in simple words?',
    'What is AEO? Is it different from GEO?',
    'Which AI assistants do you track?',
    'Will AI-written articles get my site penalised by Google?'
  ] },
  { title: phrase('Pricing'), questions: [
    'How does the 7-day free trial work?',
    'What happens when the trial ends?',
    'Can I take only SEO & GEO Scan, or only AI Content?',
    'Do I need SEO & GEO Scan to use AI Content?',
    'What if I need more scans or articles?',
    'Can I move to a smaller size?',
    'What happens to my reports if I stop SEO & GEO Scan?',
    'I signed up before SEO & GEO Scan and AI Content were sold separately. What changes for me?'
  ] },
  { title: phrase('Cancellation'), questions: [
    'Can I cancel anytime?',
    'What happens to my published articles if I cancel?'
  ] }
]
const faqGroups = computed(() => {
  const used = new Set<number>()
  const groups = FAQ_SECTIONS.map(section => ({
    title: section.title,
    items: faqs.value.flatMap((row, i) => {
      const english = englishFaqs.value[i]?.q
      if (!english || !section.questions.includes(english)) return []
      used.add(i)
      return [{ ...row, i }]
    })
  })).filter(group => group.items.length)
  const rest = faqs.value.flatMap((row, i) => used.has(i) ? [] : [{ ...row, i }])
  return { groups, rest }
})

// Title and description come from shared/utils/sitePages.ts (staff can change them under Website → Pages).
// FAQPage JSON-LD matches the visible questions below, including filled-in {aiChecks} answers.
useSeoPage({
  path: '/faq',
  jsonLd: () => [faqLd(faqs.value)]
})

const openFaq = ref(0)
</script>

<template>
  <main>
    <section class="border-b border-border/70 bg-white px-4 pb-14 pt-10 sm:pb-20 sm:pt-16">
      <div class="mx-auto max-w-3xl">
        <!-- Still upper-body mascot sitting on the left above the heading. -->
        <div class="flex items-end justify-center gap-4 px-2 sm:gap-8 sm:px-4">
          <div class="mascot-mega pointer-events-none relative aspect-[734/948] w-28 shrink-0 select-none [clip-path:inset(-40px_-40px_0_-40px)] sm:w-44 md:w-48 print:hidden" aria-hidden="true">
            <MascotPicture sizes="(min-width: 768px) 192px, (min-width: 640px) 176px, 112px" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
          </div>
          <div class="min-w-0 pb-5 text-left sm:pb-10">
            <p class="text-lg font-extrabold tracking-wide text-primary sm:text-2xl">{{ t('faqEyebrow') }}</p>
            <h1 class="mt-2 text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl sm:leading-[1.1]">
              {{ t('faqTitle') }}
            </h1>
          </div>
        </div>
        <div class="relative z-10 space-y-8">
          <div v-for="group in faqGroups.groups" :key="group.title">
            <h2 class="mb-3 text-xl font-extrabold sm:text-2xl">{{ tx(group.title) }}</h2>
            <div class="space-y-3">
              <div v-for="f in group.items" :key="f.i" class="overflow-hidden rounded-3xl border border-border bg-cream">
                <button type="button" class="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-bold sm:px-6 sm:py-5 sm:text-[17px]" @click="openFaq = openFaq === f.i ? -1 : f.i" :aria-expanded="openFaq === f.i">
                  {{ f.q }}
                  <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full transition" :class="openFaq === f.i ? 'rotate-45 bg-primary text-white' : 'bg-white'"><AppIcon name="plus" class="h-4 w-4" /></span>
                </button>
                <p v-show="openFaq === f.i" class="px-5 pb-5 leading-relaxed text-muted-foreground sm:px-6 sm:pb-6"><PageText :text="f.a" /></p>
              </div>
            </div>
            <PageText v-if="SEO_FEATURES_LIVE && group.title === 'Website platforms'" tag="p" class="mt-3 text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[Supported website platforms and setup options](/integrations)')" />
          </div>
          <div v-if="faqGroups.rest.length" class="space-y-3">
            <div v-for="f in faqGroups.rest" :key="f.i" class="overflow-hidden rounded-3xl border border-border bg-cream">
              <button type="button" class="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-bold sm:px-6 sm:py-5 sm:text-[17px]" @click="openFaq = openFaq === f.i ? -1 : f.i" :aria-expanded="openFaq === f.i">
                {{ f.q }}
                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full transition" :class="openFaq === f.i ? 'rotate-45 bg-primary text-white' : 'bg-white'"><AppIcon name="plus" class="h-4 w-4" /></span>
              </button>
              <p v-show="openFaq === f.i" class="px-5 pb-5 leading-relaxed text-muted-foreground sm:px-6 sm:pb-6"><PageText :text="f.a" /></p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <PageCta />
  </main>
</template>
