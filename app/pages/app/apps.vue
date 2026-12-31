<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Integrations — PostingExpress.ai'), robots: 'noindex' })

const { can } = useCan()
const { selected } = useCurrentSite()
// The article calendar is AI Content's. An account that does not hold it (it connects its tools with SEO & GEO
// Scan) is offered AI Content where "Open the calendar" would lead to a locked tab. Null for every other account.
const contentLock = useTabLock('content')

// ---------- The website's blog, where articles are published ----------
// The page's two requests start at the same time and are waited for once, under Google (see `await Promise.all`).
const route = useRoute()
const blogLoad = useFetch<{ connection: BlogConnection | null; cafe24?: boolean }>('/api/connections', {
  query: { domain: selected }, watch: [selected], default: () => ({ connection: null, cafe24: false })
})
const { data: blog, refresh: refreshBlog } = blogLoad
// A platform can be connected once it is switched on in BLOG_PLATFORM_LIVE (shared/utils/blogPlatforms.ts).
// Cafe24 is asked from the server: while it is switched off, the testing accounts can still connect it.
const platforms = computed(() => ([['wordpress', '#21759b'], ['shopify', '#95bf47'], ['wix', '#0c6efc'], ['shopline', '#111827'], ['cafe24', '#1f3fd6']] as [BlogPlatform, string][])
  // The card's heading. A WooCommerce store is a WordPress site and connects the same way, so that card names both.
  .map(([id, color]) => ({ id, color, name: BLOG_PLATFORM_NAMES[id], title: id === 'wordpress' ? 'WordPress / WooCommerce' : BLOG_PLATFORM_NAMES[id], ready: id === 'cafe24' ? !!blog.value?.cafe24 : blogPlatformReady(id) })))
const platformName = (p: BlogPlatform) => BLOG_PLATFORM_NAMES[p]
/** The platform whose connect form is open under the cards. */
const connecting = ref<BlogPlatform | null>(null)
watch(selected, () => { connecting.value = null })

// ---------- Cafe24 ----------
// Connecting Cafe24 is a trip to Cafe24's own screen and back (server/api/connections/cafe24). The person returns
// here with ?cafe24=<how it went>. Someone who opens our app from their Cafe24 admin arrives with ?mall=<their shop ID>.
const cafe24Notices: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  connected: { tone: 'ok', text: phrase('Cafe24 is connected. New articles can now be published straight to your shop.') },
  board: { tone: 'ok', text: phrase('Cafe24 is connected. Now choose the board your articles go in.') },
  denied: { tone: 'warn', text: phrase('You chose not to connect Cafe24, so nothing changed.') },
  failed: { tone: 'warn', text: phrase('Cafe24 did not finish connecting. Please try again.') },
  'shop-id': { tone: 'warn', text: phrase('Enter your Cafe24 shop ID, like yourshop (from yourshop.cafe24.com).') },
  'not-configured': { tone: 'warn', text: phrase('Publishing to Cafe24 is not available yet.') },
  'not-available': { tone: 'warn', text: phrase('Publishing to Cafe24 is not available yet.') }
}
const cafe24Notice = ref(cafe24Notices[String(route.query.cafe24 ?? '')] ?? null)
/** Where connecting stopped (e.g. "keys-401"), for the person to pass on to us. Only ever a short code of ours. */
const cafe24Code = route.query.cafe24 === 'failed' && /^[a-z0-9_-]{1,60}$/.test(String(route.query.at ?? '')) ? String(route.query.at) : ''
const cafe24Mall = ref(cleanCafe24Mall(String(route.query.mall ?? '')))
/** The board chooser is open because the person asked to change the board. (It is always open while none is chosen.) */
const changingBoard = ref(false)
watch(selected, () => { changingBoard.value = false; cafe24Notice.value = null })
async function onBoardChosen() {
  changingBoard.value = false
  cafe24Notice.value = null
  blogError.value = ''
  blogNotice.value = tx('Saved. New articles are published in this board.')
  await Promise.all([refreshBlog(), refreshNuxtData('article-month')])
}
/** Cafe24 stopped accepting the connection: the same trip again, for the shop that is connected. */
function reconnectCafe24() {
  blogBusy.value = true
  return navigateTo(`/api/connections/cafe24/start?${new URLSearchParams({ domain: selected.value })}`, { external: true })
}

