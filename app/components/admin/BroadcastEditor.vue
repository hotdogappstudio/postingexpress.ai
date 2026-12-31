<script setup lang="ts">
/**
 * One broadcast email (Inbox → Broadcasts).
 *
 * A draft is written here: the cover picture, and the subject, text and footer in English and in each of the
 * website's other languages (typed, or filled in by "Translate with AI"). A footer can be kept as the usual one:
 * every new broadcast then starts with it, and it can still be changed in each. Before sending, staff can look at the
 * email as it will arrive, send themselves a test, and see how many people get which version.
 *
 * Once Send is pressed nothing can be changed any more: the page then shows how far the sending is, lets staff
 * stop what has not gone out yet, and keeps the record of what was sent.
 *
 * The rules (limits, formatting, which language needs attention) are the same ones the server uses:
 * shared/utils/broadcast.ts.
 */
const props = defineProps<{ id: string }>()
const { say } = useAdminNotice()
// Typed as plain text: the route types cannot tell "/broadcasts/<id>" from its sub-addresses.
const url: string = `/api/admin/broadcasts/${props.id}`

const EN = UI_LANGUAGE_DEFAULT
const languages = broadcastLanguages()
const others = languages.filter(l => l.code !== EN)
const langName = (code: string) => uiLanguage(code)?.name ?? code
const n = (value: number) => value.toLocaleString('en')
const blank = (): BroadcastText => ({ subject: '', body: '', footer: '' })
const PARTS = ['subject', 'body', 'footer'] as const

// ---------- What is saved, and what is typed ----------
const b = ref<AdminBroadcast | null>(null)
const loadError = ref('')
const form = reactive<{ coverAlt: string; texts: Record<string, BroadcastText> }>({
  coverAlt: '', texts: Object.fromEntries(languages.map(l => [l.code, blank()]))
})
const draft = computed(() => b.value?.status === 'draft')

const savedText = (code: string): BroadcastText => {
  const t = b.value?.texts[code]
  return { subject: t?.subject ?? '', body: t?.body ?? '', footer: t?.footer ?? '' }
}
/** Takes what the server answered as the truth, for the page and for the form. */
function take(next: AdminBroadcast) {
  b.value = next
  form.coverAlt = next.coverAlt
  for (const l of languages) form.texts[l.code] = savedText(l.code)
}
/** After only the cover was saved: what is typed in the form and not saved yet stays. */
function takeCover(next: AdminBroadcast) {
  b.value = next
  form.coverAlt = next.coverAlt
}

/** The languages whose words in the form differ from the saved ones. */
const changedLangs = computed(() => languages.map(l => l.code).filter((code) => {
  const now = tidyBroadcastText(form.texts[code])
  const was = savedText(code)
  return PARTS.some(part => now[part] !== was[part])
}))
const changedTexts = computed(() => Object.fromEntries(changedLangs.value.map(code => [code, form.texts[code]!])))
const altChanged = computed(() => !!b.value && form.coverAlt.trim() !== b.value.coverAlt)
const dirty = computed(() => draft.value && (changedLangs.value.length > 0 || altChanged.value))

/** The broadcast as it would be saved right now, so the badges and hints follow what is being typed. */
const liveTexts = computed<BroadcastTexts>(() => (b.value ? mergeBroadcastTexts(b.value.texts, changedTexts.value) : {}))
const stateOf = (code: string): BroadcastVersionState => broadcastVersionState(liveTexts.value, code)
const problem = computed(() => (draft.value ? broadcastSendProblem(liveTexts.value) : null))
const english = computed(() => broadcastEnglish(liveTexts.value))
const englishReady = computed(() => !!english.value.subject && !!english.value.body)

const lang = ref<string>(EN)
const text = computed(() => form.texts[lang.value]!)
const emptyHere = computed(() => isEmptyBroadcastText(tidyBroadcastText(text.value)))

// ---------- Doing one thing at a time ----------
type Job = '' | 'save' | 'cover' | 'footer' | 'translate' | 'preview' | 'test' | 'send' | 'delete' | 'cancel'
const busy = ref<Job>('')
const pageError = ref('')
async function act(kind: Exclude<Job, ''>, run: () => Promise<void>) {
  if (busy.value) return
  busy.value = kind
  pageError.value = ''
  try {
    await run()
  } catch (err) {
    pageError.value = apiErrorMessage(err)
    // The month's limit for AI translation was reached by this press, or by a teammate's.
    if ((err as { data?: { data?: { capReached?: boolean } } })?.data?.data?.capReached && b.value) b.value.translate.capReached = true
  } finally {
    busy.value = ''
  }
}

async function load() {
  loadError.value = ''
  try {
    take(await $fetch<AdminBroadcast>(url))
  } catch (err) {
    loadError.value = apiErrorMessage(err)
  }
}

