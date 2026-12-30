<script setup lang="ts">
/**
 * The small facts under the check list of the free homepage check (/scan): what the website is built with, its
 * sitemap, which AI crawlers it blocks, and what the homepage holds. They show the visitor their own website was
 * really read. All of it comes from plain downloads (server/services/scan/quick.ts): no AI and no paid data.
 * Names read from the website (the builder, crawler names, kinds of structured data) are shown as they are.
 */
const props = defineProps<{
  facts: QuickFacts
  /** The day the homepage was read, for a result kept from an earlier day (app/utils/scanKeep.ts). Empty: just now. */
  readDate?: string
}>()
const emit = defineEmits<{ 'start-trial': [] }>()

type Tone = 'good' | 'fix' | 'plain'

const rows = computed(() => {
  const f = props.facts
  const number = (n: number) => n.toLocaleString(uiTag())
  const found = (ok: boolean) => (ok ? tx('Found') : tx('Not found'))
  const row = (label: string, value: string, tone: Tone = 'plain') => ({ label, value, tone })
  // Crawlers the website's builder keeps out on every website it hosts (Imweb, see shared/utils/aiPlatforms.ts).
  // Not the owner's to fix, so a plain line.
  const keptOut = builderBlockedBots(f.platform)
  return [
    ...(f.platform ? [row(tx('Built with'), f.platform)] : []),
    row(tx('Pages in your sitemap'), !f.sitemap ? tx('Not found') : !f.sitemapPages ? tx('Found') : f.sitemapMore ? tx('At least {count}', { count: number(f.sitemapPages) }) : number(f.sitemapPages), f.sitemap ? 'good' : 'fix'),
    ...(f.sitemapLatest ? [row(tx('Newest date in your sitemap'), new Date(f.sitemapLatest).toLocaleDateString(uiTag(), { year: 'numeric', month: 'short', day: 'numeric' }))] : []),
    row(tx('AI crawlers blocked'), f.botsBlockedNames.length ? f.botsBlockedNames.join(', ') : tx('None blocked'), f.botsBlockedNames.length ? 'fix' : 'good'),
    ...(keptOut.length && f.platform ? [row(tx('AI crawlers {platform} itself keeps out', { platform: f.platform }), keptOut.join(', '))] : []),
    // An optional extra (Google Search does not use it), so a missing one is a plain line and not something to fix.
    row(tx('llms.txt file (optional)'), found(f.llmsTxt), f.llmsTxt ? 'good' : 'plain'),
    row(tx('Structured data (labels for Google and AI)'), f.schemaTypes.length ? f.schemaTypes.join(', ') : tx('None found'), f.schemaTypes.length ? 'good' : 'fix'),
    row(tx('Star ratings labelled for Google'), found(f.rating), f.rating ? 'good' : 'plain'),
    row(tx('FAQ section'), found(f.faq), f.faq ? 'good' : 'plain'),
    row(tx('Words on your homepage'), number(f.words)),
    ...(f.images ? [row(tx('Photos with a descriptive file name'), tx('{count} of {total}', { count: number(f.imagesNamed), total: number(f.images) }), f.imagesNamed === f.images ? 'good' : 'plain')] : [])
  ]
})

const dot: Record<Tone, string> = { good: 'bg-emerald-500', fix: 'bg-amber-500', plain: 'bg-zinc-300' }
</script>

<template>
  <section class="rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
    <h2 class="flex items-start gap-2 text-lg font-extrabold"><AppIcon name="file" class="mt-1 h-5 w-5 shrink-0 text-primary" />{{ tx('What we read on your website') }}</h2>
    <p class="mt-0.5 text-xs text-muted-foreground">{{ readDate ? tx('Small facts from your homepage, robots.txt and sitemap, read on {date}.', { date: readDate }) : tx('Small facts from your homepage, robots.txt and sitemap, read just now.') }}</p>
    <dl class="mt-4 divide-y divide-border text-[13px]">
      <div v-for="r in rows" :key="r.label" class="flex items-baseline justify-between gap-4 py-2">
        <dt class="flex min-w-0 items-baseline gap-2 text-muted-foreground"><span class="h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full" :class="dot[r.tone]" aria-hidden="true" />{{ r.label }}</dt>
        <dd class="max-w-[60%] text-right font-bold [overflow-wrap:anywhere]">{{ r.value }}</dd>
      </div>
    </dl>
    <div class="mt-5 border-t border-border pt-5">
      <button type="button" class="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop transition hover:brightness-110" @click="emit('start-trial')">
        {{ tx('Start your 7-day free trial') }} <AppIcon name="arrow" class="h-4 w-4" />
      </button>
      <TrialCancelLine tone="dark" class="mt-2 text-center" />
    </div>
  </section>
</template>
