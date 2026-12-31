<script setup lang="ts">
// A page that is switched off (shared/utils/seoFeatures.ts) is left out of the menu.
const nav = [
  { label: phrase('How it works'), to: '/how-it-works' },
  { label: phrase('Results'), to: '/results' },
  { label: phrase('Languages'), to: '/languages' },
  { label: phrase('Reviews'), to: '/customer-stories' },
  { label: phrase('Pricing'), to: '/pricing' },
  { label: phrase('Learn'), to: '/learn' },
  { label: phrase('Research'), to: '/research' },
  { label: phrase('Free tools'), to: '/tools' },
  { label: phrase('FAQ'), to: '/faq' }
].filter(l => !seoPageClosed(l.to))

const mobileOpen = ref(false)
const langOpen = ref(false)
// The share menu of the top bar (WhatsApp, LINE, Facebook, …): see ShareLinks.vue.
const shareOpen = ref(false)
// The language the website is shown in. Picking another one changes the page at once and is remembered.
const { current, language, listed, choose } = useUiLanguage()
const { account, logout } = useAuth()

const route = useRoute()
watch(() => route.fullPath, () => {
  mobileOpen.value = false
  langOpen.value = false
  shareOpen.value = false
})

// ---------- The Christmas promotion ----------
// While it is on (shared/utils/xmas.ts) the strip above the bar is a festive green Christmas banner and shows the
// promotion: the golden code button that copies it, and the time left. At the end it turns back into the usual strip
// by itself.
const { on: xmas, now: xmasNow } = useXmas()
const xmasLine = computed(() => tx('X\'mas Promotion: get {percent}% off the 1st month of your subscription! Enter code: {code}', { percent: XMAS_PERCENT }))
const xmasEnds = computed(() => {
  const { days, clock } = xmasCountdown(xmasNow.value)
  return days > 1 ? tx('Ends in {days} days {time}', { days, time: clock })
    : days === 1 ? tx('Ends in {days} day {time}', { days, time: clock })
      : tx('Ends in {time}', { time: clock })
})
const xmasCopied = ref(false)
async function copyXmasCode() {
  try {
    await navigator.clipboard.writeText(XMAS_CODE)
    xmasCopied.value = true
    setTimeout(() => { xmasCopied.value = false }, 1500)
  } catch { /* The code is written on the button: it can still be read and typed. */ }
}

// The menu on phones scrolls by itself, so it may be no taller than the screen below the bar. How much that is
// depends on whether the announcement strip above the bar is still on screen, so it is measured as the menu opens.
const menuHeight = ref<string>()
function fitMenu() {
  if (!mobileOpen.value || !barRow.value) return
  menuHeight.value = `${Math.max(200, Math.floor(window.innerHeight - barRow.value.getBoundingClientRect().bottom))}px`
}
watch(mobileOpen, fitMenu)

const closeOnEsc = (e: KeyboardEvent) => {
  if (e.key !== 'Escape') return
  langOpen.value = false
  shareOpen.value = false
}
onMounted(() => window.addEventListener('keydown', closeOnEsc))
onBeforeUnmount(() => window.removeEventListener('keydown', closeOnEsc))

// ---------- Is there room for the share button in the top bar? ----------
// The bar is as wide as its column allows and, in several languages, already runs past it into the page's margin
// (long menu words, or an account's "Dashboard" button). So the share button is shown only where the bar's last
// button stays clear of the screen's edge with it in. That is measured in the browser, again whenever the bar or
// the window changes size. Until it is measured (and on the server) screens from 1440px wide show it, which is
// where it fits in most languages. Where it is not shown, the same buttons are in the footer of every page.
const barRow = ref<HTMLElement>()
const shareBox = ref<HTMLElement>()
const menuBar = ref<HTMLElement>()
/** Null until measured, and at phone widths, where the bar's buttons are in the menu instead. */
const shareRoom = ref<boolean | null>(null)
const SHARE_BUTTON = 36 + 8 // the round button (h-9 w-9) and the gap after it (gap-2)
const MENU_GAP = 4 // between two links of the menu (gap-1)
const BAR_GAP = 16 // between the logo, the menu and the buttons (gap-4)
const SCREEN_EDGE = 16 // what must stay free between the last button and the edge of the screen