/** Saves what was typed. `confirm`: languages a person checked after the English changed. Nothing typed: nothing sent. */
async function saveNow(confirm: string[] = []) {
  if (!b.value || !draft.value) return
  const body = {
    ...(changedLangs.value.length ? { texts: changedTexts.value } : {}),
    ...(altChanged.value ? { coverAlt: form.coverAlt.trim() } : {}),
    ...(confirm.length ? { confirm } : {})
  }
  if (!Object.keys(body).length) return
  take(await $fetch<AdminBroadcast>(url, { method: 'PATCH', body }))
}
const save = () => act('save', async () => {
  await saveNow()
  say('Draft saved.')
})
const stillRight = (code: string) => act('save', async () => {
  await saveNow([code])
  say(`${langName(code)} is marked as checked.`)
})
function emptyLanguage(code: string) {
  form.texts[code] = blank()
}

// ---------- The usual footer ----------
/** The footer staff kept for every new broadcast, in the language that is open. Empty when there is none. */
const usualFooter = computed(() => b.value?.usualFooter?.texts[lang.value] ?? '')
const footerIsUsual = computed(() => !!usualFooter.value && tidyBroadcastText(text.value).footer === usualFooter.value)
/** The footers of this broadcast are already the ones that are kept. */
const usualUpToDate = computed(() => JSON.stringify(broadcastFootersToKeep(liveTexts.value)) === JSON.stringify(b.value?.usualFooter?.texts ?? {}))
function useUsualFooter() {
  text.value.footer = usualFooter.value
}
const keepFooter = () => act('footer', async () => {
  await saveNow()
  take(await $fetch<AdminBroadcast>(`${url}/usual-footer`, { method: 'PUT' }))
  const kept = Object.keys(b.value?.usualFooter?.texts ?? {})
  say(`Saved as the usual footer (${kept.map(langName).join(', ')}). Every new broadcast starts with it.`)
})
const forgetFooter = () => act('footer', async () => {
  const next = await $fetch<AdminBroadcast>(`${url}/usual-footer`, { method: 'DELETE' })
  if (b.value) b.value.usualFooter = next.usualFooter
  say('The usual footer is forgotten. New broadcasts start with an empty footer.')
})

// ---------- Not losing work ----------
let leaving = false
onBeforeRouteLeave(() => leaving || !dirty.value || window.confirm('You have changes that are not saved. Leave anyway?'))
const warn = (e: BeforeUnloadEvent) => { if (dirty.value) e.preventDefault() }

// ---------- The cover picture ----------
const picking = ref(false)
const pickCover = (choice: { file: SiteMediaFile }) => act('cover', async () => {
  takeCover(await $fetch<AdminBroadcast>(url, { method: 'PATCH', body: { coverMediaId: choice.file.id } }))
  picking.value = false
})
const removeCover = () => act('cover', async () => {
  takeCover(await $fetch<AdminBroadcast>(url, { method: 'PATCH', body: { coverMediaId: null } }))
})

// ---------- Translate with AI ----------
/** The languages one press fills in: the empty ones, and the AI's own whose English changed since. */
const toTranslate = computed(() => broadcastLanguagesToTranslate(liveTexts.value))
const translateOff = computed(() => {
  if (!b.value) return ''
  if (b.value.translate.capReached) return broadcastTranslateBlock(true)
  if (!englishReady.value) return 'Write the English subject and text first. They are what gets translated.'
  return ''
})
const translateAllOff = computed(() => translateOff.value || (toTranslate.value.length ? '' : 'Every language already has a version. To replace one, open that language and press “Translate again”.'))

const translate = (langs?: string[]) => act('translate', async () => {
  await saveNow()
  const res = await $fetch<AdminBroadcastTranslated>(`${url}/translate`, { method: 'POST', body: langs ? { langs } : {} })
  take(res.broadcast)
  if (res.done.length) say(`Translated: ${res.done.map(langName).join(', ')}. Read them through before you send.`)
  if (res.waiting.length) pageError.value = `${res.reason} Not translated: ${res.waiting.map(langName).join(', ')}.`
  else if (!res.done.length && res.reason) say(res.reason)
})

// ---------- Pop-ups that ask first ----------
const dialog = ref<'' | 'send' | 'delete' | 'cancel' | 'again'>('')
const againLang = ref('')
function ask(kind: 'delete' | 'cancel') {
  pageError.value = ''
  dialog.value = kind
}
function askAgain(code: string) {
  // Nothing is lost when the language is empty, so there is nothing to ask.
  if (isEmptyBroadcastText(tidyBroadcastText(form.texts[code]))) return translate([code])
  pageError.value = ''
  againLang.value = code
  dialog.value = 'again'
}
async function again() {
  const code = againLang.value
  // What is typed there now is given up: it must not be saved as a hand-written version just before it is replaced.
  form.texts[code] = savedText(code)
  await translate([code])
  if (!pageError.value) dialog.value = ''
}

