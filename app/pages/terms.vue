<script setup lang="ts">
import type { ArticleSection } from '~/utils/article'

// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/terms' })

// Once SEO & GEO Scan and AI Content are sold as separate plans, the terms are the ones written for them (approved
// by the owner on 29 December 2026): see sectionsModules below. Until then the page says what it always said.
const modules = useModuleSales()

// The day this page was last changed, written the way the reader's language writes dates ("December 1, 2026" in English).
// The terms for the separate plans are dated the day those plans were released (MODULE_TERMS_DAY in shared/utils/modules.ts).
const updated = computed(() => new Date(!SEO_FEATURES_LIVE ? '2026-12-31T00:00:00Z' : modules.value ? `${MODULE_TERMS_DAY}T00:00:00Z` : '2026-12-01T00:00:00Z').toLocaleDateString(uiTag('en-US'), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }))

const sectionsBefore: ArticleSection[] = [
  {
    id: 'agreement',
    title: phrase('Agreement to these terms'),
    paragraphs: [phrase('By creating an account or using PostingExpress.ai, you agree to these Terms of Service and our Privacy Policy. If you use PostingExpress.ai on behalf of a business, you confirm you are authorised to accept these terms for that business.')]
  },
  {
    id: 'service',
    title: phrase('The service'),
    paragraphs: [phrase('PostingExpress.ai analyses websites you connect, creates and publishes content, suggests and applies SEO improvements, reports on your backlinks, and reports on your visibility in search engines and AI assistants. Features vary by plan and may change as we improve the product.')]
  },
  {
    id: 'account',
    title: phrase('Your account'),
    bullets: [
      phrase('You must be at least 18 years old and provide accurate information'),
      phrase('Keep your login details secure — you are responsible for activity on your account'),
      phrase('Only connect websites you own or are authorised to manage')
    ]
  },
  {
    id: 'billing',
    title: phrase('Subscriptions, trials & billing'),
    bullets: [
      phrase('Paid plans are billed in advance, monthly or yearly, and renew automatically'),
      phrase('Free trials convert to a paid plan unless you cancel before the trial ends'),
      phrase('You can cancel anytime; your plan stays active until the end of the current billing period'),
      phrase('Fees are non-refundable except where required by law or stated otherwise in writing'),
      phrase('We will give at least 30 days\' notice before changing the price of your plan')
    ]
  },
  {
    id: 'content',
    title: phrase('Content ownership'),
    paragraphs: [
      phrase('You own the content PostingExpress.ai creates for your website once it is published or exported, including after you cancel. You also keep all rights to the content and data already on your website.'),
      phrase('You give us a limited licence to access and process your website content only as needed to provide the service. You are responsible for reviewing published content and making sure it is accurate for your business.')
    ]
  },
  {
    id: 'acceptable-use',
    title: phrase('Acceptable use'),
    paragraphs: [phrase('You agree not to use PostingExpress.ai to:')],
    bullets: [
      phrase('Promote illegal products or services, or publish misleading, hateful or harmful content'),
      phrase('Infringe anyone\'s intellectual property or privacy'),
      phrase('Attempt to manipulate search engines through spam or deceptive practices'),
      phrase('Reverse-engineer, overload or disrupt the service')
    ]
  },
  {
    id: 'results',
    title: phrase('No guaranteed rankings'),
    paragraphs: [phrase('Search engines and AI assistants make their own decisions. While PostingExpress.ai follows established best practices, we cannot guarantee specific rankings, traffic, AI mentions or sales.')]
  },
  {
    id: 'liability',
    title: phrase('Limitation of liability'),
    paragraphs: [phrase('To the maximum extent permitted by law, PostingExpress.ai is provided "as is", and our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. We are not liable for indirect or consequential losses such as lost profits.')]
  },
  {
    id: 'termination',
    title: phrase('Suspension & termination'),
    paragraphs: [phrase('You can close your account at any time. We may suspend or end access if you seriously or repeatedly breach these terms, with notice where reasonable.')]
  },
  {
    id: 'law',
    title: phrase('Governing law & contact'),
    paragraphs: [
      phrase('These terms are governed by the laws of the Hong Kong Special Administrative Region. Disputes will be handled by the courts of Hong Kong, unless local consumer law gives you other rights.'),
      phrase('Questions about these terms? Email support@postingexpress.ai.')
    ]
  }
]

