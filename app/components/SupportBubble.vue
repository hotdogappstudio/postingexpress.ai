<script setup lang="ts">
// Help bubble at the bottom right of every page. Collapsed it is a round "?" button; opened it lets the visitor
// email us a question. Today the answer comes by email. When live chat arrives, only the panel body changes.
// The visitor picks what the question is about, and it is emailed to the team that handles that topic (supportTopics).

const route = useRoute()
const { account } = useAuth()

const open = ref(false)
const form = reactive({ name: '', email: '', topic: '', message: '', company: '' })
// The address for the chosen topic, shown under the button for people who would rather write an email themselves.
const topicEmail = computed(() => (form.topic ? getSupportTopic(form.topic) : getSupportTopic('support')).email)
const sending = ref(false)
const error = ref('')
const sent = ref<{ ticketNo: string; confirmed: boolean; email: string } | null>(null)
const messageInput = ref<HTMLTextAreaElement>()

// Logged-in customers don't need to type who they are.
watch(account, (a) => {
  if (!a) return
  if (!form.email) form.email = a.email
  if (!form.name) form.name = a.name
}, { immediate: true })

// The page pattern (for example /app/report/:id), never the real address: those can hold private tokens.
const page = computed(() => (route.matched.at(-1)?.path ?? route.path).replace(/\(\)/g, ''))

async function toggle() {
  open.value = !open.value
  if (open.value && !sent.value) {
    await nextTick()
    messageInput.value?.focus()
  }
}

async function submit() {
  if (sending.value) return
  error.value = ''
  if (!form.topic) { error.value = tx('Please choose what your question is about.'); return }
  if (form.message.trim().length < 5) { error.value = tx('Please tell us a little more about your question.'); return }
  sending.value = true
  try {
    const res = await $fetch<{ ticketNo: string; confirmed: boolean }>('/api/support/tickets', {
      method: 'POST',
      body: { name: form.name, email: form.email, topic: form.topic, message: form.message, company: form.company, page: page.value }
    })
    sent.value = { ...res, email: form.email.trim() }
    form.message = ''
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    sending.value = false
  }
}

function askAnother() {
  sent.value = null
  error.value = ''
  nextTick(() => messageInput.value?.focus())
}

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && open.value) open.value = false }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// The trial bar (TrialBar.vue) lies across the bottom of the screen: the bubble sits above it. The free check has
// the bar on every screen, and so has every public page for a visitor who did a free check (see useTrialBar).
// The results page has it on phones only.
const trialBar = useTrialBar()
const plainPath = computed(() => pathWithoutLanguage(route.path).replace(/\/+$/, ''))
const barBelow = computed(() => (trialBar.show.value || plainPath.value === '/scan' ? 'all' : plainPath.value === '/results' ? 'phone' : 'none'))
</script>

