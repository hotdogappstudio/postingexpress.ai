<script setup lang="ts">
/**
 * The top of the free homepage check (/scan), above the check list: how Google shows the homepage (title, summary,
 * and when ready its Google position for up to three keywords), Google's speed score on a phone, and the first
 * things to fix. Homepage facts come from plain downloads (server/services/scan/quick.ts). Speed is Google's free
 * test; the positions are a separate paid lookup, for keywords about what the business sells (see
 * shared/utils/quickKeyword.ts). What needs a full scan stays in the trial's report.
 */
const props = defineProps<{
  facts: QuickFacts
  findings: QuickFinding[]
  /** Google's speed test arrives later than the rest: `testing` until it does, `failed` when it did not. */
  speed: QuickSpeed | null
  speedState: 'testing' | 'done' | 'failed'
  /** Google positions for up to three keywords, most searched first, loaded after the homepage facts. */
  ranks: QuickRank[]
  rankState: 'testing' | 'done' | 'failed'
  /** The day the homepage was read, for a result kept from an earlier day (app/utils/scanKeep.ts). Empty: just now. */
  readDate?: string
}>()
const emit = defineEmits<{ 'start-trial': [] }>()

// The free check shows the first two homepage fixes. The rest of the report stays blurred below.
const fixes = computed(() => quickFixes(props.findings, 2))
const address = computed(() => props.facts.home.replace(/\/$/, ''))

