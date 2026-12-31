<script setup lang="ts">
// Where the unsubscribe link of a broadcast email (a seasonal greeting, an announcement) ends up. The link itself
// has already unsubscribed the person (server/api/email/unsubscribe.get.ts): this page says so and offers "Undo".
useSeoPage({ title: 'Email preferences — PostingExpress.ai', description: 'Your PostingExpress.ai email preferences.', path: '/unsubscribe', noindex: true })

const route = useRoute()
const messages: Record<string, { title: string; body: string }> = {
  done: { title: phrase('You have been unsubscribed'), body: phrase('You will not get greetings and news emails from PostingExpress.ai any more. Receipts, password links and answers to your questions still reach you.') },
  undone: { title: phrase('You are subscribed again'), body: phrase('Thanks for staying. You will get our greetings and news emails as before.') },
  invalid: { title: phrase('This link does not work'), body: phrase('It may be incomplete. Please use the unsubscribe link in one of our emails again.') },
  failed: { title: phrase('That did not work'), body: phrase('We could not unsubscribe you just now. Please use the link in the email again in a minute.') },
  test: { title: phrase('This was a test email'), body: phrase('The unsubscribe link of a test email does nothing. In the real email it unsubscribes the reader with one click.') }
}

// The secret from the person's own email. Without it there is nothing to undo.
const token = computed(() => (isBroadcastToken(route.query.token) ? route.query.token : ''))
const state = ref(Object.hasOwn(messages, String(route.query.state)) && route.query.state !== 'undone' ? String(route.query.state) : 'invalid')
const msg = computed(() => messages[state.value] ?? messages.invalid!)

const busy = ref(false)
const problem = ref('')
async function undo() {
  if (busy.value || !token.value) return
  busy.value = true
  problem.value = ''
  try {
    await $fetch('/api/email/resubscribe', { method: 'POST', body: { token: token.value } })
    state.value = 'undone'
  } catch {
    problem.value = tx('We could not do that just now. Please try again in a minute.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="px-4 py-20">
    <div class="mx-auto max-w-lg rounded-3xl border border-border bg-white p-10 text-center">
      <h1 class="text-2xl font-extrabold">{{ tx(msg.title) }}</h1>
      <p class="mt-3 text-muted-foreground">{{ tx(msg.body) }}</p>
      <template v-if="state === 'done' && token">
        <p class="mt-6 text-sm text-muted-foreground">{{ tx('Unsubscribed by mistake?') }}</p>
        <button type="button" class="mt-2 inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-6 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60" :disabled="busy" @click="undo">
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Undo') }}
        </button>
        <p v-if="problem" role="alert" class="mt-3 text-sm font-semibold text-rose-700">{{ problem }}</p>
        <!-- The same secret opens the page where the person sees every kind of email we send. -->
        <p class="mt-6 text-sm">
          <NuxtLink :to="{ path: '/email-preferences', query: { token } }" class="font-bold text-primary underline">{{ tx('Manage your email preferences') }}</NuxtLink>
        </p>
      </template>
      <NuxtLinkLocale v-else to="/" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop">{{ tx('Back to the home page') }}</NuxtLinkLocale>
    </div>
  </main>
</template>
