<script setup lang="ts">
// Shown when "Cancel plan" is pressed: confirms the cancellation and asks why. The answer is optional, so it never
// stands in the way of canceling. What we learn goes to the staff admin only.
const props = defineProps<{ open: boolean; busy?: boolean; endsOn?: string }>()
const emit = defineEmits<{ close: []; confirm: [answer: { reason?: CancelReasonId; comment?: string }] }>()

const reason = ref<CancelReasonId | ''>('')
const comment = ref('')
watch(() => props.open, (open) => {
  if (open) { reason.value = ''; comment.value = '' }
})

function confirm() {
  const text = comment.value.trim().slice(0, 1000)
  // A comment without a reason is filed under "Something else", so it is not lost.
  const picked = reason.value || (text ? 'other' : '')
  emit('confirm', picked ? { reason: picked, ...(text ? { comment: text } : {}) } : {})
}
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-dialog-title" @click.self="!busy && emit('close')">
      <form class="mx-auto my-8 w-full max-w-md rounded-3xl bg-white p-6 shadow-pop sm:p-7" novalidate @submit.prevent="confirm">
        <div class="flex items-start justify-between">
          <h2 id="cancel-dialog-title" class="text-xl font-extrabold">{{ tx('Cancel your plan?') }}</h2>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="busy" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <p class="mt-2 text-sm text-muted-foreground">{{ endsOn ? tx('Your plan stays active until {date} and you will not be charged again. You can change your mind before then.', { date: endsOn }) : tx('Your plan stays active until the end of this period and you will not be charged again. You can change your mind before then.') }}</p>

        <fieldset class="mt-5">
          <legend class="text-sm font-extrabold">{{ tx('May we ask why?') }} <span class="font-medium text-muted-foreground">{{ tx('(optional)') }}</span></legend>
          <div class="mt-3 space-y-1.5">
            <label v-for="r in CANCEL_REASONS" :key="r.id" class="flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition" :class="reason === r.id ? 'border-primary bg-secondary/60' : 'border-border hover:bg-muted/60'">
              <input v-model="reason" type="radio" name="cancel-reason" :value="r.id" class="h-4 w-4 shrink-0 accent-primary">{{ tx(r.label) }}
            </label>
          </div>
        </fieldset>
        <label class="mt-4 block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Anything you want to tell us (optional)') }}</span>
          <textarea v-model="comment" rows="3" maxlength="1000" class="mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary" />
        </label>

        <div class="mt-6 grid grid-cols-2 gap-2">
          <button type="button" :disabled="busy" class="inline-flex h-11 items-center justify-center rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="emit('close')">{{ tx('Keep my plan') }}</button>
          <button type="submit" :disabled="busy" class="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border text-sm font-bold hover:bg-muted disabled:opacity-60">
            <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />{{ busy ? tx('Canceling…') : tx('Cancel plan') }}
          </button>
        </div>
      </form>
    </div>
  </Transition>
</template>
