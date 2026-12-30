<script setup lang="ts">
// "Help me choose my plan": a few questions, one on each screen, that end in a suggestion of plans and sizes (SEO & GEO
// Scan, AI Content or both). The questions and the rule are in shared/utils/planSurvey.ts; this only shows them.
// Asked for by the owner on 29 December 2026.
//
// The last screen names the suggestion, what it costs, and which answer asked for each size. "Use these plans"
// hands the suggestion to the page, which puts it in its picker; "I will choose myself" closes the survey and
// changes nothing.
//
// A finished survey is sent to the server, which keeps it (no name, no email) so the admin area can compare later
// what was suggested with what the customer took. That never stands in the visitor's way: the suggestion is worked
// out here, shown at once, and shown just the same when the survey could not be kept.
const props = defineProps<{ open: boolean, cycle: BillingCycle, place: SurveyPlace }>()
const emit = defineEmits<{ close: [], use: [pick: ModulePick] }>()

const answers = ref<SurveyAnswers>({})
/** Which question of the path is on screen. */
const at = ref(0)
const finished = ref(false)
const panel = ref<HTMLElement | null>(null)

const questions = computed(() => surveyQuestions(tx))
const path = computed(() => surveyPath(answers.value))
const question = computed(() => questions.value.find(q => q.id === path.value[at.value]) ?? questions.value[0]!)
// Before the first answer nobody knows how many questions follow: the longest way is named, and it can only get shorter.
const total = computed(() => (answers.value.goal ? path.value.length : questions.value.length))
const suggestion = computed(() => (finished.value ? surveySuggestion(answers.value) : null))

/** The survey the server kept for this run. Answers changed after the last screen overwrite it: one run, one survey. */
let kept: Promise<string | null> = Promise.resolve(null)

// Every time it is opened it starts again: a survey left halfway says nothing, and a second run is a second survey.
watch(() => props.open, (open) => {
  if (!open) return
  answers.value = {}
  at.value = 0
  finished.value = false
  kept = Promise.resolve(null)
  nextTick(() => panel.value?.focus())
})
function keep() {
  const clean = cleanSurveyAnswers(answers.value)
  if (!clean) return
  const before = kept
  kept = before
    .then(id => $fetch<{ id: string | null }>('/api/site/plan-survey', { method: 'POST', body: { id: id ?? undefined, answers: clean, place: props.place } }))
    .then((res) => {
      if (res.id) rememberPlanSurvey(res.id)
      return res.id
    })
    // Not kept (no connection, too many tries): the visitor still gets the suggestion, and this run is not compared.
    .catch(() => null)
}

function choose(option: SurveyOption) {
  answers.value = { ...answers.value, [question.value.id]: option.id }
  if (at.value + 1 < path.value.length) {
    at.value++
    return
  }
  finished.value = true
  keep()
}
function back() {
  if (finished.value) finished.value = false
  else if (at.value > 0) at.value--
}

function use() {
  const pick = suggestion.value
  if (!pick) return
  // "Use these plans" was pressed: said to the server once the survey itself is kept. Never waited for.
  void kept.then(id => (id ? $fetch('/api/site/plan-survey', { method: 'POST', body: { id, used: true }, keepalive: true }) : null)).catch(() => {})
  emit('use', pick)
}

