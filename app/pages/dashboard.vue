<script setup lang="ts">
useSeoMeta({
  title: tx('Dashboard — PostingExpress.ai'),
  description: tx('A calm, plain-English dashboard showing your Google visitors, AI mentions, published articles, backlinks, and ready-to-paste fixes.')
})

// The open tab is remembered by its English label, whatever language the tabs are shown in.
const activeTab = ref('Overview')
const tabs = [
  { label: phrase('Overview'), icon: 'home', desc: phrase('See Google visitors, AI recommendations, and weekly growth at a glance.') },
  { label: phrase('Articles'), icon: 'pen', desc: phrase('Review upcoming drafts, edit tone, or let PostingExpress.ai auto-publish every week.') },
  { label: phrase('AI mentions'), icon: 'sparkle', desc: phrase('Track how often ChatGPT, Gemini, Perplexity, and DeepSeek recommend your business.') },
  { label: phrase('Backlinks'), icon: 'link', desc: phrase('See how many sites link to you, and which ones matter most.') },
  { label: phrase('To-do list'), icon: 'list', desc: phrase('Simple, jargon-free fixes. Meta tags and image alt text come written for you, ready to paste.') }
]

const stats = [
  { label: phrase('Google visitors (30d)'), value: '12,480', delta: '+34%', color: 'text-emerald-700 bg-emerald-100' },
  { label: phrase('AI recommendations'), value: '418', delta: '+62%', color: 'text-primary bg-secondary' },
  { label: phrase('Articles published'), value: '24', delta: phrase('On autopilot'), color: 'text-amber-800 bg-amber-100' },
  { label: phrase('Trusted backlinks'), value: '39', delta: phrase('+7 this month'), color: 'text-sky-700 bg-sky-100' }
]
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-4xl text-center">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-1 text-xs font-bold text-primary">
          <AppIcon name="chart" class="h-3.5 w-3.5" /> {{ tx('The PostingExpress.ai Dashboard') }}
        </span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Everything you need, {mark}')"><template #mark><span class="squiggle">{{ tx('zero jargon') }}</span></template></TextParts>
        <p class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {{ tx('Built for busy business owners — not SEO analysts. Check your progress in 30 seconds over morning coffee.') }}
        </p>
      </div>
    </section>

    <section class="px-4 py-16">
      <div class="mx-auto max-w-5xl rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-8">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div class="flex items-center gap-2">
            <span class="h-3 w-3 rounded-full bg-rose-400" />
            <span class="h-3 w-3 rounded-full bg-amber-400" />
            <span class="h-3 w-3 rounded-full bg-emerald-400" />
            <span class="ml-2 text-xs font-bold text-muted-foreground">app.postingexpress.ai · bloomandco.hk</span>
          </div>
          <span class="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{{ tx('Autopilot ON') }}</span>
        </div>

        <div class="mt-6 grid gap-6 lg:grid-cols-12">
          <div class="space-y-1.5 lg:col-span-3">
            <button
              v-for="t in tabs"
              :key="t.label"
              type="button"
              class="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition"
              :class="activeTab === t.label ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-secondary'"
              @click="activeTab = t.label"
            >
              <AppIcon :name="t.icon" class="h-4 w-4" />
              {{ tx(t.label) }}
            </button>
          </div>

          <div class="lg:col-span-9">
            <div class="grid gap-4 sm:grid-cols-2">
              <div v-for="s in stats" :key="s.label" class="rounded-2xl border border-border bg-cream/60 p-4">
                <p class="text-xs font-semibold text-muted-foreground">{{ tx(s.label) }}</p>
                <div class="mt-2 flex items-baseline justify-between">
                  <span class="text-2xl font-extrabold">{{ s.value }}</span>
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" :class="s.color">{{ tx(s.delta) }}</span>
                </div>
              </div>
            </div>

            <div class="mt-5 rounded-2xl border border-border bg-muted/40 p-5">
              <p class="text-xs font-bold uppercase tracking-wider text-primary">{{ tx(activeTab) }}</p>
              <p class="mt-1.5 text-sm leading-relaxed text-foreground">
                {{ tx(tabs.find(t => t.label === activeTab)?.desc ?? '') }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <PageCta />
  </main>
</template>
