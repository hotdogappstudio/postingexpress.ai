<script setup lang="ts">
/**
 * What a page that reads the website's scan shows when it has no report to read (see useSiteScan):
 *   - the report could not be loaded: it says so, with a button to try again;
 *   - a scan is running: it says so, with a link to its progress;
 *   - the website was never scanned: the page's own words (`title`, `text`) on what a scan will put here, and in the
 *     slot the page's button for starting one.
 */
defineProps<{ title: string; text?: string; icon?: string }>()

const { selected } = useCurrentSite()
const { mode, running, reload } = useSiteScan()
const retrying = ref(false)
async function retry() {
  retrying.value = true
  try { await reload() } finally { retrying.value = false }
}
</script>

<template>
  <DashNeedsData v-if="mode === 'error'" icon="refresh" alert :title="tx('We could not load your latest report')">
    <button type="button" :disabled="retrying" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="retry">
      <span v-if="retrying" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Try again') }}
    </button>
  </DashNeedsData>
  <DashNeedsData v-else-if="running" icon="refresh" :title="tx('We\'re scanning {site} now', { site: selected })" :text="tx('Your results show here as soon as the scan is done.')">
    <NuxtLink :to="`/app/report/${running.id}`" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted">{{ tx('See progress') }}</NuxtLink>
  </DashNeedsData>
  <DashNeedsData v-else :icon="icon" :title="title" :text="text">
    <template v-if="$slots.default" #default><slot /></template>
  </DashNeedsData>
</template>