<template>
  <div class="fixed right-4 z-50 flex flex-col items-end gap-3 sm:right-6" :class="barBelow === 'all' ? 'bottom-28' : barBelow === 'phone' ? 'bottom-28 sm:bottom-6' : 'bottom-4 sm:bottom-6'">
    <Transition name="bubble">
      <section
        v-if="open"
        id="support-bubble-panel"
        role="dialog"
        aria-labelledby="support-bubble-title"
        class="flex max-h-[calc(100dvh-7rem)] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-3xl border border-border bg-white shadow-soft"
      >
        <header class="bg-gradient-to-br from-primary to-violet-500 px-5 pb-4 pt-5 text-white">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 id="support-bubble-title" class="text-lg font-extrabold leading-tight">{{ tx('Have a question?') }}</h2>
              <p class="mt-1 text-sm text-white/85">{{ tx('Send it to us by email. Our support team will get back to you soon.') }}</p>
            </div>
            <button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 hover:bg-white/25" :aria-label="tx('Close')" @click="open = false"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>
        </header>

        <div class="overflow-y-auto p-5">
          <div v-if="sent" class="text-center" aria-live="polite">
            <span class="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="check" class="h-6 w-6" /></span>
            <h3 class="mt-3 text-lg font-extrabold">{{ tx('We got your question') }}</h3>
            <p class="mt-3 rounded-2xl bg-secondary px-4 py-2.5 text-xs font-semibold text-muted-foreground">
              {{ tx('Your ticket number') }}
              <span class="block text-xl font-extrabold tracking-wide text-primary">{{ sent.ticketNo }}</span>
            </p>
            <TextParts v-if="sent.confirmed" tag="p" class="mt-3 text-sm text-muted-foreground" :text="tx('We emailed a confirmation to {email}. Our support team will get in touch soon.')"><template #email><b class="text-foreground">{{ sent.email }}</b></template></TextParts>
            <TextParts v-else tag="p" class="mt-3 text-sm text-muted-foreground" :text="tx('Our support team will get in touch with {email} soon. Our confirmation email is delayed, so please keep your ticket number.')"><template #email><b class="text-foreground">{{ sent.email }}</b></template></TextParts>
            <button type="button" class="mt-4 text-sm font-bold text-primary hover:underline" @click="askAnother">{{ tx('Ask something else') }}</button>
          </div>

          <form v-else class="space-y-3" novalidate @submit.prevent="submit">
            <label class="block">
              <span class="text-xs font-bold text-muted-foreground">{{ tx('What is your question about? *') }}</span>
              <select v-model="form.topic" required class="mt-1 h-10 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary">
                <option value="" disabled>{{ tx('Choose a topic') }}</option>
                <option v-for="t in supportTopics" :key="t.id" :value="t.id">{{ tx(t.label) }}</option>
              </select>
            </label>
            <label class="block">
              <span class="text-xs font-bold text-muted-foreground">{{ tx('Your email *') }}</span>
              <input v-model="form.email" type="email" required autocomplete="email" placeholder="you@example.com" class="mt-1 h-10 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary" />
            </label>
            <label class="block">
              <span class="text-xs font-bold text-muted-foreground">{{ tx('Name') }}</span>
              <input v-model="form.name" type="text" autocomplete="name" :placeholder="tx('Optional')" class="mt-1 h-10 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary" />
            </label>
            <label class="block">
              <span class="text-xs font-bold text-muted-foreground">{{ tx('Your question *') }}</span>
              <textarea ref="messageInput" v-model="form.message" required rows="4" maxlength="3000" :placeholder="tx('How can we help?')" class="mt-1 w-full resize-none rounded-xl border border-border bg-cream/50 p-3 text-sm outline-none focus:border-primary" />
            </label>
            <!-- Hidden from people. Bots that fill every field give themselves away. -->
            <input v-model="form.company" type="text" name="contact_ref" tabindex="-1" autocomplete="off" aria-hidden="true" class="absolute -left-[9999px] h-0 w-0 opacity-0" />
            <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{{ error }}</p>
            <button type="submit" :disabled="sending" class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-60">
              <span v-if="sending" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              {{ sending ? tx('Sending…') : tx('Send question') }}<AppIcon v-if="!sending" name="arrow" class="h-4 w-4" />
            </button>
            <TextParts tag="p" class="text-center text-xs text-muted-foreground" :text="tx('Or email us at {email}')"><template #email><a :href="`mailto:${topicEmail}`" class="font-bold text-primary hover:underline">{{ topicEmail }}</a></template></TextParts>
          </form>
        </div>
      </section>
    </Transition>

    <button
      type="button"
      class="grid h-14 w-14 place-items-center rounded-full bg-primary text-white shadow-pop transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :aria-label="open ? tx('Close help') : tx('Ask us a question')"
      :aria-expanded="open"
      aria-controls="support-bubble-panel"
      @click="toggle"
    >
      <AppIcon :name="open ? 'x' : 'help'" class="h-7 w-7" />
    </button>
  </div>
</template>

<style scoped>
.bubble-enter-active, .bubble-leave-active { transition: opacity .2s ease, transform .2s ease; transform-origin: bottom right; }
.bubble-enter-from, .bubble-leave-to { opacity: 0; transform: translateY(8px) scale(.96); }
@media (prefers-reduced-motion: reduce) {
  .bubble-enter-active, .bubble-leave-active { transition: none; }
}
</style>