// The sections that read differently, or are new, once the product is sold as separate plans. Every promise in them
// is kept by code that is named in research/benchmarks-2026/learn-work/_terms-modules-draft.md (the appendix).
const service: ArticleSection = {
  id: 'service',
  title: phrase('The service'),
  paragraphs: [phrase('PostingExpress.ai analyses websites you connect, creates and publishes content, suggests and applies SEO improvements, reports on your backlinks, and reports on your visibility in search engines and AI assistants. What you can use depends on the plans you hold and their sizes, and may change as we improve the product.')]
}
const billing: ArticleSection = {
  id: 'billing',
  title: phrase('Subscriptions, trials & billing'),
  bullets: [
    phrase('SEO & GEO Scan and AI Content are separate plans. You can take one or both, each in its own size: Explore, Growth or Accelerate'),
    phrase('All your plans are on one subscription with one renewal day, and are paid the same way: all monthly or all yearly'),
    phrase('Paid plans are billed in advance, monthly or yearly, and renew automatically'),
    phrase('A free trial lasts 7 days and covers the plans you picked. It converts to those paid plans unless you cancel before the trial ends'),
    phrase('During a free trial of SEO & GEO Scan, about half of your scan report is readable. All of it opens once SEO & GEO Scan is paid'),
    phrase('A discount code lowers your first payment only. Every payment after that is at the full price'),
    phrase('If a payment fails, your plans stay open for 3 days while you update your card. After that they are paused until the payment goes through'),
    phrase('You can cancel anytime; your plans stay active until the end of the period you have paid for'),
    phrase('Fees are non-refundable except where required by law, or where our Cancellation Policy describes a refund'),
    phrase('We will give at least 30 days\' notice before changing the price of a plan you hold')
  ]
}
const changing: ArticleSection = {
  id: 'changing-plans',
  title: phrase('Changing your plans'),
  bullets: [
    phrase('Adding a plan, or moving a plan up a size, starts right away. That day you are charged only for the days left until your renewal: the new plan\'s price when you add one, the difference in price when you move up a size. From the renewal on you pay the full price. Your renewal day does not change'),
    phrase('Removing a plan is something you do yourself in Plan & billing. The plan runs until your next renewal and ends on that day. Nothing is refunded'),
    phrase('Moving a plan down a size is done by our team. Write to support@postingexpress.ai before your renewal day. You may first have to take websites or team members off that plan so that it fits the smaller size. The smaller size and its price start at your next renewal. Until then you keep the size you have, and nothing is refunded'),
    phrase('During a free trial any change starts at once, and nothing is charged until the trial ends. A plan you add after your trial has no free trial of its own'),
    // Held against Stripe in the rehearsal of 30 December 2026 (test mode): the new period starts that day, and on a
    // move from yearly to monthly what is left over of the year goes back to the card (the owner, the same day).
    phrase('Moving between monthly and yearly starts a new billing period for all your plans on that day. You are charged the new price, less the unused days you already paid for. If the unused days are worth more than the new price, the difference is refunded to your card. A plan you remove in the same step ends that day'),
    phrase('Extra credits are not sold with these plans. If you need more scans or articles, move that plan up a size. Extra credits you bought before stay usable until they are spent')
  ]
}
const plansBefore: ArticleSection = {
  id: 'plans-from-before',
  title: phrase('If you signed up before SEO & GEO Scan and AI Content were sold separately'),
  paragraphs: [phrase('Your plan (Explore, Growth or Accelerate) stays as it is for as long as you keep it. It is no longer sold to new customers, so once you leave it you cannot go back to it. You may switch to the new plans until the last day named in the notice we emailed you, which is 30 days after that email. What a switch means for your payments is in our Cancellation Policy.')]
}
const changes: ArticleSection = {
  id: 'changes',
  title: phrase('Changes to these terms'),
  paragraphs: [phrase('We may change these terms as the service changes. When a change affects what you pay or what you get, we tell you by email at least 30 days before it takes effect. The date at the top of this page says when the terms were last changed. If you keep using PostingExpress.ai after a change has taken effect, the new terms apply to you.')]
}
// The other sections are the ones from before, in their places: the two new ones about plans follow the billing,
// and the one about changes to the terms comes before the last.
const sectionsModules: ArticleSection[] = sectionsBefore.flatMap((section) => {
  if (section.id === 'service') return [service]
  if (section.id === 'billing') return [billing, changing, plansBefore]
  if (section.id === 'law') return [changes, section]
  return [section]
})
const sectionsSeo = computed(() => (modules.value ? sectionsModules : sectionsBefore))

