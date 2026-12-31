<script setup lang="ts">
import type { ArticleSection } from '~/utils/article'

// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/privacy' })

// The day this page was last changed, written the way the reader's language writes dates ("December 1, 2026" in English).
const updated = computed(() => new Date(SEO_FEATURES_LIVE ? '2026-12-18T00:00:00Z' : '2026-12-31T00:00:00Z').toLocaleDateString(uiTag('en-US'), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }))

const sectionsSeo: ArticleSection[] = [
  {
    id: 'intro',
    title: phrase('Who we are'),
    paragraphs: [
      phrase('PostingExpress.ai ("we", "us") provides automated SEO and AI-visibility services for websites. This policy explains what personal data we collect, why we collect it, and the choices you have. It applies to postingexpress.ai, our web app, and our platform integrations.'),
      phrase('If you have questions, contact our privacy team at support@postingexpress.ai.')
    ]
  },
  {
    id: 'collect',
    title: phrase('Information we collect'),
    bullets: [
      phrase('Account information: your name, email address, company name and password (stored hashed)'),
      phrase('Login information from third-party services: if you log in with Facebook, LINE, Naver or Google, we receive your name and email address from that service to create and sign in to your account. We do not post on your behalf or read your friends or messages'),
      phrase('Billing information: processed by our payment provider; we never store full card numbers'),
      phrase('Website data: public pages, products, blog posts and SEO settings from sites you connect'),
      phrase('Google account data you choose to connect: Google Search Console, Google Analytics and Google Business Profile data for your websites (see "Google data" below)'),
      phrase('Usage data: pages you visit in our app, features you use, device and browser type, and IP address'),
      phrase('Communications: messages you send to our support team')
    ]
  },
  {
    id: 'use',
    title: phrase('How we use your information'),
    bullets: [
      phrase('To provide the service: analyse your site, write and publish content, and track rankings'),
      phrase('To send reports, product updates and service notices'),
      phrase('To process payments and prevent fraud'),
      phrase('To improve our product, including training internal quality models on aggregated, de-identified data (never data from your Google account)'),
      phrase('To comply with legal obligations')
    ],
    paragraphs: [phrase('We do not sell your personal data. We do not use content from your connected website to train third-party AI models.')]
  },
  {
    id: 'google',
    title: phrase('Google data'),
    paragraphs: [
      phrase('If you connect your Google account in the dashboard, you choose which Google services we may access. We use this access only to show your own data to you in PostingExpress.ai and to carry out the actions you ask for.'),
      phrase('PostingExpress.ai\'s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy (developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.')
    ],
    bullets: [
      phrase('What we access: for the websites in your account, read-only Google Search Console data (clicks, impressions, search queries, pages and devices) and read-only Google Analytics 4 reports (visits and where they came from). If you also connect Google Business Profile from the Local tab: your business locations, profile details and customer reviews, and permission to post review replies'),
      phrase('How we use it: only to show these reports and reviews in your dashboard, and to post a review reply after you approve it. We never post anything without your approval'),
      phrase('What we store and how long: the email address of the Google account you connected, the permissions you gave, the business location you chose, and an encrypted key that lets us read your data. We keep that key and the related connection details only while Google stays connected to your account; when you disconnect or close your account, we delete them. Search Console and Analytics reports are fetched when you open them and kept in temporary memory for at most 30 minutes; they are not saved in our database'),
      phrase('Who can see it: only you and the people in your account'),
      phrase('Third-party sharing of Google user data: we share Google user data only with our cloud hosting provider (to store the encrypted access key and the connected Google account email) and, when you ask for an AI draft of a review reply, with our AI model provider (review text only). We do not sell Google user data, share it with advertisers, or otherwise transfer it to third parties. We may disclose it when required by law'),
      phrase('What we never do: sell your Google data, use it for advertising, or use it to train AI models. Our staff do not read it unless you ask us to (for example in a support request), it is needed for security, or the law requires it'),
      phrase('How to remove access: disconnect Google in your dashboard at any time. We then delete the stored key and ask Google to cancel our access. You can also remove our access at myaccount.google.com/permissions. To delete your account and all stored personal data, follow the steps on our Data Deletion page at postingexpress.ai/data-deletion')
    ]
  },
  {
    id: 'sharing',
    title: phrase('Who we share it with'),
    paragraphs: [phrase('We share data only with service providers who help us run PostingExpress.ai — such as cloud hosting, payment processing, email delivery and AI model providers — under contracts that require them to protect it. For Google user data specifically: our cloud host stores the encrypted access key and connected account email; our AI model provider receives review text only when you ask for an AI draft of a review reply. We do not otherwise transfer Google user data to third parties. We may also disclose data when required by law or as part of a merger or acquisition.')]
  },
  {
    id: 'cookies',
    title: phrase('Cookies'),
    paragraphs: [phrase('We use essential cookies to keep you signed in and remember your preferences, and optional analytics cookies to understand how our website is used. One cookie remembers how you first found us (the link or website you came from and the first page you opened), so we can tell which of our marketing works; it holds nothing that identifies you. Another holds only the time of your last page view, so that one visit to our website is counted once; we keep the number of visits, not who made them. You can manage optional cookies in your browser settings at any time.')]
  },
  {
    id: 'retention',
    title: phrase('Data retention & security'),
    paragraphs: [
      phrase('We keep account data for as long as your account is active and for up to 90 days after closure, unless the law requires longer (for example, invoices). Google connection data (the email, permissions and encrypted key) is kept only while Google is connected and is deleted when you disconnect or close your account, as described under Google data. Data is encrypted in transit (HTTPS/TLS) and at rest, and access is limited to staff who need it.')
    ]
  },
  {
    id: 'rights',
    title: phrase('Your rights'),
    paragraphs: [phrase('Depending on where you live — including under Hong Kong\'s PDPO, Singapore\'s PDPA, Japan\'s APPI, Korea\'s PIPA and the EU GDPR — you may have the right to:')],
    bullets: [
      phrase('Access and get a copy of your personal data'),
      phrase('Correct inaccurate data'),
      phrase('Delete your data or close your account (see how on our Data Deletion page at postingexpress.ai/data-deletion)'),
      phrase('Object to or restrict certain processing, including marketing emails'),
      phrase('Withdraw consent at any time')
    ]
  },
  {
    id: 'changes',
    title: phrase('Changes to this policy'),
    paragraphs: [phrase('We may update this policy from time to time. If changes are significant, we will notify you by email or in the app before they take effect.')]
  }
]

