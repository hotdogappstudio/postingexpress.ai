<script setup lang="ts">
/**
 * Website → Pages → Pictures: the picture spots of one public page (see shared/utils/siteSlots.ts). For each spot
 * staff can choose a file from the library, copy the original into the library (so it gets a clear file name and
 * alt text), or put the original back. Every change is saved at once, so the pop-up only has a "Done" button.
 */
const props = defineProps<{ page: { path: string; name: string }; spots: SiteSlotRow[]; manage: boolean }>()
const emit = defineEmits<{ close: []; changed: [row: SiteSlotRow] }>()
const { say } = useAdminNotice()

/** What is being done to a spot right now, and what went wrong the last time, by the spot's id. */
const working = ref<Record<string, string>>({})
const problems = ref<Record<string, string>>({})
const busy = computed(() => Object.keys(working.value).length > 0)
function start(s: SiteSlotRow, what: string) {
  working.value = { ...working.value, [s.id]: what }
  const { [s.id]: _gone, ...rest } = problems.value
  problems.value = rest
}
function stop(s: SiteSlotRow, problem = '') {
  const { [s.id]: _done, ...rest } = working.value
  working.value = rest
  if (problem) problems.value = { ...problems.value, [s.id]: problem }
}

/** The narrowest copy is plenty for a small preview. */
const thumb = (s: SiteSlotRow) => (s.file ? s.file.copies.at(-1)?.url ?? s.file.url : s.originalUrl)
const isStock = (s: SiteSlotRow) => s.originalUrl.startsWith('http')
const otherPages = (s: SiteSlotRow) => s.pages.filter(p => p !== props.page.path).map(p => sitePage(p)?.name ?? p)

async function put(s: SiteSlotRow, mediaId: string | null): Promise<void> {
  emit('changed', await $fetch<SiteSlotRow>(`/api/admin/website/slots/${s.id}`, { method: 'PUT', body: { mediaId } }))
}

// ---------- Choosing a file from the library ----------
const picking = ref<SiteSlotRow | null>(null)
const pickBusy = ref(false)
const pickError = ref('')
function choose(s: SiteSlotRow) {
  picking.value = s
  pickError.value = ''
}
async function pick({ file }: { file: SiteMediaFile }) {
  const s = picking.value
  if (!s) return
  pickBusy.value = true
  pickError.value = ''
  try {
    await put(s, file.id)
    picking.value = null
    say(`Saved. The website shows ${file.fileName} there within about a minute.`)
  } catch (err) {
    pickError.value = apiErrorMessage(err)
  } finally {
    pickBusy.value = false
  }
}

// ---------- Copying the original into the library ----------
/**
 * Fetches the original (our own file, or the stock photo from Unsplash), shrinks and uploads it like any other
 * picture, and shows the new library file in the spot. The page looks the same afterwards; the gain is a file of our
 * own with a readable name and an alt text.
 */
async function copyIn(s: SiteSlotRow) {
  start(s, 'Fetching the picture…')
  try {
    let original: Blob
    try {
      const res = await fetch(s.copyUrl)
      if (!res.ok) throw new Error(String(res.status))
      original = await res.blob()
    } catch {
      throw new UploadProblem('The original picture could not be fetched. Please check your connection and try again.')
    }
    const type = mediaTypeFor(original.type) ?? mediaTypeFor('image/jpeg')!
    const prepared = await prepareUpload(new File([original], `${s.fileName}.${type.ext}`, { type: type.type }))
    start(s, 'Saving it in the library…')
    const file = await uploadSiteFile(prepared, { name: s.fileName, alt: s.alt, folderId: null })
    await put(s, file.id)
    stop(s)
    say(`Copied into the library as ${file.fileName}. You can change its name and alt text under Files.`)
  } catch (err) {
    stop(s, uploadProblemText(err))
  }
}

async function reset(s: SiteSlotRow) {
  start(s, 'Putting the original back…')
  try {
    await put(s, null)
    stop(s)
    say('Saved. The website shows the original picture there again within about a minute.')
  } catch (err) {
    stop(s, apiErrorMessage(err))
  }
}

const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
</script>

<template>
  <!-- One pop-up at a time: Esc then closes only the one that is open. -->
  <AdminMediaPicker v-if="picking" :title="`Choose a picture: ${picking.name}`" confirm-label="Show this picture" :ask-alt="false" :busy="pickBusy" :error="pickError" @close="picking = null" @pick="pick" />
  <AdminDialog v-else wide no-cancel :title="`Pictures on ${page.name}`" confirm-label="Done" :busy="busy" @close="emit('close')" @confirm="emit('close')">
    <p class="text-muted-foreground">
      Each picture has its own place on the page. Choose a file from the library to show there instead, or copy the picture into the library so it gets a clear file name and an alt text.
      A change shows on the website within about a minute.
    </p>
    <ul class="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-2xl border border-border" :aria-label="`Pictures on ${page.name}`">
      <li v-for="s in spots" :key="s.id" class="flex flex-wrap items-center gap-3 px-3.5 py-3">
        <img :src="thumb(s)" alt="" loading="lazy" decoding="async" class="h-14 w-14 shrink-0 rounded-xl bg-muted object-cover" />
        <div class="min-w-0 flex-1 basis-56">
          <p class="font-semibold">{{ s.name }}</p>
          <p v-if="s.file" class="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            From the library:
            <NuxtLink :to="{ path: '/admin/website/files', query: { file: s.file.id } }" class="font-semibold underline underline-offset-2 hover:text-primary">{{ s.file.fileName }}</NuxtLink>
            <template v-if="s.file.alt"> · Alt text: {{ s.file.alt }}</template>
            <span v-else class="font-semibold text-amber-800"> · No alt text yet</span>
          </p>
          <p v-else class="text-xs text-muted-foreground">{{ isStock(s) ? 'The original: a stock photo kept on another website (Unsplash).' : 'The original picture.' }}</p>
          <p v-if="otherPages(s).length" class="text-xs text-muted-foreground">Also shown on: {{ otherPages(s).join(', ') }}</p>
          <p v-if="working[s.id]" role="status" class="text-xs font-semibold text-primary">{{ working[s.id] }}</p>
          <p v-else-if="problems[s.id]" role="alert" class="text-xs font-semibold text-rose-700">{{ problems[s.id] }}</p>
        </div>
        <div v-if="manage" class="flex flex-wrap gap-1.5">
          <button type="button" :class="rowButton" :disabled="busy" :aria-label="`Change picture: ${s.name}`" @click="choose(s)">Change picture</button>
          <button v-if="!s.file" type="button" :class="rowButton" :disabled="busy" :aria-label="`Copy into the library: ${s.name}`" @click="copyIn(s)">Copy into the library</button>
          <button v-else type="button" :class="rowButton" :disabled="busy" :aria-label="`Back to the original: ${s.name}`" @click="reset(s)">Back to the original</button>
        </div>
      </li>
    </ul>
  </AdminDialog>
</template>
