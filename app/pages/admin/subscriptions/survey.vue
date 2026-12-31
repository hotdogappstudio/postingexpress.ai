<script setup lang="ts">
// Subscriptions → Plan survey. The survey ("Help me choose my plan", on the price cards and in the sign-up box) asks a few
// questions and suggests plans and sizes. This page answers one question of the owner: does it help? Every finished
// survey is kept with what it suggested; when that visitor starts a plan, what they took is written next to it.
// A customer who takes what was suggested was helped. One who takes something else decided by themselves.
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Plan survey — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const version = ref('')
const tests = ref(false)
const query = computed(() => ({ version: version.value || undefined, test: tests.value ? 1 : undefined }))
const { data: board, status: state, error } = useLazyFetch<AdminSurveyBoard>('/api/admin/subscriptions/survey', { query })

const percent = (part: number, whole: number) => (whole ? `${Math.round(part / whole * 100)}%` : '–')
const share = (part: number, whole: number) => (whole ? Math.round(part / whole * 100) : 0)

/** Fewer customers than this, and one more or less changes the answer: the page says it is too early to tell. */
const ENOUGH = 30
const OUTCOMES: { id: SurveyOutcome; label: string; says: string; tone: string }[] = [
  { id: 'same', label: 'Took what was suggested', says: 'The same plans in the same sizes.', tone: 'bg-emerald-100 text-emerald-700' },
  { id: 'bigger', label: 'Took a bigger size', says: 'The same plans, at least one a size up.', tone: 'bg-sky-100 text-sky-700' },
  { id: 'smaller', label: 'Took a smaller size', says: 'The same plans, at least one a size down.', tone: 'bg-amber-100 text-amber-800' },
  { id: 'mixed', label: 'One bigger, one smaller', says: 'The same plans, sized their own way.', tone: 'bg-zinc-100 text-zinc-700' },
  { id: 'other', label: 'Took other plans', says: 'One plan more, one fewer, or the other one.', tone: 'bg-rose-100 text-rose-700' }
]
const outcome = (id: SurveyOutcome | null) => OUTCOMES.find(o => o.id === id)

const verdict = computed(() => {
  const b = board.value
  if (!b || !b.started) return 'Nobody who finished the survey has started a plan yet, so there is nothing to compare.'
  const same = `${b.outcomes.same} of ${b.started} ${b.started === 1 ? 'customer' : 'customers'} who started a plan after the survey took exactly what it suggested (${percent(b.outcomes.same, b.started)}).`
  return b.started < ENOUGH ? `${same} That is too few to judge: wait for at least ${ENOUGH}.` : same
})
const PLACES: Record<string, string> = { cards: 'Price cards', signup: 'Sign-up box' }
</script>

