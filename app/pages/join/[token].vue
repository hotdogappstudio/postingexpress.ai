<script setup lang="ts">
// Where an invited team member lands from the link the account owner sent them.
definePageMeta({ middleware: 'guest' })
useSeoMeta({ title: tx('Join your team — PostingExpress.ai'), robots: 'noindex' })

const route = useRoute()
const auth = useAuth()
const token = String(route.params.token ?? '')

const { data: invite, error: inviteError } = await useFetch<InviteInfo>(`/api/join/${encodeURIComponent(token)}`)

const form = reactive({ name: '', password: '' })
const confirm = ref('')
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')

async function submit() {
  error.value = ''
  const parsed = joinSchema.safeParse(form)
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  if (form.password !== confirm.value) { error.value = tx("The two passwords don't match. Please type the same password twice."); return }
  loading.value = true
  try {
    auth.me.value = await $fetch<Me>(`/api/join/${encodeURIComponent(token)}`, { method: 'POST', body: parsed.data })
    await navigateTo('/app')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="dots px-4 py-16 sm:py-24">
    <div class="mx-auto w-full max-w-md">
      <div v-if="invite" class="text-center">
        <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="users" class="h-6 w-6" /></span>
        <h1 class="mt-4 text-3xl font-extrabold tracking-tight">{{ tx('Join {account}', { account: invite.accountName }) }}</h1>
        <p class="mt-2 text-muted-foreground"><TextParts :text="tx('You were invited as {role}. Choose a name and password to get started.')"><template #role><b>{{ tx(ROLES[invite.role].label) }}</b></template></TextParts></p>
      </div>
      <div v-else class="text-center">
        <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-100 text-rose-700"><AppIcon name="alert" class="h-6 w-6" /></span>
        <h1 class="mt-4 text-3xl font-extrabold tracking-tight">{{ tx('This invite does not work') }}</h1>
        <p class="mt-2 text-muted-foreground">{{ apiErrorMessage(inviteError) }}</p>
        <NuxtLink to="/login" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white">{{ tx('Go to log in') }}</NuxtLink>
      </div>

      <form v-if="invite" class="mt-8 space-y-4 rounded-3xl border border-border bg-white p-6 shadow-soft sm:p-8" novalidate @submit.prevent="submit">
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Email') }}</span>
          <input :value="invite.email" type="email" readonly class="mt-1.5 h-11 w-full rounded-xl border border-border bg-muted/50 px-3.5 text-sm text-muted-foreground outline-none" />
        </label>
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Your name') }}</span>
          <input v-model="form.name" type="text" autocomplete="name" :placeholder="tx('Your name')" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" />
        </label>
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Password') }}</span>
          <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
            <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
            <input v-model="form.password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('8+ characters, letters and numbers')" class="h-full w-full bg-transparent text-sm outline-none" />
            <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? tx('Hide password') : tx('Show password')" @click="showPassword = !showPassword">
              <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" />
            </button>
          </div>
          <span class="mt-1.5 block text-xs text-muted-foreground">{{ tx('At least 8 characters, with at least one letter and one number.') }}</span>
        </label>
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Confirm password') }}</span>
          <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
            <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
            <input v-model="confirm" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('Type it again')" class="h-full w-full bg-transparent text-sm outline-none" />
          </div>
        </label>
        <p v-if="error" role="alert" class="text-sm font-medium text-rose-600">{{ error }}</p>
        <button type="submit" :disabled="loading" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-70">
          <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Join the team') }}
        </button>
      </form>
    </div>
  </main>
</template>
