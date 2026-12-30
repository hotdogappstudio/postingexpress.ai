<script setup lang="ts">
/**
 * One social post in the Social tab: its words (which can be changed), and what can be done with it.
 * Every post can be handed over: copied, its picture fetched, the network's own share window opened, and ticked off
 * once the person has posted it themselves. A post for a network the website is connected to (`sendable`) can also
 * be sent by us, now or at a time the person chooses.
 */
const props = defineProps<{ post: SocialPost; sendable: boolean }>()
const emit = defineEmits<{ update: [post: SocialPost]; remove: [id: string]; reload: [] }>()

const { can } = useCan()
const allowances = useAllowances()
const mayPost = computed(() => can('social.post'))
const network = computed(() => socialNetwork(props.post.network))
const name = computed(() => network.value.name)

const busy = ref<'' | 'save' | 'send' | 'schedule' | 'posted' | 'delete'>('')
const error = ref('')
const note = ref('')
let noteTimer: ReturnType<typeof setTimeout> | undefined
const say = (text: string) => {
  note.value = text
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => { note.value = '' }, 3000)
}
onBeforeUnmount(() => clearTimeout(noteTimer))

const STATUS: Record<SocialPostStatus, { label: string; style: string }> = {
  draft: { label: phrase('Draft'), style: 'bg-amber-100 text-amber-800' },
  scheduled: { label: phrase('Scheduled'), style: 'bg-sky-100 text-sky-700' },
  publishing: { label: phrase('Sending…'), style: 'bg-sky-100 text-sky-700' },
  posted: { label: phrase('Posted'), style: 'bg-emerald-100 text-emerald-700' },
  failed: { label: phrase('Did not go out'), style: 'bg-rose-100 text-rose-700' }
}
const open = computed(() => ['draft', 'scheduled', 'failed'].includes(props.post.status))
/**
 * Posted by the person themselves, not by us: it can be put back on the list. The server says which it is. A missing
 * address does not: a post we sent can be without one, and put back it would go out a second time.
 */
