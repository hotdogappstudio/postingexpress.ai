<script setup lang="ts">
import type { InternalLinkCandidate, InternalLinkMatch } from '#shared/utils/internalLinkFind'

interface FindResult {
  keyword: string
  targetUrl: string
  host: string
  pagesChecked: number
  candidates: InternalLinkCandidate[]
}

const site = useSiteUrl()
const faq = [
  { q: phrase('What is an internal link?'), a: phrase('An internal link is a link from one page on your website to another page on the same website. Search engines and AI assistants use these links to understand which pages matter and how topics connect.') },
  { q: phrase('How does this tool choose the pages?'), a: phrase('It opens pages on the same website as your target URL, then ranks the ones that already mention your keyword in the title, a heading, the meta description or the body text. Pages that do not mention the keyword are left out.') },
  { q: phrase('Should I add a link on every page it lists?'), a: phrase('No. Pick pages where a link helps the reader next. Prefer a natural sentence that uses your keyword (or a close phrase) as the clickable text, and skip pages that already link to the target.') },
  { q: phrase('Is this tool free?'), a: phrase('Yes. It only reads public pages on the website you enter, and it does not store the result.') }
]
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/tools/internal-link-tools',
  jsonLd: [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Internal link tools', url: `${site}/tools/internal-link-tools`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Free tools', path: '/tools' }, { name: 'Internal link tools', path: '/tools/internal-link-tools' }]),
    faqLd(faq)
  ]
})

const keyword = ref('')
const url = ref('')
const loading = ref(false)
const error = ref('')
const result = ref<FindResult | null>(null)

const matchLabel: Record<InternalLinkMatch, string> = {
  title: phrase('Title'),
  heading: phrase('Heading'),
  description: phrase('Description'),
  content: phrase('Content')
}

const steps = [
  phrase('Insert the target keyword.'),
  phrase('Input the target URL.'),
  phrase('Click "Find" to receive a list of valuable pages for internal linking.')
]

// Written here and not in the page below: a sentence with a " in it cannot sit inside a page attribute.
const lookFor = computed(() => tx('The best internal link sits on a page that already talks about the same topic as your target page. Readers expect the link, and search engines see a clear topic connection. Prefer pages that do **not** already link to the target, and use descriptive anchor text instead of "click here".'))

async function find() {
  error.value = ''
  result.value = null
  loading.value = true
  try {
    result.value = await $fetch<FindResult>('/api/tools/internal-link-find', {
      method: 'POST',
      body: { keyword: keyword.value, url: url.value }
    })
  } catch (e) {
    error.value = (e as { data?: { message?: string } }).data?.message ?? tx('Something went wrong. Please try again.')
  } finally {
    loading.value = false
  }
}

const input = 'h-12 w-full rounded-full border border-border bg-white px-5 text-sm shadow-soft outline-none focus:border-primary'
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <NuxtLinkLocale to="/tools" class="text-xs font-bold text-primary">{{ tx('Free tools') }}</NuxtLinkLocale>
        <TextParts tag="h1" class="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Internal link {mark}')"><template #mark><span class="squiggle">{{ tx('tools') }}</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('This free SEO tool lets you discover which pages on your website can host internal links pointing to your target page/URL within your site\'s content.') }}</p>
        <form class="mx-auto mt-7 max-w-xl space-y-3 text-left" @submit.prevent="find">
          <div>
            <label class="mb-1.5 block text-sm font-bold" for="keyword">{{ tx('Target keyword') }}</label>
            <input id="keyword" v-model="keyword" type="text" required maxlength="120" :placeholder="tx('best running shoes')" :class="input">
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-bold" for="target-url">{{ tx('Target URL') }}</label>
            <input id="target-url" v-model="url" type="text" required maxlength="500" placeholder="https://yourshop.com/blog/best-running-shoes" :class="input">
          </div>
          <button type="submit" :disabled="loading" class="h-12 w-full rounded-full bg-primary px-7 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5 disabled:opacity-60 sm:w-auto">{{ loading ? tx('Finding...') : tx('Find') }}</button>
        </form>
        <p v-if="error" class="mt-3 text-sm font-semibold text-rose-600" role="alert">{{ error }}</p>
      </div>
    </section>

    <section v-if="result" class="px-4 py-12">
      <div class="mx-auto max-w-5xl">
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('Pages checked') }}</p>
            <p class="mt-1 text-3xl font-extrabold">{{ result.pagesChecked }}</p>
            <p class="mt-1 text-xs text-muted-foreground">{{ tx('Public pages we could open on {host}.', { host: result.host }) }}</p>
          </div>
          <div class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('Good link hosts') }}</p>
            <p class="mt-1 text-3xl font-extrabold" :class="result.candidates.length ? 'text-emerald-600' : 'text-amber-600'">{{ result.candidates.length }}</p>
            <p class="mt-1 text-xs text-muted-foreground">{{ tx('Pages that already mention "{keyword}".', { keyword: result.keyword }) }}</p>
          </div>
          <div class="rounded-2xl border border-border bg-white p-5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('Suggested anchor') }}</p>
            <p class="mt-1 text-lg font-extrabold">{{ result.keyword }}</p>
            <p class="mt-1 text-xs text-muted-foreground">{{ tx('Use this (or a close phrase) as the clickable text.') }}</p>
          </div>
        </div>

        <div v-if="result.candidates.length" class="learn-table mt-6">
          <table>
            <thead>
              <tr>
                <th>{{ tx('Page') }}</th>
                <th>{{ tx('Why it fits') }}</th>
                <th>{{ tx('Already links?') }}</th>
                <th>{{ tx('Suggested anchor') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in result.candidates" :key="c.url">
                <td>
                  <a :href="c.url" target="_blank" rel="noopener noreferrer" class="font-bold text-primary underline">{{ c.title || c.path }}</a>
                  <span class="mt-1 block font-mono text-xs text-muted-foreground">{{ c.path }}</span>
                </td>
                <td>
                  <span v-for="m in c.matches" :key="m" class="mr-1 inline-block rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-primary">{{ tx(matchLabel[m]) }}</span>
                </td>
                <td>
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="c.alreadyLinks ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'">{{ c.alreadyLinks ? tx('Yes') : tx('No') }}</span>
                </td>
                <td class="text-sm font-semibold">{{ c.suggestedAnchor }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="mt-6 rounded-2xl border border-border bg-white p-5 text-sm text-muted-foreground">{{ tx('None of the pages we checked clearly mention "{keyword}". Try a shorter keyword, or check that the target URL is on a site with more public pages.', { keyword: result.keyword }) }}</p>

        <ScanCta :text="tx('This finds link opportunities on a sample of pages. Run the full scan for your site\'s SEO and AI visibility, with a to-do list of fixes.')" :button="tx('Run the full free check')" />
      </div>
    </section>

    <section class="px-4 pb-12" :class="result ? '' : 'pt-12'">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-2xl font-extrabold">{{ tx('How to use it') }}</h2>
        <ol class="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li v-for="(s, i) in steps" :key="i">{{ tx(s) }}</li>
        </ol>
        <h2 class="mt-10 text-2xl font-extrabold">{{ tx('What to look for') }}</h2>
        <div class="learn-prose mt-4">
          <PageText tag="p" bold="" :text="lookFor" />
          <PageText tag="p" link="" :text="tx('This tool reads a sample of your pages for one keyword. A [free website check](/free-check) looks at your whole site: broken links, page titles, and which keywords to target on which page.')" />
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
