<script setup lang="ts">
// A platform's own logo in a small square tile (see app/utils/platformLogos.ts). The card beside it already says the
// platform's name, so the picture has no description of its own. The caller gives the tile its size and corners:
//   <PlatformLogo platform="shopify" class="h-10 w-10 rounded-2xl" />
const props = defineProps<{ platform: BlogPlatform }>()
const logo = computed(() => PLATFORM_LOGOS[props.platform])
</script>

<template>
  <span class="grid shrink-0 place-items-center overflow-hidden" :class="logo.fill ? '' : 'border border-border bg-white p-1'">
    <img :src="logo.src" alt="" class="h-full w-full object-contain" decoding="async">
  </span>
</template>
