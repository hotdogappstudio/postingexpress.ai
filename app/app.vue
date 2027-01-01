<script setup lang="ts">
// Site-wide SEO baseline. Pages that call useSeoPage() override the canonical and add their own structured data.
const route = useRoute()
const site = useSiteUrl()

// Private or one-off pages that should never show up in search results.
const PRIVATE = ['/app', '/admin', '/dashboard', '/login', '/scan', '/join', '/forgot-password', '/reset-password', '/newsletter', '/unsubscribe', '/email-preferences']
const isPrivate = computed(() => PRIVATE.some(p => route.path === p || route.path.startsWith(`${p}/`)))

// The language the page is shown in. A language that is built but not switched on yet (see shared/utils/uiLanguages.ts)
// can be opened to check its translation, and search engines are told not to list those pages.
const { locale } = useI18n()
const languageTag = computed(() => uiLanguageTag(locale.value))
// Until launch that goes for every page (shared/utils/searchHidden.ts).
const isUnlisted = computed(() => SITE_HIDDEN_FROM_SEARCH || isPrivate.value || !isLiveUiLanguage(languageOfPath(route.path) ?? UI_LANGUAGE_DEFAULT))

// The extra font of a language whose letters the website's own font does not have (see UI_LANGUAGE_FONTS). Only
// pages in such a language load it, and the stylesheet is non-blocking so it does not delay first paint.
const languageFont = computed(() => (isBuiltUiLanguage(locale.value) ? UI_LANGUAGE_FONTS[locale.value] : undefined))
const languageFontHref = computed(() =>
  languageFont.value
    ? `https://fonts.googleapis.com/css2?family=${languageFont.value.replace(/ /g, '+')}:wght@400;500;700;800&display=swap`
    : ''
)

useHead(() => ({
  htmlAttrs: { lang: languageTag.value },
  link: [
    { rel: 'canonical', href: `${site}${route.path === '/' ? '' : route.path.replace(/\/$/, '')}` },
    // Brand font for LCP text (hero H1). Same URL as @font-face in main.css so the preload is reused.
    { key: 'font-jakarta-latin', rel: 'preload', href: '/fonts/plus-jakarta-sans-latin-wght-normal.woff2', as: 'font', type: 'font/woff2', crossorigin: 'anonymous' },
    ...(languageFont.value
      ? [
          { key: 'fonts-preconnect-api', rel: 'preconnect' as const, href: 'https://fonts.googleapis.com' },
          { key: 'fonts-preconnect-gstatic', rel: 'preconnect' as const, href: 'https://fonts.gstatic.com', crossorigin: '' as const },
          // media=print + onload swaps to all: the sheet is fetched without blocking first paint.
          { key: 'language-font', rel: 'stylesheet' as const, href: languageFontHref.value, media: 'print', onload: "this.media='all'" }
        ]
      : [])
  ],
  style: languageFont.value ? [{ key: 'language-font-name', innerHTML: `:root{--font-language:"${languageFont.value}"}` }] : [],
  noscript: languageFont.value
    ? [{ key: 'language-font-noscript', innerHTML: `<link rel="stylesheet" href="${languageFontHref.value}">` }]
    : [],
  meta: isUnlisted.value ? [{ name: 'robots', content: 'noindex, nofollow' }] : [],
  script: [{
    type: 'application/ld+json',
    key: 'ld-site',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        // Who the company is: name, logo, office, phone, founding year and its pages elsewhere (shared/utils/company.ts).
        organizationLd(site),
        { '@type': 'WebSite', '@id': `${site}/#website`, url: site, name: 'PostingExpress.ai', publisher: { '@id': `${site}/#organization` }, inLanguage: languageTag.value },
        {
          '@type': 'SoftwareApplication',
          name: 'PostingExpress.ai',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          url: site,
          publisher: { '@id': `${site}/#organization` }
        }
      ]
    })
  }]
}))

// Google Tag Manager, the Google Ads Google tag, Microsoft Clarity and Meta Pixel, on every customer-facing
// page. The staff area (/admin and /admin-login) is left out: it shows other people's accounts, and the staff
// login link holds a one-time code that must not be passed on to another company.
// dataLayer boots early; the heavy scripts wait for a real interaction (or 8s) so Lighthouse unused-JS
// is not charged for the analytics bundles on first paint.
// The codes are settings (runtimeConfig.public.tracking in nuxt.config.ts). A code that is empty loads nothing.
// gtmId is the Tag Manager container (GA4 and other tags). googleTagId is the Ads "Google tag" from the
// conversion setup email — not the same container. Purchase conversions fire in code on /payment/success;
// do not also add that same Ads Purchase tag inside GTM or it will double-count.
const tracking = useRuntimeConfig().public.tracking
const isStaffArea = computed(() => route.path.startsWith('/admin'))
// The thank-you page after Stripe moves on to the dashboard by itself within seconds, often before anyone touches it,
// so GTM, the Ads Google tag and Meta Pixel load at once there or the conversions they report (see pages/payment/success.vue) would be lost.
const isConversionPage = computed(() => route.path.startsWith('/payment/'))

