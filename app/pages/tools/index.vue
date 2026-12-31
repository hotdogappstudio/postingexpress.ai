<script setup lang="ts">
const site = useSiteUrl()
const tools = [
  { to: '/tools/robots-checker', icon: 'shield', title: phrase('AI crawler robots.txt checker'), body: phrase('See in seconds whether GPTBot, ClaudeBot, PerplexityBot, Google-Extended and 12 other crawlers are allowed to read your site, and whether you have an llms.txt.') },
  { to: '/tools/schema-generator', icon: 'list', title: phrase('Schema markup generator'), body: phrase('Fill in a short form and get ready-to-paste JSON-LD for your business, FAQ page, article or product, so search engines and AI assistants read your facts correctly.') },
  { to: '/tools/llms-txt-generator', icon: 'news', title: phrase('llms.txt generator'), body: phrase('Build an llms.txt file: a clean, plain-text map of your most important pages for AI assistants.') },
  { to: '/tools/internal-link-tools', icon: 'link', title: phrase('Internal link tools'), body: phrase('This free SEO tool lets you discover which pages on your website can host internal links pointing to your target page/URL within your site\'s content.') }
]
const outcomes = [
  phrase('Know which AI crawlers can read your site'),
  phrase('Paste correct schema so assistants quote your facts'),
  phrase('Give AI a clean map of your best pages'),
  phrase('Find internal link opportunities on your own site')
]
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/tools',
  jsonLd: [breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Free tools', path: '/tools' }])]
})
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Free · no sign-up') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Free {mark} tools')"><template #mark><span class="squiggle">{{ tx('SEO & GEO') }}</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('Small tools that fix the basics AI assistants and search engines look for first.') }}</p>
      </div>
    </section>

    <section class="border-b border-border/70 px-4 py-10">
      <div class="mx-auto max-w-3xl text-center">
        <h2 class="text-xl font-extrabold sm:text-2xl">{{ tx('Who this is for') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('Website owners and marketers who want a quick check or a ready-to-paste fix for robots.txt, schema, llms.txt or internal links — without signing up.') }}
        </p>
        <ul class="mt-6 grid gap-2 text-left text-sm font-medium sm:grid-cols-2">
          <li v-for="line in outcomes" :key="line" class="flex items-start gap-2 rounded-2xl border border-border bg-white p-3 shadow-soft">
            <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{{ tx(line) }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('What each tool does') }}</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NuxtLinkLocale v-for="t in tools" :key="t.to" :to="t.to" class="group rounded-3xl border border-border bg-white p-6 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-soft">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="t.icon" class="h-5 w-5" /></span>
            <h3 class="mt-4 text-lg font-extrabold group-hover:text-primary">{{ tx(t.title) }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ tx(t.body) }}</p>
          </NuxtLinkLocale>
        </div>
      </div>
      <PageText tag="p" class="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground" link="font-semibold text-primary underline" :text="tx('New to this? Read [which AI crawlers to allow](/learn/ai-crawlers-robots-txt), [the schema markup guide](/learn/schema-markup-guide) and [what llms.txt does](/learn/llms-txt-explained) first.')" />
      <PageText tag="p" class="mx-auto mt-3 max-w-2xl text-center text-sm text-muted-foreground" link="font-semibold text-primary underline" :text="tx('Want these fixes written for your own pages? The [sample SEO and GEO report](/results) shows what a full scan gives you, and [plans and pricing](/pricing) shows what each plan includes.')" />
    </section>
    <PageCta :eyebrow="tx('Want the full picture?')" :title="tx('These tools check one thing each')" :body="tx('A free PostingExpress.ai check scans your whole site for SEO and AI-visibility problems and shows you what to fix first.')" :ctaLabel="tx('Run the full free check')">
      <template #above>
        <!-- Extended empty space with a still mega upper-body mascot wearing a vintage one-eye monocle (almost half the box width, centered), showing down past the chest badge and magnifying glass. -->
        <div class="mascot-mega pointer-events-none relative mx-auto mt-10 aspect-[654/894] w-[48%] select-none [clip-path:inset(-40px_-40px_0_-40px)] sm:mt-16 sm:w-[46%] print:hidden" aria-hidden="true">
          <MascotPicture look="monocle" sizes="(min-width: 1024px) 470px, 48vw" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
        </div>
      </template>
    </PageCta>
  </main>
</template>