const blogBusy = ref(false)
const blogError = ref('')
const blogNotice = ref('')
async function onBlogConnected(platform: BlogPlatform) {
  connecting.value = null
  blogError.value = ''
  blogNotice.value = tx('{platform} is connected. New articles can now be published straight to your blog.', { platform: platformName(platform) })
  await Promise.all([refreshBlog(), refreshNuxtData('article-month')])
}
async function disconnectBlog() {
  if (!window.confirm(tx('Disconnect the blog from {domain}? Articles stay here; they just stop being published.', { domain: selected.value }))) return
  blogBusy.value = true
  blogError.value = ''
  blogNotice.value = ''
  try {
    await $fetch('/api/connections', { method: 'DELETE', query: { domain: selected.value } })
    await Promise.all([refreshBlog(), refreshNuxtData('article-month')])
  } catch (err) {
    blogError.value = apiErrorMessage(err)
  } finally {
    blogBusy.value = false
  }
}

// ---------- Google (Search Console, Analytics and Business Profile share one connection) ----------
const googleLoad = useFetch<GoogleStatus>('/api/google/status', { default: () => ({ configured: false, connected: false, email: null, searchConsole: false, analytics: false, business: false }) })
const { data: google, refresh: refreshGoogle } = googleLoad
await Promise.all([blogLoad, googleLoad])
// Arrived from the Cafe24 admin: the Cafe24 form is opened with the shop's ID filled in.
if (cafe24Mall.value && !blog.value?.connection && blog.value?.cafe24 && can('integrations.connect')) connecting.value = 'cafe24'
const { state: gaState, analytics: ga, message: gaMessage, enableApis: gaApis, refresh: refreshGa } = useAnalytics()
const { state: scState, message: scMessage, enableApis: scApis, refresh: refreshSc } = useSearchTraffic()
const scProblem = computed(() => scState.value === 'error' || scState.value === 'no-property')
const googleBusy = ref(false)
const googleError = ref('')

// Business Profile can be connected once the feature is switched on (BUSINESS_PROFILE_LIVE), and before that on an
// account the owner tries new tabs on (see useEarlyTabs).
const businessOpen = BUSINESS_PROFILE_LIVE || useEarlyTabs().value
const googleNotices: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  connected: { tone: 'ok', text: businessOpen ? phrase('Google is connected. Your real numbers now show on Home, Traffic and Local, for whatever you allowed.') : phrase('Google is connected. Your real numbers now show on Home and Traffic, for whatever you allowed.') },
  denied: { tone: 'warn', text: phrase('You chose not to connect Google, so nothing changed.') },
  'missing-scope': { tone: 'warn', text: phrase('Google was not allowed. Connect again and keep the boxes ticked on Google\'s screen.') },
  failed: { tone: 'warn', text: phrase('Google did not finish connecting. Please try again.') },
  'not-configured': { tone: 'warn', text: phrase('Google sign-in is not set up on this server yet. The site owner needs to add the Google client ID and secret.') }
}
const googleNotice = ref(googleNotices[String(route.query.google ?? '')] ?? null)
// Clean the address so a refresh does not repeat the message.
onMounted(() => { if (route.query.google || route.query.cafe24 || route.query.mall) navigateTo({ path: route.path, query: {} }, { replace: true }) })

async function disconnectGoogle() {
  googleBusy.value = true
  googleError.value = ''
  try {
    await $fetch('/api/google', { method: 'DELETE' })
    await Promise.all([refreshGoogle(), refreshNuxtData(['search-traffic', 'analytics', 'business-profile'])])
  } catch (err) {
    googleError.value = apiErrorMessage(err)
  } finally {
    googleBusy.value = false
  }
}
const connectNow = () => { googleBusy.value = true; connectGoogle('/app/apps') }
// Business Profile is asked for on its own, so connecting Search Console never asks to manage a business listing.
const connectBusinessNow = () => { googleBusy.value = true; connectGoogleBusiness('/app/local') }
</script>

