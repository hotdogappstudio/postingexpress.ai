<script setup lang="ts">
// One numbered box of the setup guide (SetupGuide.vue).
// done: finished, shows a tick. active: the step to do next. todo: can be done, but another one comes first.
// warn: connected, but something needs a look. locked: waits for an earlier step.
defineProps<{ n: number; title: string; state: 'done' | 'active' | 'todo' | 'warn' | 'locked'; optional?: boolean }>()
</script>

<template>
  <li
    class="rounded-3xl border bg-white p-5 shadow-soft transition sm:p-6"
    :class="[state === 'active' ? 'border-primary/50 ring-4 ring-primary/10' : 'border-border', state === 'locked' ? 'opacity-60' : '']"
    :aria-current="state === 'active' ? 'step' : undefined"
  >
    <div class="flex items-start gap-4">
      <span
        class="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-extrabold"
        :class="{
          'bg-emerald-100 text-emerald-700': state === 'done',
          'bg-primary text-white shadow-pop': state === 'active',
          'bg-amber-100 text-amber-800': state === 'warn',
          'bg-muted text-muted-foreground': state === 'todo' || state === 'locked'
        }"
        aria-hidden="true"
      >
        <AppIcon v-if="state === 'done'" name="check" class="h-4 w-4" />
        <AppIcon v-else-if="state === 'locked'" name="lock" class="h-4 w-4" />
        <template v-else>{{ n }}</template>
      </span>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 class="flex flex-wrap items-center gap-2 text-base font-extrabold tracking-tight">
            <span class="sr-only">{{ tx('Step {n}:', { n }) }}</span>{{ title }}
            <span v-if="state === 'done'" class="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{{ tx('Done') }}</span>
            <span v-else-if="state === 'warn'" class="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">{{ tx('Needs attention') }}</span>
            <span v-else-if="optional" class="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{{ tx('Optional') }}</span>
          </h2>
          <slot name="action" />
        </div>
        <div class="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]"><slot /></div>
        <slot name="body" />
      </div>
    </div>
  </li>
</template>
