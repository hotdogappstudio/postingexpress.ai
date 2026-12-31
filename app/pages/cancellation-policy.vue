<script setup lang="ts">
import type { ArticleSection } from '~/utils/article'

// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/cancellation-policy' })

// Once SEO & GEO Scan and AI Content are sold as separate plans, the policy is the one written for them (approved
// by the owner on 29 December 2026): see `sectionsModules` below. Until then the page says what it always said.
const modules = useModuleSales()

// The day this page was last changed, written the way the reader's language writes dates ("December 1, 2026" in English).
// The policy for the separate plans is dated the day those plans were released (MODULE_TERMS_DAY in shared/utils/modules.ts).
const updated = computed(() => new Date(!SEO_FEATURES_LIVE ? '2026-12-31T00:00:00Z' : modules.value ? `${MODULE_TERMS_DAY}T00:00:00Z` : '2026-12-01T00:00:00Z').toLocaleDateString(uiTag('en-US'), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }))

const sectionsBefore: ArticleSection[] = [
  {
    id: 'free-trial',
    title: phrase('Cancelling your 7-day free trial'),
    paragraphs: [phrase('Your free trial lasts 7 days from the moment you start it. You will not be charged if you cancel at any time before the trial ends. When you cancel, you keep access until the end of the 7 days.')],
    bullets: [
      phrase('We will email you 2 days before your trial ends as a reminder'),
      phrase('If you do nothing, your subscription starts on day 7 and you are charged the full monthly price of your plan'),
      phrase('Each business can use one free trial')
    ]
  },
  {
    id: 'subscription',
    title: phrase('Cancelling your monthly subscription'),
    paragraphs: [phrase('You can cancel your subscription anytime. There are no contracts and no cancellation fees.')],
    bullets: [
      phrase('Your plan stays active until the end of the current billing month'),
      phrase('You will not be charged again after you cancel'),
      phrase('Payments already made are non-refundable, except where required by law')
    ]
  },
  {
    id: 'how-to-cancel',
    title: phrase('How to cancel'),
    bullets: [
      phrase('Log in and go to Settings → Billing → Cancel subscription'),
      phrase('Or email support@postingexpress.ai from the email on your account, and we will cancel it for you within 1 business day')
    ]
  },
  {
    id: 'your-content',
    title: phrase('What happens to your content'),
    paragraphs: [phrase('Every article and fix already published to your website stays there and belongs to you. Your account data and reports are kept for 90 days in case you come back, then deleted as described in our Privacy Policy.')]
  },
  {
    id: 'questions',
    title: phrase('Questions'),
    paragraphs: [phrase('Need help or think you were charged by mistake? Email billing@postingexpress.ai and our local support team will reply in your language.')]
  }
]

