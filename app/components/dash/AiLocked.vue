<script setup lang="ts">
// Shown instead of AI mentions when this locked report has no AI answers: an older trial pre-scan, or a quick refresh.
// A trial full scan does ask the assistants; that report shows the answers, with about half of them blurred.
defineProps<{ busy?: boolean; action?: string }>()
const emit = defineEmits<{ subscribe: [] }>()

const tiles = [
  { label: phrase('AI mentions'), text: phrase('How often the AI assistants you choose (ChatGPT, Gemini, Perplexity, DeepSeek, Claude, Meta AI, Grok) recommend you') },
  { label: phrase('Share of voice'), text: phrase('How you compare with your competitors in AI answers') },
  { label: phrase('Cited and sentiment'), text: phrase('Whether AI links to your website, and what it says about you') }
]
</script>

<template>
  <div class="rounded-2xl border border-violet-200 bg-secondary/60 p-4">
    <p class="flex items-center gap-2 text-sm font-extrabold"><AppIcon name="lock" class="h-4 w-4 text-primary" />{{ tx('This scan did not ask the AI assistants') }}</p>
    <p class="mt-1 text-sm text-muted-foreground">{{ tx('This scan read your website and Google data. It did not ask the AI assistants. Your trial full scan does ask them, and about 50% of each report section is readable until your first payment. It measures:') }}</p>
    <ul class="mt-3 grid gap-2 sm:grid-cols-3">
      <li v-for="t in tiles" :key="t.label" class="rounded-xl bg-white/80 p-3">
        <p class="text-xs font-extrabold">{{ tx(t.label) }}</p>
        <span class="mt-2 block h-3 w-16 rounded bg-zinc-200 blur-[2px]" aria-hidden="true" />
        <p class="mt-2 text-[11px] leading-snug text-muted-foreground">{{ tx(t.text) }}</p>
      </li>
    </ul>
    <button type="button" :disabled="busy" class="mt-4 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="emit('subscribe')">{{ busy ? tx('Subscribing…') : action || tx('Subscribe to measure it') }}</button>
  </div>
</template>
