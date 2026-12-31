<script setup lang="ts">
/**
 * Website → Files: every picture, video and document the public website uses.
 * Staff upload, download, rename, describe (alt text), replace, move and delete them here.
 */
import type { PreparedUpload } from '~/utils/siteUpload'

definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Website files — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('website.manage'))

const { data, status, error } = useLazyFetch<SiteMediaLibrary>('/api/admin/website/files')
const files = computed(() => data.value?.files ?? [])
const folders = computed(() => data.value?.folders ?? [])

/** Puts a file that was added or changed into the list, without loading everything again. */
function put(file: SiteMediaFile) {
  const lib = data.value
  if (!lib) return
  data.value = { ...lib, files: lib.files.some(f => f.id === file.id) ? lib.files.map(f => (f.id === file.id ? file : f)) : [file, ...lib.files] }
}

// ---------- Folders ----------
// The open folder is part of the address, so the browser's Back button goes up a folder.
const current = computed(() => folders.value.find(f => f.id === route.query.folder) ?? null)
const currentId = computed(() => current.value?.id ?? null)
const openFolder = (id: string | null) => navigateTo({ path: route.path, query: id ? { folder: id } : {} })

/** A folder with the folders it sits in, outermost first. */
function trailOf(id: string | null): SiteMediaFolder[] {
  const out: SiteMediaFolder[] = []
  let at = folders.value.find(f => f.id === id)
  while (at && out.length < 10) {
    out.unshift(at)
    const parent = at.parentId
    at = folders.value.find(f => f.id === parent)
  }
  return out
}
const trail = computed(() => trailOf(currentId.value))
const folderLabel = (id: string | null) => trailOf(id).map(f => f.name).join(' / ') || 'No folder'
const folderChoices = computed(() => folders.value.map(f => ({ id: f.id, label: folderLabel(f.id) })).sort((a, b) => a.label.localeCompare(b.label)))
const subfolders = computed(() => folders.value.filter(f => f.parentId === currentId.value))
const holds = (id: string) => files.value.filter(f => f.folderId === id).length + folders.value.filter(f => f.parentId === id).length

