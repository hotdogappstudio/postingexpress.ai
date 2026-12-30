<script setup lang="ts">
// The share buttons of the public website: one round button per app, then "Copy link" and, where the browser has
// one, the device's own share sheet. Shown in the top bar and in the footer (AppHeader.vue, AppFooter.vue).
// Which apps there are, the link that opens each and the address that is shared: shared/utils/shareLinks.ts.
// These are plain links to each app's share page. They are not the login with Facebook, LINE or Naver.
import { SHARE_APPS, publicPagePath, qrPath, shareAddress, shareLink, type ShareAppId } from '~~/shared/utils/shareLinks'

/** A visitor went off to share (an app's page or the device's share sheet was opened): a menu around the buttons can close. */
const emit = defineEmits<{ shared: [] }>()

// Each app's own logo in its own colour, drawn on a 24 by 24 square. Email uses the website's envelope icon.
const LOGOS: Record<Exclude<ShareAppId, 'email'>, string> = {
  whatsapp: '<path fill="#25D366" fill-rule="evenodd" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>',
  line: '<rect width="24" height="24" rx="5.5" fill="#06C755"/><path fill="#fff" d="M12 5.2c-4.2 0-7.6 2.7-7.6 6.1 0 3 2.7 5.5 6.4 6 .25.05.6.17.68.38.08.2.05.5.03.7l-.11.66c-.03.2-.16.77.67.42.83-.35 4.47-2.63 6.1-4.5 1.12-1.24 1.66-2.5 1.66-3.66 0-3.4-3.4-6.1-7.6-6.1Z"/>',
  facebook: '<path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07"/>',
  x: '<path fill="currentColor" transform="translate(2.4 2.4) scale(.8)" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/>',
  linkedin: '<rect width="24" height="24" rx="5.5" fill="#0A66C2"/><path fill="#fff" transform="translate(1.8 1.8) scale(.85)" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452z"/>',
  wechat: '<path fill="#07C160" fill-rule="evenodd" d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"/>',
  naver: '<rect width="24" height="24" rx="5.5" fill="#03C75A"/><path fill="#fff" d="M7.5 8h2.9l3.2 4.9V8h2.9v8h-2.9l-3.2-4.9V16H7.5z"/>'
}

const route = useRoute()
const site = useSiteUrl()
const { locale } = useI18n()
const language = computed<UiLanguageCode>(() => (isBuiltUiLanguage(locale.value) ? locale.value : UI_LANGUAGE_DEFAULT))

// What is shared: the public page being read, in the reader's language. A page that is not public (login, the
// free-trial scan) shares the home page.
const publicPath = computed(() => publicPagePath(route.path))
const url = computed(() => shareAddress(site, route.path, language.value))

// The words sent with the link are the page's own title. In the browser that is the title the tab shows, which is
// also right for a Learn guide and for a title staff changed. Until the browser has it (and on the server) it is the
// title written in the list of public pages.
const tabTitle = ref('')
const title = computed(() => (publicPath.value && tabTitle.value) || tx((sitePage(publicPath.value ?? '/') ?? sitePage('/')!).title))

// WeChat's label is a sentence of its own: in mainland China the app goes by its Chinese name (微信), so that
// language's translation can use it. The other apps are called the same everywhere.
const apps = computed(() => SHARE_APPS.map(app => ({
  ...app,
  href: shareLink(app.id, { url: url.value, title: title.value }),
  label: app.opens === 'mail' ? tx('Share by email') : app.opens === 'code' ? tx('Share on WeChat') : tx('Share on {app}', { app: app.name })
})))

/** The device's own share sheet ("More apps"): phones have one, and some computers. */
const canShare = ref(false)
let titleWatch: MutationObserver | undefined
onMounted(() => {
  canShare.value = typeof navigator.share === 'function'
  // The tab's title changes a moment after the page does, so it is followed instead of read once.
  const read = () => { tabTitle.value = document.title }
  read()
  titleWatch = new MutationObserver(read)
  titleWatch.observe(document.head, { childList: true, subtree: true, characterData: true })
})

async function more() {
  try {
    await navigator.share({ title: title.value, url: url.value })
    emit('shared')
  } catch {
    // The visitor closed the share sheet without choosing an app.
  }
}

// ---------- Copy link ----------
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 2000)
  } catch {
    // The browser did not allow copying: the address is shown in a box, selected, to copy by hand.
    window.prompt(tx('Copy link'), url.value)
  }
}

// ---------- WeChat: a QR code to scan ----------
const codeOpen = ref(false)
const code = ref<{ size: number, path: string } | null>(null)
const codeTitle = useId()
const closeButton = ref<HTMLButtonElement>()
let openedFrom: HTMLElement | null = null

