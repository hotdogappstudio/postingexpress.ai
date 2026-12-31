<script setup lang="ts">
/**
 * "Get started": where every purple button of the public website leads. Until the new sign-up is built (docs/ROADMAP.md,
 * step 10: it needs the prices), a visitor leaves their details here and they arrive in the admin Inbox under Sales,
 * like a message from the Contact page. It took the place of the SEO website check (/free-check) on 31 December 2026.
 *
 * The dashboard also sends people here whose account has no plan (?upgrade) or whose plan has ended (?expired): see
 * app/middleware/auth.ts.
 */
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/start' })

const route = useRoute()
const { account } = useAuth()
const notice = computed(() => route.query.expired !== undefined ? 'expired' : route.query.upgrade !== undefined ? 'upgrade' : null)

// `company` is a hidden field a real person never fills in (the server drops anything that does).
const form = reactive({ name: '', email: account.value?.email ?? '', business: '', markets: '', company: '' })
const sending = ref(false)
const error = ref('')
const sent = ref<{ ticketNo: string, email: string } | null>(null)

async function submit() {
  if (sending.value) return
  error.value = ''
  sending.value = true
  try {
    // Read by staff in the admin Inbox, so these lines are in English.
    const message = [
      'Would like to start with PostingExpress.ai.',
      form.business.trim() && `Business: ${form.business.trim()}`,
      form.markets.trim() && `Countries: ${form.markets.trim()}`
    ].filter(Boolean).join('\n')
    const res = await $fetch<{ ticketNo: string }>('/api/support/tickets', {
      method: 'POST',
      body: { name: form.name, email: form.email, topic: 'sales', message, company: form.company, page: '/start' }
    })
    sent.value = { ticketNo: res.ticketNo, email: form.email.trim() }
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    sending.value = false
  }
}

const input = 'mt-1.5 h-12 w-full rounded-xl border border-border bg-white px-3.5 text-base outline-none focus:border-primary'
</script>

<template>
  <main class="dots px-4 py-16 sm:py-20">
    <div class="mx-auto max-w-xl">
      <div v-if="notice === 'expired'" class="mb-8 flex flex-col items-start gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-5 text-rose-900 sm:flex-row sm:items-center">
        <AppIcon name="lock" class="h-5 w-5 shrink-0" />
        <PageText tag="p" role="alert" class="flex-1 text-sm" bold="" :text="tx('**Your subscription has ended**, so your dashboard is locked. Write to us and we will help you open it again.')" />
        <NuxtLinkLocale to="/contact" class="inline-flex h-10 shrink-0 items-center rounded-full bg-rose-600 px-5 text-sm font-bold text-white">{{ tx('Contact us') }}</NuxtLinkLocale>
      </div>
      <div v-else-if="notice === 'upgrade'" class="mb-8 flex items-start gap-3 rounded-3xl border border-violet-200 bg-secondary p-5">
        <AppIcon name="sparkle" class="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <p class="text-sm">{{ tx('Your account is ready, but it has no plan yet, so the dashboard is still closed. Leave your details below and we will write to you.') }}</p>
      </div>

      <div class="text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Opening soon') }}</span>
        <h1 class="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Be one of the first to try it') }}</h1>
        <p class="mt-4 text-balance text-base text-muted-foreground sm:text-lg">{{ tx('PostingExpress.ai is almost ready. Leave your email and we will write to you when you can start.') }}</p>
      </div>

      <div class="mt-8 rounded-3xl border border-border bg-white p-6 shadow-pop sm:p-8">
        <div v-if="sent" role="status" class="py-6 text-center">
          <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="check" class="h-7 w-7" /></span>
          <h2 class="mt-4 text-2xl font-extrabold">{{ tx('Thank you! You are on the list.') }}</h2>
          <p class="mt-2 text-muted-foreground [overflow-wrap:anywhere]">{{ tx('We will write to {email}.', { email: sent.email }) }}</p>
          <p class="mt-4 text-sm text-muted-foreground">{{ tx('Your ticket number') }} <b class="text-foreground">{{ sent.ticketNo }}</b></p>
          <NuxtLinkLocale to="/how-it-works" class="mt-6 inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white">{{ tx('See how it works') }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLinkLocale>
        </div>
        <form v-else class="space-y-4" @submit.prevent="submit">
          <label class="block">
            <span class="text-sm font-bold">{{ tx('Email *') }}</span>
            <input v-model="form.email" required type="email" autocomplete="email" placeholder="you@example.com" :class="input" />
          </label>
          <label class="block">
            <span class="text-sm font-bold">{{ tx('Your name') }}</span>
            <input v-model="form.name" type="text" autocomplete="name" maxlength="100" :class="input" />
          </label>
          <label class="block">
            <span class="text-sm font-bold">{{ tx('Your business') }}</span>
            <input v-model="form.business" type="text" autocomplete="organization" maxlength="200" :placeholder="tx('For example: a flower shop')" :class="input" />
          </label>
          <label class="block">
            <span class="text-sm font-bold">{{ tx('Which countries do you sell to?') }}</span>
            <input v-model="form.markets" type="text" maxlength="300" :placeholder="tx('For example: Hong Kong and Japan')" :class="input" />
          </label>
          <!-- Hidden from people. Bots that fill every field give themselves away. -->
          <input v-model="form.company" type="text" name="contact_ref" tabindex="-1" autocomplete="off" aria-hidden="true" class="absolute -left-[9999px] h-0 w-0 opacity-0" />
          <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ error }}</p>
          <button type="submit" :disabled="sending" class="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-70">
            <span v-if="sending" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ sending ? tx('Sending…') : tx('Tell me when I can start') }}
          </button>
          <PageText tag="p" class="text-center text-xs text-muted-foreground" link="underline" :text="tx('We use your details only to answer you. See our [Privacy Policy](/privacy).')" />
        </form>
      </div>

      <p v-if="!account" class="mt-6 text-center text-sm text-muted-foreground">
        {{ tx('Already have an account?') }}
        <NuxtLink to="/login" class="font-bold text-primary hover:underline">{{ tx('Log in') }}</NuxtLink>
      </p>
    </div>
  </main>
</template>