// PostingExpress itself (31 December 2026): what the social media product collects and does. The Google part is about
// connections that are switched off (shared/utils/seoFeatures.ts), so it is left out. When people can connect their
// social media accounts, this page must say what is read and kept from them, before that opens.
const POSTING: Record<string, Partial<ArticleSection>> = {
  intro: { paragraphs: [
    phrase('PostingExpress.ai ("we", "us") helps businesses write, approve and plan social media posts. This policy explains what personal data we collect, why we collect it, and the choices you have. It applies to postingexpress.ai and our web app.'),
    phrase('If you have questions, contact our privacy team at support@postingexpress.ai.')
  ] },
  collect: { bullets: [
    phrase('Account information: your name, email address, company name and password (stored hashed)'),
    phrase('Login information from third-party services: if you log in with Facebook, LINE, Naver or Google, we receive your name and email address from that service to create and sign in to your account. We do not post on your behalf or read your friends or messages'),
    phrase('Billing information: processed by our payment provider; we never store full card numbers'),
    phrase('Brand information: what you tell us about your brands, the photos you upload, your campaigns and posts, and the public pages of a website you ask us to read'),
    phrase('Usage data: pages you visit in our app, features you use, device and browser type, and IP address'),
    phrase('Communications: messages you send to our support team')
  ] },
  use: { bullets: [
    phrase('To provide the service: read the website you name, and write and plan posts and pictures for your brands'),
    phrase('To send product updates and service notices'),
    phrase('To process payments and prevent fraud'),
    phrase('To improve our product'),
    phrase('To comply with legal obligations')
  ] },
  sharing: { paragraphs: [
    phrase('We share data only with service providers who help us run PostingExpress.ai, such as cloud hosting, payment processing, email delivery and AI model providers, under contracts that require them to protect it. We may also disclose data when required by law or as part of a merger or acquisition.'),
    phrase('When you ask the AI to read, write or make a picture, the brand information and photos it needs are sent to an AI model provider.')
  ] },
  retention: { paragraphs: [phrase('We keep account data for as long as your account is active and for up to 90 days after closure, unless the law requires longer (for example, invoices). Data is encrypted in transit (HTTPS/TLS) and at rest, and access is limited to staff who need it.')] }
}
const sections = SEO_FEATURES_LIVE ? sectionsSeo : sectionsSeo.filter(s => s.id !== 'google').map(s => ({ ...s, ...POSTING[s.id] }))
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Legal') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Privacy Policy') }}</h1>
        <p class="mt-3 text-sm text-muted-foreground">{{ tx('Last updated: {date}', { date: updated }) }}</p>
        <!-- Only shown when the page is read in another language than English. -->
        <LegalTranslationNote :text="tx('This page is a translation to help you read it. If it differs from the English version, the English version is the one that applies.')" :button="tx('Read the English version')" />
      </div>
    </section>

    <ArticleSections :sections="sections" />
  </main>
</template>
