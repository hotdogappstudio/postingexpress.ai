<script setup lang="ts">
const card = defineModel<{ number: string; expiry: string; cvc: string; zip: string }>({ required: true })

function formatCard(e: Event) {
  card.value.number = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
}
function formatExpiry(e: Event) {
  const digits = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4)
  card.value.expiry = digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex h-11 items-center gap-2 rounded-xl border border-border px-3.5 focus-within:border-primary">
      <AppIcon name="card" class="h-4 w-4 shrink-0 text-muted-foreground" />
      <input :value="card.number" inputmode="numeric" autocomplete="cc-number" :placeholder="tx('Card number')" :aria-label="tx('Card number')" class="h-full w-full bg-transparent text-sm outline-none" @input="formatCard" />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <input :value="card.expiry" inputmode="numeric" autocomplete="cc-exp" :placeholder="tx('MM / YY')" :aria-label="tx('Expiry date')" class="h-11 rounded-xl border border-border px-3.5 text-sm outline-none focus:border-primary" @input="formatExpiry" />
      <input v-model="card.cvc" inputmode="numeric" autocomplete="cc-csc" maxlength="4" placeholder="CVC/CVV" :aria-label="tx('Security code')" class="h-11 rounded-xl border border-border px-3.5 text-sm outline-none focus:border-primary" />
    </div>
    <input v-model="card.zip" autocomplete="postal-code" :placeholder="tx('ZIP code')" :aria-label="tx('ZIP code')" class="h-11 w-full rounded-xl border border-border px-3.5 text-sm outline-none focus:border-primary" />
  </div>
</template>
