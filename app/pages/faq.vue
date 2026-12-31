<script setup lang="ts">
import { faqText } from '#shared/pages/faq'

// The words of this page are written in shared/pages/faq.ts, and staff can change them in the admin area
// (Website → Pages → Text).
const { t, rows } = usePageText(faqText)
const groups = computed(() => [
  { id: 'start', title: t('startTitle'), items: rows<'q' | 'a'>('startFaqs') },
  { id: 'writing', title: t('writingTitle'), items: rows<'q' | 'a'>('writingFaqs') },
  { id: 'posting', title: t('postingTitle'), items: rows<'q' | 'a'>('postingFaqs') },
  { id: 'account', title: t('accountTitle'), items: rows<'q' | 'a'>('accountFaqs') }
].filter(g => g.items.length))

// Title and description come from shared/utils/sitePages.ts (staff can change them under Website → Pages).
// What search engines read is the questions below, with the marks of links and bold words taken out.
const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '')
useSeoPage({ path: '/faq', jsonLd: () => [faqLd(groups.value.flatMap(g => g.items.map(f => ({ q: f.q, a: plain(f.a) }))))] })
</script>

<template>
  <main>
    <section class="border-b border-border/70 bg-white px-4 pb-14 pt-10 sm:pb-20 sm:pt-16">
      <div class="mx-auto max-w-3xl">
        <!-- Still upper-body mascot sitting on the left above the heading. -->
        <div class="flex items-end justify-center gap-4 px-2 sm:gap-8 sm:px-4">
          <div class="mascot-mega pointer-events-none relative aspect-[734/948] w-28 shrink-0 select-none [clip-path:inset(-40px_-40px_0_-40px)] sm:w-44 md:w-48 print:hidden" aria-hidden="true">
            <MascotPicture sizes="(min-width: 768px) 192px, (min-width: 640px) 176px, 112px" class="absolute inset-x-0 top-0 h-auto w-full [filter:drop-shadow(0_6px_14px_rgb(76_53_150_/_0.18))]" />
          </div>
          <div class="min-w-0 pb-5 text-left sm:pb-10">
            <p class="text-lg font-extrabold tracking-wide text-primary sm:text-2xl">{{ t('faqEyebrow') }}</p>
            <h1 class="mt-2 text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl sm:leading-[1.1]">
              {{ t('faqTitle') }}
            </h1>
          </div>
        </div>
        <div class="relative z-10 space-y-8 pt-8">
          <div v-for="(group, g) in groups" :key="group.id">
            <h2 class="mb-3 text-xl font-extrabold sm:text-2xl">{{ group.title }}</h2>
            <div class="space-y-3">
              <details v-for="(f, i) in group.items" :key="i" :open="g === 0 && i === 0" class="group rounded-3xl border border-border bg-white shadow-sm">
                <summary class="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-5 py-4 text-base font-bold sm:px-6 sm:py-5 sm:text-[17px] [&::-webkit-details-marker]:hidden">
                  {{ f.q }}
                  <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition group-open:rotate-45 group-open:bg-primary group-open:text-white"><AppIcon name="plus" class="h-4 w-4" /></span>
                </summary>
                <p class="px-5 pb-5 leading-relaxed text-muted-foreground sm:px-6 sm:pb-6"><PageText :text="f.a" /></p>
              </details>
            </div>
          </div>
        </div>
      </div>
    </section>

    <PageCta />
  </main>
</template>