async function openCode(event: MouseEvent) {
  openedFrom = event.currentTarget as HTMLElement
  code.value = null
  codeOpen.value = true
  nextTick(() => closeButton.value?.focus())
  const address = url.value
  try {
    // The code is drawn here in the browser, so the address is not sent to anyone. Loaded only when it is asked for.
    const { encode } = await import('uqr')
    const made = encode(address, { ecc: 'M', border: 2 })
    code.value = { size: made.size, path: qrPath(made.data) }
  } catch {
    // The code could not be drawn (the connection dropped): the link is copied instead, to paste into WeChat.
    closeCode()
    copy()
  }
}

function closeCode() {
  if (!codeOpen.value) return
  codeOpen.value = false
  openedFrom?.focus()
  openedFrom = null
}

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeCode() }
onMounted(() => window.addEventListener('keydown', onKey))
watch(() => route.path, closeCode)

onBeforeUnmount(() => {
  titleWatch?.disconnect()
  clearTimeout(copiedTimer)
  window.removeEventListener('keydown', onKey)
})

const round = 'grid h-10 w-10 place-items-center rounded-full border border-border bg-white text-foreground transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
</script>

<template>
  <div>
    <!-- Five to a row, each column as wide as a button, so the rows keep their width inside a menu that has none of its own. -->
    <ul class="grid w-max grid-cols-[repeat(5,2.5rem)] gap-2">
      <li v-for="app in apps" :key="app.id">
        <a
          v-if="app.href"
          :href="app.href"
          :target="app.opens === 'link' ? '_blank' : undefined"
          :rel="app.opens === 'link' ? 'noopener noreferrer' : undefined"
          :class="round"
          :aria-label="app.label"
          :title="app.label"
          @click="emit('shared')"
        >
          <AppIcon v-if="app.id === 'email'" name="mail" class="h-5 w-5 text-primary" />
          <svg v-else viewBox="0 0 24 24" class="h-5 w-5" aria-hidden="true" v-html="LOGOS[app.id]" />
        </a>
        <button v-else type="button" :class="round" :aria-label="app.label" :title="app.label" aria-haspopup="dialog" @click="openCode">
          <svg viewBox="0 0 24 24" class="h-5 w-5" aria-hidden="true" v-html="LOGOS[app.id as keyof typeof LOGOS]" />
        </button>
      </li>
      <li class="relative">
        <button type="button" :class="round" :aria-label="tx('Copy link')" :title="tx('Copy link')" @click="copy">
          <AppIcon :name="copied ? 'check' : 'link'" class="h-5 w-5" :class="copied ? 'text-emerald-600' : 'text-muted-foreground'" />
        </button>
        <span role="status">
          <Transition name="fade">
            <span v-if="copied" class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-2.5 py-1 text-[11px] font-bold text-white">{{ tx('Link copied') }}</span>
          </Transition>
        </span>
      </li>
      <li v-if="canShare">
        <button type="button" :class="round" :aria-label="tx('More apps')" :title="tx('More apps')" @click="more">
          <AppIcon name="dots" class="h-5 w-5 text-muted-foreground" />
        </button>
      </li>
    </ul>

    <!-- The WeChat code. Drawn at the end of the page, not inside the top bar: the bar's blur would keep it from covering the screen. -->
    <ClientOnly>
      <Teleport to="body">
        <Transition name="fade">
          <div v-if="codeOpen" class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-zinc-900/40 p-4" role="dialog" aria-modal="true" :aria-labelledby="codeTitle" @click.self="closeCode">
            <div class="w-full max-w-xs rounded-3xl bg-white p-6 text-foreground shadow-pop">
              <div class="flex items-start justify-between gap-3">
                <h2 :id="codeTitle" class="text-lg font-extrabold leading-tight">{{ tx('Share on WeChat') }}</h2>
                <button ref="closeButton" type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="closeCode"><AppIcon name="x" class="h-4 w-4" /></button>
              </div>
              <div class="mx-auto mt-4 grid h-52 w-52 place-items-center">
                <svg v-if="code" :viewBox="`0 0 ${code.size} ${code.size}`" class="h-full w-full" shape-rendering="crispEdges" aria-hidden="true"><path :d="code.path" fill="#000" /></svg>
                <span v-else class="h-6 w-6 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />
              </div>
              <p class="mt-4 text-center text-sm font-semibold">{{ tx('Scan this code in WeChat to share this page') }}</p>
              <p class="mt-2 break-all text-center text-xs text-muted-foreground">{{ url }}</p>
            </div>
          </div>
        </Transition>
      </Teleport>
    </ClientOnly>
  </div>
</template>