// ---------- What is shown ----------
type Show = 'all' | SiteMediaKind | 'noalt'
const q = ref('')
const show = ref<Show>('all')
const needsAlt = (f: SiteMediaFile) => f.kind === 'image' && !f.alt
// The bubble on the Files tab follows the library the moment a picture is uploaded, described or deleted here.
// Not before the library has loaded: an empty list that is still loading says nothing.
const { set: setWaiting } = useWebsiteWaiting()
watch(() => (data.value ? files.value.filter(needsAlt).length : null), (n) => { if (n !== null) setWaiting('files', n) }, { immediate: true })
const chips = computed<{ id: Show; label: string; count: number }[]>(() => [
  { id: 'all', label: 'All', count: files.value.length },
  { id: 'image', label: 'Pictures', count: files.value.filter(f => f.kind === 'image').length },
  { id: 'video', label: 'Videos', count: files.value.filter(f => f.kind === 'video').length },
  { id: 'file', label: 'Documents', count: files.value.filter(f => f.kind === 'file').length },
  { id: 'noalt', label: 'Missing alt text', count: files.value.filter(needsAlt).length }
])
/** A search or a filter looks in every folder, not only the open one. */
const everywhere = computed(() => !!q.value.trim() || show.value !== 'all')
const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  return files.value.filter(f =>
    (everywhere.value || f.folderId === currentId.value)
    && (show.value === 'all' || (show.value === 'noalt' ? needsAlt(f) : f.kind === show.value))
    && (!term || `${f.fileName} ${f.alt}`.toLowerCase().includes(term)))
})
const PAGE_SIZE = 40
const page = ref(1)
watch([q, show, currentId], () => { page.value = 1 })
const visible = computed(() => shown.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

const typeLabel = (contentType: string) => mediaTypeFor(contentType)?.label ?? 'File'
/** The lightest version of a picture, for the small previews in the grid. */
const thumb = (f: SiteMediaFile) => f.copies.at(-1)?.url ?? f.url
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
const tooLarge = (p: PreparedUpload) => {
  const kind = mediaTypeFor(p.contentType)?.kind ?? 'file'
  return p.main.size > SITE_MEDIA_LIMITS[kind] ? `This ${SITE_MEDIA_KIND_WORDS[kind]} is ${fileSizeText(p.main.size)}. The most a ${SITE_MEDIA_KIND_WORDS[kind]} can be is ${fileSizeText(SITE_MEDIA_LIMITS[kind])}.` : ''
}

// ---------- Uploading ----------
interface Item {
  key: number; file: File; name: string; alt: string
  /** A preview of a picture, straight from the person's computer. */
  preview: string
  ready: PreparedUpload | null
  state: 'preparing' | 'waiting' | 'sending' | 'failed'
  problem: string; progress: number
}
const MAX_AT_ONCE = 20
const picker = ref<HTMLInputElement>()
const queue = ref<Item[]>([])
const keep = ref(false)
const uploading = ref(false)
const uploadError = ref('')
const uploadNote = ref('')
let nextKey = 1
let round = 0

/** Gets each file marked 'preparing' ready, one after the other. A newer round (more files, the switch flipped) takes over. */
async function prepareAll() {
  const mine = ++round
  for (const item of queue.value) {
    if (mine !== round) return
    if (item.state !== 'preparing') continue
    item.problem = ''
    try {
      const ready = await prepareUpload(item.file, { keep: keep.value })
      if (mine !== round) return
      item.ready = ready
      item.problem = tooLarge(ready)
      item.state = item.problem ? 'failed' : 'waiting'
      if (item.problem) item.ready = null
    } catch (err) {
      if (mine !== round) return
      item.ready = null
      item.state = 'failed'
      item.problem = uploadProblemText(err)
    }
  }
}
// The switch changes what is sent for every file, so each one is made ready again.
watch(keep, () => {
  if (uploading.value) return
  queue.value.forEach((item) => { item.state = 'preparing'; item.ready = null })
  prepareAll()
})

function choose(list: FileList | File[] | null | undefined) {
  const chosen = [...(list ?? [])]
  if (!chosen.length || uploading.value) return
  const room = MAX_AT_ONCE - queue.value.length
  uploadError.value = ''
  uploadNote.value = chosen.length > room ? `Up to ${MAX_AT_ONCE} files can be uploaded at a time. The first ${MAX_AT_ONCE} are listed here; upload the rest afterwards.` : ''
  for (const file of chosen.slice(0, Math.max(0, room))) {
    queue.value.push({
      key: nextKey++, file, name: cleanMediaBase(file.name), alt: '',
      preview: mediaTypeFor(fileContentType(file))?.kind === 'image' ? URL.createObjectURL(file) : '',
      ready: null, state: 'preparing', problem: '', progress: 0
    })
  }
  prepareAll()
}
function picked(e: Event) {
  const input = e.target as HTMLInputElement
  choose(input.files)
  input.value = ''
}
function removeItem(item: Item) {
  if (item.preview) URL.revokeObjectURL(item.preview)
  queue.value = queue.value.filter(i => i.key !== item.key)
}
function closeUpload() {
  round++
  queue.value.forEach(i => i.preview && URL.revokeObjectURL(i.preview))
  queue.value = []
  uploadError.value = ''
  uploadNote.value = ''
}
onBeforeUnmount(closeUpload)

const savedAs = (item: Item) => (item.ready && cleanMediaBase(item.name) ? `${cleanMediaBase(item.name)}.${mediaTypeFor(item.ready.contentType)?.ext}` : '')
const sendable = computed(() => queue.value.filter(i => i.ready && cleanMediaBase(i.name)))
const preparing = computed(() => queue.value.some(i => i.state === 'preparing'))
function itemFacts(item: Item): string {
  const p = item.ready
  if (!p) return ''
  const parts = [p.changed ? `${fileSizeText(p.originalBytes)} made ${fileSizeText(p.main.size)}` : `${fileSizeText(p.main.size)}, sent as it is`, typeLabel(p.contentType)]
  if (p.width && p.height) parts.push(`${p.width} × ${p.height}`)
  if (p.copies.length) parts.push(`plus ${count(p.copies.length, 'smaller copy', 'smaller copies')} for phones`)
  return parts.join(' · ')
}

async function upload() {
  uploading.value = true
  uploadError.value = ''
  let done = 0
  for (const item of [...sendable.value]) {
    item.state = 'sending'
    item.progress = 0
    item.problem = ''
    try {
      put(await uploadSiteFile(item.ready!, { name: item.name, alt: item.alt.trim(), folderId: currentId.value }, (f) => { item.progress = f }))
      removeItem(item)
      done++
    } catch (err) {
      item.state = 'failed'
      item.problem = uploadProblemText(err)
    }
  }
  uploading.value = false
  if (done) say(`${count(done, 'file')} uploaded${current.value ? ` to ${current.value.name}` : ''}.`)
  if (queue.value.length) uploadError.value = `${count(queue.value.length, 'file')} could not be uploaded. The reason is next to each one.`
  else closeUpload()
}

// Files can also be dropped anywhere on the page.
const dragDepth = ref(0)
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
function dragEnter(e: DragEvent) { if (manage.value && hasFiles(e)) dragDepth.value++ }
function dragLeave(e: DragEvent) { if (manage.value && hasFiles(e)) dragDepth.value = Math.max(0, dragDepth.value - 1) }
function dropped(e: DragEvent) {
  dragDepth.value = 0
  if (manage.value) choose(e.dataTransfer?.files)
}

// ---------- One file ----------
const selected = ref<SiteMediaFile | null>(null)
const edit = reactive({ name: '', alt: '', folderId: '' })
const fileBusy = ref(false)
const fileError = ref('')
const ext = computed(() => (selected.value ? splitMediaName(selected.value.fileName).ext : ''))
function open(f: SiteMediaFile) {
  selected.value = f
  Object.assign(edit, { name: splitMediaName(f.fileName).base, alt: f.alt, folderId: f.folderId ?? '' })
  fileError.value = ''
  swap.value = null
  swapError.value = ''
}
/** Where a file is shown: guides have their links to it rewritten when it is renamed, picture spots follow by themselves. */
const guidesOf = (f: SiteMediaFile) => f.usedIn.filter(u => u.kind === 'guide')
const spotsOf = (f: SiteMediaFile) => f.usedIn.filter(u => u.kind === 'spot')
const newName = computed(() => cleanMediaBase(edit.name))
const changes = computed(() => {
  const f = selected.value
  if (!f) return {}
  return {
    ...(newName.value !== splitMediaName(f.fileName).base ? { name: edit.name } : {}),
    ...(edit.alt.trim() !== f.alt ? { alt: edit.alt.trim() } : {}),
    ...((edit.folderId || null) !== f.folderId ? { folderId: edit.folderId || null } : {})
  }
})
const dirty = computed(() => Object.keys(changes.value).length > 0)
async function saveFile() {
  const f = selected.value
  if (!f) return
  if (!newName.value) { fileError.value = 'Please name the file with English letters or numbers, for example "flower-shop-hong-kong". Search engines read the name.'; return }
  fileBusy.value = true
  fileError.value = ''
  try {
    const renamed = 'name' in changes.value
    const newAlt = 'alt' in changes.value
    const next = await $fetch<SiteMediaFile>(`/api/admin/website/files/${f.id}`, { method: 'PATCH', body: changes.value })
    put(next)
    selected.value = null
    const guides = guidesOf(next).length
    say(renamed
      ? `Saved. The file is now called ${next.fileName}${guides ? `, and the ${count(guides, 'guide')} showing it ${guides === 1 ? 'was' : 'were'} updated` : ''}.${spotsOf(next).length ? ' The website shows it under its new name within about a minute.' : ''}`
      : `Saved.${spotsOf(next).length && newAlt ? ' The website shows the new alt text within about a minute.' : ''}`)
  } catch (err) {
    fileError.value = apiErrorMessage(err)
  } finally {
    fileBusy.value = false
  }
}

const downloadUrl = (f: SiteMediaFile) => `${f.url}${f.url.includes('?') ? '&' : '?'}download=${encodeURIComponent(f.fileName)}`
const markdown = (f: SiteMediaFile, alt = f.alt) => `![${alt.replace(/[[\]]/g, '')}](${f.url})`
async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    say(`${what} copied.`)
  } catch {
    say('Your browser did not allow copying. Select the address and copy it by hand.')
  }
}

