import { existsSync, readdirSync } from 'node:fs'
import { SITE_PAGES } from './shared/utils/sitePages'
import { UI_LANGUAGE_DEFAULT, builtUiLanguages } from './shared/utils/uiLanguages'

// sharp shrinks the sample photo on /scan. .npmrc installs its WebAssembly build, on the dev PC and on Vercel alike.
// That build reads its engine, one large .wasm file, from disk when it starts, so the build never sees that the server
// needs the file and leaves it out of the Vercel function, where sharp then cannot start. It is named here so it is
// copied in (nitro.externals.traceInclude below; scripts/test-scan-preview.mjs checks this stays).
const SHARP_ENGINE_DIR = 'node_modules/@img/sharp-wasm32/lib'
const sharpEngineFiles = existsSync(SHARP_ENGINE_DIR)
  ? readdirSync(SHARP_ENGINE_DIR).filter(file => file.endsWith('.wasm')).map(file => `${SHARP_ENGINE_DIR}/${file}`)
  : []

// The pages that get an address of their own in every language (/jp/pricing): the public pages, which search engines
// list, and the Learn guides. Every other page (login, sign-up, the customer dashboard, the admin area) keeps its one
// address and is shown in the language the visitor reads the website in.
const PUBLIC_ROUTES = new Set<string>([...SITE_PAGES.map(p => p.path), '/learn/:slug()', '/research/:slug()', '/customer-stories/:slug()'])

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss', '@nuxt/content', '@nuxtjs/i18n'],
  // The languages of the website itself. The list, and which of them are switched on, is in shared/utils/uiLanguages.ts.
  // This part gives every public page its address per language. The words themselves are in i18n/phrases/ (see
  // shared/utils/phrases.ts).
  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: UI_LANGUAGE_DEFAULT,
    locales: builtUiLanguages().map(l => ({ code: l.code, language: l.tag, name: l.own })),
    // Which language a visitor gets is decided by our own rules (app/middleware/00.language.global.ts), not the module's.
    detectBrowserLanguage: false,
    customRoutes: 'meta'
  },
  hooks: {
    'pages:extend'(pages) {
      type Page = (typeof pages)[number]
      const mark = (list: Page[]) => {
        for (const page of list) {
          if (!PUBLIC_ROUTES.has(page.path)) page.meta = { ...page.meta, i18n: false }
          if (page.children?.length) mark(page.children)
        }
      }
      mark(pages)
    }
  },
  // The Learn hub articles are markdown files in content/learn (see content.config.ts).
  content: {
    renderer: { anchorLinks: { h2: false, h3: false, h4: false } },
    // Use Node's built-in SQLite (Node 22.5 or newer) instead of the better-sqlite3 package, which needs a C++ build on Windows.
    experimental: { sqliteConnector: 'native' }
  },
  tailwindcss: { cssPath: '~/assets/css/main.css' },
  // Server-only, filled from NUXT_* env vars (e.g. NUXT_SUPABASE_URL, NUXT_OPENROUTER_API_KEY).
  runtimeConfig: {
    supabase: { url: '', anonKey: '', serviceKey: '' },
    openrouterApiKey: '',
    // Optional. A management key of the same OpenRouter project (NUXT_OPENROUTER_MANAGEMENT_KEY). It cannot run AI
    // models: the admin Costs page uses it to read the project's own spending per key, day and model.
    openrouterManagementKey: '',
    dataforseo: { login: '', password: '' },
    pagespeedApiKey: '',
    // How many full scans may run at the same time (NUXT_SCAN_MAX_RUNNING). One more waits in line and starts when a
    // place frees up; its owner gets an email when the report is ready (server/services/scan/queue.ts).
    scanMaxRunning: 25,
    // Google sign-in for Search Console (NUXT_GOOGLE_CLIENT_ID / NUXT_GOOGLE_CLIENT_SECRET).
    google: { clientId: '', clientSecret: '' },
    // Our app at Cafe24, which a Cafe24 shop's owner approves so articles can be published to the shop's board
    // (NUXT_CAFE24_CLIENT_ID / NUXT_CAFE24_CLIENT_SECRET, from Cafe24 Developers). Empty: Cafe24 cannot be connected.
    cafe24: { clientId: '', clientSecret: '' },
    // The Social tab: our own app at each network a customer can connect, so we can post for them
    // (NUXT_SOCIAL_META_CLIENT_ID / _CLIENT_SECRET for Facebook and Instagram, and the same pair for THREADS,
    // LINKEDIN and X), and our Telegram bot's key (NUXT_SOCIAL_TELEGRAM_BOT_TOKEN). A network whose keys are empty
    // cannot be connected. These are not the keys of "Continue with Facebook / LinkedIn" below: those stay as they are.
    // Meta also takes an optional configuration ID (NUXT_SOCIAL_META_CONFIG_ID, see metaApproveUrl).
    social: {
      meta: { clientId: '', clientSecret: '', configId: '' },
      threads: { clientId: '', clientSecret: '' },
      linkedin: { clientId: '', clientSecret: '' },
      x: { clientId: '', clientSecret: '' },
      telegramBotToken: ''
    },
    // "Continue with Google" on the login / sign-up pages (NUXT_GOOGLE_LOGIN_CLIENT_ID / NUXT_GOOGLE_LOGIN_CLIENT_SECRET).
    // Must be the same Google client that is set in Supabase → Authentication → Providers → Google.
    googleLogin: { clientId: '', clientSecret: '' },
    // "Continue with Facebook / LINE / Naver / LinkedIn" (NUXT_FACEBOOK_LOGIN_CLIENT_ID / _CLIENT_SECRET, and the same for LINE, NAVER and LINKEDIN).
    // These are handled by our own server routes, so nothing needs to be set in Supabase for them.
    facebookLogin: { clientId: '', clientSecret: '' },
    lineLogin: { clientId: '', clientSecret: '' },
    naverLogin: { clientId: '', clientSecret: '' },
    linkedinLogin: { clientId: '', clientSecret: '' },
    // Emails sent through Resend (NUXT_RESEND_API_KEY / NUXT_RESEND_FROM). siteUrl is the public address
    // used in email links (NUXT_SITE_URL), e.g. https://postingexpress.ai
    // webhookSecret (NUXT_RESEND_WEBHOOK_SECRET) is the signing secret of the Resend webhook that tells us about
    // received email (server/api/resend/webhook.post.ts). Empty: email to our addresses does not reach the admin Inbox.
    resend: { apiKey: '', from: 'PostingExpress.ai <onboarding@resend.dev>', webhookSecret: '' },
    // Help bubble: the confirmation to the customer is sent from this address (NUXT_SUPPORT_EMAIL).
    // The question itself goes to the inbox that matches the topic they picked (shared/utils/supportTopics.ts).
    // The address must be on a domain verified in Resend, like NUXT_RESEND_FROM.
    supportEmail: 'help@postingexpress.ai',
    siteUrl: '',
    // 'stripe' charges real cards through Stripe Checkout; 'simulated' is the test mode (NUXT_BILLING_PROVIDER).
    billingProvider: 'simulated',
    // Stripe (NUXT_STRIPE_SECRET_KEY / NUXT_STRIPE_WEBHOOK_SECRET). Card details are entered on Stripe's own page, never on ours.
    stripe: { secretKey: '', webhookSecret: '' },
    // Meta Conversions API (NUXT_META_CAPI_ACCESS_TOKEN). Browser Pixel stays in the page; this sends the same
    // StartTrial / Subscribe / Purchase events from the server so ad blockers cannot drop every conversion.
    // Token: Events Manager → dataset → Settings → Generate access token. Optional NUXT_META_CAPI_TEST_EVENT_CODE
    // forwards events into Events Manager → Test events while you verify.
    metaCapi: { accessToken: '', pixelId: '', testEventCode: '' },
    // Optional: the site owner's inbox. Gets a copy of every payment receipt with the invoice (NUXT_BILLING_NOTIFY_EMAIL).
    billingNotifyEmail: '',
    // Payment receipts are sent from this address, and replies to them go to it (NUXT_BILLING_EMAIL).
    // Its domain must be verified in Resend, like NUXT_RESEND_FROM.
    billingEmail: 'billing@postingexpress.ai',
    // Set NUXT_APP_ENV=test to log backend API requests, errors and calls to outside services.
    appEnv: '',
    // Comma-separated owner emails of testing accounts with no plan limits (NUXT_UNLIMITED_EMAILS). Leave empty in production.
    unlimitedEmails: '',
    // Public address used in canonical links, the sitemap and structured data (override with NUXT_PUBLIC_SITE_URL).
    public: {
      siteUrl: 'https://www.postingexpress.ai',
      // PostingExpress's own tracking codes (NUXT_PUBLIC_TRACKING_GTM_ID and so on, see .env.example). One that is empty
      // is switched off: its script is not loaded. Never put SEOExpress's codes here, or the two websites' visitors and
      // sales are counted together.
      tracking: { gtmId: '', googleTagId: '', googleAdsPurchase: '', clarityId: '', metaPixelId: '' }
    }
  },
  // The staff admin area is rendered in the browser only: its reports use the viewer's own time zone, and nothing about
  // other people's accounts is ever put into server-rendered HTML that a cache could keep.
  routeRules: {
    // Bookmarks and indexed pages must resolve even before Nuxt's locale router runs.
    '/zh-hk': { redirect: { to: '/zh-tw', statusCode: 301 } },
    '/zh-hk/**': { redirect: { to: '/zh-tw/**', statusCode: 301 } },
    '/admin/**': { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' } },
    '/admin': { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' } },
    // The staff login pages (separate from the customer login at /login). The emailed link holds a one-time code,
    // so it is never sent on to another site.
    '/admin-login': { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' } },
    '/admin-login/**': { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } }
  },
  nitro: {
    // Noto TTF fonts for scan-report PDFs (server/services/scan/pdfFonts.ts). serverAssets packs copies from
    // postinstall; traceInclude keeps the @reogrid faces inside the Vercel server bundle when storage misses.
    serverAssets: [{ baseName: 'pdfFonts', dir: './server/assets/fonts' }],
    externals: {
      // Every entry is the path of a file. A package name here ('sharp') stops the build.
      traceInclude: [
        'node_modules/@reogrid/font-tc/NotoSansTC-Regular.ttf',
        'node_modules/@reogrid/font-sc/NotoSansSC-Regular.ttf',
        'node_modules/@reogrid/font-jp/NotoSansJP-Regular.ttf',
        'node_modules/@reogrid/font-kr/NotoSansKR-Regular.ttf',
        ...sharpEngineFiles
      ]
    },
    // Run the server in Tokyo (hnd1), the same place as the Supabase database (ap-northeast-1). Vercel's default is
    // Washington DC: from there every database question travelled around the world and back, about 0.2 s each, and a
    // logged-in request asks several. If the database ever moves, move this with it (and vercel.json).
    // maxDuration: how many seconds one server function may run. A scan runs inside one, and without this line
    // Vercel's default applied without anyone having chosen it. It must be the same number as SCAN_TIME_LIMIT_S in
    // server/services/scan/time.ts, which is the clock a scan uses to finish in time (scripts/test-health.mjs checks
    // the two match). 800 is the most the Pro plan allows, and it needs Fluid compute to be on in the Vercel project
    // (it is by default). On the Hobby plan both numbers would have to go back to 300.
    vercel: { functions: { regions: ['hnd1'], maxDuration: 800 } },
    // The timed jobs (server/tasks) run on the schedule in vercel.json ("crons"): Vercel calls /api/cron/<job>, signed
    // with CRON_SECRET. There is no `scheduledTasks` timer here on purpose: it never runs on Vercel, and on a developer's
    // computer it ran the jobs against the live database. There, a job runs only when asked for by hand
    // (http://localhost:3000/_nitro/tasks/<job>).
    experimental: { tasks: true }
  },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'PostingExpress.ai — Your AI marketing team for Asia',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1.0' },
        { name: 'description', content: 'PostingExpress.ai helps small businesses across Asia plan and write social media posts in the language and style of each market.' }
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ]
    }
  }
})
