<script setup lang="ts">
// Where the "Email preferences" link of a broadcast email (a seasonal greeting, an announcement) leads: the
// person chooses whether they get such emails, and sees which other emails we send and where those are set.
// The secret in the link says who it is, so there is no login (server/api/email/preferences.get.ts).
useSeoPage({ title: 'Email preferences — PostingExpress.ai', description: 'Choose which emails you get from PostingExpress.ai.', path: '/email-preferences', noindex: true })

const route = useRoute()
// The secret from the person's own email. Without it there is nobody to show preferences for.
const token = computed(() => (isBroadcastToken(route.query.token) ? route.query.token : ''))
// The link of a preview or a test email: the page is shown, and nothing can be changed.
const test = route.query.state === 'test'

interface Preferences { found: boolean; news: boolean; locked: boolean; email: string }
const prefs = ref<Preferences | null>(test ? { found: true, news: true, locked: false, email: '' } : null)
const loading = ref(!test && !!token.value)
const busy = ref(false)
const problem = ref('')
const saved = ref('')
const HELP_EMAIL = 'hello@postingexpress.ai'

onMounted(async () => {
  if (test || !token.value) return
  try {
    prefs.value = await $fetch<Preferences>('/api/email/preferences', { query: { token: token.value } })
  } catch {
    problem.value = tx('We could not do that just now. Please try again in a minute.')
  } finally {
    loading.value = false
  }
})

async function setNews(news: boolean) {
  if (busy.value || test || !prefs.value || prefs.value.locked) return
  busy.value = true
  problem.value = ''
  saved.value = ''
  try {
    prefs.value = await $fetch<Preferences>('/api/email/preferences', { method: 'POST', body: { token: token.value, news } })
    saved.value = prefs.value.news ? tx('Saved. You will get our greetings and news emails.') : tx('Saved. You will not get greetings and news emails any more.')
  } catch {
    problem.value = tx('We could not do that just now. Please try again in a minute.')
  } finally {
    busy.value = false
  }
}

const invalid = computed(() => !test && !loading.value && !problem.value && !prefs.value?.found)
const card = 'flex items-start justify-between gap-4 rounded-2xl border border-border bg-white p-5'
</script>

<template>
  <main class="px-4 py-16">
    <div class="mx-auto max-w-xl">
      <div v-if="invalid" class="rounded-3xl border border-border bg-white p-10 text-center">
        <h1 class="text-2xl font-extrabold">{{ tx('This link does not work') }}</h1>
        <p class="mt-3 text-muted-foreground">{{ tx('It may be incomplete. Please use the email preferences link in one of our emails again.') }}</p>
        <NuxtLinkLocale to="/" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop">{{ tx('Back to the home page') }}</NuxtLinkLocale>
      </div>

      <template v-else>
        <h1 class="text-center text-3xl font-extrabold tracking-tight">{{ tx('Email preferences') }}</h1>
        <p class="mt-3 text-center text-muted-foreground">
          {{ prefs?.email ? tx('Choose which emails PostingExpress.ai sends to {email}.', { email: prefs.email }) : tx('Choose which emails PostingExpress.ai sends you.') }}
        </p>
        <p v-if="test" role="status" class="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          {{ tx('The links in a test email change nothing. In the real email, this page shows the reader their own email preferences.') }}
        </p>

        <p v-if="loading" class="py-16 text-center text-sm text-muted-foreground">{{ tx('Loading…') }}</p>
        <ul v-else-if="prefs?.found" class="mt-8 space-y-3">
          <li :class="card">
            <div class="min-w-0">
              <h2 class="font-bold">{{ tx('Greetings and news') }}</h2>
              <p class="mt-1 text-sm text-muted-foreground">{{ tx('Seasonal greetings and announcements, a few times a year.') }}</p>
              <p v-if="prefs.locked" class="mt-2 text-sm font-semibold text-amber-800">
                {{ tx('We stopped these emails because one could not be delivered or was marked as spam. To get them again, write to {email}.', { email: HELP_EMAIL }) }}
              </p>
            </div>
            <button
              type="button" role="switch" :aria-checked="prefs.news" :aria-label="tx('Greetings and news')" :disabled="busy || test || prefs.locked"
              class="relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60" :class="prefs.news ? 'bg-primary' : 'bg-zinc-300'"
              @click="setNews(!prefs.news)"
            >
              <span class="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all" :class="prefs.news ? 'left-6' : 'left-1'" />
            </button>
          </li>
          <li :class="card">
            <div class="min-w-0">
              <h2 class="font-bold">{{ tx('Account emails') }}</h2>
              <p class="mt-1 text-sm text-muted-foreground">{{ tx('Sign-in links, receipts, security alerts and answers to your questions.') }}</p>
            </div>
            <span class="mt-0.5 shrink-0 rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">{{ tx('Always sent') }}</span>
          </li>
          <li :class="card">
            <div class="min-w-0">
              <h2 class="font-bold">{{ tx('Website reports') }}</h2>
              <p class="mt-1 text-sm text-muted-foreground">{{ tx('The daily, weekly and monthly reports about your websites are switched on and off in your dashboard.') }}</p>
              <NuxtLink to="/app/settings#reports" class="mt-2 inline-block text-sm font-bold text-primary underline">{{ tx('Open report settings') }}</NuxtLink>
            </div>
          </li>
        </ul>

        <p v-if="saved" role="status" class="mt-4 text-center text-sm font-semibold text-emerald-700">{{ saved }}</p>
        <p v-if="problem" role="alert" class="mt-4 text-center text-sm font-semibold text-rose-700">{{ problem }}</p>
      </template>
    </div>
  </main>
</template>