useHead(() => ({
  script: isStaffArea.value
    ? []
    : [{ key: 'gtm-init', innerHTML: "window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());" }]
}))

function injectGtm () {
  if (import.meta.server || !tracking.gtmId || document.getElementById('gtm-script')) return
  const s = document.createElement('script')
  s.id = 'gtm-script'
  s.async = true
  s.src = `https://www.googletagmanager.com/gtm.js?id=${tracking.gtmId}`
  document.head.appendChild(s)
}

function injectGoogleAdsTag () {
  if (import.meta.server || !tracking.googleTagId || document.getElementById('google-ads-tag')) return
  const s = document.createElement('script')
  s.id = 'google-ads-tag'
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${tracking.googleTagId}`
  document.head.appendChild(s)
  const w = window as Window & { gtag?: (...args: unknown[]) => void }
  w.gtag?.('config', tracking.googleTagId)
}

function injectClarity () {
  if (import.meta.server || !tracking.clarityId || document.getElementById('clarity-script')) return
  type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] }
  const w = window as Window & { clarity?: ClarityFn }
  w.clarity = w.clarity || function (...args: unknown[]) {
    ;(w.clarity!.q = w.clarity!.q || []).push(args)
  }
  const s = document.createElement('script')
  s.id = 'clarity-script'
  s.async = true
  s.src = `https://www.clarity.ms/tag/${tracking.clarityId}`
  document.head.appendChild(s)
}

function injectMetaPixel () {
  if (import.meta.server || !tracking.metaPixelId || document.getElementById('meta-pixel-script')) return
  type FbqFn = ((...args: unknown[]) => void) & {
    callMethod?: (...args: unknown[]) => void
    queue: unknown[]
    loaded?: boolean
    version?: string
    push?: FbqFn
  }
  const w = window as Window & { fbq?: FbqFn; _fbq?: FbqFn }
  if (!w.fbq) {
    const n: FbqFn = function (...args: unknown[]) {
      if (n.callMethod) n.callMethod(...args)
      else n.queue.push(args)
    }
    n.queue = []
    n.loaded = true
    n.version = '2.0'
    n.push = n
    w.fbq = n
    if (!w._fbq) w._fbq = n
  }
  const s = document.createElement('script')
  s.id = 'meta-pixel-script'
  s.async = true
  s.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(s)
  w.fbq('init', tracking.metaPixelId)
  w.fbq('track', 'PageView')
}

function injectAnalytics () {
  injectGtm()
  injectGoogleAdsTag()
  injectClarity()
}

let analyticsScheduled = false
function scheduleAnalytics () {
  if (import.meta.server || isStaffArea.value || analyticsScheduled) return
  if (document.getElementById('gtm-script') && document.getElementById('google-ads-tag') && document.getElementById('clarity-script')) return
  analyticsScheduled = true
  const events = ['pointerdown', 'scroll', 'keydown', 'touchstart'] as const
  let fallback: ReturnType<typeof setTimeout> | undefined
  const run = () => {
    for (const e of events) window.removeEventListener(e, run, true)
    clearTimeout(fallback)
    injectAnalytics()
  }
  for (const e of events) window.addEventListener(e, run, { once: true, passive: true, capture: true })
  fallback = setTimeout(run, 8000)
}

onMounted(() => {
  if (isStaffArea.value) return
  // Meta Pixel loads at once so ads can match the first visit and Events Manager can confirm install.
  injectMetaPixel()
  if (isConversionPage.value) injectAnalytics()
  else scheduleAnalytics()
})
watch(isStaffArea, (staff) => {
  if (staff) return
  injectMetaPixel()
  scheduleAnalytics()
})
watch(isConversionPage, (now) => {
  if (now) injectAnalytics()
})
// Meta Pixel does not watch history by itself; fire PageView on in-app navigations after the first load.
watch(() => route.fullPath, (_path, prev) => {
  if (import.meta.server || isStaffArea.value || !prev) return
  const w = window as Window & { fbq?: (...args: unknown[]) => void }
  w.fbq?.('track', 'PageView')
})
</script>

<template>
  <!-- A thin bar at the top while the next page is loading, so a click always shows that something is happening. -->
  <NuxtLoadingIndicator color="#6c47ff" :height="3" :throttle="100" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <!-- The help bubble is for customers. Staff in the admin area do not need it. Hydrate when idle so the entry chunk stays smaller. -->
  <LazySupportBubble v-if="!route.path.startsWith('/admin')" hydrate-on-idle />
</template>