// The policy once the product is sold as separate plans. Every promise in it is kept by code that is named in
// research/benchmarks-2026/learn-work/_terms-modules-draft.md (the appendix). The section about the switch says what
// the customer ticks on the switch page (app/pages/app/switch.vue): the two must keep saying the same.
const sectionsModules: ArticleSection[] = [
  {
    id: 'free-trial',
    title: phrase('Cancelling your 7-day free trial'),
    paragraphs: [phrase('Your free trial lasts 7 days from the moment you start it, and covers the plans you picked: SEO & GEO Scan, AI Content, or both. You will not be charged if you cancel at any time before the trial ends. When you cancel, you keep access until the end of the 7 days.')],
    bullets: [
      phrase('We will email you 2 days before your trial ends as a reminder'),
      phrase('If you do nothing, the plans you picked start on day 7 and you are charged their full price: for one month, or for one year if you chose to pay yearly'),
      phrase('A discount code lowers this first payment only'),
      phrase('With SEO & GEO Scan, about half of your scan report is readable during the trial. All of it opens once SEO & GEO Scan is paid'),
      phrase('Each business can use one free trial. A plan you add later starts without one')
    ]
  },
  {
    id: 'subscription',
    title: phrase('Cancelling your subscription'),
    paragraphs: [phrase('You can cancel your subscription anytime. There are no contracts and no cancellation fees.')],
    bullets: [
      phrase('Cancelling stops all your plans. They stay active until the end of the period you have paid for: the current month, or the current year if you pay yearly'),
      phrase('You will not be charged again after you cancel'),
      phrase('You can change your mind and keep your plans at any time before that day'),
      phrase('Payments already made are non-refundable, except where required by law or described under "Switching from a plan from before" below')
    ]
  },
  {
    id: 'one-plan',
    title: phrase('Stopping one plan, or taking a smaller size'),
    paragraphs: [phrase('You do not have to cancel everything.')],
    bullets: [
      phrase('To stop one plan and keep the other, open Plan & billing and choose "Change my plans". The plan you remove runs until your next renewal and ends on that day. Nothing is refunded'),
      phrase('To move a plan down a size, write to support@postingexpress.ai before your renewal day. Our team sets the smaller size to start at your next renewal. Until then you keep the size you have, and nothing is refunded'),
      phrase('If you stop SEO & GEO Scan and keep AI Content, every report made so far stays readable in your dashboard'),
      phrase('If you stop AI Content and keep SEO & GEO Scan, every article already written stays in your dashboard, where you can read and copy it')
    ]
  },
  {
    id: 'switching',
    title: phrase('Switching from a plan from before'),
    paragraphs: [phrase('If you signed up before SEO & GEO Scan and AI Content were sold separately, you can stay on your plan, or switch to the new plans until the last day named in the notice we emailed you (30 days after that email).')],
    bullets: [
      phrase('A switch cannot be undone: you cannot go back to your old plan'),
      phrase('On the day you switch, your old plan ends, and your new plans start and are charged in full. That day becomes your renewal day'),
      phrase('We refund the unused part of your last payment for the old plan, worked out by the day, to the card you paid with. It usually arrives within 5 to 10 business days'),
      phrase('Example: Growth at $99 paid on 1 January, switched on 20 January. 12 of the 31 days are unused, so $38.32 is refunded'),
      phrase('If you switch during your free trial, nothing is charged and nothing is refunded. Your trial still ends on the day it was due to end, and your first payment is then for your new plans'),
      phrase('A discount code for your first payment stays for the first payment of your new plans. Any other code ends with your old plan'),
      phrase('You keep only what your new plans include. A plan you do not pick is locked from that day. Your reports stay readable, and every article already written stays in your dashboard to read and copy'),
      phrase('Extra credits you already bought stay usable until they are spent. New extra credits are not sold with the new plans'),
      phrase('After the last day the switch page closes. To move to the new plans after that, write to support@postingexpress.ai')
    ]
  },
  {
    id: 'how-to-cancel',
    title: phrase('How to cancel'),
    bullets: [
      phrase('Log in, open Plan & billing and choose "Cancel plan"'),
      phrase('To stop only one of your plans, choose "Change my plans" on the same page'),
      phrase('Or email support@postingexpress.ai from the email on your account, and we will cancel it for you within 1 business day')
    ]
  },
  {
    id: 'your-content',
    title: phrase('What happens to your content'),
    paragraphs: [phrase('Every article and fix already published to your website stays there and belongs to you, whether you cancel everything or stop AI Content alone. If you stop AI Content and keep another plan, every article already written stays in your dashboard to read and copy. If you cancel everything, your account data and reports are kept for 90 days in case you come back, then deleted as described in our Privacy Policy.')]
  },
  sectionsBefore.find(section => section.id === 'questions')!
]
const sectionsSeo = computed(() => (modules.value ? sectionsModules : sectionsBefore))

// PostingExpress itself (31 December 2026). No plan and no free trial is on sale yet, so this is only the general part.
const sectionsPosting: ArticleSection[] = [
  { ...sectionsBefore.find(s => s.id === 'subscription')!, title: phrase('Cancelling your subscription') },
  {
    id: 'how-to-cancel',
    title: phrase('How to cancel'),
    bullets: [
      phrase('Log in, open Plan & billing and choose "Cancel plan"'),
      phrase('Or email support@postingexpress.ai from the email on your account, and we will cancel it for you within 1 business day')
    ]
  },
  {
    id: 'your-content',
    title: phrase('What happens to your content'),
    paragraphs: [phrase('Posts you already published stay on your social media accounts. Your brands, campaigns and pictures are kept for 90 days in case you come back, then deleted as described in our Privacy Policy.')]
  },
  sectionsBefore.find(s => s.id === 'questions')!
]
const sections = computed(() => SEO_FEATURES_LIVE ? sectionsSeo.value : sectionsPosting)
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Legal') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Cancellation Policy') }}</h1>
        <p class="mt-3 text-sm text-muted-foreground">{{ tx('Last updated: {date}', { date: updated }) }}</p>
        <!-- Only shown when the page is read in another language than English. -->
        <LegalTranslationNote :text="tx('This page is a translation to help you read it. If it differs from the English version, the English version is the one that applies.')" :button="tx('Read the English version')" />
      </div>
    </section>

    <ArticleSections :sections="sections" />
  </main>
</template>
