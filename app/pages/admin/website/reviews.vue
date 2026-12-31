<script setup lang="ts">
/**
 * Website → Reviews: what customers wrote about us, and what the public pages show of it.
 *
 * A review waits here until someone approves it. "On the website" is the Reviews page, in the order of this list
 * (drag a review, or use its arrows); the ones ticked "Show on home page" are also in the row on the home page.
 * The stars and words of a review a customer typed cannot be changed here. What can: the name, job title and
 * profile picture, the photos and video (take one off and keep the words), and an English translation.
 */
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Website reviews — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('website.manage'))

const { data, status, error, refresh } = useLazyFetch<{ reviews: AdminReview[] }>('/api/admin/website/reviews')
// The list as it is worked on here. The reviews on the website are kept in their order on the Reviews page.
const rows = ref<AdminReview[]>([])
watch(data, (d) => { rows.value = d?.reviews ?? [] }, { immediate: true })

const newest = (a: AdminReview, b: AdminReview) => b.updatedAt.localeCompare(a.updatedAt)
const waiting = computed(() => rows.value.filter(r => r.status === 'pending').sort(newest))
const live = computed(() => rows.value.filter(r => r.status === 'published'))
const hidden = computed(() => rows.value.filter(r => r.status === 'hidden').sort(newest))
const groups = computed(() => [
  { id: 'pending' as const, title: 'Waiting', note: 'New reviews, and reviews their writer changed. Nobody sees them until you approve them.', list: waiting.value, empty: 'No review is waiting.' },
  { id: 'published' as const, title: 'On the website', note: 'Shown on the Reviews page in this order. Drag a review by its handle, or use the arrows, to move it.', list: live.value, empty: 'No review is on the website yet. The Reviews page says so, and the home page leaves its reviews out.' },
  { id: 'hidden' as const, title: 'Hidden', note: 'Kept, but not shown anywhere.', list: hidden.value, empty: '' }
])
// The bubble on the Reviews tab (and next to "Website" in the menu) follows this list the moment a review is
// approved, hidden, added or deleted here. Not before the list has loaded: an empty list that is still loading
// says nothing.
const { set: setWaiting } = useWebsiteWaiting()
watch(() => (data.value ? waiting.value.length : null), (n) => { if (n !== null) setWaiting('reviews', n) }, { immediate: true })
const onHome = computed(() => live.value.filter(r => r.onHome).length)
/** The order of the Reviews page as the server has it, to tell whether a drag changed anything. */
const savedOrder = ref('')
watch(data, () => { savedOrder.value = live.value.map(r => r.id).join() }, { immediate: true })

/** Puts a changed review into the list. One that just came onto the website goes to the top, as on the Reviews page. */
function put(next: AdminReview) {
  const at = rows.value.findIndex(r => r.id === next.id)
  const old = rows.value[at]
  if (!old) rows.value = [next, ...rows.value]
  else if (next.status === 'published' && old.status !== 'published') rows.value = [next, ...rows.value.filter(r => r.id !== next.id)]
  else rows.value = rows.value.map(r => (r.id === next.id ? next : r))
  // The server has already put it where it is shown here, so there is no new order to save.
  savedOrder.value = live.value.map(r => r.id).join()
}

// ---------- Approve, hide, home page ----------
/** The review a change is being saved for. */
const working = ref<string | null>(null)
async function patch(r: AdminReview, body: { status?: ReviewStatus; onHome?: boolean; translation?: string }, done: string): Promise<boolean> {
  working.value = r.id
  try {
    // An approval also says whether the customer's thank-you credit was just added (once per account).
    const { reward, ...next } = await $fetch<AdminReview>(`/api/admin/website/reviews/${r.id}`, { method: 'PATCH', body })
    put(next)
    say(reward === 'given'
      ? `${done} 1 extra full scan credit was added to their account as a thank-you.`
      : reward === 'failed'
        ? `${done} Their thank-you credit (1 extra full scan) could not be added: please add it by hand on the customer's page.`
        : done)
    return true
  } catch (err) {
    say(apiErrorMessage(err))
    await refresh()
    return false
  } finally {
    working.value = null
  }
}
const approve = (r: AdminReview) => patch(r, { status: 'published' }, `Approved. ${r.name}'s review shows on the Reviews page within about a minute.`)
const hide = (r: AdminReview) => patch(r, { status: 'hidden' }, `${r.name}'s review is hidden. It leaves the website within about a minute.`)
const setHome = (r: AdminReview, on: boolean) => patch(r, { onHome: on }, on ? `${r.name}'s review shows on the home page within about a minute.` : `${r.name}'s review leaves the home page within about a minute.`)

