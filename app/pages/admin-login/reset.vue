<script setup lang="ts">
// Where the link in a staff password email lands: for someone who was just added, and after "Forgot password?".
definePageMeta({ layout: false })
useSeoMeta({ title: 'Choose your staff password — PostingExpress.ai Admin', robots: 'noindex, nofollow', referrer: 'no-referrer' })

const route = useRoute()
const token = typeof route.query.token === 'string' ? route.query.token : ''
const usable = staffResetSchema.shape.token.safeParse(token).success

const password = ref('')
const confirm = ref('')
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')
const saved = ref(false)

async function submit() {
  error.value = ''
  const parsed = staffResetSchema.safeParse({ token, password: password.value })
  if (!parsed.success) { error.value = parsed.error.issues[0]!.message; return }
  if (password.value !== confirm.value) { error.value = "The two passwords don't match. Please type the same password twice."; return }
  loading.value = true
  try {
    // Two-step already on: the login page asks for the app code. Not on yet: log in with the new password first.
    const next = await $fetch<AdminResetResult>('/api/admin/auth/reset', { method: 'POST', body: parsed.data })
    if (next.step === 'password') {
      saved.value = true
      loading.value = false
      return
    }
    await navigateTo('/admin-login', { replace: true })
  } catch (err) {
    error.value = apiErrorMessage(err)
    loading.value = false
  }
}

const box = 'mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-zinc-50 px-3.5 focus-within:border-zinc-900'
</script>

<template>
  <AdminLoginFrame v-if="!usable" title="This link does not work" text="The link is missing or incomplete. Please ask for a new one." icon="alert">
    <NuxtLink to="/admin-login" class="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white hover:bg-zinc-800">Go to staff login</NuxtLink>
  </AdminLoginFrame>

  <AdminLoginFrame v-else-if="saved" title="Password saved" text="Log in with this password. If two-step login is not set up yet, you will set up your authenticator app after the password." icon="mail">
    <NuxtLink to="/admin-login" class="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white hover:bg-zinc-800">Go to staff login</NuxtLink>
  </AdminLoginFrame>

  <AdminLoginFrame v-else title="Choose your staff password" text="This is the password for the admin area only. Next, you log in with it. If two-step login is already on, you then enter the code from your authenticator app.">
    <form class="mt-6 space-y-4" novalidate @submit.prevent="submit">
      <label class="block">
        <span class="text-xs font-bold text-muted-foreground">New staff password</span>
        <div :class="box">
          <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="New password" class="h-full w-full bg-transparent text-sm outline-none" />
          <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
            <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" />
          </button>
        </div>
        <span class="mt-1.5 block text-xs text-muted-foreground">At least 12 characters, with at least one letter and one number.</span>
      </label>

      <label class="block">
        <span class="text-xs font-bold text-muted-foreground">Confirm new password</span>
        <div :class="box">
          <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input v-model="confirm" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="Type it again" class="h-full w-full bg-transparent text-sm outline-none" />
        </div>
      </label>

      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">
        {{ error }}
        <NuxtLink v-if="/expired|already used/.test(error)" to="/admin-login" class="font-bold underline">Ask for a new link</NuxtLink>
      </p>

      <button type="submit" :disabled="loading" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-sm font-bold text-white transition hover:bg-zinc-800 disabled:opacity-70">
        <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        {{ loading ? 'Saving…' : 'Save password and continue' }}
      </button>
    </form>
  </AdminLoginFrame>
</template>
