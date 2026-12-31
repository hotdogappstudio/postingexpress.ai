<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Inbox — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { can } = useStaff()
const { say } = useAdminNotice()

type Status = AdminTicket['status']
type Tab = StaffInboxId | 'all'
const STATUSES: Status[] = ['open', 'pending', 'closed']
const STATUS_TONE: Record<Status, AdminTone> = {
  open: { label: 'Open', tone: adminTones.warn },
  pending: { label: 'Waiting', tone: adminTones.info },
  closed: { label: 'Closed', tone: adminTones.off }
}

// Nothing picked yet: the server shows all the person's mailboxes together (or their only one).
const asked = route.query.inbox
const inbox = ref<Tab | ''>(asked === 'all' || STAFF_INBOXES.some(i => i.id === asked) ? asked as Tab : '')
const status = ref<Status | ''>('open')
const typed = ref('')
const search = ref('')
const page = ref(1)

// "Unread only" shows unread questions whatever their status, so one that was turned back to unread is easy to find.
// The status that was picked comes back when it is switched off.
const unreadOnly = ref(false)
let statusBefore: Status | '' = 'open'
function toggleUnreadOnly() {
  unreadOnly.value = !unreadOnly.value
  if (unreadOnly.value) {
    statusBefore = status.value
    status.value = ''
  } else {
    status.value = statusBefore
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { search.value = v.trim() }, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
watch([inbox, status, search, unreadOnly], () => { page.value = 1 })

const query = computed(() => ({
  inbox: inbox.value || undefined, status: status.value || undefined, unread: unreadOnly.value ? '1' : undefined,
  q: search.value || undefined, page: page.value, pageSize: 25
}))
const { data, status: state, error, refresh } = useLazyFetch<AdminInboxPage>('/api/admin/inbox', { query })

// The bubble next to "Inbox" in the menu shows the same number as this page: every time the list is read the bubble
// follows, and when the menu notices a new email (it looks every minute) the list is read again.
const { unread: unreadCount } = useInboxUnread()
watch(data, (d) => { if (d) unreadCount.value = d.unread })
watch(unreadCount, (n) => { if (data.value && n !== data.value.unread) refresh() })

// "All" first, when the person has more than one mailbox. Each tab shows how many questions are still open in it.
const tabs = computed(() => {
  const boxes = data.value?.mailboxes ?? []
  const each = boxes.map(m => ({ id: m.id as Tab, name: m.email, open: m.open }))
  return boxes.length > 1 ? [{ id: 'all' as Tab, name: 'All', open: boxes.reduce((n, m) => n + m.open, 0) }, ...each] : each
})
const shown = computed(() => (data.value?.inbox === 'all' ? 'your inboxes' : data.value?.mailboxes.find(m => m.id === data.value?.inbox)?.email ?? 'this inbox'))

// ---------- One conversation: the question, the replies sent so far, and a box to answer ----------
const viewing = ref<AdminTicket | null>(null)
const replies = ref<AdminTicketReply[]>([])
const forwards = ref<AdminTicketForward[]>([])
// What followed the question, in the order it happened: replies, the customer's answers, and where it was forwarded to.
const timeline = computed(() => [
  ...replies.value.map(r => ({ kind: 'reply' as const, at: r.createdAt, reply: r })),
  ...forwards.value.map(f => ({ kind: 'forward' as const, at: f.createdAt, forward: f }))
].sort((a, b) => a.at.localeCompare(b.at)))
const threadState = ref<'ready' | 'loading' | 'failed'>('ready')
const busy = ref<Status | ''>('')
const actionError = ref('')
const talk = ref<HTMLElement | null>(null)
const toEnd = () => nextTick(() => talk.value?.scrollTo({ top: talk.value.scrollHeight }))

// A half-written reply is kept while the page stays open, so closing the box by accident does not lose it.
// With it: the staff member's own words, when the reply in the box is a translation of them, and the files attached.
const drafts = new Map<string, { text: string, original: string | null, note: string, files: ReplyFile[] }>()
const replyText = ref('')
const sending = ref(false)
const replyError = ref('')
const replyLeft = computed(() => STAFF_REPLY_MAX - replyText.value.length)

// ---------- Files sent along with the reply ----------
// Each file starts uploading when it is chosen (AdminInboxReplyFiles); the reply waits until all of them have arrived.
const replyFiles = ref<ReplyFile[]>([])
const filesUploading = computed(() => replyFiles.value.some(f => f.state === 'sending'))
const filesBox = ref<{ add: (list: FileList | File[] | null | undefined) => void } | null>(null)
// Files can be dropped anywhere on the open conversation.
const dragDepth = ref(0)
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
function dragEnter(e: DragEvent) { if (hasFiles(e)) dragDepth.value++ }
function dragLeave(e: DragEvent) { if (hasFiles(e)) dragDepth.value = Math.max(0, dragDepth.value - 1) }
function dropped(e: DragEvent) {
  dragDepth.value = 0
  filesBox.value?.add(e.dataTransfer?.files)
}
/** A picture copied to the clipboard (a screenshot) and pasted into the reply is attached. Pasted text stays text. */
function pasted(e: ClipboardEvent) {
  const files = e.clipboardData?.files
  // Word and Excel put a picture of the copied text on the clipboard too: when there is text, the text is what is meant.
  if (!files?.length || e.clipboardData?.getData('text/plain')) return
  e.preventDefault()
  filesBox.value?.add(files)
}

// ---------- Translation: read the customer's messages in your own language, and answer in theirs ----------
// Nothing is translated until a button is pressed: an AI model does it, and that costs money. The server counts
// every press (INBOX_TRANSLATE) and says what is left; the buttons switch off, with the reason, once the person's
// presses for the day or the company's limit for the month are used up.
const READ_LANG_KEY = 'sx-inbox-read-lang'
function rememberedLang(): InboxLangId {
  try {
    const kept = localStorage.getItem(READ_LANG_KEY)
    return isInboxLang(kept) ? kept : INBOX_LANG_DEFAULT
  } catch {
    return INBOX_LANG_DEFAULT
  }
}
/** The language this staff member reads in. Remembered in the browser. */
const readLang = ref<InboxLangId>(rememberedLang())
const translations = ref<AdminTicketTranslation[]>([])
const translateState = ref<AdminInboxTranslateState | null>(null)
const translating = ref(false)
const translateError = ref('')
/** Why the Translate buttons are off. Empty when they are not. */
const translateOff = computed(() => (translateState.value ? inboxTranslateBlock(translateState.value) : ''))
const translationOf = (messageId: string) => translations.value.find(t => t.messageId === messageId && t.lang === readLang.value)
/** The customer's messages, oldest first: the question, then every answer they emailed. */
const theirMessages = computed(() => (viewing.value ? [viewing.value.id, ...replies.value.filter(r => r.fromCustomer).map(r => r.id)] : []))
const untranslated = computed(() => theirMessages.value.filter(id => !translationOf(id)).length)
const translateLabel = computed(() => {
  if (translating.value) return 'Translating…'
  if (!untranslated.value) return 'Translated'
  return untranslated.value < theirMessages.value.length ? 'Translate new messages' : 'Translate'
})
/** The language the customer last wrote in, once a translation has told us. Shown in the reply's language list. */
const customerLang = computed(() => {
  for (const id of [...theirMessages.value].reverse()) {
    const from = translationOf(id)?.from
    if (from) return inboxLangName(from)
  }
  return ''
})

/** A refusal says what is left: err.data is the server's answer, and its own `data` the limits. True when a limit is the reason. */
function noteLimits(err: unknown): boolean {
  const now = (err as { data?: { data?: Partial<AdminInboxTranslateState> } })?.data?.data
  if (!now || typeof now.left !== 'number' || typeof now.capReached !== 'boolean') return false
  translateState.value = { left: now.left, resetAt: now.resetAt ?? null, capReached: now.capReached }
  return !!translateOff.value
}

async function translate() {
  const t = viewing.value
  const lang = readLang.value
  if (!t || translating.value || translateOff.value) return
  translating.value = true
  translateError.value = ''
  try {
    const res = await $fetch<AdminInboxTranslated>(`/api/admin/inbox/${t.id}/translate`, { method: 'POST', body: { lang } })
    translateState.value = res.translate
    // Another question may have been opened, or another language picked, while this was being translated.
    if (viewing.value?.id !== t.id || readLang.value !== lang) return
    translations.value = res.translations
    if (res.waiting) translateError.value = `${res.waiting} ${res.waiting === 1 ? 'message is' : 'messages are'} not translated yet. Press the button again for the rest.`
  } catch (err) {
    // A limit that is reached shows its own reason next to the button.
    if (!noteLimits(err) && viewing.value?.id === t.id) translateError.value = apiErrorMessage(err)
  } finally {
    translating.value = false
  }
}

// Another language picked: it is remembered, and what was already saved in that language is shown.
watch(readLang, (lang) => {
  try {
    localStorage.setItem(READ_LANG_KEY, lang)
  } catch {
    // Private browsing: the choice lasts until the page is closed.
  }
  translations.value = []
  translateError.value = ''
  if (viewing.value) loadThread(viewing.value)
})

// The reply: written in the staff member's language, translated into the customer's before it is sent.
const replyTo = ref<InboxLangId | 'auto'>('auto')
/** The staff member's own words from before the reply was translated, or null when the box holds their own words. */
const replyOriginal = ref<string | null>(null)
const replyNote = ref('')
const translatingReply = ref(false)

async function translateDraft() {
  const t = viewing.value
  const mine = replyText.value.trim()
  if (!t || translatingReply.value || sending.value || translateOff.value || replyOriginal.value !== null) return
  if (!mine) { replyError.value = 'Please write your reply first.'; return }
  translatingReply.value = true
  replyError.value = ''
  replyNote.value = ''
  try {
    const res = await $fetch<AdminReplyTranslated>(`/api/admin/inbox/${t.id}/translate-reply`, { method: 'POST', body: { text: mine, to: replyTo.value } })
    translateState.value = res.translate
    if (viewing.value?.id !== t.id) return
    const name = inboxLangName(res.language) || 'the customer\'s language'
    if (res.text === null) {
      replyNote.value = `Your reply is already written in ${name}. Nothing was changed.`
      return
    }
    replyOriginal.value = mine
    replyText.value = res.text
    replyNote.value = `Translated into ${name} by AI. Check that names, numbers and links are still right before you send. Your own words are kept with the reply for your teammates.`
  } catch (err) {
    if (!noteLimits(err) && viewing.value?.id === t.id) replyError.value = apiErrorMessage(err)
  } finally {
    translatingReply.value = false
  }
}
function backToOwnWords() {
  if (replyOriginal.value === null) return
  replyText.value = replyOriginal.value
  replyOriginal.value = null
  replyNote.value = ''
}
// An emptied box starts over: what is typed next is the staff member's own words again.
watch(replyText, (text) => {
  if (text.trim()) return
  replyOriginal.value = null
  replyNote.value = ''
})

async function loadThread(t: AdminTicket) {
  threadState.value = 'loading'
  try {
    const thread = await $fetch<AdminTicketThread>(`/api/admin/inbox/${t.id}`, { query: { lang: readLang.value } })
    // Another question may have been opened while this one was loading.
    if (viewing.value?.id !== t.id) return
    // Opening it is reading it, whatever the list said a moment ago.
    viewing.value = { ...thread.ticket, unread: false }
    replies.value = thread.replies
    forwards.value = thread.forwards
    translations.value = thread.translations
    translateState.value = thread.translate
    threadState.value = 'ready'
    toEnd()
    if (thread.ticket.unread) markRead(t.id)
  } catch {
    if (viewing.value?.id === t.id) threadState.value = 'failed'
  }
}
function open(t: AdminTicket) {
  actionError.value = ''
  replyError.value = ''
  replies.value = []
  forwards.value = []
  translations.value = []
  translateError.value = ''
  const draft = drafts.get(t.id)
  replyText.value = draft?.text ?? ''
  replyOriginal.value = draft?.original ?? null
  replyNote.value = draft?.note ?? ''
  replyFiles.value = draft?.files ?? []
  dragDepth.value = 0
  replyTo.value = 'auto'
  viewing.value = t
  loadThread(t)
}

// ---------- Read and unread: shared by everyone who has the mailbox ----------
/** Opening a question makes it read. Done quietly: a failure only means it still shows as unread. */
async function markRead(id: string) {
  try {
    await $fetch<AdminTicket>(`/api/admin/inbox/${id}/read`, { method: 'POST', body: { read: true } })
    await refresh()
  } catch {
    // Nothing to tell the person: they are reading the question either way.
  }
}

const marking = ref('')
/** The button in the list and in the conversation: turns a question back to unread, or marks it read without opening it. */
async function setRead(t: AdminTicket, read: boolean) {
  if (marking.value) return
  marking.value = t.id
  actionError.value = ''
  try {
    await $fetch<AdminTicket>(`/api/admin/inbox/${t.id}/read`, { method: 'POST', body: { read } })
    // Turning the open question back to unread closes it, like putting a letter back on the pile.
    if (!read && viewing.value?.id === t.id) close()
    say(`${t.ticketNo} is ${read ? 'marked as read' : 'unread again'}.`)
    await refresh()
  } catch (err) {
    if (viewing.value?.id === t.id) actionError.value = apiErrorMessage(err)
    else say(apiErrorMessage(err))
  } finally {
    marking.value = ''
  }
}

// ---------- Forward: email the conversation to a teammate or to someone outside ----------
const forwarding = ref<AdminTicket | null>(null)
const forwardTo = ref('')
const forwardNote = ref('')
const forwardBusy = ref(false)
const forwardError = ref('')
function openForward(t: AdminTicket) {
  forwardTo.value = ''
  forwardNote.value = ''
  forwardError.value = ''
  forwarding.value = t
}
async function sendForward() {
  const t = forwarding.value
  const to = forwardTo.value.trim()
  if (!t || forwardBusy.value) return
  if (!to) { forwardError.value = 'Please enter the email address to forward to.'; return }
  forwardBusy.value = true
  forwardError.value = ''
  try {
    const thread = await $fetch<AdminTicketThread>(`/api/admin/inbox/${t.id}/forward`, { method: 'POST', body: { to, note: forwardNote.value } })
    if (viewing.value?.id === t.id) {
      forwards.value = thread.forwards
      translateState.value = thread.translate
      toEnd()
    }
    forwarding.value = null
    say(`${t.ticketNo} forwarded to ${to.toLowerCase()}.`)
  } catch (err) {
    forwardError.value = apiErrorMessage(err)
  } finally {
    forwardBusy.value = false
  }
}
function close() {
  const t = viewing.value
  if (t) {
    // A file that is still uploading keeps going, and is there when the conversation is opened again.
    if (replyText.value.trim() || replyFiles.value.length) drafts.set(t.id, { text: replyText.value, original: replyOriginal.value, note: replyNote.value, files: replyFiles.value })
    else drafts.delete(t.id)
  }
  viewing.value = null
}

async function send() {
  const t = viewing.value
  const body = replyText.value.trim()
  if (!t || sending.value || translatingReply.value) return
  if (!body) { replyError.value = 'Please write your reply first.'; return }
  // The reply goes out with every file in the list, or not at all: the customer never gets it with one missing.
  if (filesUploading.value) { replyError.value = 'Please wait until the files have finished uploading.'; return }
  if (replyFiles.value.some(f => f.state === 'failed')) { replyError.value = 'One of the files could not be attached. Take it off the reply (you can attach it again), then send.'; return }
  const attachments = replyFiles.value.flatMap(f => (f.id ? [f.id] : []))
  sending.value = true
  replyError.value = ''
  try {
    // A translated reply goes out with the staff member's own words next to it: they are kept, never emailed.
    const thread = await $fetch<AdminTicketThread>(`/api/admin/inbox/${t.id}/reply`, {
      method: 'POST', query: { lang: readLang.value }, body: { body, original: replyOriginal.value ?? undefined, attachments }
    })
    drafts.delete(t.id)
    if (viewing.value?.id === t.id) {
      viewing.value = thread.ticket
      replies.value = thread.replies
      forwards.value = thread.forwards
      translations.value = thread.translations
      translateState.value = thread.translate
      threadState.value = 'ready'
      replyText.value = ''
      replyOriginal.value = null
      replyNote.value = ''
      replyFiles.value = []
      toEnd()
    }
    say(`Reply sent to ${t.email}${attachments.length ? ` with ${attachments.length === 1 ? '1 file' : `${attachments.length} files`}` : ''}.`)
    await refresh()
  } catch (err) {
    replyError.value = apiErrorMessage(err)
  } finally {
    sending.value = false
  }
}

async function mark(s: Status) {
  const t = viewing.value
  if (!t || t.status === s) return
  busy.value = s
  actionError.value = ''
  try {
    const updated = await $fetch<AdminTicket>(`/api/admin/inbox/${t.id}`, { method: 'PATCH', body: { status: s } })
    if (viewing.value?.id === t.id) viewing.value = updated
    say(`${t.ticketNo} is now ${STATUS_TONE[s].label.toLowerCase()}.`)
    await refresh()
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

// Under the status in the list: who wrote last. A customer who wrote again after our reply stands out.
const LAST_WORD: Record<AdminTicket['lastWord'], string> = { none: 'Not answered', staff: 'Answered', customer: 'Customer answered' }

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const roleLabel = (r: AdminTicketReply) => (r.role ? ` (${STAFF_ROLES[r.role].label})` : '')
const teamName = (t: AdminTicket) => STAFF_INBOXES.find(i => i.id === t.inbox)?.team ?? 'PostingExpress.ai'
// Esc closes the conversation, unless the Forward box is open on top of it: then Esc closes only that box.
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !forwarding.value) close() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
const rowButton = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60'
const barButton = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60'
const smallSelect = 'h-8 rounded-full border border-border bg-white px-2.5 text-xs font-semibold text-foreground outline-none focus:border-primary disabled:opacity-60'
</script>

<template>
  <div>
    <AdminPageHeader title="Inbox" description="Questions customers send from the help bubble, the Contact page and by email. Open one to read it and reply, with files attached if you like; their answers by email come back into the same conversation. Translate shows a message in your language, and can put your reply into the customer's. You only see the mailboxes a super admin gave you." />
    <AdminInboxTabs />

    <p v-if="error && !data" role="alert" class="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ apiErrorMessage(error) }}</p>

    <div v-if="data" class="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Mailboxes">
      <button
        v-for="m in tabs"
        :key="m.id"
        type="button"
        role="tab"
        :aria-selected="m.id === data.inbox"
        class="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition"
        :class="m.id === data.inbox ? 'border-primary bg-primary text-white' : 'border-border bg-white hover:border-primary/50'"
        @click="inbox = m.id"
      >
        {{ m.name }}
        <span v-if="m.open" class="rounded-full px-1.5 text-[11px] font-extrabold" :class="m.id === data.inbox ? 'bg-white/25' : 'bg-amber-100 text-amber-900'" :title="`${m.open} open`">{{ m.open }}</span>
      </button>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search questions</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="typed" type="search" maxlength="100" placeholder="Search by email, name, subject or message" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <select v-model="status" :class="select" aria-label="Status">
        <option value="">All statuses</option>
        <option v-for="s in STATUSES" :key="s" :value="s">{{ STATUS_TONE[s].label }}</option>
      </select>
      <button
        v-if="data"
        type="button"
        class="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold transition"
        :class="unreadOnly ? 'border-primary bg-primary text-white' : 'border-border bg-white hover:border-primary/50'"
        :aria-pressed="unreadOnly"
        title="Show only unread questions, whatever their status"
        @click="toggleUnreadOnly"
      >
        Unread only
        <span v-if="data.unread" class="rounded-full px-1.5 text-[11px] font-extrabold" :class="unreadOnly ? 'bg-white/25' : 'bg-rose-500 text-white'">{{ data.unread }}</span>
      </button>
    </div>

    <AdminTable :loading="state === 'pending'" :empty="!data?.rows.length" :error="error && data ? apiErrorMessage(error) : null" :empty-text="unreadOnly ? `Nothing is unread in ${shown}.` : status === 'open' ? `Nothing is waiting in ${shown}.` : 'No questions match.'">
      <template #head><tr><th>Ticket</th><th>From</th><th>Inbox</th><th>Message</th><th>Status</th><th>Received</th><th><span class="sr-only">Actions</span></th></tr></template>
      <tr v-for="t in data?.rows" :key="t.id" :class="t.unread ? 'bg-primary/[0.04]' : ''">
        <td class="whitespace-nowrap" :class="t.unread ? 'font-extrabold' : 'font-semibold'">
          <span v-if="t.unread" class="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500 align-middle" title="Unread"><span class="sr-only">Unread: </span></span>{{ t.ticketNo }}
        </td>
        <td class="max-w-36">
          <span class="block truncate" :class="t.unread ? 'font-extrabold' : 'font-semibold'" :title="t.name || t.email">{{ t.name || t.email }}</span>
          <span v-if="t.name" class="block truncate text-xs text-muted-foreground" :title="t.email">{{ t.email }}</span>
        </td>
        <!-- The mailbox it came in at, and under it what it is about -->
        <td class="max-w-44 text-xs">
          <span class="block whitespace-nowrap font-semibold">{{ t.inboxEmail }}</span>
          <span class="block truncate text-muted-foreground" :title="t.topic">{{ t.topic }}{{ t.source === 'email' ? ' · by email' : '' }}</span>
        </td>
        <!-- The one column that takes the room that is left and gives it up first, so the buttons stay in view -->
        <td class="w-full min-w-28 max-w-0">
          <span v-if="t.subject" class="block truncate font-semibold" :title="t.subject">{{ t.subject }}</span>
          <span class="block truncate" :class="t.subject ? 'text-xs text-muted-foreground' : ''" :title="t.message">{{ t.message }}</span>
        </td>
        <td class="whitespace-nowrap">
          <AdminBadge :tone="STATUS_TONE[t.status].tone">{{ STATUS_TONE[t.status].label }}</AdminBadge>
          <span class="mt-0.5 block text-xs" :class="t.lastWord === 'customer' ? 'font-bold text-amber-700' : 'text-muted-foreground'">{{ LAST_WORD[t.lastWord] }}</span>
        </td>
        <td class="whitespace-nowrap text-muted-foreground" :title="t.lastWord === 'customer' ? `First received ${fmtDateTime(t.createdAt)}` : undefined">
          <span class="block">{{ fmtDate(t.lastCustomerAt) }}</span>
          <span class="block text-xs">{{ fmtTime(t.lastCustomerAt) }}</span>
        </td>
        <td class="whitespace-nowrap text-right">
          <span class="inline-flex gap-1.5">
            <button type="button" :class="rowButton" @click="open(t)">{{ t.replies ? 'Open' : 'Reply' }}</button>
            <button type="button" :class="rowButton" title="Email this conversation to a teammate or to someone outside" @click="openForward(t)">Forward</button>
            <button
              type="button"
              :class="rowButton"
              :disabled="marking === t.id"
              :title="t.unread ? 'Mark as read without opening it' : 'Turn it back to unread, for later or for a teammate'"
              @click="setRead(t, t.unread)"
            >{{ t.unread ? 'Mark read' : 'Mark unread' }}</button>
          </span>
        </td>
      </tr>
    </AdminTable>
    <AdminPager v-if="data" v-model:page="page" :page-size="data.pageSize" :total="data.total" />

    <!-- One conversation -->
    <!-- Files dropped anywhere on it (also just next to the box) are attached to the reply, never opened by the browser. -->
    <div v-if="viewing" class="fixed inset-0 z-[60] grid place-items-center bg-zinc-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="ticket-title" @click.self="close" @dragenter="dragEnter" @dragleave="dragLeave" @dragover.prevent @drop.prevent="dropped">
      <div class="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-pop">
        <!-- Shown while files are dragged over the conversation -->
        <div v-if="dragDepth > 0" class="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-3xl border-2 border-dashed border-primary bg-secondary/80">
          <p class="px-6 text-center text-lg font-extrabold text-primary">Drop the files to attach them to your reply</p>
        </div>
        <div class="border-b border-border px-6 pb-4 pt-5">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 id="ticket-title" class="text-lg font-extrabold tracking-tight">{{ viewing.ticketNo }} · {{ viewing.topic }}</h2>
              <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <AdminBadge :tone="STATUS_TONE[viewing.status].tone">{{ STATUS_TONE[viewing.status].label }}</AdminBadge>
                <span>{{ viewing.source === 'email' ? 'Emailed to' : 'Sent to' }} <span class="font-semibold text-foreground">{{ viewing.inboxEmail }}</span></span>
              </p>
            </div>
            <button type="button" class="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" aria-label="Close" @click="close"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>
          <dl class="mt-3 space-y-1 text-sm">
            <div class="flex gap-2"><dt class="w-16 shrink-0 font-bold text-muted-foreground">From</dt><dd class="min-w-0 [overflow-wrap:anywhere]">{{ viewing.name ? `${viewing.name} · ` : '' }}{{ viewing.email }}</dd></div>
            <div v-if="viewing.subject" class="flex gap-2"><dt class="w-16 shrink-0 font-bold text-muted-foreground">Subject</dt><dd class="min-w-0 [overflow-wrap:anywhere]">{{ viewing.subject }}</dd></div>
            <div v-if="viewing.page" class="flex gap-2"><dt class="w-16 shrink-0 font-bold text-muted-foreground">Page</dt><dd class="min-w-0 [overflow-wrap:anywhere]">{{ viewing.page }}</dd></div>
            <div v-if="viewing.userId && can('customers.view')" class="flex gap-2"><dt class="w-16 shrink-0 font-bold text-muted-foreground">Account</dt><dd><NuxtLink :to="`/admin/customers/${viewing.userId}`" class="font-bold text-primary hover:underline">Open customer</NuxtLink></dd></div>
          </dl>
          <p v-if="viewing.senderUnverified" role="note" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            This email may not really be from {{ viewing.email }}: the address failed the mail server's sender check. Do not share account or payment details in your reply.
          </p>
          <!-- Translation: the customer's messages in the staff member's language. Only on a press of the button. -->
          <div class="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <label class="inline-flex items-center gap-1.5 font-bold text-muted-foreground">
              <AppIcon name="globe" class="h-3.5 w-3.5" />Read in
              <select v-model="readLang" :class="smallSelect" :disabled="translating" aria-label="The language you read in">
                <option v-for="l in INBOX_LANGS" :key="l.id" :value="l.id">{{ l.name }}</option>
              </select>
            </label>
            <button
              type="button"
              :class="barButton"
              :disabled="translating || !!translateOff || !untranslated || threadState !== 'ready'"
              :title="translateOff || `Shows the customer's messages in ${inboxLangName(readLang)} under their own words. Translated by AI, and saved: a message is only translated once.`"
              @click="translate"
            >
              <span v-if="translating" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ translateLabel }}
            </button>
            <span v-if="translateOff" role="status" class="min-w-0 basis-full font-semibold text-amber-800">{{ translateOff }}</span>
            <span v-else-if="translateError" role="alert" class="min-w-0 basis-full font-semibold text-rose-700">{{ translateError }}</span>
            <span v-else-if="translateState && translateState.left <= 10" class="text-muted-foreground">{{ translateState.left }} of your {{ INBOX_TRANSLATE.pressesPerDay }} translations left today</span>
          </div>
        </div>

        <!-- The conversation: the customer on the left, our replies on the right -->
        <div ref="talk" class="min-h-24 flex-1 space-y-3 overflow-y-auto bg-muted/30 px-6 py-4" aria-label="Conversation">
          <div class="mr-10">
            <p class="mb-1 text-xs text-muted-foreground"><span class="font-bold text-foreground">{{ viewing.name || viewing.email }}</span> · {{ fmtDateTime(viewing.createdAt) }}{{ viewing.source === 'email' ? ' · by email' : '' }}</p>
            <p class="whitespace-pre-wrap rounded-2xl rounded-tl-md border border-border bg-white px-4 py-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{{ viewing.message }}</p>
            <AdminInboxTranslation v-if="translationOf(viewing.id)" :translation="translationOf(viewing.id)!" />
          </div>
          <template v-for="item in timeline" :key="item.kind === 'reply' ? item.reply.id : item.forward.id">
            <!-- Sent on to someone else: a note for the team in the middle, not part of what the customer sees -->
            <div v-if="item.kind === 'forward'" class="mx-auto max-w-md rounded-2xl border border-dashed border-border bg-white/70 px-4 py-2.5 text-center text-xs text-muted-foreground">
              <p class="[overflow-wrap:anywhere]">
                <AppIcon name="forward" class="mr-1 inline h-3.5 w-3.5 align-[-2px]" />Forwarded to <span class="font-bold text-foreground">{{ item.forward.to }}</span>
                by {{ item.forward.author }}{{ item.forward.role ? ` (${STAFF_ROLES[item.forward.role].label})` : '' }} · {{ fmtDateTime(item.forward.createdAt) }}
              </p>
              <p v-if="item.forward.note" class="mt-1 whitespace-pre-wrap text-left text-foreground [overflow-wrap:anywhere]">“{{ item.forward.note }}”</p>
            </div>
            <div v-else-if="item.reply.fromCustomer" class="mr-10">
              <p class="mb-1 text-xs text-muted-foreground"><span class="font-bold text-foreground">{{ viewing.name || item.reply.author }}</span> · {{ fmtDateTime(item.reply.createdAt) }} · by email</p>
              <p class="whitespace-pre-wrap rounded-2xl rounded-tl-md border border-border bg-white px-4 py-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{{ item.reply.body }}</p>
              <AdminInboxTranslation v-if="translationOf(item.reply.id)" :translation="translationOf(item.reply.id)!" />
            </div>
            <div v-else class="ml-10">
              <p class="mb-1 text-right text-xs text-muted-foreground"><span class="font-bold text-foreground">{{ item.reply.author }}</span>{{ roleLabel(item.reply) }} · {{ fmtDateTime(item.reply.createdAt) }}</p>
              <p class="whitespace-pre-wrap rounded-2xl rounded-tr-md bg-primary px-4 py-3 text-sm leading-relaxed text-white [overflow-wrap:anywhere]">{{ item.reply.body }}</p>
              <!-- A reply that was translated before sending: what the staff member wrote, for teammates. Never emailed. -->
              <div v-if="item.reply.original" class="mt-1.5 rounded-2xl rounded-tr-md border border-border bg-white px-4 py-3 text-sm leading-relaxed">
                <p class="mb-1 text-[11px] font-bold text-muted-foreground">Written as, before it was translated for the customer</p>
                <p class="whitespace-pre-wrap [overflow-wrap:anywhere]">{{ item.reply.original }}</p>
              </div>
              <!-- The files that went out with the reply. A press downloads one: they are kept for the team. -->
              <ul v-if="item.reply.attachments.length" class="mt-1.5 flex flex-wrap justify-end gap-1.5" aria-label="Files sent with this reply">
                <li v-for="f in item.reply.attachments" :key="f.id" class="min-w-0 max-w-full">
                  <a
                    :href="`/api/admin/inbox/${viewing.id}/attachments/${f.id}`"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold hover:border-primary/50 hover:text-primary"
                    :title="`Download ${f.name}`"
                  >
                    <AppIcon name="paperclip" class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span class="min-w-0 truncate">{{ f.name }}</span>
                    <span class="shrink-0 font-normal text-muted-foreground">{{ fileSizeText(f.sizeBytes) }}</span>
                  </a>
                </li>
              </ul>
              <p class="mt-1 text-right text-[11px] text-muted-foreground">Emailed from {{ item.reply.sentFrom }}{{ item.reply.attachments.length ? `, with ${item.reply.attachments.length === 1 ? '1 file' : `${item.reply.attachments.length} files`}` : '' }}</p>
            </div>
          </template>
          <p v-if="threadState === 'loading' && viewing.replies" class="text-center text-xs text-muted-foreground">Loading the conversation…</p>
          <p v-else-if="threadState === 'failed'" role="alert" class="text-center text-xs font-semibold text-rose-700">
            The conversation could not be loaded. <button type="button" class="font-bold underline" @click="loadThread(viewing)">Try again</button>
          </p>
          <p v-else-if="threadState === 'ready' && !replies.length" class="text-center text-xs text-muted-foreground">No reply has been sent yet.</p>
        </div>

        <div class="border-t border-border px-6 pb-5 pt-4">
          <form novalidate @submit.prevent="send">
            <label for="reply-box" class="sr-only">Your reply</label>
            <textarea
              id="reply-box"
              v-model="replyText"
              rows="3"
              :maxlength="STAFF_REPLY_MAX"
              :placeholder="`Write your reply to ${viewing.name || viewing.email}`"
              :disabled="translatingReply"
              class="block max-h-48 w-full resize-y rounded-2xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-60"
              @keydown.ctrl.enter.prevent="send"
              @keydown.meta.enter.prevent="send"
              @paste="pasted"
            />
            <p v-if="replyError" role="alert" class="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ replyError }}</p>
            <!-- Files that go out with the reply -->
            <AdminInboxReplyFiles ref="filesBox" v-model="replyFiles" :ticket-id="viewing.id" :disabled="sending" />
            <!-- The reply in the customer's language: it replaces the words in the box, and one press brings them back -->
            <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <label class="inline-flex items-center gap-1.5 font-bold text-muted-foreground">
                <AppIcon name="globe" class="h-3.5 w-3.5" />Translate into
                <select v-model="replyTo" :class="smallSelect" :disabled="translatingReply || replyOriginal !== null" aria-label="The language to translate your reply into">
                  <option value="auto">The customer's language{{ customerLang ? ` (${customerLang})` : '' }}</option>
                  <option v-for="l in INBOX_LANGS" :key="l.id" :value="l.id">{{ l.name }}</option>
                </select>
              </label>
              <button
                v-if="replyOriginal === null"
                type="button"
                :class="barButton"
                :disabled="translatingReply || sending || !!translateOff || !replyText.trim()"
                :title="translateOff || 'Replaces your reply with a translation by AI. Nothing is sent until you press Send reply.'"
                @click="translateDraft"
              >
                <span v-if="translatingReply" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ translatingReply ? 'Translating…' : 'Translate reply' }}
              </button>
              <button v-else type="button" :class="barButton" :disabled="sending" @click="backToOwnWords">Back to my own words</button>
              <span v-if="replyNote" role="status" class="min-w-0 basis-full font-semibold" :class="replyOriginal !== null ? 'text-emerald-700' : 'text-muted-foreground'">{{ replyNote }}</span>
            </div>
            <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p class="min-w-0 flex-1 text-xs text-muted-foreground" :class="replyLeft < 200 ? 'font-semibold text-amber-700' : ''">
                <template v-if="replyLeft < 200">{{ replyLeft }} characters left.</template>
                <template v-else>Emailed to {{ viewing.email }} from {{ viewing.inboxEmail }}, signed “{{ teamName(viewing) }}”. Your own email is not shown.</template>
              </p>
              <button type="submit" class="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50" :disabled="sending || translatingReply || filesUploading || !replyText.trim()" :title="filesUploading ? 'The files are still uploading.' : undefined">
                <span v-if="sending" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Send reply
              </button>
            </div>
          </form>

          <p v-if="actionError" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ actionError }}</p>
          <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3" role="group" aria-label="Mark as">
            <span class="mr-1 text-xs font-bold text-muted-foreground">Mark as</span>
            <button
              v-for="s in STATUSES"
              :key="s"
              type="button"
              class="inline-flex h-8 items-center gap-2 rounded-full border px-3.5 text-xs font-bold disabled:opacity-60"
              :class="viewing.status === s ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50'"
              :disabled="!!busy || viewing.status === s"
              :aria-pressed="viewing.status === s"
              @click="mark(s)"
            >
              <span v-if="busy === s" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ STATUS_TONE[s].label }}
            </button>
            <span class="ml-auto inline-flex gap-2">
              <button type="button" :class="barButton" title="Email this conversation to a teammate or to someone outside" @click="openForward(viewing)"><AppIcon name="forward" class="h-3.5 w-3.5" />Forward</button>
              <button type="button" :class="barButton" :disabled="marking === viewing.id" title="Turn it back to unread, for later or for a teammate. This closes the conversation." @click="setRead(viewing, false)"><AppIcon name="mail" class="h-3.5 w-3.5" />Mark unread</button>
            </span>
            <span class="basis-full text-xs text-muted-foreground">Sending a reply marks the question as waiting for the customer. It opens again when they answer.</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Forward a conversation by email -->
    <AdminDialog
      v-if="forwarding"
      :title="`Forward ${forwarding.ticketNo}`"
      confirm-label="Forward"
      :busy="forwardBusy"
      :error="forwardError"
      :disabled="!forwardTo.trim()"
      @close="forwarding = null"
      @confirm="sendForward"
    >
      <p class="text-muted-foreground">
        Emails the whole conversation with <span class="font-semibold text-foreground">{{ forwarding.name || forwarding.email }}</span> to a teammate or to someone outside.
      </p>
      <label class="block">
        <span class="mb-1 block font-bold">Forward to</span>
        <input v-model="forwardTo" type="email" maxlength="254" autocomplete="off" placeholder="name@example.com" class="h-10 w-full rounded-xl border border-border bg-white px-3.5 text-sm outline-none focus:border-primary" />
      </label>
      <label class="block">
        <span class="mb-1 block font-bold">Note <span class="font-normal text-muted-foreground">(optional)</span></span>
        <textarea v-model="forwardNote" rows="3" :maxlength="STAFF_FORWARD_NOTE_MAX" placeholder="Why you are sending it, or what you need from them" class="block max-h-40 w-full resize-y rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" />
      </label>
      <p class="text-xs text-muted-foreground">
        Sent from {{ forwarding.inboxEmail }}, signed “{{ teamName(forwarding) }}”. Your own email is not shown. If they answer, it arrives in this Inbox as a new question. The customer is not told.
      </p>
    </AdminDialog>
  </div>
</template>
