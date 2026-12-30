<script setup lang="ts">
/**
 * The language switch of Website → Pages: English first, then every other language the website is built in, by its
 * English name. Next to a language is how many boxes of this page still wait for a translation in it, or should be
 * checked by a person.
 */
defineProps<{
  /** What is left to do in each language. Left out until it has been read. */
  languages?: SiteTranslateLanguage[] | null
  disabled?: boolean
}>()
const lang = defineModel<string>({ required: true })
const all = siteTranslateLanguages()
</script>

<template>
  <div v-if="all.length" class="flex flex-wrap items-center gap-2" role="group" aria-label="Language">
    <span class="text-xs font-bold text-muted-foreground">Language</span>
    <button type="button" class="h-9 rounded-full border px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50"
      :class="lang === 'en' ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50'" :aria-pressed="lang === 'en'" :disabled="disabled" @click="lang = 'en'">
      English
    </button>
    <button v-for="l in all" :key="l.code" type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50"
      :class="lang === l.code ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50'" :aria-pressed="lang === l.code" :disabled="disabled" @click="lang = l.code">
      {{ l.name }}
      <template v-for="n in [languages?.find(x => x.code === l.code)]" :key="l.code">
        <AdminBadge v-if="n?.waiting" :tone="adminTones.warn">{{ n.waiting }} waiting</AdminBadge>
        <AdminBadge v-if="n?.look" :tone="adminTones.warn">{{ n.look }} to check</AdminBadge>
      </template>
    </button>
  </div>
</template>