// Replace: a new version in the same place. The person sees what will go up before anything changes.
const replacer = ref<HTMLInputElement>()
const swap = ref<{ ready: PreparedUpload; name: string } | null>(null)
const swapBusy = ref<'' | 'preparing' | 'sending'>('')
const swapProgress = ref(0)
const swapError = ref('')
/** A picture can be replaced by a picture in another format (it is converted). Everything else needs the same format. */
const replaceAccept = (f: SiteMediaFile) => (['image/webp', 'image/jpeg', 'image/png'].includes(f.contentType) ? SITE_MEDIA_SHRINKABLE.join(',') : f.contentType)
async function pickedReplacement(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const f = selected.value
  if (!file || !f) return
  swap.value = null
  swapError.value = ''
  swapBusy.value = 'preparing'
  try {
    const ready = await prepareUpload(file, { as: f.contentType })
    const problem = tooLarge(ready)
    if (problem) swapError.value = problem
    else swap.value = { ready, name: file.name }
  } catch (err) {
    swapError.value = uploadProblemText(err)
  } finally {
    swapBusy.value = ''
  }
}
async function replace() {
  const f = selected.value
  const s = swap.value
  if (!f || !s) return
  swapBusy.value = 'sending'
  swapProgress.value = 0
  swapError.value = ''
  try {
    const next = await replaceSiteFile(f.id, s.ready, (p) => { swapProgress.value = p })
    put(next)
    // What was typed into the form and not saved yet stays as it is.
    selected.value = next
    swap.value = null
    say('Replaced. The new version shows everywhere the file is used. Browsers that kept the old one may take a moment.')
  } catch (err) {
    swapError.value = uploadProblemText(err)
  } finally {
    swapBusy.value = ''
  }
}

