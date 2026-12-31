<script setup lang="ts">
definePageMeta({ middleware: 'guest' })
useSeoMeta({
  title: tx('Log in — PostingExpress.ai'),
  description: tx('Log in to your PostingExpress.ai account to see your Google rankings, AI mentions, articles and to-do list.')
})

const route = useRoute()
const { login, signup } = useAuth()

const form = reactive({ email: '', password: '', remember: true })
const showPassword = ref(false)
const loading = ref(false)
// Social login sends people back here with ?error=... when it didn't work.
const error = ref(tx(socialLoginError(route.query.error)))
// The password was right but the email was never confirmed: the page offers to send the link again.
const unconfirmed = ref(false)
const notice = ref('')

// Stripe returns to /payment/success; if the login cookie was missing, that page sends people here with
// ?redirect=/payment/success?session_id=…. An unencoded link can leave session_id as a sibling query on
// /login — put it back so the thank-you page (and Meta conversion events) still run after login.
const afterLogin = () => {
  let next = safeNext(route.query.redirect)
  if (next.startsWith('/payment/success') && !/[?&]session_id=/.test(next) && typeof route.query.session_id === 'string' && route.query.session_id) {
    next = `/payment/success?session_id=${encodeURIComponent(route.query.session_id)}`
  }
  return next
}

const submit = async () => {
  error.value = ''
  notice.value = ''
  unconfirmed.value = false
  const parsed = loginSchema.safeParse(form)
  if (!parsed.success) {
    error.value = tx(parsed.error.issues[0]!.message)
    return
  }
  loading.value = true
  try {
    await login(parsed.data)
    await navigateTo(afterLogin())
  } catch (err) {
    error.value = apiErrorMessage(err)
    unconfirmed.value = (err as { data?: { data?: { code?: string } } } | null)?.data?.data?.code === EMAIL_NOT_CONFIRMED
  } finally {
    loading.value = false
  }
}

// Signing up again with the same email and password sends a fresh link (see server/api/auth/signup.post.ts).
const resendConfirmation = async () => {
  loading.value = true
  try {
    await signup({ email: form.email, password: form.password, next: afterLogin() })
    error.value = ''
    unconfirmed.value = false
    notice.value = tx("We sent a new link to {email}. Open it, choose your password, and you'll be logged in. The link works for 1 hour.", { email: form.email.trim() })
  } catch (err) {
    error.value = apiErrorMessage(err)
    unconfirmed.value = false
  } finally {
    loading.value = false
  }
}

// Google refuses to log people in inside another app's browser (Instagram, Facebook, KakaoTalk…). A Google login
// tapped there moves to the phone's own browser: this page opens again there with ?continue=google and goes
// straight on to Google (see onMounted). While `googleNoteUrl` is set, the page explains what is happening.
const googleNoteUrl = ref('')
const continueInBrowserUrl = () => {
  const url = new URL(window.location.href)
  url.searchParams.delete('error')
  url.searchParams.set(CONTINUE_LOGIN_PARAM, 'google')
  return url.href
}

const social = (provider: AuthProvider) => {
  if (provider.id === 'google' && isInAppBrowser()) {
    googleNoteUrl.value = continueInBrowserUrl()
    const link = externalBrowserLink(googleNoteUrl.value)
    if (link) window.location.href = link
    return
  }
  error.value = tx(startSocialLogin(provider, afterLogin()) ?? '')
}

// OAuth cancel lands on /login?error=… without a redirect. Bring them back to the scan they started.
const resumeScanHost = ref('')
const resumeScanTo = computed(() => resumeScanHost.value
  ? { path: '/scan', query: { site: resumeScanHost.value, social: '1' } }
  : null)

onMounted(() => {
  resumeScanHost.value = readStoredScanHost()
  // ?continue=google: they tapped Google inside an in-app browser and this page was opened again for them.
  if (route.query[CONTINUE_LOGIN_PARAM] === 'google') {
    const google = authProviders.find(p => p.id === 'google')
    // Still inside the app (the phone's browser could not be opened): say how to open it by hand.
    if (isInAppBrowser()) googleNoteUrl.value = continueInBrowserUrl()
    else if (google) social(google)
  }
})
</script>

