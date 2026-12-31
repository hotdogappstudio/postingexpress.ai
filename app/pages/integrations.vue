<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
// Only what a customer can really do today. Articles are published to a blog on the platforms switched on in
// BLOG_PLATFORM_LIVE (shared/utils/blogPlatforms.ts); the owner connects it by pasting a key from their store (the
// steps are in app/components/dash/BlogConnectForm.vue). On every other platform, articles are copied in by hand.
const withKey = phrase('Connect with an API key')
const soon = phrase('Coming soon')
// A platform switched on lately, still in beta (BLOG_PLATFORM_BETA): its card and its row in the table say "Beta".
const beta = phrase('Beta')
// `logo`: the platform whose own logo the card shows (app/components/PlatformLogo.vue). Without one, the card shows
// the first two letters of its name on `color`.
// `guide`: the card's setup guide on the Learn hub (content/learn/<name>.md). Every card has one. A guide says what a
// customer does today, so the SHOPLINE guide (pasting by hand) is rewritten when SHOPLINE is switched on.
const integrations: { name: string; badge: string; color: string; desc: string; guide: string; logo?: BlogPlatform }[] = [
  { name: 'Shopify', badge: withKey, color: '#95bf47', logo: 'shopify', desc: phrase('Publish articles, with their picture, straight to your Shopify blog. You create a small app in Shopify and paste its client ID and secret.'), guide: '/learn/shopify-guide' },
  { name: 'Wix', badge: withKey, color: '#0c6efc', logo: 'wix', desc: phrase('Publish articles, with their picture, straight to your Wix Blog. You paste an API key and your site ID.'), guide: '/learn/wix-guide' },
  { name: 'WordPress / WooCommerce', badge: withKey, color: '#21759b', logo: 'wordpress', desc: phrase('Publish articles, with their picture, straight to your WordPress blog, WooCommerce stores included. You paste an application password. There is no plugin to install.'), guide: '/learn/wordpress-guide' },
  BLOG_PLATFORM_LIVE.shopline
    ? { name: 'SHOPLINE', badge: withKey, color: '#ff6a00', logo: 'shopline', desc: phrase('Publish articles straight to your SHOPLINE blog. You paste an access token from your SHOPLINE admin.'), guide: '/learn/shopline-guide' }
    : { name: 'SHOPLINE', badge: soon, color: '#ff6a00', logo: 'shopline', desc: phrase('Publishing straight to your SHOPLINE blog is on the way. Until then, you copy each article into your blog yourself.'), guide: '/learn/shopline-guide' },
  // Cafe24 (Korea) has no key to paste: the shop's owner approves our app on Cafe24's own screen. A Cafe24 shop has no
  // blog either, so articles go in one of its boards.
  BLOG_PLATFORM_LIVE.cafe24
    ? { name: 'Cafe24', badge: BLOG_PLATFORM_BETA.includes('cafe24') ? beta : phrase('Approve in Cafe24'), color: '#1f3fd6', logo: 'cafe24', desc: phrase('Publish articles, with their picture, straight to a board in your Cafe24 shop. You approve PostingExpress on Cafe24\'s own screen. There is no key to paste.'), guide: '/learn/cafe24-guide' }
    : { name: 'Cafe24', badge: soon, color: '#1f3fd6', logo: 'cafe24', desc: phrase('Publishing straight to a board in your Cafe24 shop is on the way. Until then, you copy each article into your shop yourself. We already check Cafe24 shops and show you where each fix goes in your Cafe24 admin.'), guide: '/learn/cafe24-guide' },
  // Both MakeShops and every other website: nothing to connect, articles are pasted in by hand. The dashboard's
  // Integrations page shows the same list (app/utils/pastePlatforms.ts).
  ...PASTE_PLATFORMS.map(p => ({ ...p, badge: phrase('Copy and paste') }))
]

