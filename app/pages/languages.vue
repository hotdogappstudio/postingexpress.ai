<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
const faqs = [
  { q: phrase('Which languages can PostingExpress.ai write in?'), a: phrase('Choose from English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Thai, Vietnamese, Indonesian, Malay and Filipino.') },
  { q: phrase('Is it translation or writing in that language?'), a: phrase('Writing in that language. PostingExpress.ai aims for local tone and idioms, not a word-for-word translation of an English draft.') },
  { q: phrase('Who is this page for?'), a: phrase('Small businesses whose customers search and ask AI in Asian languages — flower shops, cafés, online stores and local brands across Asia.') },
  { q: phrase('Can I publish in more than one language?'), a: phrase('Yes. Multi-language blogs are supported. You choose the language for each article from your dashboard.') }
]
useSeoPage({
  path: '/languages',
  jsonLd: () => [faqLd(faqs.map(f => ({ q: tx(f.q), a: tx(f.a) })))]
})

const selectedCode = ref(languages[0]!.code)
const selected = computed(() => languages.find(l => l.code === selectedCode.value) || languages[0]!)

// Intentional two-language chat between the two mascots above the closing box: English on the left, Japanese reply on the right.
const mascotChat = {
  en: "How's the SEO scores today?",
  jp: 'ねえ、うちのサイトのSEOスコア、前より順位が上がったよ！'
}