<template>
  <main class="dots px-4 py-16 sm:py-24">
    <div class="mx-auto w-full max-w-md">
      <div class="text-center">
        <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="lock" class="h-6 w-6" /></span>
        <h1 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('Welcome back') }}</h1>
        <p class="mt-2 text-muted-foreground">{{ tx('Log in to see how your website is growing.') }}</p>
      </div>

      <div class="mt-8 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8">
        <InAppGoogleNote v-if="googleNoteUrl" :url="googleNoteUrl" class="mb-5" />
        <div class="grid grid-cols-2 gap-3">
          <button v-for="(p, i) in authProviders" :key="p.name" type="button" :disabled="loading" @click="social(p)" class="flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-white text-sm font-bold transition hover:bg-muted" :class="i === authProviders.length - 1 && authProviders.length % 2 === 1 && 'col-span-2'" :aria-label="tx('Continue with {provider}', { provider: p.name })">
            <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" v-html="p.logo" />
            {{ p.name }}
          </button>
        </div>

        <div class="my-6 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
          <span class="h-px flex-1 bg-border" />{{ tx('or log in with email') }}<span class="h-px flex-1 bg-border" />
        </div>

        <form class="space-y-4" novalidate @submit.prevent="submit">
          <label class="block">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('Email') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <AppIcon name="mail" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <input v-model="form.email" type="email" autocomplete="email" placeholder="you@example.com" class="h-full w-full bg-transparent text-sm outline-none" />
            </div>
          </label>

          <label class="block">
            <span class="flex items-center justify-between">
              <span class="text-xs font-bold text-muted-foreground">{{ tx('Password') }}</span>
              <NuxtLink to="/forgot-password" class="text-xs font-bold text-primary hover:underline">{{ tx('Forgot password?') }}</NuxtLink>
            </span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <input v-model="form.password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" :placeholder="tx('Your password')" class="h-full w-full bg-transparent text-sm outline-none" />
              <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? tx('Hide password') : tx('Show password')" @click="showPassword = !showPassword">
                <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" />
              </button>
            </div>
          </label>

          <label class="flex items-center gap-2 text-sm text-muted-foreground">
            <input v-model="form.remember" type="checkbox" class="h-4 w-4 rounded border-border accent-[hsl(var(--primary))]" />
            {{ tx('Keep me logged in') }}
          </label>

          <p v-if="error" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">
            {{ error }}
            <button v-if="unconfirmed" type="button" :disabled="loading" class="font-bold underline" @click="resendConfirmation">{{ tx('Send the link again') }}</button>
          </p>
          <p v-if="notice" class="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">{{ notice }}</p>

          <button type="submit" :disabled="loading" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-80">
            <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ loading ? tx('Logging in…') : tx('Log in') }}
          </button>
        </form>

        <p class="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
          {{ tx('By continuing with Google, LINE, Facebook or Naver, you agree that PostingExpress.ai may receive your name and email address from that service to create and sign in to your account, and to send you account and report emails.') }}
          <PageText :text="tx('See our [Privacy Policy](/privacy) and [Terms](/terms).')" link="underline" />
        </p>
      </div>

      <p v-if="resumeScanTo" class="mt-6 text-center text-sm text-muted-foreground">
        <NuxtLink :to="resumeScanTo" class="font-bold text-primary hover:underline">{{ tx('Back to your website check') }}</NuxtLink>
      </p>
      <p class="mt-6 text-center text-sm text-muted-foreground" :class="resumeScanTo && 'mt-3'">
        {{ tx('New to PostingExpress.ai?') }}
        <NuxtLinkLocale to="/free-check" class="font-bold text-primary hover:underline">{{ tx('Start your 7-day free trial') }}</NuxtLinkLocale>
      </p>
    </div>
  </main>
</template>