// ---------- How we work with each platform (the table under the cards) ----------
// One row per platform that gets its own treatment: its own fix steps (GUIDE_PLATFORMS in shared/utils/fixPack.ts) or
// its own connection (BLOG_PLATFORM_LIVE), and one row for every other website. A cell says only what a customer gets
// today, so a row is changed here when the product changes. A cell is an English sentence and, where the sentence
// names the platform, the name that goes in it. Rows without a logo show two letters on `color`, like the cards.
interface PlatformCell { text: string; values?: Record<string, string> }
interface PlatformRow { name: string; color: string; logo?: BlogPlatform; badge?: string; scan: PlatformCell; articles: PlatformCell; connect: PlatformCell }
const platformColumns = [phrase('SEO & GEO scan'), phrase('AI articles'), phrase('Connection method')]
// The scan is the same for every website. What differs is whether the fix steps are written for the platform's own admin.
const ownSteps = (platform: string): PlatformCell => ({ text: phrase('Full scan and report. We show you where each fix goes in {platform}.'), values: { platform } })
const anySteps: PlatformCell = { text: phrase('Full scan and report. Each fix comes written out, with steps that work on any website.') }
// Articles are planned and written the same way everywhere. What differs is how they reach the website.
const toBlog: PlatformCell = { text: phrase('AI plans the topics and writes each article, with its picture. Autopilot publishes it to your blog, or waits for your approval first.') }
const toBoard: PlatformCell = { text: phrase('AI plans the topics and writes each article, with its picture. Autopilot publishes it to a board in your shop, or waits for your approval first.') }
const byHand: PlatformCell = { text: phrase('AI plans the topics and writes each article, with its picture. You copy it as HTML or Markdown, or download it, and paste it into your site.') }
const nothingToConnect: PlatformCell = { text: phrase('Nothing to connect.') }
const platformRows: PlatformRow[] = [
  { name: 'Shopify', color: '#95bf47', logo: 'shopify', scan: ownSteps('Shopify'), articles: toBlog, connect: { text: phrase('API key: the client ID and secret of a small app you create in Shopify.') } },
  { name: 'Wix', color: '#0c6efc', logo: 'wix', scan: ownSteps('Wix'), articles: toBlog, connect: { text: phrase('API key and your site ID, from your Wix account.') } },
  { name: 'WordPress / WooCommerce', color: '#21759b', logo: 'wordpress', scan: ownSteps('WordPress'), articles: toBlog, connect: { text: phrase('Application password from your WordPress admin. There is no plugin to install.') } },
  {
    name: 'Cafe24', color: '#1f3fd6', logo: 'cafe24', badge: !BLOG_PLATFORM_LIVE.cafe24 ? soon : BLOG_PLATFORM_BETA.includes('cafe24') ? beta : undefined,
    scan: ownSteps('Cafe24'), articles: BLOG_PLATFORM_LIVE.cafe24 ? toBoard : byHand,
    connect: BLOG_PLATFORM_LIVE.cafe24 ? { text: phrase('You approve PostingExpress on Cafe24\'s own screen. There is no key to paste.') } : { text: soon }
  },
  // SHOPLINE has no fix steps of its own yet: its shops get the steps that work anywhere.
  {
    name: 'SHOPLINE', color: '#ff6a00', logo: 'shopline', badge: !BLOG_PLATFORM_LIVE.shopline ? soon : BLOG_PLATFORM_BETA.includes('shopline') ? beta : undefined,
    scan: anySteps, articles: BLOG_PLATFORM_LIVE.shopline ? toBlog : byHand,
    connect: BLOG_PLATFORM_LIVE.shopline ? { text: phrase('Access token from your SHOPLINE admin.') } : { text: phrase('Coming soon: an access token from your SHOPLINE admin.') }
  },
  { name: 'Squarespace', color: '#111111', scan: ownSteps('Squarespace'), articles: byHand, connect: nothingToConnect },
  // Godomall is NHN Commerce's shop builder (Korea). The scan and the fix steps call it Godomall.
  { name: 'NHN Commerce (Godomall)', color: '#334155', scan: ownSteps('Godomall'), articles: byHand, connect: nothingToConnect },
  { name: 'MakeShop Japan', color: '#c2410c', badge: beta, scan: ownSteps('MakeShop Japan'), articles: byHand, connect: nothingToConnect },
  { name: 'MakeShop Korea', color: '#0f766e', badge: beta, scan: ownSteps('MakeShop Korea'), articles: byHand, connect: nothingToConnect },
  { name: phrase('Any other website'), color: '#6c47ff', scan: anySteps, articles: byHand, connect: nothingToConnect }
]

