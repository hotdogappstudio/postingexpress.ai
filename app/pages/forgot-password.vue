<script setup lang="ts">
useSeoMeta({
  title: tx('Reset your password — PostingExpress.ai'),
  description: tx('Forgot your PostingExpress.ai password? Enter your email and we will send you a link to set a new one.')
})

const email = ref('')
const loading = ref(false)
const error = ref('')
const sent = ref(false)
const cooldown = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

const startCooldown = () => {
  cooldown.value = 30
  clearInterval(timer)
  timer = setInterval(() => {
    cooldown.value--
    if (cooldown.value <= 0) clearInterval(timer)
  }, 1000)
}

const submit = async () => {
  error.value = ''
  if (!/^\S+@\S+\.\S+$/.test(email.value)) {
    error.value = tx('Please enter a valid email address.')
    return
  }
  loading.value = true
  try {
    await $fetch('/api/auth/forgot-password', { method: 'POST', body: { email: email.value } })
    sent.value = true
    startCooldown()
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <main class="dots px-4 py-16 sm:py-24">
    <div class="mx-auto w-full max-w-md">
      <div v-if="!sent">
        <div class="text-center">
          <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="lock" class="h-6 w-6" /></span>
          <h1 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{{ tx('Forgot your password?') }}</h1>
          <p class="mt-2 text-muted-foreground">{{ tx("No problem. Enter the email you signed up with and we'll send you a link to set a new one.") }}</p>
        </div>

        <form class="mt-8 space-y-4 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8" novalidate @submit.prevent="submit">
          <label class="block">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('Email') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <AppIcon name="mail" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <input v-model="email" type="email" autocomplete="email" placeholder="you@example.com" class="h-full w-full bg-transparent text-sm outline-none" />
            </div>
          </label>

          <p v-if="error" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

          <button type="submit" :disabled="loading" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-80">
            <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ loading ? tx('Sending…') : tx('Send reset link') }}
          </button>
        </form>
      </div>

      <div v-else class="rounded-3xl border border-border bg-white p-6 text-center shadow-soft sm:p-8">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="mail" class="h-7 w-7" /></span>
        <h1 class="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Check your email') }}</h1>
        <p class="mt-2 text-sm text-muted-foreground">
          <TextParts :text="tx('If an account exists for {email}, you\'ll get a link to reset your password in the next few minutes. The link works for 1 hour.')"><template #email><strong class="text-foreground">{{ email }}</strong></template></TextParts>
        </p>
        <p class="mt-4 rounded-xl bg-cream/70 px-4 py-3 text-xs text-muted-foreground">{{ tx("Can't find it? Check your spam or promotions folder.") }}</p>
        <button type="button" :disabled="cooldown > 0" class="mt-5 text-sm font-bold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline" @click="submit">
          {{ cooldown > 0 ? tx('Resend email in {seconds}s', { seconds: cooldown }) : tx('Resend email') }}
        </button>
        <button type="button" class="mt-2 block w-full text-sm font-semibold text-muted-foreground hover:text-foreground" @click="sent = false">{{ tx('Use a different email') }}</button>
      </div>

      <p class="mt-6 text-center text-sm text-muted-foreground">
        <NuxtLink to="/login" class="inline-flex items-center gap-1 font-bold text-primary hover:underline">{{ tx('Back to log in') }}</NuxtLink>
        <span class="mx-2">·</span>
        <NuxtLinkLocale to="/contact" class="font-bold text-primary hover:underline">{{ tx('Contact support') }}</NuxtLinkLocale>
      </p>
    </div>
  </main>
</template>