// ---------- English translation ----------
const translating = ref<AdminReview | null>(null)
const translation = ref('')
const dialogBusy = ref(false)
const dialogError = ref('')
function openTranslation(r: AdminReview) {
  translating.value = r
  translation.value = r.translation
  dialogError.value = ''
}
async function saveTranslation() {
  const r = translating.value
  if (!r) return
  dialogBusy.value = true
  dialogError.value = ''
  try {
    put(await $fetch<AdminReview>(`/api/admin/website/reviews/${r.id}`, { method: 'PATCH', body: { translation: translation.value } }))
    translating.value = null
    say(translation.value.trim() ? 'Saved. The translation shows under the review within about a minute.' : 'The translation was removed.')
  } catch (err) {
    dialogError.value = apiErrorMessage(err)
  } finally {
    dialogBusy.value = false
  }
}

// ---------- Delete ----------
const deleting = ref<AdminReview | null>(null)
async function remove() {
  const r = deleting.value
  if (!r) return
  dialogBusy.value = true
  dialogError.value = ''
  try {
    await $fetch(`/api/admin/website/reviews/${r.id}`, { method: 'DELETE' })
    rows.value = rows.value.filter(x => x.id !== r.id)
    savedOrder.value = live.value.map(x => x.id).join()
    deleting.value = null
    say(`${r.name}'s review was deleted, with its photos and video.`)
  } catch (err) {
    dialogError.value = apiErrorMessage(err)
  } finally {
    dialogBusy.value = false
  }
}

// ---------- The order on the Reviews page ----------

function moveLive(from: number, to: number) {
  const next = moveInList(live.value, from, to)
  rows.value = [...next, ...rows.value.filter(r => r.status !== 'published')]
}
async function saveOrder() {
  const ids = live.value.map(r => r.id)
  if (ids.join() === savedOrder.value || !ids.length) return
  try {
    await $fetch('/api/admin/website/reviews/order', { method: 'PUT', body: { ids } })
    savedOrder.value = ids.join()
    say('The new order is saved. The Reviews page shows it within about a minute.')
  } catch (err) {
    say(apiErrorMessage(err))
    await refresh()
  }
}
async function step(i: number, by: 1 | -1) {
  moveLive(i, i + by)
  await saveOrder()
}

// Dragging: a review can only be picked up by its handle, so the words in it can still be selected.
const armed = ref<string | null>(null)
const dragged = ref<string | null>(null)
function dragStart(e: DragEvent, r: AdminReview) {
  dragged.value = r.id
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', r.name)
  }
}
/** The dragged review takes the place of the one it is over once it is past that one's middle. */
function dragOver(e: DragEvent, over: AdminReview) {
  if (!dragged.value || over.status !== 'published') return
  e.preventDefault()
  if (over.id === dragged.value) return
  const from = live.value.findIndex(r => r.id === dragged.value)
  const to = live.value.findIndex(r => r.id === over.id)
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const middle = box.top + box.height / 2
  if (from < 0 || (from < to ? e.clientY < middle : e.clientY > middle)) return
  moveLive(from, to)
}
async function dragEnd() {
  armed.value = null
  if (!dragged.value) return
  dragged.value = null
  await saveOrder()
}

// ---------- Add or change a review ----------
/** 'new', or the review being changed. */
const editing = ref<AdminReview | 'new' | null>(null)
const editingReview = computed(() => (editing.value && editing.value !== 'new' ? editing.value : null))

async function tickets(wants: ReviewFileWant[], email: string): Promise<ReviewTicket[]> {
  const r = editingReview.value
  const answer = await $fetch<{ tickets: ReviewTicket[] }>('/api/admin/website/reviews/media', { method: 'POST', body: r ? { files: wants, id: r.id } : { files: wants, email } })
  return answer.tickets
}
async function saveForm(input: ReviewInput & { email?: string }) {
  const r = editingReview.value
  const next = r
    ? await $fetch<AdminReview>(`/api/admin/website/reviews/${r.id}`, { method: 'PUT', body: input })
    : await $fetch<AdminReview>('/api/admin/website/reviews', { method: 'POST', body: input })
  put(next)
  say(r ? `Saved. ${next.name}'s review shows the change within about a minute.` : `Added under "Waiting". Approve ${next.name}'s review to show it on the website.`)
}
// Only its Cancel and close buttons close the form: a slip of the hand should not throw away a typed review or a
// video that took a minute to get ready.
const closeForm = () => { editing.value = null }

const STATUS_TONES: Record<ReviewStatus, string> = { pending: adminTones.warn, published: adminTones.good, hidden: adminTones.off }
const rowButton = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold transition hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
const arrowButton = 'grid h-7 w-7 place-items-center rounded-full border border-border bg-white transition hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40'
</script>

