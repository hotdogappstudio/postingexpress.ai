<script setup lang="ts">
/**
 * One fix someone can make on their website: why, the text or code to paste, what the website has now, the clicks
 * to get there on their platform, and a box to tick when it is done. The report's levels and the fix pack panel
 * both show fixes with this.
 *
 * - platform: whose steps to show. detected: the platform the scan found, for the Google search of a fix without steps.
 * - canTick: show the tick box (only on the website's latest report, for someone allowed to tick).
 * - openSteps: show the clicks opened out. The report does this for the first fix of each kind.
 * - sealed: the fix changes the website's code and this person has not agreed to the warning above it yet (Level 2
 *   of the report and of the fix pack panel). What is wrong and why stay on the card; the code and the steps are
 *   hidden, and a button leads up to the box where the word is typed.
 */
const props = defineProps<{
  fix: FixItem
  platform: GuidePlatform
  detected?: string | null
  done?: boolean
  stillThere?: boolean
  canTick?: boolean
  saving?: boolean
  openSteps?: boolean
  sealed?: boolean
}>()
const emit = defineEmits<{ tick: [done: boolean] }>()

const minutes = computed(() => minutesOf(props.fix))
// The picture an image description is about, small, straight from the customer's own website. One that does not
// load (taken down since the scan, or the website refuses) leaves no broken frame.
const pictureFailed = ref(false)
watch(() => props.fix.picture, () => { pictureFailed.value = false })
const finished = computed(() => !!props.done && !props.stillThere)

const copied = ref(-1)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copy(i: number, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = i
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = -1 }, 1500)
  } catch { /* the browser refused; the text is still there to select by hand */ }
}
onBeforeUnmount(() => clearTimeout(copiedTimer))

const impactTone = (s: string) => s === 'high' ? 'bg-rose-100 text-rose-700' : s === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-600'
// How much a fix helps and how hard it is, in words. A value we do not know is shown as it is.
const impactText = (s: string) => s === 'high' ? tx('high impact') : s === 'medium' ? tx('medium impact') : s === 'low' ? tx('low impact') : tx('{level} impact', { level: s })
const effortText = (s: string) => s === 'easy' ? tx('easy') : s === 'medium' ? tx('medium') : s === 'hard' ? tx('hard') : s
</script>

<template>
  <li class="rounded-2xl border bg-white p-4" :class="[fix.locked && 'locked-blur', finished ? 'border-emerald-200' : 'border-border']">
    <div class="flex items-start gap-3">
      <input
        v-if="canTick && !fix.locked"
        type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-emerald-600" :checked="done" :disabled="saving" :aria-label="tx('Mark \'{title}\' as done', { title: fix.title })"
        @change="emit('tick', ($event.target as HTMLInputElement).checked)"
      >
      <div class="min-w-0 flex-1">
        <img
          v-if="fix.picture && !fix.locked && !pictureFailed"
          :src="fix.picture" alt="" width="80" height="80" loading="lazy" decoding="async" referrerpolicy="no-referrer"
          class="float-right mb-2 ml-3 h-20 w-20 rounded-xl border border-border bg-zinc-100 object-contain"
          @error="pictureFailed = true"
        >
        <p class="text-sm font-bold [overflow-wrap:anywhere]" :class="finished && 'text-muted-foreground line-through'">{{ fix.title }}</p>
        <p class="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold">
          <span v-if="fix.priority" class="rounded-full bg-zinc-900 px-2 py-0.5 text-white">{{ tx('Priority {place} of {total}', { place: fix.priority.place, total: fix.priority.of }) }}</span>
          <span class="rounded-full px-2 py-0.5" :class="impactTone(fix.impact)">{{ impactText(fix.impact) }}</span>
          <span class="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">{{ effortText(fix.effort) }}</span>
          <span v-if="minutes" class="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600"><AppIcon name="clock" class="h-3 w-3" />{{ minutesText(minutes, tx) }}</span>
          <span v-if="fix.page" class="max-w-[16rem] truncate rounded-full bg-secondary px-2 py-0.5 text-primary">{{ fix.page }}</span>
        </p>
        <p v-if="stillThere" class="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900"><AppIcon name="alert" class="mt-px h-3.5 w-3.5 shrink-0" />{{ tx('You ticked this, but your latest scan still found it. Check that the change was saved and published.') }}</p>
        <p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">{{ fix.why }}</p>

        <!-- A code fix, before the warning was agreed to: what and why are said, the code and the clicks are not. -->
        <p v-if="sealed && !fix.locked" class="clear-both mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AppIcon name="lock" class="mt-px h-3.5 w-3.5 shrink-0" />
          <span>
            <TextParts tag="span" :text="tx('The code and the steps show after you type {word} in the box above.')">
              <template #word><b class="font-mono text-red-600">{{ tx(CODE_WORD) }}</b></template>
            </TextParts>
            {{ ' ' }}<button type="button" class="font-bold underline" @click="goToCodeWord">{{ tx('Go to the box') }}</button>
          </span>
        </p>
        <template v-else>
          <p v-if="fix.how" class="mt-1.5 text-xs leading-relaxed"><b>{{ tx('How:') }}</b> {{ fix.how }}</p>

          <div v-for="(p, i) in fix.parts" :key="i" class="clear-both mt-3">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[11px] font-extrabold uppercase tracking-wide text-muted-foreground">{{ p.label }}</p>
              <button v-if="!fix.locked" type="button" class="inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[11px] font-bold hover:bg-muted" @click="copy(i, p.value)">
                <AppIcon :name="copied === i ? 'check' : 'pen'" class="h-3 w-3" />{{ copied === i ? tx('Copied') : tx('Copy') }}
              </button>
            </div>
            <p v-if="p.before != null" class="mt-1 text-xs text-muted-foreground"><span class="font-bold">{{ tx('Now:') }}</span> <span :class="p.before && 'line-through'">{{ p.before || tx('(empty)') }}</span></p>
            <pre v-if="p.code" class="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-zinc-900 p-3 text-[11px] leading-relaxed text-zinc-100">{{ p.value }}</pre>
            <p v-else class="mt-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{{ p.value }}</p>
          </div>

          <details v-if="fix.step && !fix.locked" :open="openSteps" class="group clear-both mt-3 rounded-xl bg-muted/50 px-3 py-2">
            <summary class="cursor-pointer list-none text-xs font-bold text-primary"><AppIcon name="chevron" class="mr-1 inline h-3.5 w-3.5 transition group-open:rotate-180" />{{ stepsTitle(platform, tx) }}</summary>
            <ol class="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed">
              <li v-for="s in PASTE_STEPS[platform][fix.step]" :key="s">{{ tx(s) }}</li>
            </ol>
          </details>
          <a v-else-if="!fix.locked" :href="howToSearchUrl(fix.title, detected)" target="_blank" rel="noopener noreferrer" class="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-bold text-primary hover:bg-secondary">
            {{ tx('Show me how on Google') }}<AppIcon name="external" class="h-3.5 w-3.5" /><span class="sr-only">{{ tx('(opens in a new tab)') }}</span>
          </a>
        </template>
      </div>
    </div>
  </li>
</template>
