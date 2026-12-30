<script setup lang="ts">
/**
 * Choosing a picture from the website's library (Website → Files), for putting it somewhere: into an Editor article,
 * or into a picture spot on a public page. It only lists pictures; uploading is done in the library itself.
 */
const props = withDefaults(defineProps<{
  title?: string
  confirmLabel?: string
  /**
   * An article gets its own alt text, written here. A picture spot (`false`) always shows the alt text saved in the
   * library, so here it is only shown.
   */
  askAlt?: boolean
  /**
   * Only pictures of these kinds ('image/jpeg', …) are listed. For places that cannot show every kind: an email
   * shows an empty box for WebP and SVG in some mail apps. Left out: every picture.
   */
  types?: readonly string[]
  /** Those kinds in words ("JPG, PNG or GIF"), to say so when the library has none of them. */
  typesWords?: string
  busy?: boolean
  error?: string
}>(), { title: 'Insert a picture', confirmLabel: 'Insert picture', askAlt: true })
const emit = defineEmits<{ close: []; pick: [choice: { file: SiteMediaFile; alt: string }] }>()

const { data, status, error } = useLazyFetch<SiteMediaLibrary>('/api/admin/website/files')
const pictures = computed(() => (data.value?.files ?? []).filter(f => f.kind === 'image' && (!props.types || props.types.includes(f.contentType))))
const folderName = (id: string | null) => data.value?.folders.find(f => f.id === id)?.name ?? ''

const q = ref('')
const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  return pictures.value.filter(f => !term || `${f.fileName} ${f.alt} ${folderName(f.folderId)}`.toLowerCase().includes(term)).slice(0, 60)
})

const chosen = ref<SiteMediaFile | null>(null)
const alt = ref('')
function choose(f: SiteMediaFile) {
  chosen.value = f
  alt.value = f.alt
}
const thumb = (f: SiteMediaFile) => f.copies.at(-1)?.url ?? f.url
</script>

<template>
  <AdminDialog wide :title="props.title" :confirm-label="props.confirmLabel" :disabled="!chosen" :busy="props.busy" :error="props.error" @close="emit('close')" @confirm="chosen && emit('pick', { file: chosen, alt: alt.trim() })">
    <label class="relative block">
      <span class="sr-only">Search pictures</span>
      <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
      <input v-model="q" type="search" maxlength="100" placeholder="Search by name, alt text or folder" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
    </label>

    <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!data" class="py-10 text-center text-muted-foreground">{{ status === 'pending' ? 'Loading…' : '' }}</p>
    <p v-else-if="!shown.length" class="py-10 text-center text-muted-foreground">
      {{ pictures.length ? 'No pictures match.' : typesWords ? `The library has no ${typesWords} pictures yet.` : 'The library has no pictures yet.' }}
      <a href="/admin/website/files" target="_blank" rel="noopener" class="font-bold text-primary hover:underline">Upload one under Website → Files</a>, then open this again.
    </p>
    <ul v-else class="grid max-h-[40vh] grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-4 md:grid-cols-5" aria-label="Pictures">
      <li v-for="f in shown" :key="f.id">
        <button type="button" class="block w-full overflow-hidden rounded-xl border-2 bg-white text-left" :class="chosen?.id === f.id ? 'border-primary ring-2 ring-primary/20' : 'border-transparent hover:border-primary/40'" :aria-pressed="chosen?.id === f.id" :aria-label="`Choose ${f.fileName}`" @click="choose(f)">
          <span class="grid aspect-[4/3] place-items-center overflow-hidden bg-muted/60">
            <img :src="thumb(f)" :alt="f.alt" loading="lazy" decoding="async" class="h-full w-full" :class="f.contentType === 'image/svg+xml' ? 'object-contain p-3' : 'object-cover'" />
          </span>
          <span class="block truncate px-2 py-1.5 text-xs font-semibold" :title="f.fileName">{{ f.fileName }}</span>
        </button>
      </li>
    </ul>

    <p v-if="chosen && !askAlt" class="rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
      <b class="text-foreground">{{ chosen.fileName }}</b>
      <template v-if="chosen.alt"> · Alt text: {{ chosen.alt }}</template>
      <span v-else class="font-semibold text-amber-800"> · No alt text yet. Write one under Website → Files, so search engines can tell what the picture shows.</span>
    </p>
    <label v-else-if="chosen" class="block text-xs font-bold text-muted-foreground">Alt text: what the picture shows
      <input v-model="alt" type="text" :maxlength="SITE_MEDIA_ALT_MAX" placeholder="e.g. Florist arranging roses in a Hong Kong shop" class="mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary" />
      <span class="mt-1 block font-normal" :class="alt.trim() ? '' : 'text-amber-800'">{{ alt.trim() ? 'Used for this article only. The alt text saved in the library stays as it is.' : 'Without it, search engines and screen readers cannot tell what the picture shows.' }}</span>
    </label>
  </AdminDialog>
</template>
