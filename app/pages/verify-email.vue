<script setup lang="ts">
// Where the link in the "confirm your email" message lands. The person chooses the password here, then the address
// is confirmed and they are logged in. Opening the link alone does not finish the account: a mail checker that only
// loads the page never submits this form, and a password typed by someone else at sign-up is replaced.
useSeoMeta({ title: tx('Confirm your email — PostingExpress.ai'), robots: 'noindex' })

const route = useRoute()
const auth = useAuth()
const tokenHash = typeof route.query.token_hash === 'string' ? route.query.token_hash : ''
const next = typeof route.query.next === 'string' ? route.query.next : undefined

const password = ref('')
const confirm = ref('')
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')
const linkGone = ref(false)

async function submit() {
  error.value = ''
  linkGone.value = false
  const parsed = verifyEmailSchema.safeParse({ tokenHash, password: password.value, next })
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  if (password.value !== confirm.value) { error.value = tx("The two passwords don't match. Please type the same password twice."); return }
  loading.value = true
  try {
    const res = await $fetch<{ me: Me, next: string }>('/api/auth/verify-email', { method: 'POST', body: parsed.data })
    auth.me.value = res.me
    await navigateTo(res.next, { replace: true })
  } catch (err) {
    error.value = apiErrorMessage(err)
    const answer = err as { statusCode?: number, status?: number } | null
    linkGone.value = (answer?.statusCode ?? answer?.status) === 400
    loading.value = false
  }
}
</script>

<template>
  <main class="dots px-4 py-16 sm:py-24">
    <div class="mx-auto w-full max-w-md">
      <div v-if="!tokenHash || linkGone" class="text-center">
        <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-100 text-rose-700"><AppIcon name="alert" class="h-6 w-6" /></span>
        <h1 class="mt-4 text-3xl font-extrabold tracking-tight">{{ tx('This link does not work') }}</h1>
        <p class="mt-2 text-muted-foreground">{{ error || tx('The confirmation link is missing or incomplete. Please log in: if your email still needs confirming, you can get a new link there.') }}</p>
        <NuxtLink to="/login" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white">{{ tx('Go to log in') }}</NuxtLink>
      </div>

      <template v-else>
        <div class="text-center">
          <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="lock" class="h-6 w-6" /></span>
          <h1 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('Confirm your email') }}</h1>
          <p class="mt-2 text-muted-foreground">{{ tx("Choose a password to finish creating your account. You'll be logged in right after.") }}</p>
        </div>

        <form class="mt-8 space-y-4 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8" novalidate @submit.prevent="submit">
          <label class="block">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('New password') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('New password')" class="h-full w-full bg-transparent text-sm outline-none" />
              <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? tx('Hide password') : tx('Show password')" @click="showPassword = !showPassword">
                <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" />
              </button>
            </div>
            <span class="mt-1.5 block text-xs text-muted-foreground">{{ tx('At least 8 characters, with at least one letter and one number.') }}</span>
          </label>

          <label class="block">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('Confirm new password') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <input v-model="confirm" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('Type it again')" class="h-full w-full bg-transparent text-sm outline-none" />
            </div>
          </label>

          <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

          <button type="submit" :disabled="loading" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-80">
            <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ loading ? tx('Saving…') : tx('Confirm and log in') }}
          </button>
        </form>
      </template>

      <p class="mt-6 text-center text-sm text-muted-foreground">
        <NuxtLink to="/login" class="font-bold text-primary hover:underline">{{ tx('Back to log in') }}</NuxtLink>
      </p>
    </div>
  </main>
</template>