function measureShareRoom() {
  const row = barRow.value
  const share = shareBox.value
  if (!row || !share) return
  if (!share.parentElement?.offsetWidth) { shareRoom.value = null; return }
  const parts = ([...row.children] as HTMLElement[]).filter(part => part.offsetWidth)
  // The menu counts with all its links, also the ones that are hidden for lack of room: they come before the share button.
  const links = [...(menuBar.value?.children ?? [])] as HTMLElement[]
  const menuWidth = links.reduce((sum, link) => sum + link.offsetWidth, 0) + MENU_GAP * Math.max(0, links.length - 1)
  // How wide the bar is with the share button in it, whether it is shown at this moment or not.
  const width = parts.reduce((sum, part) => sum + (part === menuBar.value ? menuWidth : part.offsetWidth), 0) + BAR_GAP * (parts.length - 1) + (share.offsetWidth ? 0 : SHARE_BUTTON)
  const start = row.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(row).paddingLeft)
  shareRoom.value = start + width <= document.documentElement.clientWidth - SCREEN_EDGE
  if (!shareRoom.value) shareOpen.value = false
}

let barWatch: ResizeObserver | undefined
onMounted(() => {
  measureShareRoom()
  // The window: on a wide screen the bar keeps its width while the margin beside it grows or shrinks.
  window.addEventListener('resize', measureShareRoom)
  window.addEventListener('resize', fitMenu)
  if (!barRow.value || typeof ResizeObserver === 'undefined') return
  // The bar's parts: they change with the language's font, and with logging in or out.
  barWatch = new ResizeObserver(measureShareRoom)
  barWatch.observe(barRow.value)
  for (const part of barRow.value.children) barWatch.observe(part)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measureShareRoom)
  window.removeEventListener('resize', fitMenu)
  barWatch?.disconnect()
})
</script>