const faqs = [
  { q: phrase('Who are integrations for?'), a: phrase('Shopify, Wix and WordPress shop owners who want articles published to their blog without copying by hand, and anyone else who can paste HTML or Markdown into their site.') },
  { q: phrase('Do I need to move my store?'), a: phrase('No. Keep your current website. PostingExpress.ai connects to the blog you already have, or you copy each article in yourself.') },
  { q: phrase('Is there a plugin to install?'), a: phrase('No plugin. For Shopify, Wix and WordPress you paste a key from your store admin once. We show where to find it.') },
  { q: phrase('Can you check a site that is not on this list?'), a: phrase('Yes. We can scan any website. Direct publishing is for Shopify, Wix, WordPress and Cafe24 today; other platforms use copy and paste.') }
]
useSeoPage({
  path: '/integrations',
  jsonLd: () => [faqLd(faqs.map(f => ({ q: tx(f.q), a: tx(f.a) })))]
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="link" class="h-3.5 w-3.5" /> {{ tx('Integrations') }}
        </span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('SEO integrations for Shopify, Wix, WordPress and more') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {{ tx('No migration needed. Connect your blog in a few minutes with a key from your store. We show you every step.') }}
        </p>
        <PageText tag="p" class="mx-auto mt-3 max-w-2xl text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[How automated article publishing works](/how-it-works)')" />
      </div>
    </section>

    <section class="border-b border-border/70 px-4 py-10">
      <div class="mx-auto max-w-3xl text-center">
        <h2 class="text-xl font-extrabold sm:text-2xl">{{ tx('Who this is for') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('Small businesses that already sell on Shopify, Wix or WordPress and want SEO and GEO articles on their blog without hiring a developer — plus owners on other platforms who can paste a finished article.') }}
        </p>
        <ul class="mt-6 flex flex-wrap justify-center gap-2 text-xs font-bold text-muted-foreground">
          <li class="rounded-full bg-white px-3 py-1.5 shadow-soft">{{ tx('Publish with a key: Shopify, Wix, WordPress') }}</li>
          <li class="rounded-full bg-white px-3 py-1.5 shadow-soft">{{ tx('Copy and paste: any other site') }}</li>
          <li class="rounded-full bg-white px-3 py-1.5 shadow-soft">{{ tx('Scan: every website') }}</li>
        </ul>
      </div>
    </section>

    <section class="px-4 py-16">
      <div class="mx-auto grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="item in integrations" :key="item.name" class="flex flex-col rounded-3xl border border-border bg-white p-6 shadow-soft">
          <div class="flex items-center justify-between">
            <PlatformLogo v-if="item.logo" :platform="item.logo" class="h-10 w-10 rounded-2xl" />
            <span v-else class="grid h-10 w-10 place-items-center rounded-2xl text-sm font-extrabold text-white" :style="{ backgroundColor: item.color }">
              {{ item.name.slice(0, 2).toUpperCase() }}
            </span>
            <span class="rounded-full px-2.5 py-1 text-[11px] font-bold" :class="item.badge === soon ? 'bg-amber-100 text-amber-800' : item.badge === beta ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-muted-foreground'">{{ tx(item.badge) }}</span>
          </div>
          <h2 class="mt-4 text-lg font-extrabold">{{ tx(item.name) }}</h2>
          <p class="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{{ tx(item.desc) }}</p>
          <NuxtLinkLocale :to="item.guide" class="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
            {{ tx('Read setup guide') }} <AppIcon name="arrow" class="h-3.5 w-3.5" />
          </NuxtLinkLocale>
        </div>
      </div>
    </section>

    <!-- How we work with each platform. A table from the md width up; below it each row is a block of its own, with the
         column's name above each value, so nothing scrolls sideways on a phone. -->
    <section class="px-4 pb-16">
      <div class="mx-auto max-w-6xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('How we work with each platform') }}</h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx('Every website gets the same full scan and the same AI articles. What changes is where your fixes go and how articles reach your site.') }}</p>
        <div class="mt-8 overflow-hidden rounded-3xl border border-border bg-white shadow-soft">
          <table class="block w-full border-collapse text-left md:table">
            <thead class="hidden md:table-header-group">
              <tr class="bg-muted/50 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <th scope="col" class="w-60 p-4 lg:px-5">{{ tx('Platform') }}</th>
                <th v-for="column in platformColumns" :key="column" scope="col" class="p-4 lg:px-5">{{ tx(column) }}</th>
              </tr>
            </thead>
            <tbody class="block md:table-row-group">
              <tr v-for="row in platformRows" :key="row.name" class="block border-t border-border p-5 first:border-t-0 md:table-row md:p-0 md:first:border-t">
                <th scope="row" class="block md:table-cell md:p-4 md:align-top lg:px-5">
                  <span class="flex items-center gap-3">
                    <PlatformLogo v-if="row.logo" :platform="row.logo" class="h-9 w-9 rounded-xl" />
                    <span v-else class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold text-white" :style="{ backgroundColor: row.color }">{{ row.name.slice(0, 2).toUpperCase() }}</span>
                    <span class="min-w-0">
                      <span class="block text-[15px] font-extrabold leading-snug">{{ tx(row.name) }}</span>
                      <span v-if="row.badge" class="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold" :class="row.badge === soon ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'">{{ tx(row.badge) }}</span>
                    </span>
                  </span>
                </th>
                <td v-for="(cell, i) in [row.scan, row.articles, row.connect]" :key="i" class="mt-4 block text-sm leading-relaxed text-zinc-600 md:mt-0 md:table-cell md:p-4 md:align-top lg:px-5">
                  <span class="mb-0.5 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground md:hidden">{{ tx(platformColumns[i]!) }}</span>
                  {{ tx(cell.text, cell.values) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Integrations questions') }}</h2>
        <div class="mt-8 space-y-4">
          <div v-for="f in faqs" :key="f.q" class="rounded-2xl border border-border bg-cream/60 p-5">
            <h3 class="font-bold">{{ tx(f.q) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(f.a) }}</p>
          </div>
        </div>
      </div>
    </section>

    <PageCta>
      <template #above>
        <!-- Extended empty space with two still upper-body mascots (builder and doctor) ready to work above the closing box. -->
        <div class="mx-auto mt-16 flex max-w-4xl items-end justify-center gap-4 px-2 sm:mt-24 sm:gap-12 lg:gap-16 print:hidden">
          <div class="mascot-mega pointer-events-none relative aspect-[658/910] w-36 select-none [clip-path:inset(-40px_-40px_0_-40px)] sm:w-56 md:w-64 lg:w-72" aria-hidden="true">
            <MascotPicture look="builder" sizes="(min-width: 1024px) 288px, (min-width: 768px) 256px, (min-width: 640px) 224px, 144px" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_8px_16px_rgb(76_53_150_/_0.18))]" />
          </div>
          <div class="mascot-mega pointer-events-none relative aspect-[650/968] w-36 select-none [clip-path:inset(-40px_-40px_0_-40px)] sm:w-56 md:w-64 lg:w-72" aria-hidden="true">
            <MascotPicture look="doctor" sizes="(min-width: 1024px) 288px, (min-width: 768px) 256px, (min-width: 640px) 224px, 144px" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_8px_16px_rgb(76_53_150_/_0.18))]" />
          </div>
        </div>
      </template>
    </PageCta>
  </main>
</template>
