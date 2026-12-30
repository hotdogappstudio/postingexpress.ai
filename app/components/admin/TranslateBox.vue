<script setup lang="ts">
/**
 * One box of a public page in another language (Website → Pages): the English that is on the website now, which
 * cannot be changed here, and under it what visitors read in the other language, which can. A small label says
 * where those words come from.
 *
 * This component only shows and collects: saving is done by the screen around it (see useSiteTranslations).
 */
const props = defineProps<{
  english: string
  /** A tall box for a paragraph, one line for everything else. */
  kind: 'line' | 'text'
  /** The most characters the translation can have: the same as the English box. */
  max: number
  /** What the box is: "Main heading". Left out where the row around it already says so. */
  label?: string
  /** The language, as staff call it and as browsers name it ("Traditional Chinese", "zh-TW"). */
  language: string
  tag: string
  /** What visitors read now, or null when there is no translation and they see the English. */
  saved: SiteTranslation | null
  /** Why what was typed could not be saved. */
  problem?: string
  busy?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ save: [text: string]; back: [] }>()

const typed = ref(props.saved?.text ?? '')
// A saved translation, or one the AI just made, replaces what is in the box.
watch(() => props.saved?.text, (text) => { typed.value = text ?? '' })

const from = computed<SiteTranslationFrom>(() => props.saved?.from ?? 'none')
const tidy = computed(() => tidyPageText(typed.value, props.kind) ?? '')
const dirty = computed(() => tidy.value !== (props.saved?.text ?? ''))
const tones: Record<SiteTranslationFrom, string> = { own: adminTones.off, auto: adminTones.info, manual: adminTones.brand, look: adminTones.warn, none: adminTones.off }
const rows = computed(() => Math.min(10, Math.max(2, Math.ceil(Math.max(typed.value.length * 2, props.english.length) / 85) + (typed.value.match(/\n/g)?.length ?? 0))))

const field = 'mt-1 block w-full rounded-xl border bg-white px-3.5 py-2 text-sm font-normal text-foreground outline-none focus:border-primary disabled:bg-muted/50 disabled:text-muted-foreground'
const link = 'font-bold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline'
</script>

<template>
  <div class="rounded-xl border p-3" :class="from === 'look' ? 'border-amber-300 bg-amber-50' : 'border-border bg-muted/30'">
    <p v-if="label" class="mb-1 text-xs font-bold text-muted-foreground">{{ label }}</p>
    <p class="whitespace-pre-line text-sm [overflow-wrap:anywhere]"><span class="mr-1.5 text-xs font-bold text-muted-foreground">English</span>{{ english }}</p>
    <label class="mt-2 block text-xs font-bold text-muted-foreground">{{ language }}
      <textarea v-if="kind === 'text'" v-model="typed" :rows="rows" :maxlength="max" :lang="tag" :disabled="disabled || busy" :placeholder="english" :class="[field, problem ? 'border-rose-400' : 'border-border']" />
      <input v-else v-model="typed" type="text" :maxlength="max" :lang="tag" :disabled="disabled || busy" :placeholder="english" :class="[field, problem ? 'border-rose-400' : 'border-border']" />
    </label>
    <p v-if="problem" role="alert" class="mt-1 text-xs font-semibold text-rose-700">{{ problem }}</p>
    <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <AdminBadge :tone="tones[from]">{{ SITE_TRANSLATION_LABELS[from] }}</AdminBadge>
      <span v-if="from === 'look'" class="font-semibold text-amber-900">The English of this box changed, so the wording corrected by hand was replaced by a new automatic translation.</span>
      <span v-else-if="from === 'manual' && saved?.by">{{ saved.by }}, {{ fmtDateTime(saved.at) }}</span>
      <template v-if="!disabled">
        <span v-if="busy" class="font-semibold">Saving…</span>
        <template v-else>
          <button v-if="dirty" type="button" :class="link" @click="emit('save', typed)">Save this translation</button>
          <button v-if="dirty" type="button" :class="link" @click="typed = saved?.text ?? ''">Undo</button>
          <button v-if="!dirty && from === 'look'" type="button" :class="link" @click="emit('save', typed)">It reads fine</button>
          <button v-if="!dirty && from === 'manual'" type="button" :class="link" @click="emit('back')">Back to the automatic translation</button>
        </template>
      </template>
    </p>
  </div>
</template>
