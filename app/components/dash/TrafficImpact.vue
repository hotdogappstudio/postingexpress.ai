<script setup lang="ts">
/**
 * "Since your first article", at the top of the Traffic & Rivals page: the website's visits from Google in the latest
 * 28 days, against the 28 days before its first article went live. Both numbers are Google's own (Search Console).
 *
 * They are all visits from Google, not only the ones to the articles, and other things move them too. The card says
 * so, and never says the difference is our doing.
 *
 * It always compares the same two stretches of time: the period picked at the top of the page does not change it.
 * Nothing is shown while Google is not connected or could not be read (the page explains that further down), or
 * when the first article is so long ago that Google no longer keeps the days before it.
 */
const { impact } = useSearchImpact()
// Articles are AI Content's. An account that does not hold it (it opens this page with SEO & GEO Scan) is offered
// AI Content where "Write an article" would lead to a locked tab. Null for an account that can open Content.
const contentLock = useTabLock('content')

const card = computed(() => impact.value && impact.value.state !== 'too-old' ? impact.value : null)
const num = (n: number) => n.toLocaleString(uiTag())
const days = (r: { start: string; end: string }) => `${trafficDay(r.start, r.start.slice(0, 4) !== r.end.slice(0, 4))} – ${trafficDay(r.end)}`

const subtitle = computed(() => {
  const c = card.value
  if (!c) return ''
  if (c.state === 'no-article') {
    return contentLock.value
      ? tx('Articles are part of {module}. Once your first article is live, this card shows how your visits from Google change from that day on.', { module: MODULES[contentLock.value].name })
      : tx('Publish your first article, and this card will show how your visits from Google change from that day on.')
  }
  if (c.state === 'waiting') return tx('Your first article went live on {date}.', { date: trafficDay(c.firstArticle!) })
  return tx('Visits from Google in the last {days} days, against the {days} days before your first article went live on {date}.', { days: c.days, date: trafficDay(c.firstArticle!) })
})

/** How many visits more (or fewer) than before, and the same in percent when there were visits before. */
const difference = computed(() => {
  const c = card.value
  if (c?.state !== 'ok' || !c.before || !c.now) return null
  const visits = c.now.clicks - c.before.clicks
  const percent = changePct(c.now.clicks, c.before.clicks)
  return { visits, text: `${visits > 0 ? '+' : ''}${num(visits)}`, percent: percent == null ? '' : signed(percent, '%') }
})
</script>

<template>
  <DashCard v-if="card" :title="tx('Since your first article')" :subtitle="subtitle">
    <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>

    <template v-if="card.state === 'ok' && card.before && card.now && difference">
      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('Before your first article') }}</p>
          <p class="mt-1 text-2xl font-extrabold tracking-tight">{{ num(card.before.clicks) }}</p>
          <p class="mt-0.5 text-xs text-muted-foreground">{{ days(card.before) }}</p>
        </div>
        <div class="rounded-2xl bg-muted/50 p-4">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('The last {days} days', { days: card.days }) }}</p>
          <p class="mt-1 text-2xl font-extrabold tracking-tight">{{ num(card.now.clicks) }}</p>
          <p class="mt-0.5 text-xs text-muted-foreground">{{ days(card.now) }}</p>
        </div>
        <div class="rounded-2xl p-4" :class="difference.visits > 0 ? 'bg-emerald-50' : difference.visits < 0 ? 'bg-rose-50' : 'bg-muted/50'">
          <p class="text-xs font-semibold text-muted-foreground">{{ tx('Difference') }}</p>
          <p class="mt-1 text-2xl font-extrabold tracking-tight" :class="difference.visits > 0 ? 'text-emerald-700' : difference.visits < 0 ? 'text-rose-700' : ''">{{ difference.text }}</p>
          <p class="mt-0.5 text-xs font-bold" :class="difference.visits > 0 ? 'text-emerald-700' : difference.visits < 0 ? 'text-rose-700' : 'text-muted-foreground'">{{ difference.percent }}</p>
        </div>
      </div>
      <p class="mt-3 text-xs leading-relaxed text-muted-foreground">{{ tx('These are all your visits from Google, not only the ones to your articles. Seasons, ads and other changes to your website move them too.') }}</p>
    </template>

    <p v-else-if="card.state === 'waiting'" class="text-sm text-muted-foreground">{{ tx('From {date}, this card compares your visits from Google in the {days} days before that article with the latest {days} days.', { date: trafficDay(card.readyOn!), days: card.days }) }}</p>

    <template v-else-if="card.state === 'no-article'">
      <DashModuleOffer v-if="contentLock" :module="contentLock" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110" />
      <NuxtLink v-else to="/app/content" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Write an article') }}</NuxtLink>
    </template>
  </DashCard>
</template>
