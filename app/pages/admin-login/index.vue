<script setup lang="ts">
// The staff login page. Only a staff account's email and its own staff password work here: there is no sign-up
// (a super admin adds people in Staff & roles) and no Google or other social login. Customers use /login.
definePageMeta({ layout: false })
useSeoMeta({ title: 'Staff login — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { staff } = useStaff()

const view = ref<'login' | 'forgot' | 'sent' | 'code' | 'setup'>('login')
const form = reactive({ email: '', password: '' })
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')
// Second step: the code from the authenticator app, and the QR code for someone setting it up.
const code = ref('')
const setup = ref<{ qr: string; secret: string } | null>(null)
const qrImage = computed(() => (setup.value ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.value.qr)}` : ''))

function goTo(next: AdminLoginStep) {
  error.value = ''
  code.value = ''
  setup.value = next.step === 'setup' ? { qr: next.qr, secret: next.secret } : null
  view.value = next.step
}

// Already logged in as staff on this browser: straight to the admin area. Password already right (a reload, or a
// password just chosen through an emailed link): straight to the code.
onMounted(async () => {
  const me = await $fetch<AdminMe>('/api/admin/me').catch(() => null)
  if (me) {
    staff.value = me
    await navigateTo('/admin', { replace: true })
    return
  }
  const next = await $fetch<AdminLoginStep | null>('/api/admin/auth/step').catch(() => null)
  if (next?.step) goTo(next)
})

function show(next: 'login' | 'forgot') {
  error.value = ''
  view.value = next
}

async function login() {
  error.value = ''
  const parsed = staffLoginSchema.safeParse(form)
  if (!parsed.success) { error.value = parsed.error.issues[0]!.message; return }
  loading.value = true
  try {
    goTo(await $fetch<AdminLoginStep>('/api/admin/auth/login', { method: 'POST', body: parsed.data }))
    form.password = ''
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}

async function sendCode() {
  error.value = ''
  const parsed = staffCodeSchema.safeParse({ code: code.value })
  if (!parsed.success) { error.value = parsed.error.issues[0]!.message; return }
  loading.value = true
  try {
    staff.value = await $fetch<AdminMe>('/api/admin/auth/code', { method: 'POST', body: parsed.data })
    // A full page load: anything a customer login left in this browser's memory is gone.
    await navigateTo('/admin', { external: true })
  } catch (err) {
    error.value = apiErrorMessage(err)
    code.value = ''
    loading.value = false
  }
}

async function forgot() {
  error.value = ''
  const parsed = staffForgotSchema.safeParse({ email: form.email })
  if (!parsed.success) { error.value = parsed.error.issues[0]!.message; return }
  loading.value = true
  try {
    await $fetch('/api/admin/auth/forgot', { method: 'POST', body: parsed.data })
    view.value = 'sent'
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}

const box = 'mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-zinc-50 px-3.5 focus-within:border-zinc-900'
const submitButton = 'inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-sm font-bold text-white transition hover:bg-zinc-800 disabled:opacity-70'
</script>

<template>
  <AdminLoginFrame v-if="view === 'login'" title="Staff login" text="Log in with your staff email and staff password.">
    <form class="mt-6 space-y-4" novalidate @submit.prevent="login">
      <label class="block">
        <span class="text-xs font-bold text-muted-foreground">Staff email</span>
        <div :class="box">
          <AppIcon name="mail" class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input v-model="form.email" type="email" autocomplete="username" placeholder="you@postingexpress.ai" class="h-full w-full bg-transparent text-sm outline-none" />
        </div>
      </label>

      <label class="block">
        <span class="flex items-baseline justify-between">
          <span class="text-xs font-bold text-muted-foreground">Staff password</span>
          <button type="button" class="text-xs font-bold text-primary hover:underline" @click="show('forgot')">Forgot password?</button>
        </span>
        <div :class="box">
          <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input v-model="form.password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" placeholder="Password" class="h-full w-full bg-transparent text-sm outline-none" />
          <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
            <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" />
          </button>
        </div>
      </label>

      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

      <button type="submit" :disabled="loading" :class="submitButton">
        <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        {{ loading ? 'Logging in…' : 'Log in to the admin area' }}
      </button>

      <p class="text-center text-xs leading-relaxed text-muted-foreground">
        No account yet? A super admin adds you in Staff &amp; roles, and you get an email to choose your password.
      </p>
    </form>
  </AdminLoginFrame>

  <AdminLoginFrame
    v-else-if="view === 'code' || view === 'setup'"
    :title="view === 'setup' ? 'Set up two-step login' : 'Enter your code'"
    :text="view === 'setup'
      ? 'Every staff account logs in with a code from an authenticator app as well as the password. You set this up once.'
      : 'Open your authenticator app and type the 6-digit code for PostingExpress.ai Admin.'"
  >
    <form class="mt-6 space-y-4" novalidate @submit.prevent="sendCode">
      <div v-if="view === 'setup' && setup" class="space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p><b class="text-zinc-900">1.</b> Install an authenticator app on your phone, for example Google Authenticator, Microsoft Authenticator or 1Password.</p>
        <p><b class="text-zinc-900">2.</b> In the app, add an account and scan this QR code:</p>
        <img :src="qrImage" alt="QR code for your authenticator app" width="176" height="176" class="mx-auto h-44 w-44 rounded-xl border border-border bg-white p-2" />
        <p class="text-xs">Cannot scan it? Type this key in the app instead: <code class="select-all break-all rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-900">{{ setup.secret }}</code></p>
        <p><b class="text-zinc-900">3.</b> Type the 6-digit code the app shows:</p>
      </div>
      <label class="block">
        <span class="text-xs font-bold text-muted-foreground">6-digit code</span>
        <div :class="box">
          <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input v-model="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" class="h-full w-full bg-transparent text-sm tracking-[0.3em] outline-none" autofocus />
        </div>
      </label>

      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

      <button type="submit" :disabled="loading" :class="submitButton">
        <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        {{ loading ? 'Checking…' : view === 'setup' ? 'Turn on and log in' : 'Log in' }}
      </button>
      <p class="text-center text-xs leading-relaxed text-muted-foreground">
        {{ view === 'setup' ? 'Keep the app: you need a new code at every login.' : 'Lost your phone? Ask a super admin to reset your two-step login in Staff & roles.' }}
      </p>
      <button type="button" class="block w-full text-center text-sm font-bold text-primary hover:underline" @click="show('login')">Back to staff login</button>
    </form>
  </AdminLoginFrame>

  <AdminLoginFrame v-else-if="view === 'forgot'" title="Forgot your staff password?" text="Enter your staff email and we'll send you a link to choose a new password.">
    <form class="mt-6 space-y-4" novalidate @submit.prevent="forgot">
      <label class="block">
        <span class="text-xs font-bold text-muted-foreground">Staff email</span>
        <div :class="box">
          <AppIcon name="mail" class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input v-model="form.email" type="email" autocomplete="username" placeholder="you@postingexpress.ai" class="h-full w-full bg-transparent text-sm outline-none" />
        </div>
      </label>

      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

      <button type="submit" :disabled="loading" :class="submitButton">
        <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        {{ loading ? 'Sending…' : 'Email me a link' }}
      </button>
      <button type="button" class="block w-full text-center text-sm font-bold text-primary hover:underline" @click="show('login')">Back to staff login</button>
    </form>
  </AdminLoginFrame>

  <AdminLoginFrame v-else title="Check your email" icon="mail">
    <div class="mt-4 space-y-4 text-center text-sm leading-relaxed text-muted-foreground">
      <p>If <span class="font-bold text-zinc-900">{{ form.email }}</span> is a staff account, a link to choose a new password is on its way. It works for 1 hour, once.</p>
      <p>Nothing after a few minutes? Check your spam folder, or ask a super admin to send the link again from Staff &amp; roles.</p>
      <button type="button" class="font-bold text-primary hover:underline" @click="show('login')">Back to staff login</button>
    </div>
  </AdminLoginFrame>
</template>