// ---------- Preview ----------
const previewOpen = ref(false)
const previewLang = ref<string>(EN)
const previewWide = ref(true)
/** The preview shows the email of a reader with a name saved (a made-up one), or of one without. */
const previewNamed = ref(true)
/** Some language of this broadcast greets its readers by name ("Hi {name},"). */
const usesName = computed(() => broadcastUsesName(draft.value ? liveTexts.value : b.value?.texts ?? {}))
const preview = ref<AdminBroadcastPreview | null>(null)
const previewBusy = ref(false)
const previewError = ref('')
async function loadPreview() {
  previewBusy.value = true
  previewError.value = ''
  try {
    preview.value = await $fetch<AdminBroadcastPreview>(`${url}/preview`, { query: { lang: previewLang.value, name: previewNamed.value ? 'yes' : 'no' } })
  } catch (err) {
    previewError.value = apiErrorMessage(err)
  } finally {
    previewBusy.value = false
  }
}
const openPreview = () => act('preview', async () => {
  await saveNow()
  previewLang.value = draft.value ? lang.value : readLang.value
  preview.value = null
  previewOpen.value = true
  await loadPreview()
})
/**
 * The email as its own little page, in a locked frame (`sandbox`): whatever is in it cannot run scripts, send
 * forms or reach the admin area around it. Links open in a new tab.
 */
const frameDoc = computed(() => (preview.value?.html ?? '').replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https: data:; style-src \'unsafe-inline\'"><base target="_blank">'))

// ---------- Send a test ----------
const sendTest = (code: string) => act('test', async () => {
  await saveNow()
  const res = await $fetch<{ to: string; lang: string }>(`${url}/test`, { method: 'POST', body: { lang: code } })
  say(`Test sent to ${res.to}${res.lang === code ? '' : ` in English (${langName(code)} has no version)`}. Its subject starts with [Test].`)
})

// ---------- Send ----------
const audience = ref<AdminBroadcastAudience | null>(null)
const sure = ref(false)
const askSend = () => act('send', async () => {
  await saveNow()
  if (b.value?.problem) {
    pageError.value = b.value.problem
    return
  }
  audience.value = await $fetch<AdminBroadcastAudience>(`${url}/audience`)
  sure.value = false
  dialog.value = 'send'
})
const send = () => act('send', async () => {
  take(await $fetch<AdminBroadcast>(`${url}/send`, { method: 'POST' }))
  dialog.value = ''
  say('Sending has started. The first emails leave within a minute.')
})
const people = (count: number) => (count === 1 ? '1 person' : `${n(count)} people`)

// ---------- Delete a draft, stop a broadcast ----------
const remove = () => act('delete', async () => {
  await $fetch(url, { method: 'DELETE' })
  leaving = true
  say('Draft deleted.')
  await navigateTo('/admin/inbox/broadcasts')
})
const stop = () => act('cancel', async () => {
  take(await $fetch<AdminBroadcast>(`${url}/cancel`, { method: 'POST' }))
  dialog.value = ''
  say('Stopped. What had not gone out yet stays unsent.')
})

// ---------- While it is going out ----------
const progress = computed(() => b.value?.progress ?? { total: 0, waiting: 0, sent: 0, failed: 0 })
/** Still to go: waiting in line, or with the mail service right now. */
const toGo = computed(() => Math.max(0, progress.value.total - progress.value.sent - progress.value.failed))
const share = (part: number) => (progress.value.total ? `${Math.min(100, part / progress.value.total * 100)}%` : '0%')
const perMinute = BROADCAST_SEND.batchSize * BROADCAST_SEND.batchesPerRun
async function poll() {
  if (b.value?.status !== 'sending' || busy.value || document.hidden) return
  try {
    const next = await $fetch<AdminBroadcast>(url)
    if (!busy.value) take(next)
  } catch { /* the next look is in a few seconds */ }
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  timer = setInterval(poll, 5000)
  window.addEventListener('beforeunload', warn)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('beforeunload', warn)
})

// ---------- What was sent, for reading ----------
const readLang = ref<string>(EN)
const readText = computed(() => savedText(b.value?.languages.includes(readLang.value) ? readLang.value : EN))

const button = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
const primary = 'inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const small = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
const field = 'mt-1 block w-full rounded-xl border border-border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary disabled:bg-muted/50 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
const tab = 'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50'
const spinner = 'h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary'
</script>

