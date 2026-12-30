<script setup lang="ts">
/**
 * The pop-up for emailing a customer the receipt of a past payment again, with its invoice PDF attached. The customer
 * page and the Accounting page both use it. It goes to the address the first receipt went to, unless another one is
 * typed (a bookkeeper's, say). The server records who sent it and where to.
 */
const props = defineProps<{ payment: AdminPayment | null }>()
const emit = defineEmits<{ close: []; done: [message: string] }>()

const to = ref('')
const busy = ref(false)
const error = ref('')
// Each time it opens it starts empty, never with the address typed for the last customer.
watch(() => props.payment, () => {
  to.value = ''
  error.value = ''
})

const typed = computed(() => to.value.trim())
const invalid = computed(() => !!typed.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.value))

async function send() {
  if (!props.payment || invalid.value) return
  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ to: string }>(`/api/admin/payments/${props.payment.id}/resend`, { method: 'POST', body: typed.value ? { to: typed.value } : {} })
    emit('done', `Receipt sent to ${res.to}.`)
    emit('close')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AdminDialog v-if="payment" title="Send the receipt again" confirm-label="Send receipt" :busy="busy" :error="error" :disabled="invalid" @close="emit('close')" @confirm="send">
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-muted/50 px-3.5 py-3 text-xs">
      <dt class="font-bold text-muted-foreground">Customer</dt><dd class="truncate">{{ payment.name || payment.email }}</dd>
      <dt class="font-bold text-muted-foreground">Payment</dt><dd>{{ paymentLabels[payment.type].label }}{{ payment.detail ? `: ${payment.detail}` : payment.plan ? `: ${planName(payment.plan)}` : '' }}, {{ fmtDate(payment.createdAt) }}</dd>
      <dt class="font-bold text-muted-foreground">Paid</dt><dd class="font-bold tabular-nums">{{ adminUsd(payment.amountCents) }}{{ payment.invoiceNumber ? ` (invoice ${payment.invoiceNumber})` : '' }}</dd>
    </dl>
    <p class="text-muted-foreground">The same "Thank you for your payment" email is sent again from billing@, with the invoice PDF attached. Nothing is charged.</p>
    <label class="block text-xs font-bold text-muted-foreground">Send to another address (optional)
      <input v-model="to" type="email" maxlength="254" autocomplete="off" placeholder="Empty: the address the first receipt went to" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-normal text-foreground outline-none focus:border-primary" />
    </label>
    <p v-if="invalid" class="text-xs font-semibold text-rose-600">Please enter a valid email address.</p>
  </AdminDialog>
</template>
