<script setup lang="ts">
/**
 * The note at the top of a legal page that is read in another language than English: the translation is there to
 * help, and the English version is the one that counts. The button switches the whole website to English. (A plain
 * link to the English address would not do: a reader whose remembered language is not English is sent straight back
 * to their own language.) In English nothing is shown.
 *
 * The two sentences are written in each legal page and handed over, so the translator treats them as legal text
 * (formal and exact) like the rest of those pages.
 */
defineProps<{
  /** The note itself, already in the reader's language. */
  text: string
  /** The words on the button, already in the reader's language. */
  button: string
}>()

const { current, choose, changing } = useUiLanguage()
const translated = computed(() => current.value !== UI_LANGUAGE_DEFAULT)
</script>

<template>
  <p v-if="translated" class="mx-auto mt-6 max-w-2xl rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground">
    {{ text }}
    <button type="button" class="ml-1 font-bold underline underline-offset-2 hover:text-primary disabled:opacity-60" :disabled="changing" @click="choose(UI_LANGUAGE_DEFAULT)">{{ button }}</button>
  </p>
</template>
