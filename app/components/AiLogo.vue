<script setup lang="ts">
import type { AiBrandLogo } from '~/utils/aiBrandLogos'

/**
 * The logo of one AI assistant, as tall as `--logo-h` (set by whoever shows it) times the logo's own `scale`.
 * Most logos have the name in the picture. One that is the mark alone (`mark`, see aiBrandLogos.ts) gets its name
 * written beside it, so it reads like the others.
 *
 * - name: the assistant's name (a brand name: not translated).
 * - lazy: load the picture only when it comes near. Without it the picture loads with the page, after what matters more.
 */
defineProps<{ name: string; logo: AiBrandLogo; lazy?: boolean }>()
</script>

<template>
  <img
    v-if="!logo.mark"
    :src="logo.src"
    :alt="name"
    :width="logo.width"
    :height="logo.height"
    :loading="lazy ? 'lazy' : undefined"
    :fetchpriority="lazy ? undefined : 'low'"
    decoding="async"
    class="w-auto min-w-0 max-w-full object-contain"
    :style="{ height: `calc(var(--logo-h) * ${logo.scale})` }"
  >
  <span v-else class="inline-flex min-w-0 items-center gap-[0.3em] font-extrabold leading-none tracking-tight text-zinc-950" :style="{ fontSize: 'calc(var(--logo-h) * 0.72)' }">
    <img
      :src="logo.src"
      alt=""
      :width="logo.width"
      :height="logo.height"
      :loading="lazy ? 'lazy' : undefined"
      :fetchpriority="lazy ? undefined : 'low'"
      decoding="async"
      class="w-auto shrink-0"
      :style="{ height: `calc(var(--logo-h) * ${logo.scale})` }"
    >{{ name }}
  </span>
</template>