const usd = (amount: number) => formatUsd(amount, uiTag())
// The colours of the picker (ModulePicker.vue): SEO & GEO Scan purple, AI Content yellow and orange.
const TONES: Record<SurveyModule, string> = { scan: 'border-primary bg-secondary/60', content: 'border-amber-400 bg-amber-50' }
/** The suggested plans, each with its price and the answers that asked for its size. */
const parts = computed(() => {
  const pick = suggestion.value
  if (!pick) return []
  const reasons = surveyReasons(answers.value)
  return (['scan', 'content'] as const).filter(m => pick[m]).map((m) => {
    const size = pick[m]!
    return {
      module: m, name: modulePartName(m, size), tone: TONES[m],
      price: usd(modulePrice(m, size, props.cycle)),
      because: reasons[m].map((id) => {
        const q = questions.value.find(x => x.id === id)!
        return { id, text: q.text, answer: q.options.find(o => o.id === answers.value[id])?.label ?? '' }
      })
    }
  })
})
const monthly = computed(() => (suggestion.value ? pickMonthlyPrice(suggestion.value, props.cycle) : 0))
const yearTotal = computed(() => (suggestion.value ? usd(pickChargeAmount(suggestion.value, 'yearly')) : ''))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-zinc-900/40 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="plan-survey-title" @click.self="emit('close')" @keydown.esc="emit('close')">
        <div ref="panel" tabindex="-1" class="mx-auto my-4 w-full max-w-lg rounded-3xl bg-white p-5 text-left text-foreground shadow-pop outline-none sm:my-10 sm:p-7">
          <div class="flex items-start justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <h2 id="plan-survey-title" class="text-xl font-extrabold">{{ tx('Help me choose my plan') }}</h2>
            </div>
            <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>

          <!-- The questions, one on each screen. An answer leads to the next one by itself. -->
          <template v-if="!suggestion">
            <p v-if="at === 0" class="mt-1.5 text-sm text-muted-foreground">{{ tx('Answer a few questions and we suggest the plans and sizes that fit your business.') }}</p>
            <div class="mt-4">
              <p class="text-xs font-bold text-muted-foreground" aria-live="polite">{{ tx('Question {number} of {total}', { number: at + 1, total }) }}</p>
              <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div class="h-full rounded-full bg-primary transition-all duration-300" :style="{ width: `${Math.round((at + 1) / total * 100)}%` }" /></div>
            </div>
            <fieldset class="mt-5">
              <legend class="text-lg font-extrabold leading-snug">{{ question.text }}</legend>
              <p v-if="question.hint" class="mt-1.5 text-sm text-muted-foreground">{{ question.hint }}</p>
              <div class="mt-4 grid gap-2">
                <button v-for="o in question.options" :key="o.id" type="button" class="flex min-h-12 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-2.5 text-left text-[15px] font-bold transition" :class="answers[question.id] === o.id ? 'border-primary bg-secondary/60' : 'border-border hover:border-primary/50'" :aria-pressed="answers[question.id] === o.id" @click="choose(o)">
                  <span class="min-w-0">{{ o.label }}</span>
                  <AppIcon name="chevron" class="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground" />
                </button>
              </div>
            </fieldset>
            <button v-if="at > 0" type="button" class="mt-5 text-sm font-bold text-muted-foreground underline-offset-2 hover:text-primary hover:underline" @click="back">{{ tx('Back') }}</button>
          </template>

          <!-- The suggestion. -->
          <template v-else>
            <p class="mt-4 text-lg font-extrabold leading-snug">{{ tx('We suggest these plans for you') }}</p>
            <div class="mt-3 space-y-2.5">
              <div v-for="p in parts" :key="p.module" class="rounded-2xl border-2 p-3.5" :class="p.tone">
                <p class="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span class="text-[17px] font-extrabold">{{ p.name }}</span>
                  <span class="ml-auto whitespace-nowrap text-[17px] font-extrabold">{{ p.price }}<span class="text-xs font-semibold text-muted-foreground">{{ tx('/mo') }}</span></span>
                </p>
                <template v-if="p.because.length">
                  <p class="mt-2 text-xs font-bold text-muted-foreground">{{ tx('This size because you answered:') }}</p>
                  <ul class="mt-1 space-y-1 text-[13px] leading-snug">
                    <li v-for="b in p.because" :key="b.id">{{ b.text }} <b class="font-extrabold">{{ b.answer }}</b></li>
                  </ul>
                </template>
                <p v-else class="mt-2 text-[13px] leading-snug text-muted-foreground">{{ tx('The smallest size covers everything you answered.') }}</p>
              </div>
            </div>
            <div class="mt-3 flex items-baseline justify-between gap-3 px-1">
              <span class="text-sm font-bold">{{ tx('Total') }}</span>
              <span class="text-right">
                <span class="whitespace-nowrap text-xl font-extrabold">{{ usd(monthly) }}<span class="text-sm font-semibold text-muted-foreground">{{ tx('/mo') }}</span></span>
                <span v-if="cycle === 'yearly'" class="block text-[11px] font-semibold text-muted-foreground">{{ tx('billed yearly ({total} a year)', { total: yearTotal }) }}</span>
              </span>
            </div>
            <div class="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" class="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 py-2 text-center text-sm font-bold text-white shadow-pop transition hover:brightness-110" @click="use">{{ tx('Use these plans') }}</button>
              <button type="button" class="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 py-2 text-center text-sm font-bold transition hover:bg-muted" @click="emit('close')">{{ tx('I will choose myself') }}</button>
            </div>
            <p class="mt-3 text-xs leading-relaxed text-muted-foreground">{{ tx('You can still change the plans and their sizes before you start.') }}</p>
            <button type="button" class="mt-3 text-sm font-bold text-muted-foreground underline-offset-2 hover:text-primary hover:underline" @click="back">{{ tx('Back') }}</button>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
