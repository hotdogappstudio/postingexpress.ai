<script setup lang="ts">
/**
 * Free-check abandon offer: collect email for a 24-hour 10% code (SCAN10) and reminder EDM.
 * Shown after the plan box is dismissed, or on exit-intent / idle — never while the signup box is open.
 *
 * While the Christmas promotion is on (shared/utils/xmas.ts) it offers that promotion's code instead: 50% off the
 * first month. The server decides which code a claim gets (scanLeadOffer), this box only words it.
 */
const props = defineProps<{
  domain: string
  open: boolean
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  continue: []
  claimed: [payload: { code: string; expiresAt: string }]
}>()

const email = ref('')
const consent = ref(false)
const busy = ref(false)
const error = ref('')
const company = ref('')
const claimed = ref<{ code: string; expiresAt: string } | null>(null)
const remainingMs = ref(0)
let tick: ReturnType<typeof setInterval> | undefined

// The Christmas wording: before a claim while the promotion is on, after a claim when the code is the promotion's.
const { on: promoOn } = useXmas()
const xmas = computed(() => claimed.value ? claimed.value.code === XMAS_CODE : promoOn.value)
const xmasName = computed(() => tx('X\'mas Promotion'))
const xmasText = computed(() => tx('Leave your email and we will send the code for {percent}% off the first month of your subscription after the free trial, plus a reminder about your check of {site}. The code works for 24 hours after you claim, or until the X\'mas Promotion ends, whichever comes first.', { percent: XMAS_PERCENT, site: props.domain }))

const countdown = computed(() => {
  const ms = Math.max(0, remainingMs.value)
  const h = Math.floor(ms / 3600_000)
  const m = Math.floor((ms % 3600_000) / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})

function close() {
  emit('update:open', false)
  try { sessionStorage.setItem(SCAN_LEAD_DISMISS_KEY, '1') } catch { /* private mode */ }
}

function startTick(expiresAt: string) {
  const end = new Date(expiresAt).getTime()
  const update = () => { remainingMs.value = end - Date.now() }
  update()
  clearInterval(tick)
  tick = setInterval(update, 1000)
}

async function submit() {
  error.value = ''
  if (!consent.value) {
    error.value = tx('Please agree so we can email you the offer.')
    return
  }
  busy.value = true
  try {
    const res = await $fetch<{ ok: true; code: string; expiresAt: string }>('/api/site/scan-lead', {
      method: 'POST',
      body: { email: email.value, domain: props.domain, consent: true, company: company.value || undefined }
    })
    claimed.value = { code: res.code, expiresAt: res.expiresAt }
    try {
      localStorage.setItem(SCAN_LEAD_STORAGE_KEY, JSON.stringify({
        email: email.value.trim().toLowerCase(),
        domain: props.domain,
        code: res.code,
        expiresAt: res.expiresAt
      }))
    } catch { /* private mode */ }
    startTick(res.expiresAt)
    emit('claimed', { code: res.code, expiresAt: res.expiresAt })
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

function continueTrial() {
  emit('update:open', false)
  emit('continue')
}

onMounted(() => {
  try {
    const raw = localStorage.getItem(SCAN_LEAD_STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as { code?: string; expiresAt?: string; domain?: string }
    if (saved.code && saved.expiresAt && new Date(saved.expiresAt).getTime() > Date.now()) {
      claimed.value = { code: saved.code, expiresAt: saved.expiresAt }
      startTick(saved.expiresAt)
    }
  } catch { /* ignore */ }
})

onBeforeUnmount(() => clearInterval(tick))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[80] flex items-end justify-center bg-zinc-900/40 p-3 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="scan-lead-title" @click.self="close">
        <div class="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
          <div class="relative p-6 sm:p-8">
            <button type="button" class="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" :aria-label="tx('Close')" @click="close">
              <AppIcon name="x" class="h-4 w-4" />
            </button>

            <template v-if="claimed">
              <p class="text-xs font-bold uppercase tracking-wide text-emerald-700">{{ tx('Offer claimed') }}</p>
              <h2 id="scan-lead-title" class="mt-2 text-2xl font-extrabold tracking-tight">{{ xmas ? tx('Your {percent}% off code', { percent: XMAS_PERCENT }) : tx('Your 10% off code') }}</h2>
              <p class="mt-2 text-sm text-muted-foreground">{{ tx('We emailed it to you. Enter it at checkout when you start your free trial. You pay $0 today.') }}</p>
              <p class="mt-5 rounded-2xl bg-cream/80 px-4 py-3 text-center text-2xl font-extrabold tracking-widest text-primary">{{ claimed.code }}</p>
              <p class="mt-3 text-center text-sm font-semibold text-muted-foreground">
                <TextParts :text="tx('Expires in {time}')"><template #time><span class="tabular-nums text-foreground">{{ countdown }}</span></template></TextParts>
              </p>
              <button type="button" class="mt-6 flex w-full flex-col items-center justify-center rounded-full bg-primary px-4 py-2.5 text-white shadow-pop hover:brightness-110" @click="continueTrial">
                <span class="text-sm font-bold">{{ tx('Continue free trial — $0 today') }}</span>
                <TrialCancelLine class="mt-0.5" />
              </button>
            </template>

            <template v-else>
              <p class="text-xs font-bold uppercase tracking-wide" :class="xmas ? 'text-red-600' : 'text-primary'">{{ xmas ? xmasName : tx('Limited offer') }}</p>
              <h2 id="scan-lead-title" class="mt-2 text-2xl font-extrabold tracking-tight">{{ xmas ? tx('Get {percent}% off your first month', { percent: XMAS_PERCENT }) : tx('Get 10% off — valid 24 hours') }}</h2>
              <p class="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {{ xmas ? xmasText : tx('Leave your email and we will send a code for 10% off your first payment after the free trial, plus a reminder about your check of {site}. The 24 hours start when you claim.', { site: domain }) }}
              </p>
              <form class="mt-5 space-y-3" novalidate @submit.prevent="submit">
                <input v-model="company" type="text" tabindex="-1" autocomplete="off" class="absolute -left-[9999px] h-0 w-0 opacity-0" :aria-hidden="true" />
                <div class="flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
                  <AppIcon name="mail" class="h-4 w-4 shrink-0 text-muted-foreground" />
                  <input v-model="email" type="email" autocomplete="email" required placeholder="you@example.com" :aria-label="tx('Email')" class="h-full w-full bg-transparent text-sm outline-none" />
                </div>
                <label class="flex items-start gap-2.5 text-xs leading-snug text-muted-foreground">
                  <input v-model="consent" type="checkbox" class="mt-0.5 accent-[hsl(var(--primary))]" />
                  <span>{{ tx('Email me the code, a reminder about this check, and occasional tips. I can ignore any email.') }}</span>
                </label>
                <p v-if="error" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600" role="alert">{{ error }}</p>
                <button type="submit" :disabled="busy" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-80">
                  <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  {{ xmas ? tx('Send my {percent}% off code', { percent: XMAS_PERCENT }) : tx('Send my 10% off code') }}
                </button>
                <button type="button" class="w-full text-center text-sm font-semibold text-muted-foreground underline hover:text-foreground" @click="close">{{ tx('No thanks') }}</button>
              </form>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
