<script setup lang="ts">
// Shown when a full scan has to wait its turn: too many full scans are running at the same time (see
// server/services/scan/queue.ts). It starts by itself, and the person who asked for it gets an email when it is done.
defineProps<{ open: boolean; domain: string; position: number }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="queue-dialog-title" @click.self="emit('close')">
      <div class="mx-auto my-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-pop sm:p-7">
        <div class="flex items-start justify-between">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="clock" class="h-5 w-5" /></span>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <h2 id="queue-dialog-title" class="mt-4 text-xl font-extrabold">{{ tx('A lot of people are scanning right now') }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]"><TextParts :text="tx('So every report stays accurate, we run a limited number of full scans at the same time. Your scan of {domain} is in line and starts by itself as soon as a place frees up.')"><template #domain><b class="break-all">{{ domain }}</b></template></TextParts></p>
        <p class="mt-4 rounded-2xl bg-secondary px-4 py-3 text-sm font-bold text-primary">
          {{ position === 1 ? tx('You are next in line.') : tx('Your place in line: {position}', { position }) }}
        </p>
        <p class="mt-4 text-sm leading-relaxed">{{ tx('You can close this page. We will email you as soon as your report is ready.') }}</p>
        <button type="button" class="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110" @click="emit('close')">{{ tx('OK, got it') }}</button>
      </div>
    </div>
  </Transition>
</template>
