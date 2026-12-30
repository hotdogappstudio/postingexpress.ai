<script setup lang="ts">
/**
 * The country dropdown: every country in the world, with our 11 main Asian markets at the top so they are quick to find.
 * Nothing is picked to start with, so the answer is always the customer's own choice. The value is the ISO code (`HK`).
 */
const model = defineModel<string>({ default: '' })
// Without a label or a placeholder it says "Country" and "Choose a country", in the reader's language (see below).
defineProps<{ label?: string; invalid?: boolean; disabled?: boolean; placeholder?: string }>()
// The names are shown in the reader's language (see countryLabel). The main markets keep their fixed order; the
// rest are A to Z in English, and in another language in that language's own order.
const otherCountries = computed(() => sortCountries(OTHER_COUNTRIES))
</script>

<template>
  <select
    v-model="model" :aria-label="label ?? tx('Country')" :aria-invalid="invalid || undefined" :disabled="disabled" autocomplete="country"
    class="h-11 w-full rounded-xl border bg-cream/50 px-3 text-sm outline-none focus:border-primary disabled:opacity-60"
    :class="[invalid ? 'border-amber-500' : 'border-border', model ? '' : 'text-muted-foreground']"
  >
    <option value="" disabled>{{ placeholder ?? tx('Choose a country') }}</option>
    <optgroup :label="tx('Main markets in Asia')">
      <option v-for="c in MAIN_COUNTRIES" :key="c.code" :value="c.code">{{ countryLabel(c.code) }}</option>
    </optgroup>
    <optgroup :label="tx('All other countries (A to Z)')">
      <option v-for="c in otherCountries" :key="c.code" :value="c.code">{{ countryLabel(c.code) }}</option>
    </optgroup>
  </select>
</template>
