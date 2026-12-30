<script setup lang="ts">
/**
 * Where the content reading of a website stands, said in one note (see useContentReading):
 *   - it is running: grey, with roughly how long it takes;
 *   - it failed: red, with what to do and a "Try again" button (see .cursor/rules/red-notices.mdc).
 * Nothing is shown once the website has been read.
 *
 * Only a website that AI Content works on without SEO & GEO Scan has a reading. The sentence itself comes from the
 * server, already in the reader's language (ContentReadingState.message).
 */
defineProps<{
  reading: ContentReadingState
  /** This person may start a reading (the same right as writing an article). */
  canEdit: boolean
}>()
const { retry, busy, error } = useContentReading()
</script>

<template>
  <p v-if="reading.status === 'reading'" role="status" class="flex items-start gap-2 text-sm text-muted-foreground">
    <span class="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-secondary border-t-primary" />
    <span class="min-w-0 [overflow-wrap:anywhere]">{{ reading.message }} {{ tx('You do not have to wait here: this page fills in by itself when it is done.') }}</span>
  </p>
  <div v-else-if="reading.status === 'failed'" role="alert" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
    <p class="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">
      {{ error || reading.message }}
      <template v-if="reading.canRetry && !canEdit">{{ ' ' }}{{ tx('Ask the account owner to try again, or to let you write articles.') }}</template>
    </p>
    <button v-if="reading.canRetry && canEdit" type="button" :disabled="busy" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60" @click="retry">
      <span v-if="busy" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Try again') }}
    </button>
    <NuxtLinkLocale v-else-if="!reading.canRetry" to="/contact" class="shrink-0 font-bold underline">{{ tx('Contact us') }}</NuxtLinkLocale>
  </div>
</template>