const forWho = [
  phrase('Shop owners whose customers search in Chinese, Japanese, Korean and more'),
  phrase('Brands that need local tone, not machine-translated English'),
  phrase('Anyone publishing a blog on Shopify, Wix or WordPress in Asia')
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="globe" class="h-3.5 w-3.5" /> {{ tx('{count} language options', { count: languages.length.toLocaleString(uiTag()) }) }}
        </span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('SEO articles in your customers\' language') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {{ tx('Most SEO tools only work well in English. PostingExpress.ai is tuned for Asian markets.') }}
        </p>
        <!-- The Traditional Chinese site starts at /zh-tw, which is a language address rather than a page path. -->
        <p class="mt-3 text-sm"><NuxtLink to="/zh-tw" class="font-bold text-primary underline underline-offset-2">{{ tx('Explore the Traditional Chinese version') }}</NuxtLink></p>
      </div>
    </section>

    <section class="px-4 py-14">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Who this is for') }}</h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('PostingExpress.ai writes SEO and GEO articles that sound local in the languages your customers actually use — so Google and AI assistants can recommend you in those languages too.') }}
        </p>
        <ul class="mt-8 space-y-3">
          <li v-for="line in forWho" :key="line" class="flex items-start gap-2.5 rounded-2xl border border-border bg-white p-4 text-sm font-medium shadow-soft">
            <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{{ tx(line) }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="border-t border-border/70 bg-white px-4 py-16">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('See a sample article in each language') }}</h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-muted-foreground sm:text-base">
          {{ tx('Pick a language below. The flower-shop story is only an example of tone and keywords — not a page about florists, and not a real customer site.') }}
        </p>

        <div class="mt-8 flex flex-wrap justify-center gap-2">
          <button
            v-for="l in languages"
            :key="l.code"
            type="button"
            class="rounded-full border px-4 py-2 text-sm font-bold transition"
            :class="selectedCode === l.code ? 'border-primary bg-primary text-white shadow-pop' : 'border-border bg-white text-foreground hover:bg-secondary'"
            @click="selectedCode = l.code"
          >
            {{ l.native }}
          </button>
        </div>

        <div class="mt-8 rounded-3xl border border-border bg-cream/60 p-7 shadow-soft sm:p-10" role="region" :aria-label="tx('Sample article preview')">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-primary">{{ tx(selected.english) }}</p>
              <p class="text-2xl font-extrabold">{{ selected.native }} · {{ selected.hello }}</p>
            </div>
            <span class="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{{ tx('Example only — sample article') }}</span>
          </div>
          <p class="mt-6 text-xl font-extrabold sm:text-2xl">{{ selected.title }}</p>
          <p class="mt-3 text-base leading-relaxed text-muted-foreground">{{ selected.body }}</p>
          <div class="mt-6 flex flex-wrap gap-2 text-xs font-semibold text-muted-foreground">
            <span class="rounded-full bg-muted px-3 py-1">{{ tx('Local keyword research') }}</span>
            <span class="rounded-full bg-muted px-3 py-1">{{ tx('Native tone & idioms') }}</span>
            <span class="rounded-full bg-muted px-3 py-1">{{ tx('Multi-language blogs supported') }}</span>
          </div>
        </div>

        <div class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="l in languages" :key="l.code" class="rounded-2xl border border-border bg-white p-5">
            <p class="text-lg font-extrabold">{{ l.native }}</p>
            <p class="text-xs font-semibold text-muted-foreground">{{ tx(l.english) }}</p>
            <p class="mt-2 text-[11px] font-bold uppercase tracking-wide text-primary">{{ tx('Sample title') }}</p>
            <p class="mt-1 line-clamp-2 text-sm text-muted-foreground">{{ l.title }}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 px-4 py-16">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Frequently asked questions about languages') }}</h2>
        <div class="mt-8 space-y-4">
          <div v-for="f in faqs" :key="f.q" class="rounded-2xl border border-border bg-white p-5 shadow-soft">
            <h3 class="font-bold">{{ tx(f.q) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(f.a) }}</p>
          </div>
        </div>
      </div>
    </section>

    <PageCta>
      <template #above>
        <!-- Extended empty space with two upper-body mascots leaning toward each other and chatting in English and Japanese. -->
        <div class="mx-auto mt-12 grid max-w-4xl grid-cols-2 items-end gap-3 px-1 sm:mt-20 sm:gap-10 sm:px-6 print:hidden">
          <!-- Left mascot: English -->
          <div class="flex flex-col items-center">
            <div lang="en" class="relative mb-4 max-w-[16rem] rounded-2xl border border-border bg-white px-3.5 py-2.5 text-center text-xs font-bold leading-snug text-foreground shadow-soft sm:mb-5 sm:max-w-xs sm:rounded-3xl sm:px-5 sm:py-3.5 sm:text-base">
              <span class="mb-1 inline-block rounded-full bg-secondary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-primary">English</span>
              <p>{{ mascotChat.en }}</p>
              <span class="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-b border-r border-border bg-white" aria-hidden="true" />
            </div>
            <div class="mascot-mega pointer-events-none relative aspect-[734/948] w-28 select-none [clip-path:inset(-40px_-96px_0_-96px)] sm:w-48 md:w-56 lg:w-64" aria-hidden="true">
              <MascotPicture sizes="(min-width: 1024px) 256px, (min-width: 640px) 192px, 112px" class="absolute inset-x-0 top-0 h-auto w-full origin-bottom rotate-[7deg] [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
            </div>
          </div>

          <!-- Right mascot: Japanese reply -->
          <div class="flex flex-col items-center">
            <div lang="ja" class="relative mb-4 max-w-[16rem] rounded-2xl border border-primary/25 bg-secondary px-3.5 py-2.5 text-center text-xs font-bold leading-snug text-foreground shadow-soft sm:mb-5 sm:max-w-xs sm:rounded-3xl sm:px-5 sm:py-3.5 sm:text-base">
              <span class="mb-1 inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-primary">日本語</span>
              <p>{{ mascotChat.jp }}</p>
              <span class="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-b border-r border-primary/25 bg-secondary" aria-hidden="true" />
            </div>
            <div class="mascot-mega pointer-events-none relative aspect-[734/948] w-28 select-none [clip-path:inset(-40px_-96px_0_-96px)] sm:w-48 md:w-56 lg:w-64" aria-hidden="true">
              <MascotPicture sizes="(min-width: 1024px) 256px, (min-width: 640px) 192px, 112px" class="absolute inset-x-0 top-0 h-auto w-full origin-bottom -rotate-[7deg] [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
            </div>
          </div>
        </div>
      </template>
    </PageCta>
  </main>
</template>
