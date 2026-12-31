<script setup lang="ts">
// The frame around every staff admin page (/admin): a dark sidebar, so it is never mistaken for a customer's dashboard.
const route = useRoute()
const { staff, can } = useStaff()
const { notice } = useAdminNotice()

const sidebarOpen = ref(false)
const nav = computed(() => adminNav.filter(n => adminNavShown(n, can)))
const active = computed(() => adminNavFor(route.path))
const roleLabel = computed(() => (staff.value ? STAFF_ROLES[staff.value.role].label : ''))

watch(() => route.fullPath, () => { sidebarOpen.value = false })
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') sidebarOpen.value = false }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// The red bubble next to "System health": how many issues are open. Read when the admin area opens, on every page
// change, and every two minutes while the tab is in view, so a new problem shows up without a reload.
const { open: healthOpen, refresh: refreshHealth } = useHealthCount()
const HEALTH_PAGE = '/admin/health'
let healthTimer: ReturnType<typeof setInterval> | undefined
watch(() => [route.path, staff.value?.id], () => { refreshHealth() })
onMounted(() => {
  refreshHealth()
  healthTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshHealth() }, HEALTH_BUBBLE_EVERY_MS)
})
onBeforeUnmount(() => clearInterval(healthTimer))

// The bubble next to "Inbox": how many questions in the person's mailboxes are unread. Read when the admin area
// opens, on every page change, and every minute while the tab is in view, so a new email shows up without a reload.
const { unread: inboxUnread, refresh: refreshInbox } = useInboxUnread()
const INBOX_PAGE = '/admin/inbox'
let inboxTimer: ReturnType<typeof setInterval> | undefined
watch(() => [route.path, staff.value?.id], () => { refreshInbox() })
onMounted(() => {
  refreshInbox()
  inboxTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshInbox() }, INBOX_BUBBLE_EVERY_MS)
})
onBeforeUnmount(() => clearInterval(inboxTimer))

// The bubble next to "Website": the work that waits there, added up (reviews to approve, drafts to publish,
// pictures without alt text). Its three tabs show the same numbers one by one. Read when the admin area opens, on
// every page change, and every minute while the tab is in view, so a new review shows up without a reload.
const { waiting: websiteWaiting, total: websiteTotal, refresh: refreshWebsite } = useWebsiteWaiting()
const WEBSITE_PAGE = '/admin/website'
const websiteTitle = computed(() => (['reviews', 'pages', 'files'] as const).filter(part => websiteWaiting.value[part] > 0).map(part => websiteWaitingText(part, websiteWaiting.value[part])).join(', '))
let websiteTimer: ReturnType<typeof setInterval> | undefined
watch(() => [route.path, staff.value?.id], () => { refreshWebsite() })
onMounted(() => {
  refreshWebsite()
  websiteTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshWebsite() }, WEBSITE_BUBBLE_EVERY_MS)
})
onBeforeUnmount(() => clearInterval(websiteTimer))

// The red bubble next to "Security": how many alerts are unreviewed. Read when the admin area opens, on every page
// change, and every minute while the tab is in view, so a new alert shows up without a reload.
const { open: securityOpen, refresh: refreshSecurity } = useSecurityCount()
const SECURITY_PAGE = '/admin/security'
let securityTimer: ReturnType<typeof setInterval> | undefined
watch(() => [route.path, staff.value?.id], () => { refreshSecurity() })
onMounted(() => {
  refreshSecurity()
  securityTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshSecurity() }, SECURITY_BUBBLE_EVERY_MS)
})
onBeforeUnmount(() => clearInterval(securityTimer))

const loggingOut = ref(false)
async function logout() {
  loggingOut.value = true
  await $fetch('/api/admin/auth/logout', { method: 'POST' }).catch(() => {})
  // A full page load, so nothing of the admin area stays in the browser's memory.
  await navigateTo('/admin-login', { external: true })
}

// Someone logged in as staff who opened the customer login page or dashboard is sent back here (see 02.auth.ts).
const router = useRouter()
const fromCustomer = computed(() => route.query.from === 'customer')
const dismissFromCustomer = () => router.replace({ query: { ...route.query, from: undefined } })
</script>