<template>
  <!-- The Christmas promotion: green festive banner (~1.2× height) with pine garland, gifts, golden code button and countdown. -->
  <div v-if="xmas" class="relative overflow-hidden border-b border-amber-300/35 bg-gradient-to-r from-[#144e26] via-[#175429] to-[#135028] px-4 py-2.5 text-center text-[14px] font-semibold leading-snug text-white sm:py-3 sm:text-[15px]">
    <img src="/images/xmas-banner-left.webp" width="228" height="140" alt="" aria-hidden="true" draggable="false" class="pointer-events-none absolute inset-y-0 left-0 h-full w-auto max-w-none select-none opacity-40 sm:opacity-80 lg:opacity-100">
    <img src="/images/xmas-banner-right.webp" width="228" height="140" alt="" aria-hidden="true" draggable="false" class="pointer-events-none absolute inset-y-0 right-0 h-full w-auto max-w-none select-none opacity-40 sm:opacity-80 lg:opacity-100">
    <svg class="pointer-events-none absolute inset-0 h-full w-full select-none" viewBox="0 0 1440 56" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="xmas-bar-gold" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fde68a" stop-opacity="0.85" />
          <stop offset="100%" stop-color="#fde68a" stop-opacity="0" />
        </radialGradient>
        <g id="xmas-bar-flake" stroke="#e2f7eb" stroke-width="1.5" stroke-linecap="round" fill="none">
          <path d="M0-22V22M-19-11L19 11M-19 11L19-11" />
          <path d="M-5-16L0-11L5-16M-5 16L0 11L5 16M-16-4L-10-6L-11-12M16 4L10 6L11 12M-16 4L-10 6L-11 12M16-4L10-6L11 12" />
        </g>
      </defs>
      <use href="#xmas-bar-flake" transform="translate(260 12) scale(1.2) rotate(15)" opacity="0.17" />
      <use href="#xmas-bar-flake" transform="translate(490 48) scale(1.1) rotate(-18)" opacity="0.13" />
      <use href="#xmas-bar-flake" transform="translate(940 8) scale(1.3) rotate(10)" opacity="0.15" />
      <use href="#xmas-bar-flake" transform="translate(1165 46) scale(1.0) rotate(-22)" opacity="0.17" />
      <circle cx="225" cy="14" r="9" fill="url(#xmas-bar-gold)" opacity="0.6" />
      <circle cx="325" cy="44" r="6" fill="url(#xmas-bar-gold)" opacity="0.45" />
      <circle cx="1115" cy="16" r="9" fill="url(#xmas-bar-gold)" opacity="0.6" />
      <circle cx="1210" cy="42" r="6" fill="url(#xmas-bar-gold)" opacity="0.5" />
    </svg>
    <div class="relative z-10 mx-auto flex min-h-[30px] max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-1 [text-shadow:0_1px_2px_rgb(0_0_0_/_0.35)]">
      <TextParts tag="span" :text="xmasLine">
        <template #code>
          <button
            type="button"
            class="mx-1 inline-flex items-center gap-1.5 rounded-md border border-amber-200/90 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-2.5 py-0.5 align-middle text-[14px] font-extrabold tracking-wider text-emerald-950 shadow-[0_1px_6px_rgba(251,191,36,0.45)] transition hover:from-amber-200 hover:via-amber-300 hover:to-amber-400 sm:text-[15px] [text-shadow:none]"
            :aria-label="tx('Copy the code {code}', { code: XMAS_CODE })"
            :title="xmasCopied ? tx('Copied') : tx('Copy the code {code}', { code: XMAS_CODE })"
            @click="copyXmasCode"
          >{{ XMAS_CODE }}<AppIcon :name="xmasCopied ? 'check' : 'copy'" class="h-3.5 w-3.5" /></button>
        </template>
      </TextParts>
      <span class="whitespace-nowrap text-[14px] font-extrabold tabular-nums text-amber-200 sm:ml-1.5 sm:text-[15px]" role="timer">{{ xmasEnds }}</span>
    </div>
  </div>
  <div v-else class="bg-primary px-4 py-2 text-center text-[13px] font-medium text-white">
    {{ SEO_FEATURES_LIVE ? tx('Choose from {count} languages for your articles', { count: languages.length.toLocaleString(uiTag()) }) : tx('Social media posts in the languages of Asia') }}
    <NuxtLinkLocale to="/languages" class="ml-1 font-bold underline underline-offset-2">{{ tx('See languages') }}</NuxtLinkLocale>
  </div>

  <header class="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur">
    <!-- On a computer the bar starts where the page's column starts and may run past its right side, up to the edge of
         the screen and never over it. When even that is too narrow, the menu gives way: links that do not fit wrap onto
         a second line, which is hidden. They are in the footer too. The logo and the buttons always stay whole. -->
    <div ref="barRow" class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 lg:ml-[max(0px,calc((100%-72rem)/2))] lg:mr-0 lg:w-fit lg:min-w-[min(100%,72rem)] lg:max-w-none">
      <NuxtLinkLocale to="/" class="flex shrink-0 items-center">
        <LogoWord class="text-2xl" />
      </NuxtLinkLocale>

      <nav ref="menuBar" class="hidden h-9 min-w-0 flex-wrap items-center gap-1 overflow-hidden text-sm font-semibold text-muted-foreground lg:flex">
        <NuxtLinkLocale v-for="l in nav" :key="l.to" :to="l.to" class="whitespace-nowrap rounded-full px-2.5 py-2 transition hover:bg-secondary hover:text-primary xl:px-3">{{ tx(l.label) }}</NuxtLinkLocale>
      </nav>

      <div class="hidden shrink-0 items-center gap-2 lg:flex">
        <!-- Share the page being read. It opens like the language picker next to it, and only one of the two is open.
             Shown where the bar has room for it: see measureShareRoom above. -->
        <div ref="shareBox" class="relative" :class="shareRoom === null ? 'hidden min-[1440px]:block' : shareRoom ? '' : 'hidden'">
          <button type="button" class="grid h-9 w-9 place-items-center rounded-full border border-border bg-white text-primary" :aria-expanded="shareOpen" :aria-label="tx('Share this page')" :title="tx('Share this page')" @click="shareOpen = !shareOpen; langOpen = false">
            <AppIcon name="share" class="h-4 w-4" />
          </button>
          <Transition name="fade">
            <div v-if="shareOpen" class="absolute right-0 mt-2 rounded-2xl border border-border bg-white p-4 shadow-soft">
              <p class="mb-3 whitespace-nowrap text-sm font-extrabold">{{ tx('Share this page') }}</p>
              <ShareLinks @shared="shareOpen = false" />
            </div>
          </Transition>
        </div>
        <!-- The language picker. It lists every language (shared/utils/uiLanguages.ts): the ones that are switched on
             can be picked, the others are greyed out with "Coming soon". -->
        <div class="relative">
          <button type="button" class="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-white px-3 text-sm font-semibold" :aria-expanded="langOpen" :aria-label="tx('Language')" @click="langOpen = !langOpen; shareOpen = false">
            <AppIcon name="globe" class="h-4 w-4 text-primary" />{{ language.own }}
            <AppIcon name="chevron" class="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <Transition name="fade">
            <ul v-if="langOpen" class="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-soft">
              <li v-for="l in listed" :key="l.code">
                <button v-if="l.ready" type="button" class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-secondary" :lang="l.tag" @click="langOpen = false; choose(l.code)">
                  {{ l.own }}<AppIcon v-if="current === l.code" name="check" class="h-4 w-4 text-primary" />
                </button>
                <button v-else type="button" disabled class="flex w-full cursor-not-allowed items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm text-muted-foreground/60">
                  <span :lang="l.tag">{{ l.own }}</span><span class="whitespace-nowrap text-[11px] font-medium">{{ tx('Coming soon') }}</span>
                </button>
              </li>
            </ul>
          </Transition>
        </div>
        <template v-if="account">
          <button type="button" class="whitespace-nowrap px-3 text-sm font-semibold text-muted-foreground hover:text-foreground" @click="logout">{{ tx('Log out') }}</button>
          <NuxtLink to="/app" class="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-primary pl-1.5 pr-5 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5" :title="account.email">
            <span class="grid h-7 w-7 place-items-center rounded-full bg-white/20 text-xs font-extrabold">{{ account.name.slice(0, 1).toUpperCase() }}</span>{{ tx('Dashboard') }}
          </NuxtLink>
        </template>
        <template v-else>
          <NuxtLink to="/login" class="whitespace-nowrap px-3 text-sm font-semibold text-muted-foreground hover:text-foreground">{{ tx('Log in') }}</NuxtLink>
          <NuxtLinkLocale to="/free-check" class="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5">{{ tx('Try it free') }}</NuxtLinkLocale>
        </template>
      </div>

      <button type="button" class="grid h-10 w-10 place-items-center rounded-full border border-border bg-white lg:hidden" :aria-expanded="mobileOpen" :aria-label="tx('Menu')" @click="mobileOpen = !mobileOpen">
        <AppIcon :name="mobileOpen ? 'x' : 'menu'" class="h-5 w-5" />
      </button>
    </div>
    <!-- The menu on phones. It scrolls by itself when it is taller than the screen: the bar stays at the top of the
         screen, so anything below the edge could not be reached otherwise. Its height: see fitMenu above. -->
    <div v-if="mobileOpen" class="max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain border-t border-border bg-white px-4 py-3 lg:hidden" :style="{ maxHeight: menuHeight }">
      <NuxtLinkLocale v-for="l in nav" :key="l.to" :to="l.to" class="block rounded-xl px-3 py-2.5 font-semibold hover:bg-secondary" @click="mobileOpen = false">{{ tx(l.label) }}</NuxtLinkLocale>
      <!-- The language picker, for phones. Like the one above: languages that are not switched on yet are greyed out. -->
      <div class="mt-2 border-t border-border pt-3">
        <p class="flex items-center gap-1.5 px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground"><AppIcon name="globe" class="h-3.5 w-3.5" />{{ tx('Language') }}</p>
        <div class="mt-2 flex flex-wrap gap-2 px-3">
          <button
            v-for="l in listed"
            :key="l.code"
            type="button"
            class="rounded-full border px-3 py-1.5 text-sm font-semibold"
            :class="current === l.code ? 'border-primary bg-primary text-white' : l.ready ? 'border-border bg-white' : 'cursor-not-allowed border-border bg-white text-muted-foreground/50'"
            :lang="l.tag"
            :disabled="!l.ready"
            :title="l.ready ? undefined : tx('Coming soon')"
            :aria-pressed="current === l.code"
            @click="mobileOpen = false; choose(l.code)"
          >{{ l.own }}</button>
        </div>
        <p v-if="listed.some(l => !l.ready)" class="mt-2 px-3 text-xs text-muted-foreground">{{ tx('The greyed-out languages are coming soon.') }}</p>
      </div>
      <template v-if="account">
        <p class="mt-2 truncate px-3 text-xs font-semibold text-muted-foreground">{{ tx('Logged in as {email}', { email: account.email }) }}</p>
        <NuxtLink to="/app" class="mt-2 flex h-11 items-center justify-center rounded-full bg-primary font-bold text-white" @click="mobileOpen = false">{{ tx('Dashboard') }}</NuxtLink>
        <button type="button" class="mt-2 flex h-11 w-full items-center justify-center rounded-full border border-border bg-white font-bold" @click="mobileOpen = false; logout()">{{ tx('Log out') }}</button>
      </template>
      <template v-else>
        <NuxtLink to="/login" class="mt-2 flex h-11 items-center justify-center rounded-full border border-border bg-white font-bold" @click="mobileOpen = false">{{ tx('Log in') }}</NuxtLink>
        <NuxtLinkLocale to="/free-check" class="mt-2 flex h-11 items-center justify-center rounded-full bg-primary font-bold text-white" @click="mobileOpen = false">{{ tx('Try it free') }}</NuxtLinkLocale>
      </template>
      <!-- Share the page being read, for phones: the same buttons as in the top bar. Last in the menu, so the buttons
           above stay where they were. -->
      <div class="mt-3 border-t border-border pt-3">
        <p class="flex items-center gap-1.5 px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground"><AppIcon name="share" class="h-3.5 w-3.5" />{{ tx('Share') }}</p>
        <ShareLinks class="mt-2 px-3 pb-1" @shared="mobileOpen = false" />
      </div>
    </div>
  </header>
</template>
