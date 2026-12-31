<script setup lang="ts">
const props = withDefaults(defineProps<{ source?: string }>(), { source: 'learn' })

const form = reactive({ email: '', company: '' })
const state = ref<'idle' | 'sending' | 'sent'>('idle')
const error = ref('')

async function submit() {
  error.value = ''
  state.value = 'sending'
  try {
    await $fetch('/api/newsletter', { method: 'POST', body: { email: form.email, company: form.company, source: props.source } })
    state.value = 'sent'
  } catch (e) {
    state.value = 'idle'
    error.value = (e as { data?: { message?: string } }).data?.message ?? tx('Something went wrong. Please try again.')
  }
}
</script>

<template>
  <div class="rounded-3xl border border-border bg-white p-6">
    <div class="flex items-center gap-2 text-primary"><AppIcon name="mail" class="h-5 w-5" /><span class="text-xs font-extrabold uppercase tracking-wider">{{ tx('Newsletter') }}</span></div>
    <h2 class="mt-2 text-xl font-extrabold">{{ tx('New SEO & GEO guides, in your inbox') }}</h2>
    <p class="mt-1 text-sm leading-relaxed text-muted-foreground">{{ tx('One short email when we publish something worth your time. No spam, unsubscribe in one click.') }}</p>

    <p v-if="state === 'sent'" class="mt-4 rounded-2xl bg-secondary px-4 py-3 text-sm font-semibold text-secondary-foreground" role="status">
      {{ tx('Almost done. Check your inbox and click the confirmation link.') }}
    </p>
    <form v-else class="mt-4" @submit.prevent="submit">
      <div class="flex flex-col gap-2 sm:flex-row">
        <label class="sr-only" for="newsletter-email">{{ tx('Email address') }}</label>
        <input id="newsletter-email" v-model="form.email" type="email" required autocomplete="email" placeholder="you@yourbusiness.com"
          class="h-11 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none focus:border-primary">
        <input v-model="form.company" type="text" name="contact_ref" tabindex="-1" autocomplete="off" aria-hidden="true" class="absolute -left-[9999px] h-0 w-0 opacity-0">
        <button type="submit" :disabled="state === 'sending'" class="h-11 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5 disabled:opacity-60">
          {{ state === 'sending' ? tx('Sending...') : tx('Subscribe') }}
        </button>
      </div>
      <p v-if="error" class="mt-2 text-sm font-semibold text-rose-600" role="alert">{{ error }}</p>
      <TextParts tag="p" class="mt-3 text-xs text-muted-foreground" :text="tx('By subscribing you agree to get emails from PostingExpress.ai. See our {link}.')"><template #link><NuxtLinkLocale to="/privacy" class="underline">{{ tx('Privacy policy') }}</NuxtLinkLocale></template></TextParts>
    </form>
  </div>
</template>
