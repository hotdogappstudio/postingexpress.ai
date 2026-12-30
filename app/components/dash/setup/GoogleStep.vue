<script setup lang="ts">
// The setup guide's "Connect Google Search Console" and "Connect Google Analytics 4" boxes (SetupGuide.vue).
// Both use the account's one Google connection: a single sign-in can allow both, and each box then says whether
// Google really has this website (the same checks as the Integrations page).
// Only rendered once the account has a website, because the check is made for that website.
const props = defineProps<{
  service: 'search' | 'analytics'
  n: number
  /** This is the step to do next. */
  next: boolean
  domain: string
  google: GoogleStatus
  /** The account's Google connection is still being looked up, so we can't say yet whether it is connected. */
  checking?: boolean
  /** The person is on their way to Google's sign-in page. */
  busy?: boolean
}>()
const emit = defineEmits<{ connect: [] }>()

const { can } = useCan()

const search = props.service === 'search' ? useSearchTraffic() : null
const analytics = props.service === 'analytics' ? useAnalytics() : null
const source = (search ?? analytics)!

const name = computed(() => props.service === 'search' ? 'Google Search Console' : 'Google Analytics 4')
const short = computed(() => props.service === 'search' ? 'Search Console' : 'Analytics')
const granted = computed(() => props.service === 'search' ? props.google.searchConsole : props.google.analytics)
const status = computed(() => source.state.value)
const problem = computed(() => granted.value && status.value !== 'ok' && status.value !== 'loading')
/** What we read for this website, e.g. the Search Console property or the Analytics property's name. */
const reading = computed(() => search?.traffic.value?.property.replace(/^sc-domain:/, '') ?? analytics?.analytics.value?.propertyName ?? '')

const state = computed(() => problem.value ? 'warn' : granted.value ? 'done' : props.next ? 'active' : 'todo')
</script>

<template>
  <DashSetupStep :n="n" :title="tx('Connect {name}', { name })" :state="state">
    <template v-if="!checking && !granted && google.configured && can('integrations.connect')" #action>
      <button
        type="button" :disabled="busy"
        class="inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-bold disabled:opacity-60"
        :class="next ? 'bg-primary text-white shadow-pop hover:brightness-110' : 'border border-border bg-white hover:bg-muted'"
        @click="emit('connect')"
      >
        <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2" :class="next ? 'border-white/40 border-t-white' : 'border-primary/30 border-t-primary'" /><AppIcon v-else name="link" class="h-4 w-4" />
        {{ google.connected ? tx('Allow {name}', { name: short }) : tx('Connect {name}', { name: short }) }}
      </button>
    </template>

    <template v-if="granted">
      <template v-if="status === 'loading'">{{ google.email ? tx('Connected as {email}. Checking {domain}…', { email: google.email, domain }) : tx('Connected. Checking {domain}…', { domain }) }}</template>
      <template v-else-if="status === 'ok'"><TextParts :text="google.email ? tx('Connected as {email}. Reading {property}.', { email: google.email }) : tx('Connected. Reading {property}.')"><template #property><b class="text-foreground">{{ reading || domain }}</b></template></TextParts></template>
      <span v-else class="font-semibold text-rose-600">{{ source.message.value || tx('Google is connected, but we could not read your {name} numbers for {domain} just now.', { name: short, domain }) }}</span>
    </template>
    <template v-else>
      <template v-if="service === 'search'">{{ tx('See how many people really visit {domain} from Google, and what they searched for. We only read; we never change anything.', { domain }) }}</template>
      <template v-else>{{ tx('See every visit to {domain}, where it came from, and how many came from AI assistants. We only read.', { domain }) }}</template>
    </template>

    <template #body>
      <DashGoogleFix v-if="granted" :service="service" :status="status" :domain="domain" :email="google.email" :enable-apis="source.enableApis.value" @retry="source.refresh()" @reconnect="emit('connect')" />
      <p v-else-if="checking" class="mt-2 text-xs text-muted-foreground">{{ tx('Checking your Google connection…') }}</p>
      <template v-else>
        <p v-if="!google.configured" class="mt-2 text-xs text-amber-900">{{ tx('Google sign-in is not set up on this server yet, so this step can wait. You can connect later from Integrations.') }}</p>
        <p v-else-if="!can('integrations.connect')" class="mt-2 text-xs text-muted-foreground">{{ tx('Ask the account owner to connect Google, or to allow you to.') }}</p>
        <template v-else>
          <!-- Someone who never set the Google tool up has nothing to connect yet: the guide comes first. -->
          <DashGoogleSetupHint :service="service" class="mt-3" />
          <DashGoogleApprovalNote class="mt-2" />
          <p class="mt-2 text-xs text-muted-foreground">
            <template v-if="google.connected">{{ google.email ? tx('Google is already connected as {email}, but {name} was not allowed. Sign in again and keep the {name} box ticked.', { email: google.email, name: short }) : tx('Google is already connected, but {name} was not allowed. Sign in again and keep the {name} box ticked.', { name: short }) }}</template>
            <template v-else-if="service === 'search'">{{ tx('One Google sign-in covers both Search Console and Analytics. Keep both boxes ticked on Google\'s screen, and use the Google account that manages {domain}.', { domain }) }}</template>
            <template v-else>{{ tx('This is the same Google sign-in as Search Console above, so one sign-in connects both.') }}</template>
          </p>
        </template>
      </template>
    </template>
  </DashSetupStep>
</template>
