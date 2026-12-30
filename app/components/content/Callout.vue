<script setup lang="ts">
const props = withDefaults(defineProps<{ type?: 'tip' | 'warning' | 'example' | 'definition'; title?: string }>(), { type: 'tip' })

const styles = {
  tip: { box: 'bg-accent text-accent-foreground', label: phrase('Tip') },
  warning: { box: 'bg-rose-50 text-rose-900', label: phrase('Watch out') },
  example: { box: 'bg-secondary text-secondary-foreground', label: phrase('Example') },
  definition: { box: 'bg-secondary text-secondary-foreground', label: phrase('Definition') }
}
const s = computed(() => styles[props.type])
</script>

<template>
  <aside class="not-prose callout my-6 rounded-2xl px-5 py-4 text-sm leading-relaxed sm:text-[15px]" :class="s.box">
    <p class="text-xs font-extrabold uppercase tracking-wider opacity-80">{{ title || tx(s.label) }}</p>
    <div class="mt-1.5 [&_a]:font-semibold [&_a]:underline [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_p:first-child]:mt-0 [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5"><slot /></div>
  </aside>
</template>