const status = computed(() => (props.speed ? speedStatus(props.speed.score) : null))
const verdict = computed(() => (status.value === 'good' ? tx('Fast on a phone') : status.value === 'fair' ? tx('Could be faster on a phone') : tx('Slow on a phone')))
const ring = computed(() => (status.value === 'good' ? 'border-emerald-400 bg-emerald-50 text-emerald-700' : status.value === 'fair' ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-rose-400 bg-rose-50 text-rose-700'))
const seconds = computed(() => (props.speed?.lcpMs ? (props.speed.lcpMs / 1000).toLocaleString(uiTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : ''))

/** Each position has its own colour: page 1 is good, pages 2 and 3 are close, after that few people look. */
const rankTone = (page: number) => (page <= 1 ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : page <= 3 ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-rose-200 bg-rose-50 text-rose-900')
const pastPageOne = computed(() => props.ranks.some(r => r.page >= 2))
/** Nothing about what the business sells ranks, so the one position shown is for its own name. */
const ownName = computed(() => props.ranks.some(r => r.own))
</script>

<template>
  <div class="space-y-5">
    <!-- The homepage as a Google result: the visitor's own title and summary, not translated -->
    <section class="rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
      <h2 class="flex items-start gap-2 text-lg font-extrabold"><AppIcon name="search" class="mt-1 h-5 w-5 shrink-0 text-primary" />{{ tx('How Google shows your homepage') }}</h2>

      <div v-if="rankState === 'testing'" class="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-cream/50 px-4 py-3" aria-live="polite">
        <span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/20 border-t-primary" aria-hidden="true" />
        <p class="text-sm text-muted-foreground">{{ tx('Checking your Google position…') }}</p>
      </div>
      <div v-else-if="ranks.length" class="mt-4">
        <p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ ranks.length === 1 ? tx('Your Google position') : tx('Your Google positions') }}</p>
        <!-- The keywords are the visitor's own search words, not translated -->
        <ul class="mt-2 space-y-2">
          <li v-for="r in ranks" :key="r.keyword" class="rounded-2xl border px-4 py-2.5 text-base font-extrabold leading-snug [overflow-wrap:anywhere]" :class="rankTone(r.page)">
            {{ tx('#{rank} · page {page} for "{keyword}"', { rank: r.rank, page: r.page, keyword: r.keyword }) }}
          </li>
        </ul>
        <p v-if="pastPageOne" class="mt-2 text-sm font-semibold">{{ tx('Most people never look past page 1.') }}</p>
        <p v-else class="mt-2 text-sm text-muted-foreground">{{ ranks.length === 1 ? tx('You are on page 1 for this word. Your full report lists words stuck past page 1.') : tx('You are on page 1 for these words. Your full report lists words stuck past page 1.') }}</p>
      </div>
      <p v-else-if="rankState === 'done'" class="mt-4 text-sm text-muted-foreground">{{ tx('Google does not show this site for any search words we can measure yet.') }}</p>

      <!-- It looks like a Google result, so visitors tap it. A tap opens the sign-up box, like the buttons below do.
           `cursor-pointer` is what makes an iPhone send the tap to a box that is not a button. -->
      <div class="mt-4 cursor-pointer rounded-2xl border border-border p-4 transition hover:border-primary/40" @click="emit('start-trial')">
        <div class="flex items-center gap-2.5">
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-zinc-100"><img :src="`https://www.google.com/s2/favicons?domain=${facts.host}&sz=32`" alt="" class="h-4 w-4 rounded-sm" /></span>
          <span class="min-w-0 leading-tight">
            <span class="block truncate text-sm text-[#202124]">{{ facts.host }}</span>
            <span class="block truncate text-xs text-[#4d5156]">{{ address }}</span>
          </span>
        </div>
        <p v-if="facts.title" class="mt-2 line-clamp-2 text-lg leading-snug text-[#1a0dab] [overflow-wrap:anywhere]">{{ facts.title }}</p>
        <p v-else class="mt-2 text-base font-semibold italic leading-snug text-amber-700">{{ tx('No title. Google has to make one up from your page.') }}</p>
        <p v-if="facts.description" class="mt-1 line-clamp-3 text-sm leading-relaxed text-[#4d5156] [overflow-wrap:anywhere]">{{ facts.description }}</p>
        <p v-else class="mt-1 text-sm italic leading-relaxed text-amber-700">{{ tx('No summary. Google picks its own words from your page.') }}</p>
      </div>
      <p class="mt-3 text-xs text-muted-foreground">{{ readDate ? tx('The title and summary your homepage gives Google, read on {date}. Google cuts a long one short.', { date: readDate }) : tx('The title and summary your homepage gives Google, read just now. Google cuts a long one short.') }}</p>
      <p v-if="ranks.length" class="mt-1 text-xs text-muted-foreground">
        {{ ownName
          ? tx('We found no search word about what you sell that Google shows your website for, so this is your position for your own name. The full report lists more keywords.')
          : tx('Chosen from the search words Google already shows your website for: the most searched ones about what you sell, in the market we guessed from your website. The full report lists more keywords.') }}
      </p>
    </section>

    <!-- Google's speed test: a light homepage is answered in about ten seconds, a heavy one can take a minute -->
    <section class="rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6" aria-live="polite">
      <h2 class="flex items-start gap-2 text-lg font-extrabold"><AppIcon name="bolt" class="mt-1 h-5 w-5 shrink-0 text-primary" />{{ tx('Phone speed') }}</h2>
      <div v-if="speedState === 'testing'" class="mt-4 flex items-center gap-4">
        <span class="h-12 w-12 shrink-0 animate-spin rounded-full border-4 border-primary/20 border-t-primary" aria-hidden="true" />
        <p class="text-sm text-muted-foreground">{{ tx('Google is testing how fast your homepage opens on a phone. This can take up to a minute.') }}</p>
      </div>
      <template v-else-if="speed">
        <div class="mt-4 flex items-center gap-4">
          <span class="grid h-16 w-16 shrink-0 place-items-center rounded-full border-4 text-2xl font-extrabold" :class="ring">{{ speed.score }}</span>
          <div class="min-w-0">
            <p class="font-extrabold">{{ verdict }}</p>
            <p class="mt-0.5 text-sm text-muted-foreground">
              {{ tx('Google scores your homepage {score} out of 100 for speed on a phone.', { score: speed.score }) }}
              <template v-if="seconds">{{ tx('Your main content shows after {seconds} seconds.', { seconds }) }}</template>
            </p>
          </div>
        </div>
        <p class="mt-4 flex items-start gap-2 rounded-2xl bg-cream/70 px-3 py-2.5 text-xs text-muted-foreground"><AppIcon name="lock" class="mt-px h-3.5 w-3.5 shrink-0 text-primary" />{{ tx('What slows your homepage down is in your report.') }}</p>
      </template>
      <p v-else class="mt-4 text-sm text-muted-foreground">{{ tx('Google\'s speed test did not answer this time. Your scan measures your speed again.') }}</p>
    </section>

    <!-- What to do and why. How to do it is in the report. -->
    <section class="rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
      <h2 class="flex items-start gap-2 text-lg font-extrabold"><AppIcon name="target" class="mt-1 h-5 w-5 shrink-0 text-primary" />{{ tx('What to fix first') }}</h2>
      <template v-if="fixes.length">
        <p class="mt-0.5 text-xs text-muted-foreground">{{ tx('The biggest problems we found on your homepage, most important first.') }}</p>
        <ol class="mt-4 space-y-3.5">
          <li v-for="(fix, i) in fixes" :key="fix.id" class="flex gap-3">
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-extrabold text-amber-800">{{ i + 1 }}</span>
            <span class="min-w-0">
              <span class="block text-sm font-bold">{{ tx(fix.title) }}</span>
              <span class="mt-0.5 block text-xs leading-snug text-muted-foreground">{{ tx(fix.why) }}</span>
            </span>
          </li>
        </ol>
      </template>
      <p v-else class="mt-2 text-sm text-muted-foreground">{{ tx('Your homepage passed every check it can answer, so there is nothing to fix first here.') }}</p>
      <p class="mt-4 flex items-start gap-2 rounded-2xl bg-cream/70 px-3 py-2.5 text-xs text-muted-foreground"><AppIcon name="lock" class="mt-px h-3.5 w-3.5 shrink-0 text-primary" />{{ tx('Your report lists what to fix first across your whole website, with the steps for each fix.') }}</p>
    </section>
  </div>
</template>