// Delete asks first.
const deleting = ref<SiteMediaFile | null>(null)
function askDelete(f: SiteMediaFile) {
  selected.value = null
  fileError.value = ''
  deleting.value = f
}
async function deleteFile() {
  const f = deleting.value
  if (!f || !data.value) return
  fileBusy.value = true
  fileError.value = ''
  try {
    await $fetch(`/api/admin/website/files/${f.id}`, { method: 'DELETE' })
    data.value = { ...data.value, files: data.value.files.filter(x => x.id !== f.id) }
    deleting.value = null
    say(`${f.fileName} was deleted.`)
  } catch (err) {
    fileError.value = apiErrorMessage(err)
  } finally {
    fileBusy.value = false
  }
}

// A link from another admin screen can open one file: /admin/website/files?file=<id>.
watch(() => [data.value, route.query.file] as const, ([library, id]) => {
  const f = typeof id === 'string' ? library?.files.find(x => x.id === id) : undefined
  if (!f) return
  open(f)
  navigateTo({ path: route.path, query: { ...route.query, file: undefined } }, { replace: true })
}, { immediate: true })

// ---------- Adding, renaming and deleting folders ----------
const folderForm = ref<{ mode: 'add' | 'rename'; name: string } | null>(null)
const folderDeleting = ref(false)
const folderBusy = ref(false)
const folderError = ref('')
function askFolder(mode: 'add' | 'rename') {
  folderError.value = ''
  folderForm.value = { mode, name: mode === 'rename' ? current.value?.name ?? '' : '' }
}
async function saveFolder() {
  const form = folderForm.value
  const lib = data.value
  if (!form || !lib) return
  if (!form.name.trim()) { folderError.value = 'Please give the folder a name.'; return }
  folderBusy.value = true
  folderError.value = ''
  try {
    if (form.mode === 'add') {
      const added = await $fetch<SiteMediaFolder>('/api/admin/website/folders', { method: 'POST', body: { name: form.name, parentId: currentId.value } })
      data.value = { ...lib, folders: [...lib.folders, added].sort((a, b) => a.name.localeCompare(b.name)) }
      say(`Folder "${added.name}" added.`)
    } else if (current.value) {
      const next = await $fetch<SiteMediaFolder>(`/api/admin/website/folders/${current.value.id}`, { method: 'PATCH', body: { name: form.name } })
      data.value = { ...lib, folders: lib.folders.map(f => (f.id === next.id ? next : f)) }
      say('Folder renamed.')
    }
    folderForm.value = null
  } catch (err) {
    folderError.value = apiErrorMessage(err)
  } finally {
    folderBusy.value = false
  }
}
async function deleteFolder() {
  const folder = current.value
  const lib = data.value
  if (!folder || !lib) return
  folderBusy.value = true
  folderError.value = ''
  try {
    await $fetch(`/api/admin/website/folders/${folder.id}`, { method: 'DELETE' })
    folderDeleting.value = false
    await openFolder(folder.parentId)
    data.value = { ...lib, folders: lib.folders.filter(f => f.id !== folder.id) }
    say(`Folder "${folder.name}" deleted.`)
  } catch (err) {
    folderError.value = apiErrorMessage(err)
  } finally {
    folderBusy.value = false
  }
}

const button = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
const field = 'mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary disabled:bg-muted/50 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
const dt = 'text-xs font-semibold text-muted-foreground'
</script>

