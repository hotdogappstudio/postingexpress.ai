<script setup lang="ts">
/**
 * A small form in a pop-up, used for every admin action. It asks before anything changes: the confirm button says
 * what will happen, dangerous actions are red, and Esc or a click outside closes it without doing anything.
 */
// `noCancel`: for a pop-up whose changes are saved one by one as they are made. It has nothing to cancel, only "Done".
const props = defineProps<{ title: string; confirmLabel: string; danger?: boolean; busy?: boolean; error?: string; disabled?: boolean; wide?: boolean; noCancel?: boolean }>()
const emit = defineEmits<{ close: []; confirm: [] }>()

const titleId = useId()
const panel = ref<HTMLElement>()
const close = () => { if (!props.busy) emit('close') }
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }

// Remember what had focus, move into the pop-up, and hand focus back when it closes.
let opener: Element | null = null
onMounted(() => {
  opener = document.activeElement
  window.addEventListener('keydown', onKey)
  const first = panel.value?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea')
  ;(first ?? panel.value)?.focus()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (opener instanceof HTMLElement) opener.focus()
})
</script>

<template>
  <div class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-zinc-900/40 p-4" role="dialog" aria-modal="true" :aria-labelledby="titleId" @click.self="close">
    <form ref="panel" tabindex="-1" class="w-full rounded-3xl bg-white p-6 shadow-pop outline-none" :class="wide ? 'max-w-3xl' : 'max-w-md'" novalidate @submit.prevent="!busy && !disabled && emit('confirm')">
      <div class="flex items-start justify-between gap-4">
        <h2 :id="titleId" class="text-lg font-extrabold tracking-tight">{{ title }}</h2>
        <button type="button" class="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted" aria-label="Close" @click="close"><AppIcon name="x" class="h-4 w-4" /></button>
      </div>
      <div class="mt-3 space-y-3 text-sm"><slot /></div>
      <p v-if="error" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ error }}</p>
      <div class="mt-5 flex justify-end gap-2">
        <button v-if="!noCancel" type="button" class="h-10 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted disabled:opacity-60" :disabled="busy" @click="close">Cancel</button>
        <button
          type="submit"
          class="inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          :class="danger ? 'bg-rose-600' : 'bg-primary'"
          :disabled="busy || disabled"
        >
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {{ confirmLabel }}
        </button>
      </div>
    </form>
  </div>
</template>