<template>
  <div class="min-h-screen bg-background font-sans antialiased">
    <div v-if="sidebarOpen" class="fixed inset-0 z-40 bg-zinc-900/40 lg:hidden" @click="sidebarOpen = false" />
    <aside
      class="fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-zinc-900 text-zinc-300 transition-transform lg:z-40 lg:w-60 lg:translate-x-0"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex items-center justify-between px-4 pb-4 pt-5">
        <NuxtLink to="/admin" class="flex items-center gap-2 text-white">
          <LogoWord plain short class="text-xl" />
          <span class="rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-zinc-900">Admin</span>
        </NuxtLink>
        <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 lg:hidden" aria-label="Close menu" @click="sidebarOpen = false"><AppIcon name="x" class="h-4 w-4" /></button>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 pb-4" aria-label="Admin">
        <NuxtLink
          v-for="n in nav"
          :key="n.to"
          :to="n.to"
          class="mt-0.5 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition"
          :class="active?.to === n.to ? 'bg-white/10 text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white'"
          :aria-current="active?.to === n.to ? 'page' : undefined"
        >
          <AppIcon :name="n.icon" class="h-4 w-4 shrink-0" />{{ n.label }}
          <span
            v-if="n.to === HEALTH_PAGE && healthOpen > 0"
            class="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-extrabold tabular-nums text-white"
            :title="`${healthOpen} open ${healthOpen === 1 ? 'issue' : 'issues'}`"
          >
            <span aria-hidden="true">{{ healthOpen > 99 ? '99+' : healthOpen }}</span>
            <span class="sr-only">, {{ healthOpen }} open {{ healthOpen === 1 ? 'issue' : 'issues' }}</span>
          </span>
          <span
            v-if="n.to === INBOX_PAGE && inboxUnread > 0"
            class="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-extrabold tabular-nums text-white"
            :title="`${inboxUnread} unread`"
          >
            <span aria-hidden="true">{{ inboxUnread > 99 ? '99+' : inboxUnread }}</span>
            <span class="sr-only">, {{ inboxUnread }} unread</span>
          </span>
          <span
            v-if="n.to === WEBSITE_PAGE && websiteTotal > 0"
            class="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-extrabold tabular-nums text-white"
            :title="websiteTitle"
          >
            <span aria-hidden="true">{{ websiteTotal > 99 ? '99+' : websiteTotal }}</span>
            <span class="sr-only">, {{ websiteTitle }}</span>
          </span>
          <span
            v-if="n.to === SECURITY_PAGE && securityOpen > 0"
            class="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-extrabold tabular-nums text-white"
            :title="`${securityOpen} unreviewed ${securityOpen === 1 ? 'alert' : 'alerts'}`"
          >
            <span aria-hidden="true">{{ securityOpen > 99 ? '99+' : securityOpen }}</span>
            <span class="sr-only">, {{ securityOpen }} unreviewed {{ securityOpen === 1 ? 'alert' : 'alerts' }}</span>
          </span>
        </NuxtLink>

        <p v-if="adminSoon.length" class="mt-6 px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Coming next</p>
        <div v-for="s in adminSoon" :key="s.label" class="flex cursor-not-allowed items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-zinc-600" aria-disabled="true" title="Planned for phase 2">
          <AppIcon :name="s.icon" class="h-4 w-4 shrink-0" />{{ s.label }}
        </div>
      </nav>

      <div class="border-t border-white/10 p-3">
        <div class="px-2 pb-2">
          <p class="truncate text-sm font-bold text-white" :title="staff?.email">{{ staff?.email }}</p>
          <p class="text-xs text-zinc-400">{{ roleLabel }}</p>
        </div>
        <!-- No way over to the customer dashboard from here, on purpose: staff log out first, then log in at /login. -->
        <button type="button" class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-60" :disabled="loggingOut" @click="logout"><AppIcon name="logout" class="h-4 w-4" />Log out</button>
      </div>
    </aside>

    <div class="lg:pl-60">
      <header class="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border/70 bg-background/90 px-4 backdrop-blur lg:hidden">
        <button type="button" class="grid h-10 w-10 place-items-center rounded-full border border-border bg-white" aria-label="Open menu" @click="sidebarOpen = true"><AppIcon name="menu" class="h-5 w-5" /></button>
        <span class="font-extrabold tracking-tight">{{ active?.label ?? 'Admin' }}</span>
      </header>

      <p v-if="staff?.billingProvider === 'simulated'" class="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900 sm:px-6">
        Test mode: payments are simulated, so the money shown here is not real.
      </p>

      <div v-if="fromCustomer" role="status" class="flex items-start justify-center gap-3 border-b border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900 sm:px-6">
        <p><span class="font-bold">You are logged in as staff.</span> To use a customer account, log out here first, then log in at postingexpress.ai/login.</p>
        <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-full hover:bg-sky-100" aria-label="Close this message" @click="dismissFromCustomer"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
      </div>

      <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <slot />
      </main>
    </div>

    <Transition name="fade">
      <p v-if="notice" role="status" class="fixed bottom-5 left-1/2 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-pop">
        <AppIcon name="check" class="h-4 w-4 shrink-0 text-emerald-400" />{{ notice }}
      </p>
    </Transition>
  </div>
</template>
