<script setup lang="ts">
/**
 * A small box to pick the language the website is shown in, for the customer dashboard (the account menu and
 * Settings). Each language is listed by its own name. Picking one saves it on the login and loads the page again in
 * that language (see app/composables/useUiLanguage.ts).
 *
 * It draws nothing while there is only one language to pick from.
 */
const { current, choices, choose, changing } = useUiLanguage()

function pick(e: Event) {
  const code = (e.target as HTMLSelectElement).value
  if (isBuiltUiLanguage(code)) choose(code)
}
</script>

<template>
  <select
    v-if="choices.length > 1"
    :value="current"
    :disabled="changing"
    :aria-label="tx('Language of the website')"
    class="h-10 rounded-xl border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary disabled:opacity-60"
    @change="pick"
  >
    <option v-for="l in choices" :key="l.code" :value="l.code" :lang="l.tag">{{ l.own }}</option>
  </select>
</template>
