<script setup lang="ts">
import type { CrawlerVerdict } from '#shared/utils/robotsCheck'

interface RobotsResult {
  domain: string
  robotsStatus: number
  found: boolean
  unreadable: boolean
  llmsTxt: boolean
  sitemaps: string[]
  verdicts: CrawlerVerdict[]
  raw: string
}

const site = useSiteUrl()
const faq = [
  { q: phrase('Should I block AI crawlers?'), a: phrase('It depends on what you want. If you want ChatGPT, Claude, Perplexity and Gemini to be able to recommend your business, allow the crawlers that find content for answers (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot). Crawlers that only collect content to train models (GPTBot, ClaudeBot, CCBot) are a separate choice: blocking them does not stop AI assistants from citing you in answers.') },
  { q: phrase('Does blocking Google-Extended remove me from Google Search?'), a: phrase('No. Google-Extended is a control token for Gemini and related AI uses of your content. Google Search, and the pages Google may show in AI Overviews, are crawled by Googlebot.') },
  { q: phrase('What if I have no robots.txt file?'), a: phrase('Then nothing is blocked and every crawler is allowed. A robots.txt is still worth adding so you can point crawlers to your sitemap and block private areas.') },
  { q: phrase('Is this tool free?'), a: phrase('Yes. It only downloads your public robots.txt file, and it does not store the result.') }
]
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/tools/robots-checker',
  jsonLd: [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'AI crawler robots.txt checker', url: `${site}/tools/robots-checker`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Free tools', path: '/tools' }, { name: 'AI crawler robots.txt checker', path: '/tools/robots-checker' }]),
    faqLd(faq)
  ]
})

const domain = ref('')
const loading = ref(false)
const error = ref('')
const result = ref<RobotsResult | null>(null)

async function check() {
  error.value = ''
  result.value = null
  loading.value = true
  try {
    result.value = await $fetch<RobotsResult>('/api/tools/robots-check', { query: { domain: domain.value } })
  } catch (e) {
    error.value = (e as { data?: { message?: string } }).data?.message ?? tx('Something went wrong. Please try again.')
  } finally {
    loading.value = false
  }
}

const answerBots = computed(() => result.value?.verdicts.filter(v => v.crawler.kind === 'answers') ?? [])
const answerAllowed = computed(() => answerBots.value.filter(v => v.allowed).length)
const kindLabel = { answers: phrase('Answers'), training: phrase('AI training'), search: phrase('Search') } as const
</script>

