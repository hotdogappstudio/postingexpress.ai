<script setup lang="ts">
/**
 * The warning above the code fixes, on the report page and in the fix pack panel, with the box to type the word in. The fixes themselves are always
 * shown underneath, so the reader sees what is wrong first. What is inside this component is told whether the
 * reader has agreed (`agreed`), and keeps the code and the steps of each fix hidden until then. Typing the word and
 * pressing Enter is recorded (see useCodeConsent). The wording is CODE_WARNING in shared/utils/fixPack.ts, the same
 * the PDF prints.
 *
 * - domain: the website the fixes are for. platform: whose "make a copy first" steps to show.
 * - pdf: the address of this report's PDF, for someone who would rather hand the fixes to a developer.
 * - plain: nothing underneath has code or steps to hide (only advice in sentences, such as Google's speed
 *   suggestions on a quick refresh). The warning is then two lines, with no box: there is no code to ask for.
 */
const props = defineProps<{ domain: string; platform: GuidePlatform; pdf?: string; plain?: boolean }>()
defineSlots<{ default(props: { agreed: boolean }): unknown }>()

const { agreed, agree, busy, error } = useCodeConsent(() => props.domain)
const copyTitle = computed(() => undoTitle(props.platform, tx))
const word = computed(() => tx(CODE_WORD))
// The warning can be on the screen twice (the report page, and the fix pack panel opened over it): each box has its own id.
const boxId = useId()

const typed = ref('')
const wrong = ref(false)
async function submit() {
  wrong.value = !isCodeWord(typed.value)
  if (wrong.value) return
  if (await agree()) typed.value = ''
}
</script>

<template>
  <div>
    <div v-if="plain" class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
      <p class="flex items-start gap-2 text-sm"><AppIcon name="alert" class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{{ tx(CODE_WARNING[0]!) }} {{ tx(CODE_WARNING[2]!) }}</p>
      <TextParts v-if="pdf" tag="p" class="mt-2 text-sm" :text="tx('Not comfortable with code? {link} and send it to your web developer.')">
        <template #link><a :href="pdf" download class="font-bold underline">{{ tx('Download the PDF') }}</a></template>
      </TextParts>
    </div>

    <div v-else-if="!agreed" class="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:p-5">
      <p class="flex items-center gap-2 text-base font-extrabold"><AppIcon name="alert" class="h-5 w-5 shrink-0 text-amber-600" />{{ tx('Read this before you change any code') }}</p>
      <p v-for="line in CODE_WARNING" :key="line" class="mt-2 text-sm leading-relaxed">{{ tx(line) }}</p>

      <p class="mt-4 text-xs font-extrabold uppercase tracking-wide">{{ copyTitle }}</p>
      <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed">
        <li v-for="s in UNDO_STEPS[platform]" :key="s">{{ tx(s) }}</li>
      </ol>

      <form class="mt-4" @submit.prevent="submit">
        <TextParts tag="label" :for="boxId" class="block text-sm font-bold" :text="tx('Type {word} and press Enter to see the code.')">
          <template #word><span class="rounded bg-white px-1.5 py-0.5 font-mono text-red-600">{{ word }}</span></template>
        </TextParts>
        <div class="mt-2 flex flex-wrap gap-2">
          <input :id="boxId" v-model="typed" data-code-word type="text" autocomplete="off" autocapitalize="off" spellcheck="false" :placeholder="word" :disabled="busy" :aria-invalid="wrong" class="h-11 w-full max-w-xs rounded-full border border-amber-300 bg-white px-4 text-sm outline-none focus:border-primary" @input="wrong = false">
          <button type="submit" :disabled="busy" class="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-60">{{ busy ? tx('Saving…') : tx('Show the code') }}</button>
        </div>
        <p v-if="wrong" role="alert" class="mt-2 text-sm font-semibold text-rose-700">{{ tx('Type the word {word} to see the code.', { word }) }}</p>
        <p v-if="error" role="alert" class="mt-2 text-sm font-semibold text-rose-700">{{ error }}</p>
      </form>

      <TextParts v-if="pdf" tag="p" class="mt-4 text-sm" :text="tx('Not comfortable with code? {link} and send it to your web developer.')">
        <template #link><a :href="pdf" download class="font-bold underline">{{ tx('Download the PDF') }}</a></template>
      </TextParts>
    </div>

    <div v-else class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
      <p class="flex items-start gap-2 text-sm"><AppIcon name="alert" class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{{ tx(CODE_WARNING[3]!) }}</p>
      <details class="group mt-2">
        <summary class="cursor-pointer list-none text-xs font-bold"><AppIcon name="chevron" class="mr-1 inline h-3.5 w-3.5 transition group-open:rotate-180" />{{ copyTitle }}</summary>
        <ol class="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed">
          <li v-for="s in UNDO_STEPS[platform]" :key="s">{{ tx(s) }}</li>
        </ol>
      </details>
    </div>

    <div class="mt-3"><slot :agreed="agreed" /></div>
  </div>
</template>