// PostingExpress itself (31 December 2026): the general sections from before, with the ones about the service, the
// content and the results written for social media posts. No plan is on sale yet, so none is described. When the plans
// are decided, the billing section is written for them. To be read by the owner, and by a lawyer before opening.
const POSTING: Record<string, Partial<ArticleSection>> = {
  service: { paragraphs: [phrase('PostingExpress.ai helps you write, approve and plan social media posts for your brands, in the markets you choose, with the help of AI. What you can use may change as we improve the product.')] },
  account: { bullets: [
    phrase('You must be at least 18 years old and provide accurate information'),
    phrase('Keep your login details secure — you are responsible for activity on your account'),
    phrase('Only add brands, photos and websites you own or are authorised to use')
  ] },
  // No free trial is decided yet, so the terms promise none.
  billing: { title: phrase('Subscriptions & billing'), bullets: [
    phrase('Paid plans are billed in advance, monthly or yearly, and renew automatically'),
    phrase('You can cancel anytime; your plan stays active until the end of the current billing period'),
    phrase('Fees are non-refundable except where required by law or stated otherwise in writing'),
    phrase('We will give at least 30 days\' notice before changing the price of your plan')
  ] },
  content: { paragraphs: [
    phrase('You own the words and pictures PostingExpress.ai makes for your brands, including after you cancel. You also keep all rights to what you give us.'),
    phrase('You give us a limited licence to use your brand information, photos and website pages only as needed to provide the service. AI can make mistakes. You are responsible for checking each post before it goes out, and for what you publish.')
  ] },
  'acceptable-use': { bullets: [
    phrase('Promote illegal products or services, or publish misleading, hateful or harmful content'),
    phrase('Infringe anyone\'s intellectual property or privacy'),
    phrase('Publish spam, fake reviews or anything the social network does not allow'),
    phrase('Reverse-engineer, overload or disrupt the service')
  ] },
  results: { title: phrase('No guaranteed results'), paragraphs: [phrase('Social networks decide who sees a post. We cannot guarantee a number of views, followers, clicks or sales.')] }
}
const sectionsPosting: ArticleSection[] = sectionsBefore.flatMap(s => s.id === 'law' ? [changes, s] : [{ ...s, ...POSTING[s.id] }])
const sections = computed(() => SEO_FEATURES_LIVE ? sectionsSeo.value : sectionsPosting)
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Legal') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Terms of Service') }}</h1>
        <p class="mt-3 text-sm text-muted-foreground">{{ tx('Last updated: {date}', { date: updated }) }}</p>
        <!-- Only shown when the page is read in another language than English. -->
        <LegalTranslationNote :text="tx('This page is a translation to help you read it. If it differs from the English version, the English version is the one that applies.')" :button="tx('Read the English version')" />
      </div>
    </section>

    <ArticleSections :sections="sections" />
  </main>
</template>
