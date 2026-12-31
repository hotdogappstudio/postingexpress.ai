<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
const faqs = [
  { q: phrase('Which languages can PostingExpress.ai write in?'), a: phrase('Choose from English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Thai, Vietnamese, Indonesian, Malay and Filipino.') },
  { q: phrase('Is it just translation?'), a: phrase('No. Each post is written again for the people in that market, in the tone and words they use. The facts about your product stay the same.') },
  { q: phrase('Can one brand post in several languages?'), a: phrase('Yes. Add a market for each country you sell to. One idea then becomes a post for each of them.') },
  { q: phrase('What if I cannot read the language?'), a: phrase('Please ask someone who can to read the post before you approve it. AI can make mistakes in any language.') }
]
useSeoPage({
  path: '/languages',
  jsonLd: () => [faqLd(faqs.map(f => ({ q: tx(f.q), a: tx(f.a) })))]
})

const selectedCode = ref(languages[0]!.code)
const selected = computed(() => languages.find(l => l.code === selectedCode.value) || languages[0]!)

// Intentional two-language chat between the two mascots above the closing box: English on the left, Japanese reply on the right.
const mascotChat = {
  en: 'Is the post for Japan ready?',
  jp: 'できたよ！投稿する前に、いっしょに確認しよう。'
}

const local = [
  { icon: 'chat', title: phrase('The right tone'), body: phrase('Friendly in one market, more polite in another. You choose for each one.') },
  { icon: 'pen', title: phrase('Words people really use'), body: phrase('Written for the people who read it, not word for word from English.') },
  { icon: 'shield', title: phrase('The same facts everywhere'), body: phrase('Your product, price and offer stay the same in every language.') }
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="globe" class="h-3.5 w-3.5" /> {{ tx('{count} language options', { count: languages.length.toLocaleString(uiTag()) }) }}
        </span>
        <h1 class="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Social media posts in your customers\' language') }}</h1>
        <p class="mx-auto mt-4 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg">{{ tx('One idea, written again for each market in Asia, so it sounds local.') }}</p>
      </div>
    </section>

    <section class="px-4 py-16">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('See the same post in each language') }}</h2>
        <TextParts tag="p" class="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-muted-foreground sm:text-base" :text="tx('The idea: {idea}')">
          <template #idea><b class="text-foreground">{{ tx('Order a bouquet before noon and get it the same day.') }}</b></template>
        </TextParts>

        <div class="mt-8 flex flex-wrap justify-center gap-2">
          <button
            v-for="l in languages"
            :key="l.code"
            type="button"
            :lang="l.code"
            :aria-pressed="selectedCode === l.code"
            class="rounded-full border px-4 py-2 text-sm font-bold transition"
            :class="selectedCode === l.code ? 'border-primary bg-primary text-white shadow-pop' : 'border-border bg-white text-foreground hover:bg-secondary'"
            @click="selectedCode = l.code"
          >
            {{ l.native }}
          </button>
        </div>

        <div class="mx-auto mt-8 grid max-w-4xl overflow-hidden rounded-3xl border border-border bg-white shadow-soft sm:grid-cols-2" role="region" :aria-label="tx('Sample post')">
          <SitePicture spot="home-photo-article-cover" sizes="(min-width: 640px) 448px, 100vw" class="h-56 w-full object-cover sm:h-full sm:min-h-72" />
          <div class="flex flex-col p-6 sm:p-8">
            <p class="text-xs font-bold uppercase tracking-wider text-primary">{{ tx(selected.english) }}</p>
            <p class="mt-1 text-2xl font-extrabold" :lang="selected.code">{{ selected.native }}</p>
            <p class="mt-5 flex-1 text-lg leading-relaxed" :lang="selected.code">{{ selected.post }}</p>
            <p class="mt-6 text-sm text-muted-foreground">{{ tx('An example, not a post by a real customer.') }}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="border-t border-border/70 px-4 py-16">
      <div class="mx-auto max-w-5xl">
        <h2 class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('Local, not translated') }}</h2>
        <ul class="mt-8 grid gap-4 sm:grid-cols-3">
          <li v-for="p in local" :key="p.title" class="rounded-3xl border border-border bg-white p-6 shadow-soft">
            <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="p.icon" class="h-5 w-5" /></span>
            <h3 class="mt-4 font-extrabold">{{ tx(p.title) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(p.body) }}</p>
          </li>
        </ul>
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
