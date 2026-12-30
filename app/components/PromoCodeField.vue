<script setup lang="ts">
/**
 * The promo code box next to a plan's payment. The customer types one code and presses Apply: the server says what it
 * gives, or why it cannot be used. The page then shows the reduced price and sends the code along when the plan is
 * started, where it is checked again.
 * One code only: while one is applied the box is gone, so a second discount can never be added on top. To use
 * another code the customer first removes this one.
 */
const applied = defineModel<AppliedDiscount | null>({ default: null })
defineProps<{ disabled?: boolean }>()

const open = ref(false)
const typed = ref('')
const busy = ref(false)
const error = ref('')
const inputId = useId()
const input = ref<HTMLInputElement>()

async function show() {
  open.value = true
  await nextTick()
  input.value?.focus()
}

async function apply() {
  if (busy.value) return
  const code = normalizeCode(typed.value)
  if (!code) { error.value = tx('Please enter your code.'); return }
  busy.value = true
  error.value = ''
  try {
    applied.value = await $fetch<AppliedDiscount>('/api/billing/promo', { method: 'POST', body: { code } })
    typed.value = ''
    open.value = false
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

function remove() {
  applied.value = null
  error.value = ''
  show()
}
</script>

<template>
  <div>
    <div v-if="applied" class="flex items-start justify-between gap-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900" role="status">
      <p class="flex min-w-0 items-start gap-2">
        <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <span class="min-w-0 [overflow-wrap:anywhere]"><TextParts :text="tx('{code} applied: {discount}.', { discount: discountLabel(applied, tx) })"><template #code><b>{{ applied.code }}</b></template></TextParts></span>
      </p>
      <button type="button" :disabled="disabled" class="shrink-0 text-xs font-bold underline hover:no-underline disabled:opacity-60" :aria-label="tx('Remove the code {code}', { code: applied.code })" @click="remove">{{ tx('Remove') }}</button>
    </div>

    <button v-else-if="!open" type="button" :disabled="disabled" class="text-sm font-semibold text-primary underline hover:no-underline disabled:opacity-60" @click="show">{{ tx('Have a promo code?') }}</button>

    <div v-else>
      <label :for="inputId" class="block text-xs font-bold text-muted-foreground">{{ tx('Promo code') }}</label>
      <div class="mt-1 flex gap-2">
        <!-- Enter applies the code. It must not send the payment form this box may sit in. -->
        <input
          :id="inputId" ref="input" v-model="typed" type="text" maxlength="60" autocomplete="off" autocapitalize="characters" spellcheck="false"
          :placeholder="tx('Enter your code')" :disabled="busy || disabled" :aria-invalid="!!error" :aria-describedby="error ? `${inputId}-error` : undefined"
          class="h-11 min-w-0 flex-1 rounded-xl border border-border bg-white px-3.5 text-sm font-semibold uppercase outline-none placeholder:font-normal placeholder:normal-case focus:border-primary disabled:opacity-70"
          @keydown.enter.prevent="apply" @input="error = ''"
        />
        <button type="button" :disabled="busy || disabled" class="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-70" @click="apply">
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Apply') }}
        </button>
      </div>
      <p v-if="error" :id="`${inputId}-error`" role="alert" class="mt-1.5 text-sm font-medium text-rose-600">{{ error }}</p>
      <p v-else class="mt-1.5 text-xs text-muted-foreground">{{ tx('One code per order. Each customer can use a promo code once.') }}</p>
    </div>
  </div>
</template>
