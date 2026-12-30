<script setup lang="ts">
const props = defineProps<{ domain: string; canEdit: boolean }>()

const request = useRequestFetch()
const { data, refresh } = useAsyncData(
  'embed-info',
  () => props.domain ? request<EmbedInfo & { count: number }>('/api/embed', { query: { domain: props.domain } }) : Promise.resolve(null),
  { watch: [() => props.domain], default: () => null }
)
defineExpose({ refresh })

const copied = ref('')
async function copy(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = key
    setTimeout(() => { if (copied.value === key) copied.value = '' }, 1500)
  } catch { error.value = tx('Your browser blocked copying. Select the text and copy it yourself.') }
}

const error = ref('')
const rotating = ref(false)
async function rotate() {
  if (!window.confirm(tx('Change the embed links? The old feed and any embed code already on websites will stop working.'))) return
  rotating.value = true
  error.value = ''
  try {
    await $fetch('/api/embed/rotate', { method: 'POST', body: { domain: props.domain } })
    await refresh()
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    rotating.value = false
  }
}
</script>

<template>
  <DashCard id="embed" :title="tx('Embed publishing')" :subtitle="tx('Show your articles on any web page, or send them to a feed reader, without a blog connection. Switch each article on from its page.')">
    <p v-if="error" role="alert" class="mb-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{{ error }}</p>
    <p v-if="!data" class="text-sm text-muted-foreground">{{ tx('Loading…') }}</p>
    <template v-else>
      <TextParts tag="p" class="text-sm" :text="data.count === 1 ? tx('{count} article published to your embed.') : tx('{count} articles published to your embed.')"><template #count><b>{{ data.count }}</b></template></TextParts>
      <div class="mt-4 space-y-4">
        <div>
          <p class="text-xs font-bold text-muted-foreground">{{ tx('Paste this on any page') }}</p>
          <div class="mt-1.5 flex items-start gap-2">
            <pre class="min-w-0 flex-1 overflow-x-auto rounded-xl bg-zinc-900 p-3 text-xs leading-relaxed text-zinc-100">{{ data.snippet }}</pre>
            <button type="button" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="copy('snippet', data.snippet)"><AppIcon :name="copied === 'snippet' ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied === 'snippet' ? tx('Copied') : tx('Copy') }}</button>
          </div>
        </div>
        <div v-for="f in [{ k: 'feed', label: tx('RSS feed'), url: data.feedUrl }, { k: 'json', label: tx('JSON feed'), url: data.jsonUrl }]" :key="f.k">
          <p class="text-xs font-bold text-muted-foreground">{{ f.label }}</p>
          <div class="mt-1.5 flex items-center gap-2">
            <a :href="f.url" target="_blank" rel="noopener" class="min-w-0 flex-1 truncate rounded-xl border border-border bg-cream/40 px-3 py-2 text-xs font-semibold text-primary hover:underline">{{ f.url }}</a>
            <button type="button" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="copy(f.k, f.url)"><AppIcon :name="copied === f.k ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied === f.k ? tx('Copied') : tx('Copy') }}</button>
          </div>
        </div>
      </div>
      <button v-if="canEdit" type="button" :disabled="rotating" class="mt-4 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted disabled:opacity-60" @click="rotate"><AppIcon name="refresh" class="h-3.5 w-3.5" :class="rotating && 'animate-spin'" />{{ tx('Make new links') }}</button>
    </template>
  </DashCard>
</template>