<template>
  <div>
    <p v-if="loadError" role="alert" class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm font-semibold text-rose-800">{{ loadError }}</p>
    <p v-else-if="!b" class="py-20 text-center text-sm text-muted-foreground">Loading…</p>

    <template v-else>
      <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <h1 class="text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{{ (draft ? english.subject : b.subject) || 'New broadcast' }}</h1>
          <p class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <AdminBadge :tone="broadcastStatuses[b.status].tone">{{ broadcastStatuses[b.status].label }}</AdminBadge>
            <span v-if="draft">Started by {{ b.createdBy }} · last saved {{ fmtDateTime(b.updatedAt) }}</span>
            <span v-else>Sent by {{ b.sentBy ?? b.createdBy }} on {{ fmtDateTime(b.sentAt) }}</span>
            <span v-if="dirty" class="font-bold text-amber-800">· Changes not saved</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" :class="button" :disabled="!!busy" @click="openPreview"><span v-if="busy === 'preview'" :class="spinner" /><AppIcon v-else name="eye" class="h-3.5 w-3.5" />Preview</button>
          <template v-if="draft">
            <button type="button" :class="button" :disabled="!!busy || !englishReady" :title="englishReady ? `Sends this email to ${b.me} only, in ${langName(lang)}` : 'Write the English subject and text first.'" @click="sendTest(lang)">
              <span v-if="busy === 'test'" :class="spinner" /><AppIcon v-else name="mail" class="h-3.5 w-3.5" />Send a test
            </button>
            <button type="button" :class="button" :disabled="!!busy || !dirty" @click="save"><span v-if="busy === 'save'" :class="spinner" />Save draft</button>
            <button type="button" :class="primary" :disabled="!!busy || !!problem" :title="problem ?? 'Shows how many people get it, and asks once more'" @click="askSend"><AppIcon name="plane" class="h-4 w-4" />Send…</button>
            <button type="button" :class="button" class="hover:!border-rose-300 hover:!text-rose-700" aria-label="Delete this draft" title="Delete this draft" :disabled="!!busy" @click="ask('delete')"><AppIcon name="trash" class="h-3.5 w-3.5" /></button>
          </template>
          <button v-else-if="b.status === 'sending'" type="button" :class="button" class="!border-rose-300 !text-rose-700 hover:!bg-rose-50" :disabled="!!busy" @click="ask('cancel')">Stop sending</button>
        </div>
      </div>

      <p v-if="pageError && !dialog && !picking && !previewOpen" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ pageError }}</p>

      <!-- ===== A draft: write it ===== -->
      <template v-if="draft">
        <p v-if="problem" role="status" class="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Before it can be sent: {{ problem }}</p>

        <div class="grid gap-6 lg:grid-cols-3">
          <DashCard class="lg:col-span-2" title="The words" subtitle="English is what everyone gets unless their own language has a version.">
            <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Language">
              <button v-for="l in languages" :key="l.code" type="button" :class="[tab, lang === l.code ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50']" :aria-pressed="lang === l.code" @click="lang = l.code">
                {{ l.name }}
                <AdminBadge v-if="l.code !== EN && stateOf(l.code) !== 'empty'" :tone="broadcastVersionTones[stateOf(l.code)].tone" :title="BROADCAST_VERSION_LABELS[stateOf(l.code)]">{{ broadcastVersionTones[stateOf(l.code)].label }}</AdminBadge>
              </button>
            </div>

            <!-- Where this language stands, and what can be done about it -->
            <div v-if="lang !== EN" class="mt-4 rounded-2xl px-4 py-3 text-sm" :class="stateOf(lang) === 'stale' ? 'border border-amber-200 bg-amber-50 text-amber-900' : 'bg-muted/50 text-muted-foreground'">
              <p v-if="stateOf(lang) === 'empty'">Nothing is written in {{ langName(lang) }}, so its readers get the English. Type it below, or let the AI translate it.</p>
              <p v-else-if="stateOf(lang) === 'auto'">Translated by AI. Read it through: anything you correct here counts as written by hand, and the AI will not replace it by itself.</p>
              <p v-else-if="stateOf(lang) === 'manual'">Written by hand. “Translate with AI” leaves it alone; only “Translate again” replaces it.</p>
              <p v-else class="font-semibold">The English was changed after this was written. Translate it again, or read it and press “It is still right”. Until then the broadcast cannot be sent.</p>
              <div class="mt-2.5 flex flex-wrap gap-2">
                <button type="button" :class="small" :disabled="!!busy || !!translateOff" :title="translateOff || `Costs a few cents. Replaces what is written in ${langName(lang)}.`" @click="askAgain(lang)">
                  <span v-if="busy === 'translate'" :class="spinner" /><AppIcon v-else name="sparkle" class="h-3.5 w-3.5" />{{ stateOf(lang) === 'empty' ? `Translate into ${langName(lang)}` : 'Translate again' }}
                </button>
                <button v-if="stateOf(lang) === 'stale'" type="button" :class="small" :disabled="!!busy" @click="stillRight(lang)"><AppIcon name="check" class="h-3.5 w-3.5" />It is still right</button>
                <button v-if="!emptyHere" type="button" :class="small" :disabled="!!busy" :title="`Takes out the ${langName(lang)} version, so its readers get the English. Saved when you press Save draft.`" @click="emptyLanguage(lang)">Empty this language</button>
              </div>
            </div>

            <div class="mt-4 space-y-4">
              <label :class="label">Subject
                <input v-model="text.subject" type="text" :class="field" :disabled="!!busy" :placeholder="lang === EN ? 'e.g. Season’s greetings from PostingExpress.ai' : ''" />
                <span class="mt-1 flex justify-between gap-3 font-normal">
                  <span>What people see in their inbox before they open the email. Type {{ BROADCAST_NAME_SIGN }} where the reader's first name goes.</span>
                  <span class="shrink-0 tabular-nums" :class="text.subject.length > BROADCAST_LIMITS.subject ? 'font-bold text-rose-700' : ''">{{ n(text.subject.length) }} / {{ n(BROADCAST_LIMITS.subject) }}</span>
                </span>
              </label>
              <!-- A box for each language: Undo in one never brings back the words of another. -->
              <div :class="label">Text
                <AdminBroadcastTextEditor :key="`body-${lang}`" v-model="text.body" label="Text" :broadcast-id="id" :disabled="!!busy" />
                <span class="mt-1 flex justify-between gap-3 font-normal">
                  <span>Select words, then press a button above: bold, colour, size, a link, a list, left, middle or right. “Picture” puts in a photo from Website → Files; the address of a library picture pasted on a line of its own becomes the picture too. Enter starts a new paragraph, Shift+Enter a new line. It looks here as it will in the email. “Put in… → Reader's first name” writes {{ BROADCAST_NAME_SIGN }}: “Hi {{ BROADCAST_NAME_SIGN }},” arrives as “Hi Joseph,”, and as “Hi,” for a reader with no name saved on their account.</span>
                  <span class="shrink-0 tabular-nums" :class="text.body.length > BROADCAST_LIMITS.body ? 'font-bold text-rose-700' : ''">{{ n(text.body.length) }} / {{ n(BROADCAST_LIMITS.body) }}</span>
                </span>
              </div>
              <div :class="label">Footer
                <AdminBroadcastTextEditor :key="`footer-${lang}`" v-model="text.footer" label="Footer" footer :broadcast-id="id" :disabled="!!busy" :placeholder="lang === EN ? 'e.g. The PostingExpress.ai team' : ''" />
                <span class="mt-1 flex justify-between gap-3 font-normal">
                  <span>Small print under a line: who the email is from, your logo (“Picture”), the reader's own unsubscribe and email preferences links (“Put in…”). A footer without such a link gets two lines under it for you, in the reader's language: why the person gets the email, and the unsubscribe link.</span>
                  <span class="shrink-0 tabular-nums" :class="text.footer.length > BROADCAST_LIMITS.footer ? 'font-bold text-rose-700' : ''">{{ n(text.footer.length) }} / {{ n(BROADCAST_LIMITS.footer) }}</span>
                </span>
                <!-- The usual footer: kept once, every new broadcast starts with it. -->
                <div class="mt-2.5 rounded-2xl bg-muted/50 px-4 py-3 font-normal">
                  <p v-if="b.usualFooter">
                    <b class="text-foreground">Usual footer:</b> saved by {{ b.usualFooter.savedBy }} on {{ fmtDateTime(b.usualFooter.savedAt) }} in {{ Object.keys(b.usualFooter.texts).map(langName).join(', ') }}. Every new broadcast starts with it, and you can change it here for this email only.
                    <template v-if="footerIsUsual"> This footer is the usual one.</template>
                    <template v-else-if="!usualFooter"> There is none in {{ langName(lang) }} yet: “Translate with AI” writes one, and saving again keeps it.</template>
                  </p>
                  <p v-else>Write the footer once, then press “Save as the usual footer”: every new broadcast starts with it, so you do not have to write it again. You can still change it in each email.</p>
                  <div class="mt-2.5 flex flex-wrap gap-2">
                    <button type="button" :class="small" :disabled="!!busy || !english.footer || usualUpToDate" :title="!english.footer ? 'Write the English footer first.' : usualUpToDate ? 'The footers of this email are already the usual ones.' : 'Saves the draft, then keeps its footers (every language that is up to date) for the next broadcasts.'" @click="keepFooter">
                      <span v-if="busy === 'footer'" :class="spinner" /><AppIcon v-else name="check" class="h-3.5 w-3.5" />{{ b.usualFooter ? 'Save as the new usual footer' : 'Save as the usual footer' }}
                    </button>
                    <button v-if="usualFooter && !footerIsUsual" type="button" :class="small" :disabled="!!busy" :title="`Replaces the ${langName(lang)} footer in the box with the usual one. Saved when you press Save draft.`" @click="useUsualFooter">Put in the usual footer</button>
                    <button v-if="b.usualFooter" type="button" :class="small" class="hover:!border-rose-300 hover:!text-rose-700" :disabled="!!busy" title="New broadcasts start with an empty footer again. This email keeps its footer." @click="forgetFooter">Forget the usual footer</button>
                  </div>
                </div>
              </div>
            </div>

            <details v-if="lang !== EN && englishReady" class="mt-4 rounded-2xl border border-border px-4 py-3 text-sm">
              <summary class="cursor-pointer text-xs font-bold text-muted-foreground">The English, to compare</summary>
              <p class="mt-3 font-bold [overflow-wrap:anywhere]">{{ english.subject }}</p>
              <AdminBroadcastWords :text="english.body" class="mt-2" />
              <AdminBroadcastWords v-if="english.footer" :text="english.footer" :base="12" class="mt-3 border-t border-border pt-3 text-xs text-muted-foreground" />
            </details>
          </DashCard>

          <div class="space-y-6">
            <DashCard title="Cover picture" subtitle="Shown at the top of the email, 600 pixels wide.">
              <template v-if="b.coverUrl">
                <img :src="b.coverUrl" :alt="b.coverAlt" class="w-full rounded-xl border border-border" />
                <label :class="label" class="mt-3">What the picture shows
                  <input v-model="form.coverAlt" type="text" :maxlength="SITE_MEDIA_ALT_MAX" :class="field" :disabled="!!busy" placeholder="e.g. Lanterns over a night market" />
                  <span class="mt-1 block font-normal">Read out by screen readers, and shown when a mail app does not load pictures.</span>
                </label>
                <div class="mt-3 flex flex-wrap gap-2">
                  <button type="button" :class="small" :disabled="!!busy" @click="picking = true">Change</button>
                  <button type="button" :class="small" :disabled="!!busy" @click="removeCover"><span v-if="busy === 'cover' && !picking" :class="spinner" />Remove</button>
                </div>
              </template>
              <template v-else>
                <button type="button" class="grid w-full place-items-center gap-2 rounded-xl border-2 border-dashed border-border px-4 py-8 text-sm font-bold text-muted-foreground hover:border-primary/50 hover:text-primary disabled:opacity-50" :disabled="!!busy" @click="picking = true">
                  <AppIcon name="image" class="h-6 w-6" />Choose a cover picture
                </button>
                <p class="mt-2 text-xs text-muted-foreground">Any photo from Website → Files ({{ BROADCAST_COVER_TYPE_WORDS }}), best {{ n(BROADCAST_COVER_COPY_WIDTH) }} pixels wide or more so it is sharp on a phone. The email gets a JPG copy of its own, which every mail app can show. An email without a cover is fine too.</p>
              </template>
            </DashCard>

            <DashCard title="Other languages" subtitle="Each person gets the version in the language they use the website in.">
              <button type="button" :class="primary" class="w-full justify-center" :disabled="!!busy || !!translateAllOff" :title="translateAllOff" @click="translate()">
                <span v-if="busy === 'translate'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="sparkle" class="h-4 w-4" />{{ busy === 'translate' ? 'Translating…' : 'Translate with AI' }}
              </button>
              <p v-if="translateAllOff" class="mt-2 text-xs font-semibold" :class="b.translate.capReached ? 'text-amber-800' : 'text-muted-foreground'">{{ translateAllOff }}</p>
              <p v-else class="mt-2 text-xs text-muted-foreground">
                Fills in {{ toTranslate.map(langName).join(', ') }}. Takes up to a minute and costs about 20 cents for all nine languages (it shows on the Costs page). Versions written by hand are left alone.
              </p>
              <ul class="mt-3 space-y-1.5 text-xs">
                <li v-for="l in others" :key="l.code" class="flex items-center justify-between gap-2">
                  <button type="button" class="font-bold hover:text-primary" @click="lang = l.code">{{ l.name }}</button>
                  <span :class="stateOf(l.code) === 'stale' ? 'font-bold text-amber-800' : 'text-muted-foreground'">{{ stateOf(l.code) === 'empty' ? 'Gets the English' : BROADCAST_VERSION_LABELS[stateOf(l.code)] }}</span>
                </li>
              </ul>
            </DashCard>

            <DashCard title="Who gets it">
              <p class="text-sm text-muted-foreground">Every login with a confirmed email address, team members included. Left out: suspended accounts, seats that are switched off, and everyone who unsubscribed or whose address bounced.</p>
              <p class="mt-2 text-sm text-muted-foreground">“Send…” shows the exact number of people first, and asks once more.</p>
            </DashCard>
          </div>
        </div>
      </template>

      <!-- ===== Sent, being sent, or stopped: the record ===== -->
      <template v-else>
        <p v-if="b.note && b.status === 'sending'" role="status" class="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">On hold: {{ b.note }}</p>

        <div class="grid gap-6 lg:grid-cols-3">
          <div class="space-y-6 lg:col-span-2">
            <DashCard title="Progress">
              <div class="flex h-3 overflow-hidden rounded-full bg-muted" role="img" :aria-label="`${n(progress.sent)} of ${n(progress.total)} sent, ${n(progress.failed)} failed`">
                <span class="bg-emerald-500 transition-all" :style="{ width: share(progress.sent) }" />
                <span class="bg-rose-500 transition-all" :style="{ width: share(progress.failed) }" />
              </div>
              <dl class="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <div><dt class="text-xs font-semibold text-muted-foreground">People</dt><dd class="text-xl font-extrabold tabular-nums">{{ n(progress.total) }}</dd></div>
                <div><dt class="text-xs font-semibold text-muted-foreground">Sent</dt><dd class="text-xl font-extrabold tabular-nums text-emerald-700">{{ n(progress.sent) }}</dd></div>
                <div><dt class="text-xs font-semibold text-muted-foreground">Failed</dt><dd class="text-xl font-extrabold tabular-nums" :class="progress.failed ? 'text-rose-700' : ''">{{ n(progress.failed) }}</dd></div>
                <div><dt class="text-xs font-semibold text-muted-foreground">{{ b.status === 'sending' ? 'Waiting' : 'Not sent' }}</dt><dd class="text-xl font-extrabold tabular-nums">{{ n(toGo) }}</dd></div>
              </dl>
              <p class="mt-4 text-sm text-muted-foreground">
                <template v-if="b.status === 'sending'">Going out now, up to {{ n(perMinute) }} emails a minute. This page follows along by itself, and you can leave it: the sending goes on.</template>
                <template v-else-if="b.status === 'sent'">Finished on {{ fmtDateTime(b.finishedAt) }}.</template>
                <template v-else>Stopped on {{ fmtDateTime(b.canceledAt) }}. Already sent by then: {{ people(progress.sent) }}.</template>
              </p>
            </DashCard>

            <DashCard title="What was sent">
              <template #action>
                <select v-if="b.languages.length > 1" v-model="readLang" class="h-9 rounded-full border border-border bg-white px-3 text-xs font-bold outline-none focus:border-primary" aria-label="Language">
                  <option v-for="code in b.languages" :key="code" :value="code">{{ langName(code) }}</option>
                </select>
              </template>
              <img v-if="b.coverUrl" :src="b.coverUrl" :alt="b.coverAlt" class="mb-4 w-full max-w-md rounded-xl border border-border" />
              <p class="font-bold [overflow-wrap:anywhere]">{{ readText.subject }}</p>
              <AdminBroadcastWords :text="readText.body" class="mt-2 text-sm" />
              <AdminBroadcastWords v-if="readText.footer" :text="readText.footer" :base="12" class="mt-3 border-t border-border pt-3 text-xs text-muted-foreground" />
            </DashCard>
          </div>

          <div class="space-y-6">
            <DashCard title="Details">
              <dl class="space-y-2.5 text-sm">
                <div><dt class="text-xs font-semibold text-muted-foreground">Sent by</dt><dd class="font-semibold [overflow-wrap:anywhere]">{{ b.sentBy ?? '–' }}</dd></div>
                <div><dt class="text-xs font-semibold text-muted-foreground">Written by</dt><dd class="font-semibold [overflow-wrap:anywhere]">{{ b.createdBy }}</dd></div>
                <div><dt class="text-xs font-semibold text-muted-foreground">Send pressed</dt><dd class="font-semibold">{{ fmtDateTime(b.sentAt) }}</dd></div>
                <div><dt class="text-xs font-semibold text-muted-foreground">Languages</dt><dd class="font-semibold">{{ b.languages.map(langName).join(', ') }}</dd></div>
              </dl>
            </DashCard>

            <DashCard v-if="progress.failed" title="Could not be delivered" subtitle="The mail service did not take these, or the address bounced.">
              <ul class="space-y-2 text-xs">
                <li v-for="f in b.failures" :key="f.email">
                  <p class="font-bold [overflow-wrap:anywhere]">{{ f.email }}</p>
                  <p v-if="f.error" class="text-muted-foreground [overflow-wrap:anywhere]">{{ f.error }}</p>
                </li>
              </ul>
              <p v-if="progress.failed > b.failures.length" class="mt-3 text-xs text-muted-foreground">The first {{ n(b.failures.length) }} of {{ n(progress.failed) }} are shown.</p>
            </DashCard>
          </div>
        </div>
      </template>

      <!-- ===== Pop-ups ===== -->
      <AdminMediaPicker v-if="picking" title="Choose the cover picture" confirm-label="Use as cover" :ask-alt="false" :types="BROADCAST_COVER_TYPES" :types-words="BROADCAST_COVER_TYPE_WORDS" :busy="busy === 'cover'" :error="pageError" @close="picking = false" @pick="pickCover" />

      <AdminDialog v-if="previewOpen" wide no-cancel title="Preview" confirm-label="Done" :error="previewError || pageError" @close="previewOpen = false" @confirm="previewOpen = false">
        <div class="flex flex-wrap items-center gap-2">
          <label class="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground">Language
            <select v-model="previewLang" class="h-9 rounded-full border border-border bg-white px-3 text-xs font-bold text-foreground outline-none focus:border-primary" :disabled="previewBusy" @change="loadPreview">
              <option v-for="l in languages" :key="l.code" :value="l.code">{{ l.name }}</option>
            </select>
          </label>
          <span class="inline-flex rounded-full border border-border p-0.5 text-xs font-bold" role="group" aria-label="Screen">
            <button type="button" class="rounded-full px-3 py-1" :class="previewWide ? 'bg-secondary text-primary' : 'text-muted-foreground'" :aria-pressed="previewWide" @click="previewWide = true">Computer</button>
            <button type="button" class="rounded-full px-3 py-1" :class="previewWide ? 'text-muted-foreground' : 'bg-secondary text-primary'" :aria-pressed="!previewWide" @click="previewWide = false">Phone</button>
          </span>
          <span v-if="usesName" class="inline-flex rounded-full border border-border p-0.5 text-xs font-bold" role="group" aria-label="Reader">
            <button type="button" class="rounded-full px-3 py-1" :class="previewNamed ? 'bg-secondary text-primary' : 'text-muted-foreground'" :aria-pressed="previewNamed" :disabled="previewBusy" @click="previewNamed = true; loadPreview()">With a name</button>
            <button type="button" class="rounded-full px-3 py-1" :class="previewNamed ? 'text-muted-foreground' : 'bg-secondary text-primary'" :aria-pressed="!previewNamed" :disabled="previewBusy" @click="previewNamed = false; loadPreview()">No name saved</button>
          </span>
          <span class="grow" />
          <button v-if="draft" type="button" :class="small" :disabled="!!busy || !englishReady" @click="sendTest(previewLang)"><span v-if="busy === 'test'" :class="spinner" /><AppIcon v-else name="mail" class="h-3.5 w-3.5" />Send this to {{ b.me }}</button>
        </div>
        <p v-if="preview && preview.lang !== previewLang" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">{{ langName(previewLang) }} has no version, so its readers get this: the English.</p>
        <p v-if="preview" class="text-sm"><span class="font-bold text-muted-foreground">Subject:</span> <span class="font-bold [overflow-wrap:anywhere]">{{ preview.subject || '(no subject yet)' }}</span></p>
        <div class="overflow-hidden rounded-2xl border border-border bg-[#f4f2fb]">
          <iframe v-if="preview" :srcdoc="frameDoc" sandbox="allow-popups" referrerpolicy="no-referrer" title="The email as it will arrive" class="mx-auto block bg-[#f4f2fb] transition-all" :class="previewBusy ? 'opacity-50' : ''" :style="{ width: previewWide ? '100%' : '375px', height: '60vh' }" />
          <p v-else class="py-20 text-center text-sm text-muted-foreground">{{ previewBusy ? 'Loading…' : '' }}</p>
        </div>
        <p class="text-xs text-muted-foreground">The unsubscribe and email preferences links in a preview or a test change nothing for anybody.<template v-if="usesName"> The preview and the test email call the reader {{ BROADCAST_SAMPLE_NAME }}. Each real email has the first name saved on that reader's account; “No name saved” shows what the others get.</template></p>
      </AdminDialog>

      <AdminDialog v-if="dialog === 'send' && audience" title="Send this broadcast?" :confirm-label="audience.total ? `Send to ${people(audience.total)}` : 'Send'" :busy="busy === 'send'" :error="pageError" :disabled="!audience.total || !sure" @close="dialog = ''" @confirm="send">
        <p v-if="!audience.total" class="font-semibold text-amber-900">There is nobody to send this to: no login has a confirmed email address, or everyone has unsubscribed.</p>
        <template v-else>
          <p>“<b class="[overflow-wrap:anywhere]">{{ b.subject }}</b>” goes to <b>{{ people(audience.total) }}</b>. Once an email has left it cannot be taken back.</p>
          <ul class="divide-y divide-border rounded-xl border border-border">
            <li v-for="v in audience.versions" :key="v.lang" class="flex items-center justify-between gap-3 px-3.5 py-2">
              <span class="font-semibold">{{ langName(v.lang) }} version</span><span class="tabular-nums text-muted-foreground">{{ people(v.people) }}</span>
            </li>
          </ul>
          <p v-if="audience.fallback.length" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            No version in: {{ audience.fallback.map(f => `${langName(f.lang)} (${people(f.people)})`).join(', ') }}. They get the English.
          </p>
          <label class="flex items-start gap-2.5 rounded-xl bg-muted/50 px-3.5 py-2.5 font-semibold">
            <input v-model="sure" type="checkbox" class="mt-0.5 h-4 w-4 accent-primary" />
            <span>I have looked at the preview or a test, and want to send it now.</span>
          </label>
        </template>
      </AdminDialog>

      <AdminDialog v-if="dialog === 'again'" :title="`Translate ${langName(againLang)} again?`" confirm-label="Translate again" :busy="busy === 'translate'" :error="pageError" @close="dialog = ''" @confirm="again">
        <p>The AI writes a new {{ langName(againLang) }} version from the English. What is written in {{ langName(againLang) }} now is replaced and cannot be brought back.</p>
        <p class="text-muted-foreground">It costs a few cents and shows on the Costs page.</p>
      </AdminDialog>

      <AdminDialog v-if="dialog === 'delete'" danger title="Delete this draft?" confirm-label="Delete draft" :busy="busy === 'delete'" :error="pageError" @close="dialog = ''" @confirm="remove">
        <p>The draft and every language version of it are deleted. Nothing was sent, and nobody is told. Its pictures stay in the library, and the usual footer stays as it is.</p>
      </AdminDialog>

      <AdminDialog v-if="dialog === 'cancel'" danger title="Stop sending?" confirm-label="Stop sending" :busy="busy === 'cancel'" :error="pageError" @close="dialog = ''" @confirm="stop">
        <p>Not sent yet: <b>{{ people(toGo) }}</b>. They will not get this email. Already sent: <b>{{ people(progress.sent) }}</b>. That cannot be taken back.</p>
        <p class="text-muted-foreground">A stopped broadcast cannot be started again.</p>
      </AdminDialog>
    </template>
  </div>
</template>