<template>
  <div class="relative" @dragenter="dragEnter" @dragleave="dragLeave" @dragover.prevent @drop.prevent="dropped">
    <AdminPageHeader title="Website" description="The pictures, videos and documents the public website uses. Give each one a clear name and alt text: search engines and AI assistants read both.">
      <template v-if="manage">
        <button v-if="trail.length < SITE_FOLDER_DEPTH" type="button" class="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary" @click="askFolder('add')"><AppIcon name="folder" class="h-4 w-4" />New folder</button>
        <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110" @click="picker?.click()"><AppIcon name="upload" class="h-4 w-4" />Upload files</button>
      </template>
    </AdminPageHeader>
    <AdminWebsiteTabs />

    <input ref="picker" type="file" multiple :accept="SITE_MEDIA_ACCEPT" class="hidden" @change="picked" />
    <input ref="replacer" type="file" :accept="selected ? replaceAccept(selected) : ''" class="hidden" @change="pickedReplacement" />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search files</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="q" type="search" maxlength="100" placeholder="Search by name or alt text" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <button v-for="c in chips" :key="c.id" type="button" class="h-9 rounded-full border px-3.5 text-xs font-bold transition"
        :class="show === c.id ? 'border-primary bg-secondary text-primary' : c.id === 'noalt' && c.count ? 'border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-400' : 'border-border bg-white hover:border-primary/50'"
        :aria-pressed="show === c.id" @click="show = c.id">
        {{ c.label }} <span class="tabular-nums opacity-70">{{ c.count.toLocaleString('en') }}</span>
      </button>
    </div>

    <!-- Where we are -->
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <p v-if="everywhere" class="text-sm text-muted-foreground">Showing matches from <b class="text-foreground">all folders</b>. <button type="button" class="font-bold text-primary hover:underline" @click="q = ''; show = 'all'">Clear</button></p>
      <nav v-else class="flex flex-wrap items-center gap-1 text-sm font-bold" aria-label="Folder">
        <button type="button" class="rounded-full px-2 py-1 hover:bg-muted" :class="current ? 'text-muted-foreground' : ''" @click="openFolder(null)">All files</button>
        <template v-for="(f, i) in trail" :key="f.id">
          <AppIcon name="chevron" class="h-3.5 w-3.5 -rotate-90 text-muted-foreground" />
          <button type="button" class="rounded-full px-2 py-1 hover:bg-muted" :class="i < trail.length - 1 ? 'text-muted-foreground' : ''" @click="openFolder(f.id)">{{ f.name }}</button>
        </template>
      </nav>
      <div v-if="manage && current && !everywhere" class="flex gap-2">
        <button type="button" :class="button" @click="askFolder('rename')"><AppIcon name="pen" class="h-3.5 w-3.5" />Rename folder</button>
        <button type="button" :class="button" class="hover:!border-rose-300 hover:!text-rose-700" @click="folderError = ''; folderDeleting = true"><AppIcon name="trash" class="h-3.5 w-3.5" />Delete folder</button>
      </div>
    </div>

    <p v-if="error" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm font-semibold text-rose-800">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!data" class="py-20 text-center text-sm text-muted-foreground">{{ status === 'pending' ? 'Loading…' : '' }}</p>
    <template v-else>
      <ul v-if="!everywhere && subfolders.length" class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label="Folders">
        <li v-for="f in subfolders" :key="f.id">
          <button type="button" class="flex w-full items-center gap-3 rounded-2xl border border-border bg-white px-4 py-3 text-left transition hover:border-primary/50" @click="openFolder(f.id)">
            <AppIcon name="folder" class="h-5 w-5 shrink-0 text-primary" />
            <span class="min-w-0">
              <span class="block truncate text-sm font-bold" :title="f.name">{{ f.name }}</span>
              <span class="block text-xs text-muted-foreground">{{ holds(f.id) ? count(holds(f.id), 'item') : 'Empty' }}</span>
            </span>
          </button>
        </li>
      </ul>

      <ul v-if="visible.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label="Files">
        <li v-for="f in visible" :key="f.id">
          <button type="button" class="block w-full overflow-hidden rounded-2xl border border-border bg-white text-left transition hover:border-primary/50" :aria-label="`Open ${f.fileName}`" @click="open(f)">
            <span class="relative grid aspect-[4/3] place-items-center overflow-hidden bg-muted/60">
              <img v-if="f.kind === 'image'" :src="thumb(f)" :alt="f.alt" loading="lazy" decoding="async" class="h-full w-full" :class="f.contentType === 'image/svg+xml' ? 'object-contain p-4' : 'object-cover'" />
              <AppIcon v-else :name="f.kind === 'video' ? 'film' : 'file'" class="h-9 w-9 text-muted-foreground" />
              <AdminBadge v-if="needsAlt(f)" :tone="adminTones.warn" class="absolute left-2 top-2">No alt text</AdminBadge>
            </span>
            <span class="block px-3 py-2.5">
              <span class="block truncate text-sm font-semibold" :title="f.fileName">{{ f.fileName }}</span>
              <span class="block truncate text-xs text-muted-foreground">{{ typeLabel(f.contentType) }} · {{ fileSizeText(f.sizeBytes) }}<template v-if="f.width && f.height"> · {{ f.width }} × {{ f.height }}</template></span>
              <span v-if="everywhere" class="block truncate text-xs text-muted-foreground">In: {{ folderLabel(f.folderId) }}</span>
            </span>
          </button>
        </li>
      </ul>
      <div v-else-if="everywhere || !subfolders.length" class="rounded-3xl border border-dashed border-border bg-white px-6 py-16 text-center">
        <AppIcon name="image" class="mx-auto h-9 w-9 text-muted-foreground" />
        <p class="mt-3 font-extrabold">{{ everywhere ? 'No files match.' : current ? 'This folder is empty.' : 'No files yet.' }}</p>
        <p v-if="manage && !everywhere" class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Drop files anywhere on this page, or press "Upload files". Pictures are made lighter for you so pages load fast. You can upload {{ SITE_MEDIA_TYPE_WORDS }}.</p>
      </div>
      <AdminPager v-if="shown.length > PAGE_SIZE" v-model:page="page" :page-size="PAGE_SIZE" :total="shown.length" />
    </template>

    <!-- Shown while files are dragged over the page -->
    <div v-if="dragDepth > 0" class="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-3xl border-2 border-dashed border-primary bg-secondary/80">
      <p class="text-lg font-extrabold text-primary">Drop the files to upload them{{ current ? ` to ${current.name}` : '' }}</p>
    </div>

    <!-- Upload -->
    <AdminDialog v-if="queue.length" wide :title="`Upload ${count(queue.length, 'file')}`" :confirm-label="uploading ? 'Uploading…' : 'Upload'" :busy="uploading" :disabled="preparing || !sendable.length" :error="uploadError" @close="closeUpload" @confirm="upload">
      <p class="text-muted-foreground">Into: <b class="text-foreground">{{ current ? folderLabel(current.id) : 'All files (no folder)' }}</b>. The name becomes part of the file's address, so use plain English words that say what it shows.</p>
      <p v-if="uploadNote" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">{{ uploadNote }}</p>
      <ul class="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
        <li v-for="item in queue" :key="item.key" class="flex gap-3 rounded-2xl border border-border p-3">
          <span class="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60">
            <img v-if="item.preview" :src="item.preview" alt="" class="h-full w-full object-cover" />
            <AppIcon v-else :name="mediaTypeFor(fileContentType(item.file))?.kind === 'video' ? 'film' : 'file'" class="h-6 w-6 text-muted-foreground" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="grid gap-2 sm:grid-cols-2">
              <label :class="label">Name
                <input v-model="item.name" type="text" maxlength="120" :disabled="uploading" :aria-label="`Name of ${item.file.name}`" :class="field" />
              </label>
              <label v-if="item.preview" :class="label">Alt text: what the picture shows
                <input v-model="item.alt" type="text" :maxlength="SITE_MEDIA_ALT_MAX" :disabled="uploading" placeholder="e.g. Florist arranging roses in a Hong Kong shop" :class="field" />
              </label>
            </div>
            <p v-if="item.state === 'sending'" class="mt-2">
              <span class="block h-1.5 overflow-hidden rounded-full bg-muted"><span class="block h-full rounded-full bg-primary transition-[width]" :style="{ width: `${Math.round(item.progress * 100)}%` }" /></span>
              <span class="mt-1 block text-xs text-muted-foreground">Uploading… {{ Math.round(item.progress * 100) }}%</span>
            </p>
            <p v-else-if="item.problem" role="alert" class="mt-2 text-xs font-semibold text-rose-700">{{ item.problem }}</p>
            <p v-else-if="item.state === 'preparing'" class="mt-2 text-xs text-muted-foreground">Getting it ready…</p>
            <p v-else-if="!cleanMediaBase(item.name)" class="mt-2 text-xs font-semibold text-rose-700">Please name it with English letters or numbers, for example "flower-shop-hong-kong".</p>
            <p v-else class="mt-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">Saved as <b class="text-foreground">{{ savedAs(item) }}</b> · {{ itemFacts(item) }}</p>
          </div>
          <button v-if="!uploading" type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-rose-50 hover:text-rose-700" :aria-label="`Take ${item.file.name} off the list`" @click="removeItem(item)"><AppIcon name="x" class="h-4 w-4" /></button>
        </li>
      </ul>
      <label class="flex items-start gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
        <input v-model="keep" type="checkbox" class="mt-0.5 h-4 w-4" :disabled="uploading" />
        <span><span class="font-bold">Keep the files as they are</span><span class="block text-xs text-muted-foreground">Normally pictures are made lighter (WebP, at most {{ SITE_MEDIA_MAX_SIDE }} pixels wide or high) so pages load fast. Tick this for a logo or a picture that must not be touched.</span></span>
      </label>
    </AdminDialog>

    <!-- One file -->
    <AdminDialog v-if="selected" wide :title="selected.fileName" confirm-label="Save" :busy="fileBusy" :disabled="!manage || !dirty || !!swapBusy" :error="fileError" @close="selected = null" @confirm="saveFile">
      <div class="grid gap-5 md:grid-cols-2">
        <div class="min-w-0">
          <div class="grid min-h-40 place-items-center overflow-hidden rounded-2xl bg-muted/60">
            <img v-if="selected.kind === 'image'" :src="selected.copies[0]?.url ?? selected.url" :alt="selected.alt" class="max-h-72 w-full object-contain" />
            <video v-else-if="selected.kind === 'video'" :src="selected.url" controls preload="metadata" class="max-h-72 w-full bg-black" />
            <AppIcon v-else name="file" class="h-12 w-12 text-muted-foreground" />
          </div>
          <p :class="label" class="mt-3">Address</p>
          <!-- One click selects all of it, for copying by hand. -->
          <p class="mt-1 select-all break-all rounded-xl bg-muted/50 px-3.5 py-2 text-xs">{{ selected.url }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" :class="button" @click="copy(selected.url, 'Address')"><AppIcon name="copy" class="h-3.5 w-3.5" />Copy address</button>
            <button v-if="selected.kind === 'image'" type="button" :class="button" title="For pasting into an Editor article" @click="copy(markdown(selected, edit.alt.trim()), 'Picture code')"><AppIcon name="copy" class="h-3.5 w-3.5" />Copy for an article</button>
            <a :href="downloadUrl(selected)" :class="button"><AppIcon name="download" class="h-3.5 w-3.5" />Download</a>
            <template v-if="manage">
              <button type="button" :class="button" :disabled="!!swapBusy" @click="replacer?.click()"><AppIcon name="refresh" class="h-3.5 w-3.5" />Replace</button>
              <button type="button" :class="button" class="hover:!border-rose-300 hover:!text-rose-700" :disabled="!!swapBusy" @click="askDelete(selected)"><AppIcon name="trash" class="h-3.5 w-3.5" />Delete</button>
            </template>
          </div>
          <p v-if="swapBusy === 'preparing'" class="mt-3 text-xs text-muted-foreground">Getting the new file ready…</p>
          <p v-if="swapError" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{{ swapError }}</p>
          <div v-if="swap" class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
            <p class="font-bold [overflow-wrap:anywhere]">Replace it with {{ swap.name }}?</p>
            <p class="mt-1">{{ fileSizeText(swap.ready.main.size) }}<template v-if="swap.ready.width && swap.ready.height"> · {{ swap.ready.width }} × {{ swap.ready.height }}</template>. The name and address stay the same; the new file shows everywhere this one is used. The old version is not kept.</p>
            <p v-if="swapBusy === 'sending'" class="mt-2">
              <span class="block h-1.5 overflow-hidden rounded-full bg-amber-200"><span class="block h-full rounded-full bg-amber-600 transition-[width]" :style="{ width: `${Math.round(swapProgress * 100)}%` }" /></span>
            </p>
            <div v-else class="mt-2 flex gap-2">
              <button type="button" class="h-8 rounded-full bg-amber-600 px-3.5 text-xs font-bold text-white hover:brightness-110" @click="replace">Replace now</button>
              <button type="button" class="h-8 rounded-full bg-white px-3.5 text-xs font-bold hover:bg-amber-100" @click="swap = null">Cancel</button>
            </div>
          </div>
        </div>

        <fieldset :disabled="!manage" class="min-w-0 space-y-3">
          <label :class="label">File name
            <span class="mt-1 flex items-center gap-2">
              <input v-model="edit.name" type="text" maxlength="120" :class="field" class="!mt-0" />
              <span class="shrink-0 text-sm font-semibold text-muted-foreground">.{{ ext }}</span>
            </span>
            <span v-if="newName && newName !== edit.name" class="mt-1 block font-normal">Saved as <b>{{ newName }}.{{ ext }}</b></span>
            <span v-if="newName && newName !== splitMediaName(selected.fileName).base" class="mt-1 block font-normal text-amber-800">A new name is a new address. {{ guidesOf(selected).length ? `The ${count(guidesOf(selected).length, 'guide')} showing this file ${guidesOf(selected).length === 1 ? 'is' : 'are'} updated for you.` : '' }} {{ spotsOf(selected).length ? 'The website pages showing it follow within about a minute.' : '' }} Links to it from other websites would stop working.</span>
          </label>
          <label v-if="selected.kind === 'image'" :class="label">Alt text: what the picture shows
            <textarea v-model="edit.alt" rows="3" :maxlength="SITE_MEDIA_ALT_MAX" placeholder="e.g. Florist arranging roses in a Hong Kong shop" :class="field" />
            <span class="mt-1 block font-normal" :class="edit.alt.length > SITE_MEDIA_ALT_GOOD ? 'text-amber-800' : ''">{{ edit.alt.length }} characters. {{ !edit.alt.trim() ? 'Search engines and screen readers cannot tell what a picture shows without it.' : edit.alt.length > SITE_MEDIA_ALT_GOOD ? `Up to ${SITE_MEDIA_ALT_GOOD} is best: one plain sentence.` : 'One plain sentence is best.' }}</span>
          </label>
          <label v-else :class="label">Description (optional)
            <textarea v-model="edit.alt" rows="2" :maxlength="SITE_MEDIA_ALT_MAX" :class="field" />
          </label>
          <label :class="label">Folder
            <select v-model="edit.folderId" :class="field" class="font-semibold">
              <option value="">No folder</option>
              <option v-for="c in folderChoices" :key="c.id" :value="c.id">{{ c.label }}</option>
            </select>
          </label>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-3">
            <div><dt :class="dt">Kind and size</dt><dd class="font-semibold">{{ typeLabel(selected.contentType) }} · {{ fileSizeText(selected.sizeBytes) }}</dd></div>
            <div v-if="selected.width && selected.height"><dt :class="dt">Pixels</dt><dd class="font-semibold">{{ selected.width }} × {{ selected.height }}</dd></div>
            <div><dt :class="dt">Uploaded</dt><dd class="font-semibold [overflow-wrap:anywhere]">{{ fmtDate(selected.createdAt) }}<span class="block text-xs font-normal text-muted-foreground">{{ selected.uploadedBy }}</span></dd></div>
            <div v-if="selected.version > 1"><dt :class="dt">Replaced</dt><dd class="font-semibold">{{ count(selected.version - 1, 'time') }}, last on {{ fmtDate(selected.updatedAt) }}</dd></div>
            <div v-if="selected.copies.length" class="col-span-2"><dt :class="dt">Smaller copies for phones</dt><dd class="font-semibold">
              <template v-for="(c, i) in selected.copies" :key="c.width"><span v-if="i">, </span><a :href="c.url" target="_blank" rel="noopener" class="underline underline-offset-2 hover:text-primary">{{ c.width }} pixels wide</a></template>
            </dd></div>
            <div class="col-span-2"><dt :class="dt">Shown in</dt>
              <dd v-if="selected.usedIn.length" class="font-semibold">
                <template v-for="(u, i) in selected.usedIn" :key="`${u.kind}-${u.id}`"><span v-if="i">, </span><NuxtLink :to="u.kind === 'spot' ? { path: '/admin/website/pages', query: { pictures: u.page } } : `/admin/editor/${u.id}`" class="underline underline-offset-2 hover:text-primary">{{ u.title }}</NuxtLink></template>
              </dd>
              <dd v-else class="text-muted-foreground">No page or guide shows it yet.</dd>
            </div>
          </dl>
        </fieldset>
      </div>
    </AdminDialog>

    <AdminDialog v-if="deleting" title="Delete this file?" confirm-label="Delete" danger :busy="fileBusy" :error="fileError" @close="deleting = null" @confirm="deleteFile">
      <p class="font-semibold [overflow-wrap:anywhere]">{{ deleting.fileName }}</p>
      <p class="text-muted-foreground">The file and its smaller copies are removed from the website's storage. This cannot be undone. Anything that still links to its address will show a broken picture.</p>
    </AdminDialog>

    <AdminDialog v-if="folderForm" :title="folderForm.mode === 'add' ? 'New folder' : 'Rename folder'" :confirm-label="folderForm.mode === 'add' ? 'Add folder' : 'Rename'" :busy="folderBusy" :error="folderError" @close="folderForm = null" @confirm="saveFolder">
      <p v-if="folderForm.mode === 'add'" class="text-muted-foreground">{{ current ? `Inside "${current.name}".` : 'At the top level.' }} Folders only keep things tidy here: they are not part of a file's address.</p>
      <label :class="label">Name
        <input v-model="folderForm.name" type="text" :maxlength="SITE_FOLDER_NAME_MAX" placeholder="e.g. Home page" :class="field" />
      </label>
    </AdminDialog>

    <AdminDialog v-if="folderDeleting && current" title="Delete this folder?" confirm-label="Delete folder" danger :busy="folderBusy" :error="folderError" @close="folderDeleting = false" @confirm="deleteFolder">
      <p class="font-semibold">{{ current.name }}</p>
      <p class="text-muted-foreground">{{ holds(current.id) ? `It still holds ${count(holds(current.id), 'item')}. Move or delete them first: a folder can only be deleted when it is empty, so no file is lost by accident.` : 'The folder is empty and will be removed.' }}</p>
    </AdminDialog>
  </div>
</template>
