<script setup lang="ts">
import type { ArticleSection } from '~/utils/article'

// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/data-deletion' })

// The day this page was last changed, written the way the reader's language writes dates ("December 7, 2026" in English).
const updated = computed(() => new Date(SEO_FEATURES_LIVE ? '2026-12-29T00:00:00Z' : '2026-12-31T00:00:00Z').toLocaleDateString(uiTag('en-US'), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }))

const sections: ArticleSection[] = [
  {
    id: 'how',
    title: phrase('How to delete your account and data'),
    paragraphs: [phrase('You can ask us to delete your PostingExpress.ai account and the personal data we hold about you at any time. There is no charge.')],
    bullets: [
      phrase('Send the email template at the top of this page to support@postingexpress.ai, from the email address on your account'),
      phrase('If you logged in with Facebook, LINE, Naver or Google, use the email address that service shared with us. It is the email shown in your account settings'),
      phrase('We may reply to confirm it is really you before we delete anything')
    ],
    // The page and the button are called what the dashboard calls them (Plan & billing, "Cancel plan").
    tip: phrase('Cancel any active subscription first (log in, open Plan & billing and choose "Cancel plan"), or tell us in your email and we will cancel it for you.')
  },
  {
    id: 'what-we-delete',
    title: phrase('What we delete'),
    bullets: [
      phrase('Your account, profile and login details, including the name and email we received from Facebook, LINE, Naver or Google'),
      ...(SEO_FEATURES_LIVE
        ? [phrase('Your connected websites, scan reports, articles, rankings and reports'), phrase('Connections to services such as Google Search Console, Google Analytics, Google Business Profile and your website platform')]
        : [phrase('Your brands, campaigns, posts and pictures, and what was read from your website')])
    ]
  },
  {
    id: 'timing',
    title: phrase('How long it takes'),
    paragraphs: [phrase('We confirm your request within 5 business days. Your account is closed straight away, and your data is deleted from our systems within 90 days, as described in our Privacy Policy.')]
  },
  {
    id: 'what-we-keep',
    title: phrase('What we may keep'),
    paragraphs: [phrase('Where the law requires it, we keep records such as invoices and payment history for the period the law sets. We keep only what is needed and nothing else.')]
  },
  {
    id: 'social',
    title: phrase('Removing the app from Facebook, LINE or Naver'),
    paragraphs: [phrase('Deleting your data with us does not remove PostingExpress.ai from your Facebook, LINE or Naver account. You can also remove it there yourself:')],
    bullets: [
      phrase('Facebook: Settings → Apps and Websites → select PostingExpress.ai → Remove'),
      phrase('LINE: Settings → Account → Connected apps → select PostingExpress.ai → Remove'),
      phrase('Naver: Naver account → Security Settings → Manage linked apps → select PostingExpress.ai → Remove'),
    ]
  },
  {
    id: 'questions',
    title: phrase('Questions'),
    paragraphs: [phrase('Email support@postingexpress.ai and our team will help.')]
  }
]

// The message people send to ask for deletion, in the language they read the page in. Fill in the [brackets], then send it.
const SUPPORT_EMAIL = 'support@postingexpress.ai'
const subject = computed(() => tx('Delete my data'))
const body = computed(() => tx(`Hello PostingExpress.ai team,

Please delete my PostingExpress.ai account and all personal data you hold about me.

Account email: [the email address on your account]
Name on the account: [your name]
How I log in: [Email and password / Google / Facebook / LINE / Naver]

I understand that this cannot be undone, and that you may reply to confirm it is me before deleting anything.

Thank you,
[your name]`))

const mailto = computed(() => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(body.value)}`)

const copied = ref(false)
const copyTemplate = async () => {
  try {
    await navigator.clipboard.writeText(`${tx('To: {email}', { email: SUPPORT_EMAIL })}\n${tx('Subject: {subject}', { subject: subject.value })}\n\n${body.value}`)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch {
    // Copying can be blocked by the browser. The text is still on screen to select by hand.
  }
}
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Legal') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Data Deletion') }}</h1>
        <p class="mt-3 text-sm text-muted-foreground">{{ tx('Last updated: {date}', { date: updated }) }}</p>
        <!-- Only shown when the page is read in another language than English. -->
        <LegalTranslationNote :text="tx('This page is a translation to help you read it. If it differs from the English version, the English version is the one that applies.')" :button="tx('Read the English version')" />
      </div>
    </section>

    <section class="px-4 pt-14">
      <div class="mx-auto max-w-3xl rounded-3xl border border-border bg-white p-7 shadow-soft sm:p-8">
        <h2 class="text-xl font-extrabold sm:text-2xl">{{ tx('Your deletion request email') }}</h2>
        <p class="mt-2 text-sm text-muted-foreground sm:text-base">{{ tx('Copy this message, fill in the parts in [brackets], and send it from the email address on your account.') }}</p>

        <dl class="mt-5 space-y-2 rounded-2xl border border-border bg-cream/50 p-4 text-sm">
          <div class="flex gap-3"><dt class="w-16 shrink-0 font-bold text-muted-foreground">{{ tx('To') }}</dt><dd class="font-semibold">{{ SUPPORT_EMAIL }}</dd></div>
          <div class="flex gap-3"><dt class="w-16 shrink-0 font-bold text-muted-foreground">{{ tx('Subject') }}</dt><dd class="font-semibold">{{ subject }}</dd></div>
          <div class="flex gap-3 border-t border-border pt-3"><dt class="w-16 shrink-0 font-bold text-muted-foreground">{{ tx('Message') }}</dt><dd class="whitespace-pre-wrap leading-relaxed">{{ body }}</dd></div>
        </dl>

        <div class="mt-5 flex flex-wrap items-center gap-3">
          <a :href="mailto" class="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5">
            {{ tx('Open in my email app') }} <AppIcon name="arrow" class="h-4 w-4" />
          </a>
          <button type="button" class="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-white px-6 text-sm font-bold transition hover:bg-muted" @click="copyTemplate">
            {{ copied ? tx('Copied!') : tx('Copy the message') }}
          </button>
        </div>
      </div>
    </section>

    <ArticleSections :sections="sections" />
  </main>
</template>
