<script setup lang="ts">
/**
 * Scan → Fix → Articles growth loop for the How it Works page.
 * A soft highlight walks the three steps; visitors who prefer less motion see a static diagram.
 */
const steps = [
  {
    num: '1',
    icon: 'search',
    title: phrase('Scan'),
    body: phrase('See where Google and AI put you today.'),
    badge: 'bg-amber-100 text-amber-800'
  },
  {
    num: '2',
    icon: 'bolt',
    title: phrase('Fix'),
    body: phrase('Apply SEO, GEO and speed corrections that move the needle.'),
    badge: 'bg-violet-100 text-violet-800'
  },
  {
    num: '3',
    icon: 'pen',
    title: phrase('Articles'),
    body: phrase('Publish good content so your site\'s information value grows every month.'),
    badge: 'bg-emerald-100 text-emerald-800'
  }
]

const active = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  if (import.meta.server) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => {
    active.value = (active.value + 1) % steps.length
  }, 2400)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="growth-loop rounded-3xl border border-border bg-cream/70 p-5 sm:p-8" role="img" :aria-label="tx('The growth loop: scan, fix, articles, then scan again')">
    <!-- Desktop: three nodes in a row; dashed U returns from Articles down, across, up into Scan -->
    <div class="relative hidden md:block">
      <ol class="relative z-10 grid grid-cols-3 gap-4">
        <li
          v-for="(s, i) in steps"
          :key="s.num"
          class="relative flex flex-col rounded-2xl border-2 bg-white p-5 shadow-soft transition duration-500"
          :class="active === i ? 'border-primary shadow-pop scale-[1.02]' : 'border-border opacity-80'"
        >
          <div class="flex items-center gap-2.5">
            <span class="grid h-9 w-9 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">{{ s.num }}</span>
            <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold" :class="s.badge">
              <AppIcon :name="s.icon" class="h-3 w-3" />{{ tx(s.title) }}
            </span>
          </div>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(s.body) }}</p>
          <!-- Forward arrow between nodes (not after the last) -->
          <span
            v-if="i < steps.length - 1"
            class="pointer-events-none absolute -right-3 top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-primary text-white"
            aria-hidden="true"
          >
            <AppIcon name="arrow" class="h-3.5 w-3.5" />
          </span>
        </li>
      </ol>

      <!-- U return: down from box 3 → left → up into box 1 (same 3-col grid so ends align with card centres) -->
      <div class="relative h-16" aria-hidden="true">
        <div class="pointer-events-none absolute inset-x-0 top-0 bottom-0 grid grid-cols-3 gap-4">
          <!-- Left upright: finishes by touching box 1 -->
          <div class="relative flex justify-center">
            <div class="h-full w-0 border-l-2 border-dashed border-primary/40" />
            <span class="absolute top-0 z-20 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-primary text-white">
              <AppIcon name="arrow" class="h-3.5 w-3.5 -rotate-90" />
            </span>
          </div>
          <div />
          <!-- Right downleg: starts at box 3 -->
          <div class="relative flex justify-center">
            <div class="h-full w-0 border-l-2 border-dashed border-primary/40" />
            <span class="absolute top-0 z-20 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full border-2 border-primary/40 bg-white text-primary">
              <AppIcon name="arrow" class="h-3.5 w-3.5 rotate-90" />
            </span>
          </div>
          <!-- Bottom rail between the two column centres (gap-4 = 1rem × 2) -->
          <div class="absolute bottom-0 left-[calc((100%-2rem)/6)] right-[calc((100%-2rem)/6)] border-t-2 border-dashed border-primary/40" />
        </div>

        <div class="absolute bottom-0 left-1/2 z-10 flex -translate-x-1/2 translate-y-1/2 items-center gap-2 rounded-full border border-primary/30 bg-white px-4 py-2 text-sm font-bold text-primary shadow-soft">
          <AppIcon name="refresh" class="h-4 w-4 motion-safe:animate-[spin_8s_linear_infinite]" />
          {{ tx('Then scan again — the loop keeps going as monthly routine') }}
        </div>
      </div>
      <!-- Room under the badge so it does not clip the cream panel -->
      <div class="h-5" aria-hidden="true" />
    </div>

    <!-- Mobile: stacked vertical cycle -->
    <div class="space-y-3 md:hidden">
      <template v-for="(s, i) in steps" :key="s.num">
        <div
          class="flex flex-col rounded-2xl border-2 bg-white p-4 shadow-soft transition duration-500"
          :class="active === i ? 'border-primary shadow-pop' : 'border-border opacity-80'"
        >
          <div class="flex items-center gap-2.5">
            <span class="grid h-9 w-9 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">{{ s.num }}</span>
            <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold" :class="s.badge">
              <AppIcon :name="s.icon" class="h-3 w-3" />{{ tx(s.title) }}
            </span>
          </div>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(s.body) }}</p>
        </div>
        <div v-if="i < steps.length - 1" class="flex justify-center py-0.5" aria-hidden="true">
          <span class="grid h-7 w-7 place-items-center rounded-full bg-primary text-white">
            <AppIcon name="chevron" class="h-4 w-4" />
          </span>
        </div>
      </template>
      <div class="flex flex-col items-center gap-2 pt-1">
        <span class="grid h-7 w-7 place-items-center rounded-full bg-primary text-white" aria-hidden="true">
          <AppIcon name="chevron" class="h-4 w-4" />
        </span>
        <div class="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-white px-3.5 py-2 text-sm font-bold text-primary shadow-soft">
          <AppIcon name="refresh" class="h-4 w-4" />
          {{ tx('Then scan again — the loop keeps going as monthly routine') }}
        </div>
        <p class="text-xs font-semibold text-muted-foreground">{{ tx('Back to scan') }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: reduce) {
  .growth-loop :deep(svg) {
    animation: none !important;
  }
}
</style>