<template>
  <main>
    <section class="dots relative border-b border-border/70 px-4 py-14">
      <!-- The mascot looks over the line under this top part, beside the words. -->
      <MascotPeek class="bottom-0 right-4 w-14 sm:right-8 lg:right-6 lg:w-20" />
      <div class="mx-auto max-w-3xl text-center">
        <NuxtLinkLocale to="/tools" class="text-xs font-bold text-primary">{{ tx('Free tools') }}</NuxtLinkLocale>
        <TextParts tag="h1" class="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl" :text="tx('AI crawler {mark} checker')"><template #mark><span class="squiggle">robots.txt</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('Can ChatGPT, Claude, Perplexity and Gemini read your website? Find out in a few seconds.') }}</p>
        <ToolCiteLink path="/tools/robots-checker" />
        <form class="mx-auto mt-7 flex max-w-xl flex-col gap-2 sm:flex-row" @submit.prevent="check">
          <label class="sr-only" for="domain">{{ tx('Website address') }}</label>
          <input id="domain" v-model="domain" type="text" required placeholder="yourshop.com" class="h-12 flex-1 rounded-full border border-border bg-white px-5 text-sm shadow-soft outline-none focus:border-primary">
          <button type="submit" :disabled="loading" class="h-12 rounded-full bg-primary px-7 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5 disabled:opacity-60">{{ loading ? tx('Checking...') : tx('Check my site') }}</button>
        </form>
        <p v-if="error" class="mt-3 text-sm font-semibold text-rose-600" role="alert">{{ error }}</p>
      </div>
    </section>

    <section v-if="result" class="px-4 py-12">
      <div class="mx-auto max-w-5xl">
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('AI answer crawlers allowed') }}</p>
            <p class="mt-1 text-3xl font-extrabold" :class="answerAllowed === answerBots.length ? 'text-emerald-600' : 'text-amber-600'">{{ answerAllowed }} / {{ answerBots.length }}</p>
            <p class="mt-1 text-xs text-muted-foreground">{{ tx('These find sources to cite in AI answers.') }}</p>
          </div>
          <div class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('robots.txt file') }}</p>
            <p class="mt-1 text-lg font-extrabold">{{ result.found ? tx('Found') : result.unreadable ? tx('Server error') : tx('Not found') }}</p>
            <p class="mt-1 text-xs text-muted-foreground">{{ result.found ? `HTTP ${result.robotsStatus}` : result.unreadable ? tx('The server failed to return it. Crawlers may hold back until it works.') : tx('No file means nothing is blocked.') }}</p>
          </div>
          <div class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('llms.txt file') }}</p>
            <p class="mt-1 text-lg font-extrabold">{{ result.llmsTxt ? tx('Found') : tx('Not found') }}</p>
            <p class="mt-1 text-xs text-muted-foreground">
              <NuxtLinkLocale v-if="!result.llmsTxt" to="/tools/llms-txt-generator" class="font-semibold text-primary underline">{{ tx('Create one for free') }}</NuxtLinkLocale>
              <span v-else>{{ tx('A plain-text map for AI assistants.') }}</span>
            </p>
          </div>
        </div>

        <div class="learn-table mt-6">
          <table>
            <thead><tr><th>{{ tx('Crawler') }}</th><th>{{ tx('From') }}</th><th>{{ tx('Type') }}</th><th>{{ tx('Status on {domain}', { domain: result.domain }) }}</th><th>{{ tx('What it does') }}</th></tr></thead>
            <tbody>
              <tr v-for="v in result.verdicts" :key="v.crawler.token">
                <td class="font-mono text-xs font-bold">{{ v.crawler.token }}</td>
                <td>{{ v.crawler.operator }}</td>
                <td>{{ tx(kindLabel[v.crawler.kind]) }}</td>
                <td>
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="v.allowed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'">{{ v.allowed ? tx('Allowed') : tx('Blocked') }}</span>
                  <!-- The reason is put together by the server (shared/utils/robotsCheck.ts), in the visitor's language. -->
                  <span class="mt-1 block text-xs text-muted-foreground">{{ v.reason }}</span>
                </td>
                <td class="text-xs">{{ tx(v.crawler.use) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-3 text-xs text-muted-foreground">{{ tx('This checks the home page against the rules in your robots.txt. A robots.txt is a request that well-behaved crawlers follow; it is not a security lock.') }}</p>

        <div v-if="result.sitemaps.length" class="mt-6 rounded-2xl border border-border bg-white p-5">
          <p class="text-sm font-extrabold">{{ tx('Sitemaps listed') }}</p>
          <ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground"><li v-for="s in result.sitemaps" :key="s">{{ s }}</li></ul>
        </div>
        <details v-if="result.raw" class="mt-4 rounded-2xl border border-border bg-white p-5">
          <summary class="cursor-pointer text-sm font-extrabold">{{ tx('Show the robots.txt we read') }}</summary>
          <pre class="mt-3 overflow-x-auto rounded-xl bg-[#1f1b2e] p-4 text-xs leading-relaxed text-[#efeaff]">{{ result.raw }}</pre>
        </details>

        <ScanCta :text="tx('This was one check. Run the full scan for your site\'s SEO and AI visibility, with a to-do list of fixes.')" :button="tx('Run the full free check')" />
      </div>
    </section>

    <section class="px-4 pb-12" :class="result ? '' : 'pt-12'">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-2xl font-extrabold">{{ tx('What to look for') }}</h2>
        <div class="learn-prose mt-4">
          <PageText tag="p" bold="" :text="tx('Two kinds of AI crawler matter. **Answer crawlers** (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot) fetch your pages so an assistant can quote and link to you. If they are blocked, you are much less likely to be recommended. **Training crawlers** (GPTBot, ClaudeBot, CCBot, Google-Extended) collect content for building models, and allowing them is a separate decision about your content rather than about visibility today.')" />
          <TextParts tag="p" :text="tx('Read the full guide: {link}.')"><template #link><NuxtLinkLocale to="/learn/ai-crawlers-robots-txt">{{ tx('AI crawlers and robots.txt: which bots to allow') }}</NuxtLinkLocale></template></TextParts>
          <PageText tag="p" link="" :text="tx('This checker reads one file. A [free website check](/free-check) scores your whole site on 8 Google and 8 AI checks, and the [sample SEO and GEO report](/results) shows what you get back.')" />
        </div>
        <h2 class="mt-10 text-2xl font-extrabold">{{ tx('Frequently asked questions') }}</h2>
        <div class="mt-4 space-y-3">
          <details v-for="f in faq" :key="f.q" class="group rounded-2xl border border-border bg-white p-5">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">{{ tx(f.q) }}<AppIcon name="chevron" class="h-4 w-4 shrink-0 text-primary transition group-open:rotate-180" /></summary>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(f.a) }}</p>
          </details>
        </div>
      </div>
    </section>
  </main>
</template>
