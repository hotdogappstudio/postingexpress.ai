<script setup lang="ts">
import type { LearnArticleCard } from '~/utils/learn'
import { articleAuthorLd, EDITORIAL_LEAD } from '#shared/utils/editorial'

const route = useRoute()
// Whether the product is sold in modules (SEO & GEO Scan, AI Content): the closing box then uses its own words.
const modules = useModuleSales()
const slug = String(route.params.slug)
const path = `/learn/${slug}`

// The language of the address: /jp/learn/what-is-seo asks for the guide in Japanese.
const addressLanguage = useAddressLanguage().value

// A guide is either a file in content/learn, or one the team published from the admin area (Editor articles).
// The second kind comes from the server in the same shape, so everything below treats both alike. Both are shown
// in the address's language when they have a translation, and in English otherwise (app/composables/useLearnGuides.ts).
const { data: page } = await useAsyncData(`learn-${addressLanguage}-${slug}`, () => learnGuide(addressLanguage, slug))
if (!page.value) throw createError({ statusCode: 404, statusMessage: 'Article not found', fatal: true })

const article = page.value
// The language the guide is really written in: English when it has no translation in the address's language.
const translated = article.language !== UI_LANGUAGE_DEFAULT
const level = levelOf(article.level)!
const site = useSiteUrl()
// Where this language's pages start: https://www.seoexpress.ai/jp for a guide in Japanese.
const home = translated ? `${site}/${article.language}` : site

// Related articles listed in the frontmatter, and the next article in the first learning path this one belongs to.
// Both come from the one list of guides in the address's language.
const { data: around } = await useAsyncData(`learn-around-${addressLanguage}-${slug}`, async () => {
  const all = await learnCards(addressLanguage)
  const wanted = (article.related ?? []).map(s => `/learn/${s}`)
  const pathKey = article.paths?.[0]?.split(':')[0]
  const inPath = pathKey ? articlesInPath(all, pathKey) : []
  const n = inPath[inPath.findIndex(a => a.path === path) + 1]
  return {
    related: all.filter(a => wanted.includes(a.path)),
    next: n ? { title: n.title, path: n.path, pathTitle: LEARN_PATHS.find(p => p.key === pathKey)?.title } : null
  }
})
const related = computed(() => around.value?.related ?? [])
const next = computed(() => around.value?.next ?? null)

// Made from the guide itself. For a guide from content/learn, staff can change both in the admin area (Website → Pages).
// A guide that has no translation is the English guide inside a translated frame: the page then tells search engines
// that the English address is the real one (`englishOnly`). A translated guide is a page of its own, and search
// engines are told about it in every language (`everyLanguage`).
// The names below are looked up here, while the page is set up: later, when the page's <head> is put together, the
// server no longer knows the reader's language.
const names = translated
  ? { home: tx('Home'), learn: tx('Learn about SEO & GEO'), level: tx(level.label), topic: tx(topicLabel(article.topic)) }
  : { home: 'Home', learn: 'Learn about SEO & GEO', level: level.label, topic: topicLabel(article.topic) }
useSeoPage({
  ...guideSeo(article),
  path,
  englishOnly: article.language !== addressLanguage,
  everyLanguage: article.everyLanguage,
  type: 'article',
  published: article.published,
  updated: article.updated,
  jsonLd: [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.title,
      description: article.description,
      ...(translated ? { inLanguage: uiLanguageTag(article.language) } : {}),
      datePublished: article.published,
      dateModified: article.updated,
      mainEntityOfPage: `${home}${path}`,
      author: articleAuthorLd(site),
      publisher: { '@type': 'Organization', '@id': organizationId(site), name: 'SEOExpress.ai', url: site },
      articleSection: names.topic,
      timeRequired: `PT${article.readMinutes}M`
    },
    breadcrumbLd(home, [
      { name: names.home, path: '' },
      { name: names.learn, path: '/learn' },
      { name: names.level, path: `/learn?level=${article.level}` },
      { name: article.title, path }
    ]),
    ...(article.faq?.length ? [faqLd(article.faq)] : [])
  ]
})

// Counts as read as soon as it is opened; the "Read" bubble then shows on its cards.
const { markRead } = useReadArticles()
onMounted(() => markRead(path))

