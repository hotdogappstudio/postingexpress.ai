<script setup lang="ts">
/**
 * "People often visit these pages next": four cards just above the footer of every public page (app/layouts/default.vue).
 * A visitor who reaches the end of a page is offered the pages that explain the product without opening the menu,
 * which is folded away on a phone.
 *
 * The list is in the order the pages are offered. The page being read is left out, so there are always four others:
 * on "How it works" the cards are Results, Customer reviews, Pricing and Integrations.
 */
const pages = [
  { to: '/how-it-works', icon: 'bolt', name: phrase('How it works'), about: phrase('Three simple steps, from your first check to articles on autopilot.') },
  { to: '/results', icon: 'report', name: phrase('Results'), about: phrase('The dashboard and a sample report, before you start.') },
  { to: '/customer-stories', icon: 'star', name: phrase('Customer reviews'), about: phrase('Reviews written by our customers themselves.') },
  { to: '/pricing', icon: 'tag', name: phrase('Pricing'), about: phrase('Three plans. Every one starts with a 7-day free trial.') },
  { to: '/integrations', icon: 'link', name: phrase('Integrations'), about: phrase('Publish articles to your Shopify, Wix or WordPress blog.') },
  { to: '/languages', icon: 'globe', name: phrase('Languages'), about: phrase('Sample articles in the languages we write in.') }
]

const route = useRoute()
// "/jp/pricing" and "/pricing/" are the Pricing page too.
const current = computed(() => cleanPagePath(pathWithoutLanguage(route.path)))
// Once the product is sold in modules (SEO & GEO Scan, AI Content), the Pricing card says so instead of "Three plans".
const modules = useModuleSales()
const MODULE_ABOUT: Record<string, string> = { '/pricing': phrase('Pick SEO & GEO Scan, AI Content or both. Start with a 7-day free trial.') }
const shown = computed(() => pages.filter(p => p.to !== current.value && !seoPageClosed(p.to)).slice(0, 4).map(p => (modules.value && MODULE_ABOUT[p.to] ? { ...p, about: MODULE_ABOUT[p.to]! } : p)))
</script>

<template>
  <section class="border-t border-border/70 bg-white px-4 py-12 sm:py-14" aria-labelledby="next-pages-title">
    <div class="mx-auto max-w-6xl">
      <h2 id="next-pages-title" class="text-center text-xl font-extrabold tracking-tight sm:text-2xl">{{ tx('People often visit these pages next') }}</h2>
      <!-- A phone shows four rows (icon, then words); a wide screen four cards side by side. -->
      <ul class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="p in shown" :key="p.to">
          <NuxtLinkLocale :to="p.to" class="group flex h-full items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/40 lg:flex-col lg:items-start lg:p-5">
            <span class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="p.icon" class="h-5 w-5" /></span>
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-1.5 text-sm font-extrabold group-hover:text-primary sm:text-base">{{ tx(p.name) }}<AppIcon name="arrow" class="h-3.5 w-3.5 shrink-0 text-primary transition group-hover:translate-x-0.5" /></span>
              <span class="mt-0.5 block text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{{ tx(p.about) }}</span>
            </span>
          </NuxtLinkLocale>
        </li>
      </ul>
    </div>
  </section>
</template>