<template>
  <div>
    <AdminPageHeader title="Plan survey" description="“Help me choose my plan” asks a visitor a few questions and suggests plans and sizes. Here: what it suggested, against what the customer took." />

    <AdminSubscriptionTabs />

    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!board" class="text-sm text-muted-foreground">{{ state === 'pending' ? 'Loading…' : '' }}</p>

    <template v-if="board">
      <p v-if="!board.ready" class="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">The database change for the plan survey is not applied yet, so no survey is kept. Customers can use the survey all the same.</p>
      <p v-if="board.cut" class="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">There are more surveys than this page reads in one go. The numbers are about the newest 20,000.</p>

      <div class="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label class="flex items-center gap-2 font-semibold">Questions of
          <select v-model="version" class="h-9 rounded-lg border border-border bg-white px-2 text-sm font-semibold">
            <option value="">{{ board.versions.length ? 'the newest version' : board.version }}</option>
            <option v-for="v in board.versions" :key="v.version" :value="v.version">{{ v.version }} ({{ v.finished }})</option>
          </select>
        </label>
        <label class="flex items-center gap-2 font-semibold"><input v-model="tests" type="checkbox" class="h-4 w-4 rounded accent-primary">Show the surveys from developers’ computers instead</label>
        <span class="text-muted-foreground">Showing version {{ board.version }}. Surveys of another set of questions are never mixed in.</span>
      </div>

      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-border bg-white p-4"><p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Finished the survey</p><p class="mt-1 text-3xl font-extrabold tabular-nums">{{ board.finished }}</p></div>
        <div class="rounded-2xl border border-border bg-white p-4"><p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Pressed “Use these plans”</p><p class="mt-1 text-3xl font-extrabold tabular-nums">{{ board.used }} <span class="text-base font-bold text-muted-foreground">{{ percent(board.used, board.finished) }}</span></p></div>
        <div class="rounded-2xl border border-border bg-white p-4"><p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Went on to the payment</p><p class="mt-1 text-3xl font-extrabold tabular-nums">{{ board.linked }} <span class="text-base font-bold text-muted-foreground">{{ percent(board.linked, board.finished) }}</span></p></div>
        <div class="rounded-2xl border border-border bg-white p-4"><p class="text-xs font-bold uppercase tracking-wide text-muted-foreground">Started a trial or a plan</p><p class="mt-1 text-3xl font-extrabold tabular-nums">{{ board.started }} <span class="text-base font-bold text-muted-foreground">{{ percent(board.started, board.finished) }}</span></p></div>
      </div>

      <DashCard class="mt-5" title="Does the survey help?" subtitle="Of the customers who started a trial or a plan after finishing the survey: what they took, against what it suggested. What a customer changes later is not counted.">
        <p class="rounded-xl px-3.5 py-2.5 text-sm font-semibold" :class="board.started >= ENOUGH ? 'bg-emerald-50 text-emerald-800' : 'bg-zinc-100 text-zinc-700'">{{ verdict }}</p>
        <div class="mt-4 space-y-2.5">
          <div v-for="o in OUTCOMES" :key="o.id">
            <p class="flex items-baseline justify-between gap-3 text-sm"><span><b>{{ o.label }}</b> <span class="text-muted-foreground">{{ o.says }}</span></span><span class="shrink-0 font-bold tabular-nums">{{ board.outcomes[o.id] }} <span class="text-muted-foreground">{{ percent(board.outcomes[o.id], board.started) }}</span></span></p>
            <div class="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full" :class="o.id === 'same' ? 'bg-emerald-500' : 'bg-zinc-400'" :style="{ width: `${share(board.outcomes[o.id], board.started)}%` }" /></div>
          </div>
        </div>
        <p class="mt-4 text-sm text-muted-foreground">
          Of the <b class="text-foreground">{{ board.usedStarted }}</b> who pressed “Use these plans” and started, <b class="text-foreground">{{ board.usedSame }}</b> still had the suggestion when they paid ({{ percent(board.usedSame, board.usedStarted) }}).
          Of the <b class="text-foreground">{{ board.started - board.usedStarted }}</b> who pressed “I will choose myself” or closed the survey, <b class="text-foreground">{{ board.outcomes.same - board.usedSame }}</b> picked the same by hand ({{ percent(board.outcomes.same - board.usedSame, board.started - board.usedStarted) }}).
        </p>
      </DashCard>

      <h2 class="mb-3 mt-8 text-lg font-extrabold">What the survey suggested</h2>
      <AdminTable :loading="false" :empty="!board.suggestions.length" :error="null" empty-text="No survey has been finished yet.">
        <template #head>
          <tr><th>Suggestion</th><th class="num">Finished</th><th class="num">Started a plan</th><th class="num">Took the suggestion</th></tr>
        </template>
        <tr v-for="s in board.suggestions" :key="s.name">
          <td class="font-bold">{{ s.name }}</td>
          <td class="num">{{ s.finished }} <span class="text-muted-foreground">{{ percent(s.finished, board.finished) }}</span></td>
          <td class="num">{{ s.started }}</td>
          <td class="num">{{ s.same }} <span class="text-muted-foreground">{{ percent(s.same, s.started) }}</span></td>
        </tr>
      </AdminTable>

      <h2 class="mb-1 mt-8 text-lg font-extrabold">The answers</h2>
      <p class="mb-3 text-sm text-muted-foreground">How often each answer was given. A question about a plan is only asked of visitors who want that plan.</p>
      <div class="grid gap-3 lg:grid-cols-2">
        <div v-for="q in board.questions" :key="q.id" class="rounded-2xl border border-border bg-white p-4">
          <p class="text-sm font-bold">{{ q.text }}</p>
          <p class="mt-0.5 text-xs text-muted-foreground">Asked {{ q.asked }} {{ q.asked === 1 ? 'time' : 'times' }}</p>
          <div class="mt-2.5 space-y-2">
            <div v-for="o in q.options" :key="o.id">
              <p class="flex items-baseline justify-between gap-3 text-[13px]"><span class="min-w-0">{{ o.label }}</span><span class="shrink-0 font-bold tabular-nums">{{ o.times }} <span class="text-muted-foreground">{{ percent(o.times, q.asked) }}</span></span></p>
              <div class="mt-0.5 h-1.5 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary" :style="{ width: `${share(o.times, q.asked)}%` }" /></div>
            </div>
          </div>
        </div>
      </div>

      <h2 class="mb-3 mt-8 text-lg font-extrabold">The newest surveys</h2>
      <AdminTable :loading="false" :empty="!board.recent.length" :error="null" empty-text="No survey has been finished yet.">
        <template #head>
          <tr><th>When</th><th>Where</th><th>Visitor</th><th>Suggested</th><th>Pressed</th><th>Took</th><th>Result</th></tr>
        </template>
        <tr v-for="r in board.recent" :key="r.id">
          <td class="whitespace-nowrap">{{ fmtDateTime(r.at) }}</td>
          <td class="whitespace-nowrap">{{ PLACES[r.place] ?? r.place }}</td>
          <td class="whitespace-nowrap text-muted-foreground">{{ [r.country, r.language, r.device].filter(Boolean).join(' · ') }}</td>
          <td class="min-w-40 font-bold">{{ r.suggested }}</td>
          <td class="whitespace-nowrap">{{ r.used ? 'Use these plans' : '–' }}</td>
          <td class="min-w-40">{{ r.picked ?? (r.linked ? 'Opened the payment, no plan yet' : '–') }}</td>
          <td><AdminBadge v-if="outcome(r.outcome)" :tone="outcome(r.outcome)!.tone">{{ outcome(r.outcome)!.label }}</AdminBadge><span v-else class="text-muted-foreground">–</span></td>
        </tr>
      </AdminTable>
    </template>
  </div>
</template>