const toc = computed(() => (article.body?.toc?.links ?? []) as { id: string; text: string }[])
const cta = computed(() => article.cta ?? { text: tx('Want to see how your own site does on this? Paste your link and get a free check.'), button: tx('Check my site free') })
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 pb-12 pt-10">
      <div class="mx-auto max-w-5xl">
        <nav :aria-label="tx('Breadcrumb')" class="text-xs font-semibold text-muted-foreground">
          <NuxtLinkLocale to="/" class="hover:text-primary">{{ tx('Home') }}</NuxtLinkLocale>
          <span class="mx-1.5">/</span>
          <NuxtLinkLocale to="/learn" class="hover:text-primary">{{ tx('Learn about SEO & GEO') }}</NuxtLinkLocale>
          <span class="mx-1.5">/</span>
          <NuxtLinkLocale :to="{ path: '/learn', query: { level: article.level } }" class="hover:text-primary">{{ tx(level.label) }}</NuxtLinkLocale>
        </nav>
        <div class="mt-5 flex flex-wrap items-center gap-2 text-xs font-bold">
          <span class="rounded-full px-3 py-1" :class="level.badge">{{ tx(level.label) }}</span>
          <span class="rounded-full bg-secondary px-3 py-1 text-primary">{{ tx(topicLabel(article.topic)) }}</span>
          <span class="text-muted-foreground">{{ tx('{minutes} min read', { minutes: article.readMinutes }) }}</span>
        </div>
        <h1 class="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight sm:text-5xl">{{ article.title }}</h1>
        <p class="mt-4 max-w-3xl text-base text-muted-foreground sm:text-lg">{{ article.description }}</p>
        <p class="mt-5 text-xs text-muted-foreground">
          <TextParts :text="tx('By {author}')">
            <template #author>
              <NuxtLinkLocale to="/about" class="font-semibold underline underline-offset-2 hover:text-primary">{{ EDITORIAL_LEAD.name }}</NuxtLinkLocale>
            </template>
          </TextParts>
          ·
          <NuxtLinkLocale to="/learn/how-we-test" class="font-semibold underline underline-offset-2 hover:text-primary">{{ tx('How we test') }}</NuxtLinkLocale>
          · {{ tx('Published {date}', { date: formatDate(article.published) }) }} · <TextParts :text="tx('Last updated {date}')"><template #date><time :datetime="article.updated">{{ formatDate(article.updated) }}</time></template></TextParts>
        </p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto grid max-w-5xl gap-10 lg:grid-cols-12">
        <aside v-if="toc.length" class="hidden lg:col-span-3 lg:block">
          <nav class="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-border bg-white p-5" :aria-label="tx('On this page')">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('On this page') }}</p>
            <ol class="mt-3 space-y-2 text-sm font-semibold text-muted-foreground">
              <li v-for="t in toc" :key="t.id"><a :href="`#${t.id}`" class="hover:text-primary">{{ t.text }}</a></li>
            </ol>
          </nav>
        </aside>

        <!-- min-w-0: without it a wide table makes the whole guide wider than a phone's screen, and the text is cut off. -->
        <article class="min-w-0" :class="toc.length ? 'lg:col-span-9' : 'lg:col-span-12'">
          <section class="rounded-3xl border border-primary/20 bg-secondary/70 p-6" aria-labelledby="takeaways">
            <h2 id="takeaways" class="text-sm font-extrabold uppercase tracking-wider text-primary">{{ tx('Key takeaways') }}</h2>
            <ul class="mt-3 space-y-2.5 text-sm font-medium leading-relaxed sm:text-[15px]">
              <li v-for="t in article.takeaways" :key="t" class="flex items-start gap-2.5">
                <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{{ t }}</span>
              </li>
            </ul>
          </section>

          <ContentRenderer :value="article" class="learn-prose mt-8" />

          <LearnPrimarySources v-if="article.topic === 'geo' || article.topic === 'seo'" />

          <section v-if="article.faq?.length" class="mt-12" aria-labelledby="faq">
            <h2 id="faq" class="text-2xl font-extrabold">{{ tx('Frequently asked questions') }}</h2>
            <div class="mt-4 space-y-3">
              <details v-for="f in article.faq" :key="f.q" class="group rounded-2xl border border-border bg-white p-5">
                <summary class="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                  {{ f.q }}<AppIcon name="chevron" class="h-4 w-4 shrink-0 text-primary transition group-open:rotate-180" />
                </summary>
                <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{{ f.a }}</p>
              </details>
            </div>
          </section>

          <ScanCta :text="cta.text" :button="cta.button" :to="article.cta?.to" />

          <NuxtLinkLocale v-if="next" :to="next.path" class="mt-2 flex items-center justify-between gap-4 rounded-2xl border border-border bg-white p-5 transition hover:border-primary">
            <span>
              <span class="block text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tx('Next in "{path}"', { path: next.pathTitle ? tx(next.pathTitle) : '' }) }}</span>
              <span class="mt-1 block font-extrabold">{{ next.title }}</span>
            </span>
            <AppIcon name="arrow" class="h-5 w-5 shrink-0 text-primary" />
          </NuxtLinkLocale>

          <section v-if="related?.length" class="mt-12" aria-labelledby="related">
            <h2 id="related" class="text-2xl font-extrabold">{{ tx('Keep learning') }}</h2>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <LearnCard v-for="r in (related as LearnArticleCard[])" :key="r.path" :article="r" />
            </div>
          </section>
        </article>
      </div>
    </section>

    <!-- Sold in modules, the words under the heading are PageCta's own: what a trial includes depends on what is picked. -->
    <PageCta v-if="modules" :eyebrow="tx('Put it into practice')" :title="tx('Let SEOExpress.ai do the work for you')" />
    <PageCta v-else :eyebrow="tx('Put it into practice')" :title="tx('Let SEOExpress.ai do the work for you')" :body="tx('Paste your website link and start your 7-day free trial: a health check, an article plan and an AI visibility score. $0 today, cancel anytime.')" />
  </main>
</template>
