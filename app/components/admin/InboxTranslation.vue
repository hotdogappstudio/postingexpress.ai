<script setup lang="ts">
// A customer's message in the staff member's language, shown under the original in an Inbox conversation.
// The original always stays above it: a translation by AI can be wrong, and the customer's own words are what counts.
const props = defineProps<{ translation: AdminTicketTranslation }>()
const from = computed(() => inboxLangName(props.translation.from))
</script>

<template>
  <p v-if="translation.text === null" class="mt-1 text-[11px] text-muted-foreground">Already in {{ inboxLangName(translation.lang) }}: nothing to translate.</p>
  <div v-else class="mt-1.5 rounded-2xl rounded-tl-md border border-primary/25 bg-secondary px-4 py-3 text-sm leading-relaxed">
    <p class="mb-1 text-[11px] font-bold text-primary">
      <AppIcon name="globe" class="mr-1 inline h-3 w-3 align-[-1.5px]" />Translated {{ from ? `from ${from} ` : '' }}by AI<template v-if="translation.cut"> · only the first {{ INBOX_TRANSLATE.maxChars.toLocaleString('en') }} characters</template>
    </p>
    <p class="whitespace-pre-wrap [overflow-wrap:anywhere]" :lang="translation.lang">{{ translation.text }}</p>
  </div>
</template>