<template>
  <div>
    <AdminPageHeader title="Website" description="The reviews customers wrote about us. A review shows on the website only after it is approved here. Customers write theirs in their dashboard (Write a review); the stars and words of a review a customer typed cannot be changed here.">
      <button v-if="manage" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110" @click="editing = 'new'"><AppIcon name="plus" class="h-4 w-4" />Add a review</button>
    </AdminPageHeader>
    <AdminWebsiteTabs />

    <p v-if="status === 'pending' && !rows.length" class="text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="error" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>
    <div v-else class="space-y-10">
      <section v-for="g in groups" v-show="g.list.length || g.empty" :key="g.id" :aria-label="g.title">
        <div class="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 class="text-lg font-extrabold tracking-tight">{{ g.title }} <span class="tabular-nums text-muted-foreground">{{ g.list.length }}</span></h2>
          <p class="text-xs text-muted-foreground">{{ g.note }}</p>
        </div>
        <p v-if="g.id === 'published' && g.list.length" class="mb-3 text-xs font-semibold" :class="onHome > REVIEW_LIMITS.home ? 'text-amber-800' : 'text-muted-foreground'">
          <template v-if="!onHome">None is ticked for the home page, so the home page leaves its reviews out.</template>
          <template v-else-if="onHome > REVIEW_LIMITS.home">{{ onHome }} are ticked for the home page. It shows the first {{ REVIEW_LIMITS.home }} of them.</template>
          <template v-else>{{ onHome }} on the home page. The home page shows a review's words only, never its photos or video.</template>
        </p>
        <p v-if="!g.list.length" class="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{{ g.empty }}</p>

        <ul class="space-y-3">
          <li v-for="(r, i) in g.list" :key="r.id" class="flex gap-3 rounded-2xl border bg-white p-4 transition"
            :class="dragged === r.id ? 'border-primary opacity-60' : 'border-border'"
            :draggable="manage && g.id === 'published' && armed === r.id"
            @dragstart="dragStart($event, r)" @dragover="dragOver($event, r)" @dragend="dragEnd" @drop.prevent>

            <!-- Moving it up and down the Reviews page -->
            <div v-if="manage && g.id === 'published'" class="flex shrink-0 flex-col items-center gap-1.5">
              <button type="button" :class="arrowButton" :disabled="i === 0" :aria-label="`Move ${r.name}'s review up`" @click="step(i, -1)"><AppIcon name="chevron" class="h-3.5 w-3.5 rotate-180" /></button>
              <span class="grid h-7 w-7 cursor-grab touch-none select-none place-items-center rounded-full text-muted-foreground hover:bg-muted active:cursor-grabbing" role="img" :aria-label="`Drag to move ${r.name}'s review`" title="Drag to move"
                @pointerdown="armed = r.id" @pointerup="armed = null">
                <svg viewBox="0 0 16 16" class="h-4 w-4" fill="currentColor" aria-hidden="true"><circle cx="5" cy="3" r="1.4" /><circle cx="11" cy="3" r="1.4" /><circle cx="5" cy="8" r="1.4" /><circle cx="11" cy="8" r="1.4" /><circle cx="5" cy="13" r="1.4" /><circle cx="11" cy="13" r="1.4" /></svg>
              </span>
              <button type="button" :class="arrowButton" :disabled="i === g.list.length - 1" :aria-label="`Move ${r.name}'s review down`" @click="step(i, 1)"><AppIcon name="chevron" class="h-3.5 w-3.5" /></button>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-start gap-3">
                <ReviewAvatar :name="r.name" :src="r.avatar" />
                <div class="min-w-0 flex-1">
                  <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span class="font-bold">{{ r.name }}</span>
                    <AdminBadge :tone="STATUS_TONES[r.status]">{{ REVIEW_STATUS_LABELS[r.status] }}</AdminBadge>
                    <AdminBadge :tone="adminTones.info">{{ REVIEW_KIND_LABELS[r.kind] }}</AdminBadge>
                    <AdminBadge v-if="r.status === 'published' && r.onHome" :tone="adminTones.brand">Home page</AdminBadge>
                    <AdminBadge v-if="r.source === 'staff'" :tone="adminTones.off">Typed in by staff</AdminBadge>
                  </p>
                  <p class="truncate text-xs text-muted-foreground">{{ [r.role, r.email].filter(Boolean).join(' · ') }}</p>
                </div>
                <ReviewStars :rating="r.rating" />
              </div>

              <p class="mt-3 whitespace-pre-line break-words text-sm leading-relaxed">{{ r.text }}</p>
              <p v-if="r.translation" class="mt-1.5 whitespace-pre-line break-words text-sm italic text-muted-foreground">“{{ r.translation }}”</p>

              <!-- Look at the photos and watch the video before approving. They load only when asked for. -->
              <div v-if="r.video || r.photos.length" class="mt-3 max-w-sm">
                <ReviewVideo v-if="r.video" :video="r.video" :name="r.name" />
                <ReviewPhotos v-else :photos="r.photos" :name="r.name" />
              </div>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <p class="text-xs text-muted-foreground">
                  Sent {{ fmtDate(r.createdAt) }}<template v-if="r.updatedAt !== r.createdAt"> · changed {{ fmtDate(r.updatedAt) }}<template v-if="r.updatedBy"> by {{ r.updatedBy }}</template></template>
                </p>
                <label v-if="manage && r.status === 'published'" class="flex cursor-pointer items-center gap-2 text-xs font-bold">
                  <input type="checkbox" class="h-4 w-4 accent-primary" :checked="r.onHome" :disabled="working === r.id" @change="setHome(r, ($event.target as HTMLInputElement).checked)" />Show on home page
                </label>
              </div>

              <div v-if="manage" class="mt-3 flex flex-wrap gap-2">
                <button v-if="r.status !== 'published'" type="button" :class="rowButton" class="!border-emerald-300 !bg-emerald-50 !text-emerald-800" :disabled="working === r.id" @click="approve(r)"><AppIcon name="check" class="h-3.5 w-3.5" />{{ r.status === 'hidden' ? 'Show on the website' : 'Approve' }}</button>
                <button v-if="r.status !== 'hidden'" type="button" :class="rowButton" :disabled="working === r.id" @click="hide(r)"><AppIcon name="eyeOff" class="h-3.5 w-3.5" />Hide</button>
                <button type="button" :class="rowButton" @click="openTranslation(r)">{{ r.translation ? 'Change the translation' : 'Add an English translation' }}</button>
                <button type="button" :class="rowButton" @click="editing = r"><AppIcon name="pen" class="h-3.5 w-3.5" />Change</button>
                <button type="button" :class="rowButton" class="hover:!border-rose-300 hover:!text-rose-700" @click="deleting = r; dialogError = ''"><AppIcon name="trash" class="h-3.5 w-3.5" />Delete</button>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </div>
    <p class="mt-6 text-xs text-muted-foreground">A change shows on the website within about a minute. When a customer changes a review that is on the website, it comes back under "Waiting" until it is approved again.</p>
    <p class="mt-1.5 text-xs text-muted-foreground">Approving the first review of an account adds 1 extra full scan credit to that account as a thank-you. It is given once per account: approving the review again, or another review from the same account, adds nothing.</p>

    <!-- English translation -->
    <AdminDialog v-if="translating" wide :title="`English translation of ${translating.name}'s review`" confirm-label="Save" :busy="dialogBusy" :error="dialogError" @close="translating = null" @confirm="saveTranslation">
      <p class="whitespace-pre-line break-words rounded-xl bg-muted/50 px-3.5 py-2.5">{{ translating.text }}</p>
      <label class="block text-xs font-bold text-muted-foreground">In English
        <textarea v-model="translation" rows="5" :maxlength="REVIEW_LIMITS.text" class="mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm font-normal text-foreground outline-none focus:border-primary" placeholder="Leave empty for a review written in English."></textarea>
      </label>
      <p class="text-xs text-muted-foreground">Shown in small italics under the customer's own words, which stay as they wrote them. If the customer changes their words later, the translation is removed.</p>
    </AdminDialog>

    <!-- Delete -->
    <AdminDialog v-if="deleting" title="Delete this review?" confirm-label="Delete the review" danger :busy="dialogBusy" :error="dialogError" @close="deleting = null" @confirm="remove">
      <p>{{ deleting.name }}'s review is deleted for good, with its photos and video. To take it off the website and keep it, use Hide instead.</p>
    </AdminDialog>

    <!-- Add or change a review. Not an AdminDialog: the review form is a form of its own. -->
    <div v-if="editing" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="review-form-title">
      <div class="mx-auto my-6 w-full max-w-5xl rounded-3xl bg-white p-6 shadow-pop">
        <div class="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="review-form-title" class="text-lg font-extrabold tracking-tight">{{ editingReview ? `Change ${editingReview.name}'s review` : 'Add a review' }}</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              <template v-if="editingReview">{{ editingReview.email }}. To take a photo or the video off and keep the words, remove it below and save.</template>
              <template v-else>For a review a customer sent you another way, such as by email or on LINE. Type it exactly as they wrote it. It goes under "Waiting" first.</template>
            </p>
          </div>
          <button type="button" class="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" aria-label="Close" @click="closeForm"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <ReviewForm :key="editingReview?.id ?? 'new'" staff :ask-email="!editingReview" :review="editingReview" :tickets="tickets" :save="saveForm" @saved="closeForm">
          <template #actions="{ busy }">
            <button type="button" class="h-11 rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted disabled:opacity-60" :disabled="busy" @click="closeForm">Cancel</button>
          </template>
        </ReviewForm>
      </div>
    </div>
  </div>
</template>