const byHand = computed(() => props.post.byHand)
const when = (iso: string) => new Date(iso).toLocaleString(uiTag(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// ---------- Changing the words ----------
const editing = ref(false)
const draft = ref('')
const length = computed(() => socialLength(props.post.network, (editing.value ? draft.value : props.post.text).trim()))
const problem = computed(() => editing.value ? socialPostProblem(props.post.network, draft.value, tx) : '')
/** How many hashtags this network gets, and why: shown while the post can still be changed. */
const hashtagNote = computed(() => socialHashtagNote(props.post.network, tx))
function startEdit() {
  draft.value = props.post.text
  editing.value = true
  error.value = ''
}

async function call<T>(kind: typeof busy.value, run: () => Promise<T>): Promise<T | undefined> {
  busy.value = kind
  error.value = ''
  try {
    return await run()
  } catch (err) {
    error.value = apiErrorMessage(err)
    // A post we tried to send and could not has changed on the server too (it says why): show it as it is now.
    if (kind === 'send') emit('reload')
  } finally {
    busy.value = ''
  }
}
const patch = (body: { text?: string; scheduledFor?: string | null }) => $fetch<SocialPost>(`/api/social/posts/${props.post.id}`, { method: 'PATCH', body })

async function save() {
  const saved = await call('save', () => patch({ text: draft.value }))
  if (!saved) return
  editing.value = false
  emit('update', saved)
}

// ---------- Handing it over ----------
const shareUrl = computed(() => socialShareUrl(props.post.network, { text: props.post.text, link: props.post.link, image: props.post.imageUrl }))
const openUrl = computed(() => shareUrl.value ?? network.value.home ?? null)
async function copy(quiet = false) {
  try {
    await navigator.clipboard.writeText(props.post.text)
    if (!quiet) say(tx('Copied'))
    return true
  } catch {
    error.value = tx('Your browser did not allow copying. Select the text and copy it yourself.')
    return false
  }
}
/** The network's windows mostly take only the link, so the words are put on the clipboard first, ready to paste. */
async function copyAndOpen() {
  if (await copy(true)) say(tx('Copied. Paste it into {network}.', { network: name.value }))
}
async function setPosted(posted: boolean) {
  const saved = await call('posted', () => $fetch<SocialPost>(`/api/social/posts/${props.post.id}/posted`, { method: 'POST', body: { posted } }))
  if (saved) emit('update', saved)
}

// ---------- Sending it for the person ----------
const isX = computed(() => props.post.network === 'x')
/** A post to X takes one of the month's posts to X (X charges us for each). */
const xOut = computed(() => isX.value && allowances.usedUp('x_posts'))
async function sendNow() {
  const sent = await call('send', () => $fetch<SocialPost>(`/api/social/posts/${props.post.id}/publish`, { method: 'POST' }))
  if (isX.value) allowances.refresh()
  if (sent) emit('update', sent)
}

const scheduling = ref(false)
const at = ref('')
/** A time as the date-and-time box writes it, in the person's own time zone: "2027-02-10T09:30". */
const boxTime = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}
const earliest = computed(() => boxTime(Date.now() + (SCHEDULE_MIN_MINUTES + 1) * 60_000))
function openSchedule() {
  error.value = ''
  // Tomorrow at 9:00, or the time it is already scheduled for.
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(9, 0, 0, 0)
  at.value = boxTime(props.post.scheduledFor ? Date.parse(props.post.scheduledFor) : tomorrow.getTime())
  scheduling.value = true
}
async function schedule() {
  const time = new Date(at.value).getTime()
  const wrong = scheduleProblem(time, Date.now(), tx)
  if (wrong) { error.value = wrong; return }
  const saved = await call('schedule', () => patch({ scheduledFor: new Date(time).toISOString() }))
  if (!saved) return
  scheduling.value = false
  emit('update', saved)
}
async function unschedule() {
  const saved = await call('schedule', () => patch({ scheduledFor: null }))
  if (saved) emit('update', saved)
}

const confirmDelete = ref(false)
async function remove() {
  const done = await call('delete', () => $fetch(`/api/social/posts/${props.post.id}`, { method: 'DELETE' }))
  if (done) emit('remove', props.post.id)
}

const btn = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
</script>

<template>
  <article class="rounded-2xl border border-border bg-white p-4 shadow-sm">
    <header class="flex flex-wrap items-center gap-2.5">
      <span class="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[11px] font-extrabold text-white" :style="{ background: network.color }" aria-hidden="true">{{ network.short }}</span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-extrabold">{{ name }}</p>
        <p v-if="post.articleTitle" class="truncate text-xs text-muted-foreground">{{ post.articleTitle }}</p>
      </div>
      <span v-if="post.source === 'autopilot'" class="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-secondary-foreground">{{ tx('Autopilot') }}</span>
      <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" :class="STATUS[post.status].style">{{ tx(STATUS[post.status].label) }}</span>
    </header>

    <p v-if="post.status === 'scheduled' && post.scheduledFor" class="mt-2 flex items-center gap-1.5 text-xs font-semibold text-sky-700"><AppIcon name="clock" class="h-3.5 w-3.5" />{{ tx('Goes out on {when}', { when: when(post.scheduledFor) }) }}</p>
    <p v-else-if="post.status === 'posted' && post.postedAt" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-emerald-700">
      <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-3.5 w-3.5" />{{ byHand ? tx('You posted it on {when}', { when: when(post.postedAt) }) : tx('Posted on {when}', { when: when(post.postedAt) }) }}</span>
      <a v-if="post.postUrl" :href="post.postUrl" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary hover:underline">{{ tx('See it on {network}', { network: name }) }}<AppIcon name="external" class="h-3 w-3" /></a>
    </p>
    <!-- Why it did not go out: our own sentence in the reader's language, then what the network itself answered. -->
    <div v-if="post.error" role="alert" class="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
      <p class="font-semibold">{{ tx(post.error, { network: name }) }}</p>
      <p v-if="post.errorDetail" class="mt-0.5 [overflow-wrap:anywhere]">{{ tx('{network} said: {detail}', { network: name, detail: post.errorDetail }) }}</p>
    </div>

    <div class="mt-3 flex gap-3">
      <a v-if="post.imageUrl" :href="post.imageUrl" target="_blank" rel="noopener noreferrer" class="shrink-0" :title="tx('Open the picture')">
        <img :src="post.imageUrl" :alt="tx('The picture for this post')" loading="lazy" class="h-20 w-20 rounded-xl border border-border object-cover">
      </a>
      <div class="min-w-0 flex-1">
        <template v-if="editing">
          <textarea v-model="draft" rows="7" :aria-label="tx('The words of the post')" class="w-full rounded-xl border border-border bg-white p-3 text-sm leading-relaxed focus:border-primary focus:outline-none" />
          <p v-if="problem" role="alert" class="mt-1 text-xs font-semibold text-rose-600">{{ problem }}</p>
        </template>
        <p v-else class="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{{ post.text }}</p>
        <p class="mt-1.5 text-[11px] font-semibold" :class="length > network.limit ? 'text-rose-600' : 'text-muted-foreground'">{{ tx('{used} of {limit} characters', { used: length.toLocaleString(uiTag()), limit: network.limit.toLocaleString(uiTag()) }) }}</p>
        <p v-if="open" class="mt-1 flex items-start gap-1.5 text-[11px] text-muted-foreground"><AppIcon name="tag" class="mt-0.5 h-3 w-3 shrink-0" /><span>{{ hashtagNote }}</span></p>
        <p v-if="network.picture === 'required' && !post.imageUrl" class="mt-1 text-xs font-semibold text-amber-800">{{ tx('{network} takes no post without a picture. Give the article a cover picture first.', { network: name }) }}</p>
      </div>
    </div>

    <div v-if="scheduling" class="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-muted/50 p-3">
      <label class="text-xs font-bold">{{ tx('Send it on') }}
        <input v-model="at" type="datetime-local" :min="earliest" class="mt-1 block h-9 rounded-lg border border-border bg-white px-2.5 text-sm">
      </label>
      <button type="button" :class="primary" :disabled="!!busy || !at" @click="schedule">{{ busy === 'schedule' ? tx('Saving…') : tx('Schedule it') }}</button>
      <button type="button" :class="btn" :disabled="!!busy" @click="scheduling = false">{{ tx('Cancel') }}</button>
    </div>

    <p v-if="error" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{{ error }}</p>

    <footer class="mt-3 flex flex-wrap items-center gap-2">
      <template v-if="editing">
        <button type="button" :class="primary" :disabled="!!busy || !!problem" @click="save">{{ busy === 'save' ? tx('Saving…') : tx('Save') }}</button>
        <button type="button" :class="btn" :disabled="!!busy" @click="editing = false">{{ tx('Cancel') }}</button>
      </template>
      <template v-else>
        <!-- Sent by us, when the website is connected to this network -->
        <template v-if="open && sendable && mayPost && !scheduling">
          <button type="button" :class="primary" :disabled="!!busy || xOut" @click="sendNow">
            <span v-if="busy === 'send'" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="bolt" class="h-3.5 w-3.5" />{{ busy === 'send' ? tx('Sending…') : tx('Post now') }}
          </button>
          <button v-if="post.status === 'scheduled'" type="button" :class="btn" :disabled="!!busy" @click="unschedule">{{ tx('Take off the schedule') }}</button>
          <button type="button" :class="btn" :disabled="!!busy || xOut" @click="openSchedule"><AppIcon name="calendar" class="h-3.5 w-3.5" />{{ post.status === 'scheduled' ? tx('Change the time') : tx('Schedule it') }}</button>
        </template>

        <!-- Handed over: always possible -->
        <button type="button" :class="btn" @click="copy()"><AppIcon name="copy" class="h-3.5 w-3.5" />{{ tx('Copy') }}</button>
        <a v-if="openUrl && open" :href="openUrl" target="_blank" rel="noopener noreferrer" :class="btn" @click="copyAndOpen"><AppIcon name="external" class="h-3.5 w-3.5" />{{ tx('Open {network}', { network: name }) }}</a>
        <button v-if="open && mayPost && post.status !== 'scheduled'" type="button" :class="btn" :disabled="!!busy" @click="setPosted(true)"><AppIcon name="check" class="h-3.5 w-3.5" />{{ tx('I posted it') }}</button>
        <button v-if="byHand && mayPost" type="button" :class="btn" :disabled="!!busy" @click="setPosted(false)">{{ tx('Not posted after all') }}</button>

        <button v-if="open && mayPost" type="button" :class="btn" :disabled="!!busy" @click="startEdit"><AppIcon name="pen" class="h-3.5 w-3.5" />{{ tx('Edit') }}</button>
        <template v-if="post.status !== 'publishing' && mayPost">
          <button v-if="!confirmDelete" type="button" class="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold text-muted-foreground hover:bg-rose-50 hover:text-rose-600" :disabled="!!busy" @click="confirmDelete = true"><AppIcon name="trash" class="h-3.5 w-3.5" />{{ tx('Delete') }}</button>
          <span v-else class="ml-auto flex items-center gap-2 text-xs font-semibold">
            {{ post.status === 'posted' ? tx('Remove it from this list? It stays on {network}.', { network: name }) : tx('Delete this post?') }}
            <button type="button" class="font-bold text-rose-600 hover:underline" :disabled="!!busy" @click="remove">{{ busy === 'delete' ? tx('Deleting…') : tx('Yes, delete') }}</button>
            <button type="button" class="font-bold hover:underline" @click="confirmDelete = false">{{ tx('Cancel') }}</button>
          </span>
        </template>
      </template>
      <span v-if="note" role="status" class="text-xs font-bold text-emerald-700">{{ note }}</span>
    </footer>
    <p v-if="open && sendable && xOut" class="mt-2 text-xs text-muted-foreground">{{ allowances.usedUpText('x_posts') }}</p>
    <p v-else-if="open && sendable && isX && allowances.leftText('x_posts')" class="mt-2 text-xs text-muted-foreground">{{ tx('Posts to X: {left}', { left: allowances.leftText('x_posts') }) }}</p>
  </article>
</template>
