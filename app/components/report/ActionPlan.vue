<script setup lang="ts">
// The action plan in short, above the five parts of the report: how much there is to do on each level, with a jump
// to it. It is not a finding, so it sits above "How Google and AI see your website", which holds only what we measured.
const view = useReportView()
const { seo, fixes, canTick, isDone } = view

// How much is left on each level (see fixesLeft). The ongoing work of Level 3 has no end, so it has no count.
const planRows = computed(() => (['dashboard', 'code'] as const).map(level => ({ level, ...FIX_LEVEL_LABEL[level], left: fixesLeftText(fixesLeft(view, level), !!seo.value) })))
const readable = computed(() => fixes.value.filter(f => !f.locked))
const doneCount = computed(() => readable.value.filter(f => isDone(f.key)).length)
</script>

<template>
  <DashCard dense class="mt-3">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p class="flex items-center gap-2 text-base font-extrabold tracking-tight">{{ tx('Your action plan') }}<span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></p>
      <div v-if="canTick && readable.length" class="flex min-w-[12rem] flex-1 items-center gap-3 sm:max-w-xs">
        <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-emerald-500 transition-all" :style="{ width: `${doneCount / readable.length * 100}%` }" /></div>
        <p class="shrink-0 text-xs font-bold">{{ tx('{done} of {total} done', { done: doneCount, total: readable.length }) }}</p>
      </div>
    </div>
    <p class="mt-1 text-sm text-muted-foreground">{{ tx('Start with Level 1: it needs no code. The numbers below say why each fix matters.') }}</p>
    <ul class="mt-3 grid gap-2 sm:grid-cols-3">
      <li v-for="row in planRows" :key="row.level">
        <a :href="`#${row.part}`" class="flex h-full flex-col rounded-2xl border border-border p-3 transition hover:border-primary">
          <span class="text-xs font-extrabold text-primary">{{ tx(row.label) }}</span>
          <span class="mt-0.5 text-sm font-bold">{{ row.level === 'dashboard' ? tx('In your website\'s settings') : tx('In your website\'s code') }}</span>
          <span class="mt-1 text-xs text-muted-foreground">{{ row.left }}</span>
        </a>
      </li>
      <li>
        <a href="#level3" class="flex h-full flex-col rounded-2xl border border-border p-3 transition hover:border-primary">
          <span class="text-xs font-extrabold text-primary">{{ tx(FIX_LEVEL_LABEL.ongoing.label) }}</span>
          <span class="mt-0.5 text-sm font-bold">{{ tx('Content, links and reviews') }}</span>
          <span class="mt-1 text-xs text-muted-foreground">{{ tx('Ongoing work. Results take weeks.') }}</span>
        </a>
      </li>
    </ul>
  </DashCard>
</template>