<template>
  <div>
    <DashPageHeader hub="apps" :description="tx('Connect your store and the tools you already use. Everything syncs automatically.')" />

    <p v-if="googleNotice" role="status" class="mb-4 rounded-xl px-4 py-3 text-sm font-semibold" :class="googleNotice.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'">{{ tx(googleNotice.text) }}</p>

    <DashCard id="blog" :title="tx('Your blog')" :subtitle="tx('Where articles for {domain} are published. Each website connects its own blog.', { domain: selected })">
      <p v-if="blogNotice" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{{ blogNotice }}</p>
      <p v-if="blogError" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ blogError }}</p>
      <p v-if="cafe24Notice" role="status" class="mb-4 rounded-xl px-4 py-3 text-sm font-semibold" :class="cafe24Notice.tone === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-900'">{{ tx(cafe24Notice.text) }}<span v-if="cafe24Code" class="mt-1 block text-xs font-medium">{{ tx('If it keeps happening, tell us this code: {code}', { code: cafe24Code }) }}</span></p>

      <div v-if="blog?.connection" class="flex flex-wrap items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
        <PlatformLogo :platform="blog.connection.platform" class="h-11 w-11 rounded-xl" />
        <div class="min-w-0 flex-1">
          <p class="flex items-center gap-1.5 text-sm font-extrabold"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('{platform} connected', { platform: platformName(blog.connection.platform) }) }}</p>
          <p class="truncate text-xs text-muted-foreground">{{ blog.connection.siteUrl }}{{ blog.connection.accountName ? ` · ${tx('publishing as {name}', { name: blog.connection.accountName })}` : '' }}</p>
          <p v-if="blog.connection.blogUrl" class="truncate text-xs text-muted-foreground">{{ tx('Your blog page:') }} <a :href="blog.connection.blogUrl" target="_blank" rel="noopener noreferrer" class="font-bold text-primary hover:underline">{{ blog.connection.blogUrl }}</a></p>
        </div>
        <DashModuleOffer v-if="contentLock" :module="contentLock" class="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-bold text-white" />
        <NuxtLink v-else to="/app/content" class="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-bold text-white">{{ tx('Open the calendar') }}</NuxtLink>
        <button v-if="blog.connection.platform === 'cafe24' && !blog.connection.needs && can('integrations.connect')" type="button" class="inline-flex h-9 items-center rounded-full border border-border bg-white px-4 text-xs font-bold hover:bg-muted" :aria-expanded="changingBoard" @click="changingBoard = !changingBoard">{{ changingBoard ? tx('Close') : tx('Change board') }}</button>
        <button v-if="can('integrations.disconnect')" type="button" :disabled="blogBusy" class="inline-flex h-9 items-center rounded-full border border-border bg-white px-4 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="disconnectBlog">{{ tx('Disconnect') }}</button>
      </div>

      <!-- Cafe24 only: what is still needed before an article can be published (see BlogConnection.needs). -->
      <template v-if="blog?.connection?.platform === 'cafe24'">
        <div v-if="blog.connection.needs === 'reconnect'" role="alert" class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p class="min-w-0 flex-1"><b>{{ tx('Cafe24 stopped accepting this connection.') }}</b> {{ tx('Articles cannot be published to your shop until you approve PostingExpress in Cafe24 again. Your board stays chosen.') }}</p>
          <button v-if="can('integrations.connect')" type="button" :disabled="blogBusy" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="reconnectCafe24"><AppIcon name="link" class="h-3.5 w-3.5" />{{ tx('Connect again') }}</button>
        </div>
        <template v-else-if="blog.connection.needs === 'board' || changingBoard">
          <DashCafe24BoardPicker v-if="can('integrations.connect')" :key="selected" class="mt-3" :domain="selected" :current="blog.connection.blogName" @chosen="onBoardChosen" />
          <p v-else class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{{ tx('The board your articles go in has not been chosen yet. Ask the account owner to choose it here.') }}</p>
        </template>
      </template>

      <template v-else>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <div v-for="p in platforms" :key="p.id" class="flex flex-col rounded-2xl border p-4" :class="connecting === p.id ? 'border-primary' : 'border-border'">
            <div class="flex items-start justify-between gap-2">
              <PlatformLogo :platform="p.id" class="h-10 w-10 rounded-xl" />
              <!-- A platform switched on lately, still in beta (BLOG_PLATFORM_BETA). -->
              <span v-if="p.ready && BLOG_PLATFORM_BETA.includes(p.id)" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
            </div>
            <p class="mt-3 text-sm font-extrabold">{{ p.title }}</p>
            <p class="mt-0.5 flex-1 text-xs text-muted-foreground">{{ !p.ready ? tx('Publishing to this platform is on the way.') : p.id === 'wordpress' ? tx('Publish articles, with their picture, straight to your WordPress or WooCommerce blog.') : tx('Publish articles, with their picture, straight to your blog.') }}</p>
            <button v-if="p.ready && can('integrations.connect')" type="button" class="mt-3 inline-flex h-8 items-center justify-center gap-1 rounded-full bg-primary text-xs font-bold text-white" @click="connecting = connecting === p.id ? null : p.id">
              <AppIcon name="link" class="h-3.5 w-3.5" />{{ connecting === p.id ? tx('Close') : tx('Connect') }}
            </button>
            <span v-else-if="!p.ready" class="mt-3 inline-flex h-8 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground">{{ tx('Coming soon') }}</span>
          </div>
        </div>

        <!-- Keyed by platform, so switching cards starts with empty boxes. -->
        <DashBlogConnectForm v-if="connecting" :key="connecting" :platform="connecting" :domain="selected" :mall="cafe24Mall" @connected="onBlogConnected" />

        <!-- Platforms with nothing to connect: no button, only the guide that shows how to paste. -->
        <div class="mt-6 border-t border-border pt-5">
          <h3 class="text-sm font-extrabold">{{ tx('Copy and paste') }}</h3>
          <p class="mt-0.5 text-xs text-muted-foreground">{{ tx('There is nothing to connect on these platforms. You copy each finished article and paste it into your website. The guide shows you how.') }}</p>
          <div class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div v-for="p in PASTE_PLATFORMS" :key="p.name" class="flex flex-col rounded-2xl border border-border p-4">
              <div class="flex items-start justify-between gap-2">
                <span class="grid h-10 w-10 place-items-center rounded-xl text-sm font-extrabold text-white" :style="{ backgroundColor: p.color }" aria-hidden="true">{{ p.name.slice(0, 2).toUpperCase() }}</span>
                <span v-if="p.beta" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
              </div>
              <p class="mt-3 text-sm font-extrabold">{{ tx(p.name) }}</p>
              <p class="mt-0.5 flex-1 text-xs text-muted-foreground">{{ tx(p.desc) }}</p>
              <NuxtLinkLocale :to="p.guide" target="_blank" class="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">{{ tx('Read setup guide') }}<AppIcon name="arrow" class="h-3.5 w-3.5" /></NuxtLinkLocale>
            </div>
          </div>
        </div>
      </template>

      <!-- Connected, but can visitors click to the blog from the website's menu? -->
      <DashBlogLinkNote v-if="blog?.connection && !blog.connection.needs" :connection="blog.connection" :domain="selected" class="mt-3" />
    </DashCard>

    <DashCard id="connected" class="mt-6" :title="tx('Data connections')">
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div class="flex flex-col rounded-2xl border border-border p-4">
          <span class="grid h-10 w-10 place-items-center rounded-xl text-sm font-extrabold text-white" style="background: #4285f4">G</span>
          <p class="mt-3 text-sm font-extrabold">Google Search Console</p>
          <p class="mt-0.5 flex-1 text-xs text-muted-foreground">
            <span v-if="google?.searchConsole && scProblem" class="font-semibold text-rose-600">{{ scMessage || tx('We could not read your Search Console numbers just now.') }}</span>
            <template v-else-if="google?.searchConsole">{{ google.email ? tx('Real visits from Google, read as {email}. We only read; we never change anything.', { email: google.email }) : tx('Real visits from Google. We only read; we never change anything.') }}</template>
            <template v-else>{{ tx('Real visits and searches from Google. We only read; we never change anything.') }}</template>
          </p>
          <DashGoogleFix v-if="google?.searchConsole" service="search" :status="scState" :domain="selected" :email="google.email" :enable-apis="scApis" @retry="refreshSc" @reconnect="connectNow" />
          <div v-if="google?.searchConsole" class="mt-3 flex items-center gap-2">
            <span class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full text-xs font-bold" :class="scProblem ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-700'"><AppIcon name="check" class="h-3.5 w-3.5" />{{ scProblem ? tx('Needs attention') : tx('Connected') }}</span>
            <button v-if="can('integrations.disconnect')" type="button" :disabled="googleBusy" class="inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="disconnectGoogle">{{ tx('Disconnect') }}</button>
          </div>
          <template v-else-if="can('integrations.connect')">
            <DashGoogleSetupHint service="search" class="mt-3" />
            <DashGoogleApprovalNote class="mt-2" />
            <button type="button" :disabled="googleBusy" class="mt-3 inline-flex h-8 items-center justify-center gap-1 rounded-full bg-primary text-xs font-bold text-white disabled:opacity-60" @click="connectNow">
              <AppIcon name="link" class="h-3.5 w-3.5" />{{ google?.connected ? tx('Allow Search Console') : tx('Connect') }}
            </button>
          </template>
          <p v-if="googleError" class="mt-2 text-xs text-rose-600">{{ googleError }}</p>
        </div>
        <div class="flex flex-col rounded-2xl border border-border p-4">
          <span class="grid h-10 w-10 place-items-center rounded-xl text-sm font-extrabold text-white" style="background: #f9ab00">G</span>
          <p class="mt-3 text-sm font-extrabold">Google Analytics 4</p>
          <p class="mt-0.5 flex-1 text-xs text-muted-foreground">
            <template v-if="!google?.analytics">{{ tx('Every visit to your website, where it came from and how many came from AI assistants. We only read.') }}</template>
            <template v-else-if="gaState === 'loading'">{{ tx('Checking {domain}…', { domain: selected }) }}</template>
            <template v-else-if="ga"><TextParts :text="google.email ? tx('Reading {property} for {domain} as {email}.', { domain: selected, email: google.email }) : tx('Reading {property} for {domain}.', { domain: selected })"><template #property><b>{{ ga?.propertyName }}</b></template></TextParts></template>
            <span v-else class="font-semibold text-rose-600">{{ gaMessage || tx('We could not read your Analytics numbers just now.') }}</span>
          </p>
          <DashGoogleFix v-if="google?.analytics" service="analytics" :status="gaState" :domain="selected" :email="google.email" :enable-apis="gaApis" @retry="refreshGa" @reconnect="connectNow" />
          <div v-if="google?.analytics" class="mt-3 flex items-center gap-2">
            <span class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full text-xs font-bold" :class="ga || gaState === 'loading' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-900'">
              <AppIcon name="check" class="h-3.5 w-3.5" />{{ ga || gaState === 'loading' ? tx('Connected') : tx('Needs attention') }}
            </span>
            <button v-if="can('integrations.disconnect')" type="button" :disabled="googleBusy" class="inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" :title="tx('This disconnects Google, including Search Console.')" @click="disconnectGoogle">{{ tx('Disconnect') }}</button>
          </div>
          <template v-else-if="can('integrations.connect')">
            <DashGoogleSetupHint service="analytics" class="mt-3" />
            <DashGoogleApprovalNote class="mt-2" />
            <button type="button" :disabled="googleBusy" class="mt-3 inline-flex h-8 items-center justify-center gap-1 rounded-full bg-primary text-xs font-bold text-white disabled:opacity-60" @click="connectNow">
              <AppIcon name="link" class="h-3.5 w-3.5" />{{ google?.connected ? tx('Allow Analytics') : tx('Connect') }}
            </button>
          </template>
        </div>
        <div class="flex flex-col rounded-2xl border border-border p-4">
          <span class="grid h-10 w-10 place-items-center rounded-xl text-sm font-extrabold text-white" style="background: #34a853">G</span>
          <p class="mt-3 text-sm font-extrabold">Google Business Profile</p>
          <p class="mt-0.5 flex-1 text-xs text-muted-foreground">
            <template v-if="google?.business">{{ google.email ? tx('Your profile, Maps numbers and reviews, read as {email}. We only post the review replies you approve.', { email: google.email }) : tx('Your profile, Maps numbers and reviews. We only post the review replies you approve.') }}</template>
            <template v-else>{{ tx('How complete your profile is, how many people find you on Google Maps, and review replies you approve.') }}</template>
          </p>
          <div v-if="google?.business" class="mt-3 flex items-center gap-2">
            <NuxtLink to="/app/local" class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-emerald-50 text-xs font-bold text-emerald-700 hover:brightness-95"><AppIcon name="check" class="h-3.5 w-3.5" />{{ tx('Connected · Open Local') }}</NuxtLink>
            <button v-if="can('integrations.disconnect')" type="button" :disabled="googleBusy" class="inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" :title="tx('This disconnects Google, including Search Console and Analytics.')" @click="disconnectGoogle">{{ tx('Disconnect') }}</button>
          </div>
          <span v-else-if="!businessOpen" class="mt-3 inline-flex h-8 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground">{{ tx('Coming soon') }}</span>
          <button v-else-if="can('integrations.connect')" type="button" :disabled="googleBusy" class="mt-3 inline-flex h-8 items-center justify-center gap-1 rounded-full bg-primary text-xs font-bold text-white disabled:opacity-60" @click="connectBusinessNow">
            <AppIcon name="link" class="h-3.5 w-3.5" />{{ google?.connected ? tx('Allow Business Profile') : tx('Connect') }}
          </button>
        </div>
      </div>
    </DashCard>
  </div>
</template>
