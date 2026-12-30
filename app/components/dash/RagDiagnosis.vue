<script setup lang="ts">
// "How AI reads your landing pages": the body of that section of a full report (see server/services/scan/rag.ts).
// The headings, passages, rewrites and reasons are the customer's own text or were written for them in their
// language, so they are shown as they came. `locked`: a free-trial report, where the server sent filler for the
// second half of every list and this blurs the same items.
// `show`: the report page splits it in two. 'diagnosis' is what we found (the rating, each page's problems, the
// customer questions), 'rewrites' is what to do about it (each page's weakest passages with a suggested rewrite).
// Left out, everything is shown in one piece, as in the sample report on the public website.
const props = withDefaults(defineProps<{ rag: RagDiagnosis; locked?: boolean; show?: 'all' | 'diagnosis' | 'rewrites' }>(), { show: 'all' })

const withDiagnosis = computed(() => props.show !== 'rewrites')
const withRewrites = computed(() => props.show !== 'diagnosis')
// Kept with their place in the full list, so a free-trial report blurs the same pages in both pieces.
const pages = computed(() => props.rag.pages.map((p, i) => ({ p, i })).filter(x => withDiagnosis.value || x.p.weak.length))

const lb = (i: number, total: number) => props.locked && i >= visibleCount(total) ? 'locked-blur' : ''
const issuesOf = (p: RagPage) => RAG_ISSUES.filter(issue => p.issues[issue]).map(issue => ({ issue, count: p.issues[issue]! }))
const ratingTone = (n: number) => n >= 70 ? 'bg-emerald-100 text-emerald-700' : n >= 40 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'
const verdictTone = { answers: 'bg-emerald-100 text-emerald-700', partly: 'bg-amber-100 text-amber-800', missing: 'bg-rose-100 text-rose-600' } as const
</script>

<template>
  <div>
    <div v-if="withDiagnosis" class="flex flex-wrap items-center gap-4">
      <DashRing :value="rag.rating" :size="70" />
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold text-muted-foreground">{{ tx('Passage rating') }}</p>
        <p class="text-2xl font-extrabold">{{ rag.rating }}<span class="text-sm text-muted-foreground">/100</span></p>
        <p class="mt-0.5 text-xs text-muted-foreground">
          {{ rag.pages.length === 1 ? tx('We read {count} landing page.', { count: 1 }) : tx('We read {count} landing pages.', { count: rag.pages.length }) }}
          {{ tx('This rating stands by itself: it is not part of your SEO or GEO score.') }}
        </p>
      </div>
    </div>

    <ul class="space-y-3" :class="withDiagnosis && 'mt-4'">
      <li v-for="{ p, i } in pages" :key="`${i}-${p.url}`" class="rounded-2xl border border-border p-3" :class="lb(i, rag.pages.length)">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p class="min-w-0 flex-1 truncate text-sm font-bold">{{ p.path }}</p>
          <span class="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-primary">{{ tx(RAG_REASON_LABEL[p.reason]) }}</span>
          <span class="rounded-full px-2 py-0.5 text-xs font-bold" :class="ratingTone(p.rating)">{{ p.rating }}/100</span>
        </div>
        <template v-if="withDiagnosis">
          <p class="mt-1 text-xs text-muted-foreground">{{ p.passages === 1 ? tx('{words} words of text in 1 passage', { words: p.words.toLocaleString(uiTag()) }) : tx('{words} words of text in {passages} passages', { words: p.words.toLocaleString(uiTag()), passages: p.passages }) }}</p>
          <p v-if="p.words < RAG_WORDS.page" class="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{{ tx('AI crawlers found almost no text on this page. Most of them do not run JavaScript, so text that only appears after the page has loaded is invisible to them.') }}</p>

          <ul v-if="issuesOf(p).length" class="mt-2 flex flex-wrap gap-1.5">
            <li v-for="x in issuesOf(p)" :key="x.issue" class="rounded-full bg-muted/60 px-2.5 py-1 text-[11px] font-semibold">{{ tx('{issue}: {count} of {total} passages', { issue: tx(RAG_ISSUE_LABEL[x.issue]), count: x.count, total: p.passages }) }}</li>
          </ul>
          <p v-else-if="p.passages" class="mt-2 text-xs font-semibold text-emerald-700">{{ tx('Every passage on this page can be quoted by itself.') }}</p>
        </template>

        <template v-if="withRewrites && p.weak.length">
          <p class="mt-3 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Weakest passages') }}</p>
          <ul class="mt-2 space-y-2">
            <li v-for="(w, j) in p.weak" :key="j" class="rounded-xl bg-muted/40 p-3" :class="lb(j, p.weak.length)">
              <p class="text-sm font-bold" :class="!w.heading && 'text-muted-foreground'">{{ w.heading || tx('No heading') }}</p>
              <p class="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{{ w.text }}</p>
              <p class="mt-2 flex flex-wrap gap-1.5">
                <span v-for="issue in w.issues" :key="issue" class="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">{{ tx(RAG_ISSUE_LABEL[issue]) }}</span>
              </p>
              <div v-if="w.rewrite" class="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p class="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">{{ tx('Suggested rewrite') }}</p>
                <p class="mt-1 break-words text-xs leading-relaxed text-emerald-950">{{ w.rewrite }}</p>
              </div>
            </li>
          </ul>
        </template>
      </li>
    </ul>

    <template v-if="!withDiagnosis" />
    <template v-else-if="rag.questions.length">
      <p class="mt-4 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Can your pages answer these questions?') }}</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ tx('The customer questions we asked the AI assistants, held against your passages.') }}</p>
      <ul class="mt-2 divide-y divide-border">
        <li v-for="(q, i) in rag.questions" :key="`${i}-${q.text}`" class="py-2.5" :class="q.locked && 'locked-blur'">
          <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <p class="min-w-0 flex-1 text-sm font-semibold">{{ q.text }}</p>
            <span class="flex shrink-0 flex-wrap gap-1.5">
              <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" :class="verdictTone[q.verdict]">{{ tx(RAG_VERDICT_LABEL[q.verdict]) }}</span>
              <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" :class="q.cited ? 'bg-emerald-100 text-emerald-700' : 'bg-zinc-100 text-zinc-600'">{{ q.cited ? tx('AI linked to you') : tx('AI did not link to you') }}</span>
            </span>
          </div>
          <p v-if="q.page" class="mt-1 break-words text-xs text-muted-foreground"><b>{{ tx('Best passage:') }}</b> {{ [q.page, q.heading].filter(Boolean).join(' · ') }}</p>
          <p v-if="q.reason" class="mt-0.5 text-xs leading-relaxed">{{ q.reason }}</p>
        </li>
      </ul>
    </template>
    <p v-else-if="!rag.matched" class="mt-4 rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">{{ tx('This scan did not compare your pages with customer questions, so this part shows the page checks only.') }}</p>
  </div>
</template>
