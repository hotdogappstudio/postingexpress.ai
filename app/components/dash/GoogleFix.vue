<script setup lang="ts">
// "See how" bubble for a Google data connection that needs attention: says why the numbers can't load and walks
// through the fix. Renders nothing when there is no step the person (or the server owner) can take.
const props = defineProps<{
  service: 'analytics' | 'search'
  status: AnalyticsResult['status'] | 'loading'
  domain: string
  email?: string | null
  enableApis?: GoogleApiLink[]
}>()
const emit = defineEmits<{ reconnect: []; retry: [] }>()

const { can } = useCan()
const open = ref(false)
const root = ref<HTMLElement>()

const product = computed(() => props.service === 'analytics' ? 'Google Analytics' : 'Search Console')
const account = computed(() => props.email || tx('the Google account you connected'))

const kind = computed(() => {
  if (props.status === 'error') return props.enableApis?.length ? 'enable-api' : 'error'
  if (props.status === 'needs-permission' || props.status === 'no-property') return props.status
  return null
})

function onPointer(e: PointerEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
function listen(on: boolean) {
  if (on) {
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
  } else {
    document.removeEventListener('pointerdown', onPointer)
    document.removeEventListener('keydown', onKey)
  }
}
watch(open, listen)
onBeforeUnmount(() => listen(false))

/** The link to our own guide for setting the Google tool up from nothing, under the steps for a website Google does not have. */
const guideLink = 'mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline'

const retry = () => { open.value = false; emit('retry') }
const reconnect = () => { open.value = false; emit('reconnect') }
</script>

<template>
  <div v-if="kind" ref="root" class="relative mt-2">
    <button type="button" class="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline" :aria-expanded="open" @click="open = !open">
      <AppIcon name="sparkle" class="h-3.5 w-3.5" />{{ tx('See how to fix') }}
    </button>

    <Transition name="fade">
      <div v-if="open" role="dialog" :aria-label="tx('How to fix {product}', { product })" class="absolute left-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-white p-4 text-left shadow-pop">
        <span class="absolute -top-1.5 left-5 h-3 w-3 rotate-45 border-l border-t border-border bg-white" aria-hidden="true" />
        <div class="flex items-start justify-between gap-3">
          <p class="text-sm font-extrabold">
            <template v-if="kind === 'enable-api'">{{ tx('Turn on Google\'s {product} API', { product }) }}</template>
            <template v-else-if="kind === 'needs-permission'">{{ tx('Allow {product}', { product }) }}</template>
            <template v-else-if="kind === 'no-property'">{{ tx('{domain} isn\'t in this Google account', { domain }) }}</template>
            <template v-else>{{ tx('Google didn\'t answer') }}</template>
          </p>
          <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="open = false"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
        </div>

        <template v-if="kind === 'enable-api'">
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('A one-time setup in the Google Cloud project that runs PostingExpress sign-in. If you don\'t manage that project, send these steps to whoever does.') }}</p>
          <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-xs">
            <li>{{ tx('Sign in to Google Cloud with the account that owns the project.') }}</li>
            <PageText tag="li" bold="" :text="tx('Open each link below and press **Enable**.')" />
            <PageText tag="li" bold="" :text="tx('Wait a minute or two for Google to switch it on, then press **Check again**.')" />
          </ol>
          <ul class="mt-3 space-y-1.5">
            <li v-for="api in enableApis" :key="api.url">
              <a :href="api.url" target="_blank" rel="noopener" class="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold hover:border-primary hover:text-primary">
                {{ api.name }}<AppIcon name="arrow" class="h-3.5 w-3.5 shrink-0" />
              </a>
            </li>
          </ul>
        </template>

        <template v-else-if="kind === 'needs-permission'">
          <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-xs">
            <PageText tag="li" bold="" :text="tx('Press **Connect again** below.')" />
            <li>{{ tx('Choose {account}.', { account }) }}</li>
            <PageText tag="li" bold="" :text="tx('On Google\'s permission screen, keep the **{product}** box ticked and press **Continue**.', { product })" />
          </ol>
        </template>

        <template v-else-if="kind === 'no-property' && service === 'analytics'">
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('We looked through every Google Analytics 4 property {account} can see, and none has a web data stream for {domain}.', { account, domain }) }}</p>
          <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-xs">
            <PageText tag="li" link="font-bold text-primary hover:underline" :text="tx('Open [Google Analytics](https://analytics.google.com/) with the account that tracks {domain}.', { domain })" />
            <PageText tag="li" bold="" :text="tx('Go to **Admin → Data streams** and check the web stream\'s address is **{domain}**. Fix it if it shows a different address.', { domain })" />
            <PageText tag="li" bold="" :text="tx('If the property belongs to another Google account, either disconnect here and connect with that account, or add {account} under **Admin → Property access management** as a **Viewer**.', { account })" />
            <li>{{ tx('No GA4 property yet? Create one in Admin and add the tracking tag to your website. Numbers show up after the first visits.') }}</li>
          </ol>
          <NuxtLinkLocale :to="GOOGLE_SETUP_GUIDES.analytics" target="_blank" :class="guideLink">{{ tx('See the step-by-step guide') }}<AppIcon name="external" class="h-3 w-3" /></NuxtLinkLocale>
        </template>

        <template v-else-if="kind === 'no-property'">
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('{account} doesn\'t have {domain} in Search Console.', { account, domain }) }}</p>
          <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-xs">
            <PageText tag="li" link="font-bold text-primary hover:underline" :text="tx('Open [Search Console](https://search.google.com/search-console) with the account that manages {domain}.', { domain })" />
            <PageText tag="li" bold="" :text="tx('If the site isn\'t listed, press **Add property** and verify {domain}.', { domain })" />
            <PageText tag="li" bold="" :text="tx('If it belongs to another Google account, either disconnect here and connect with that account, or add {account} under **Settings → Users and permissions**.', { account })" />
          </ol>
          <NuxtLinkLocale :to="GOOGLE_SETUP_GUIDES.search" target="_blank" :class="guideLink">{{ tx('See the step-by-step guide') }}<AppIcon name="external" class="h-3 w-3" /></NuxtLinkLocale>
        </template>

        <template v-else>
          <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-xs">
            <PageText tag="li" bold="" :text="tx('Press **Check again**. Google sometimes fails for a moment.')" />
            <li>{{ tx('If it keeps happening, disconnect Google and connect it again.') }}</li>
          </ol>
        </template>

        <div class="mt-4 flex gap-2">
          <button v-if="kind === 'needs-permission' && can('integrations.connect')" type="button" class="inline-flex h-8 flex-1 items-center justify-center rounded-full bg-primary text-xs font-bold text-white hover:brightness-110" @click="reconnect">{{ tx('Connect again') }}</button>
          <button v-else type="button" class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-primary text-xs font-bold text-white hover:brightness-110" @click="retry">
            <AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Check again') }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
