<script setup lang="ts">
// A link written inside a Learn guide: [words](/learn/what-is-geo).
// A link to one of our public pages or to another guide keeps the reader in their language: in the Japanese guide
// it goes to /jp/learn/what-is-geo. Every other link (another website, /scan, /login) is left as it was written.
const props = defineProps<{ href?: string; target?: string }>()

const language = useAddressLanguage()
const href = computed(() => {
  const to = props.href ?? ''
  if (language.value === UI_LANGUAGE_DEFAULT || !to.startsWith('/') || to.startsWith('//')) return to
  const page = cleanPagePath(to)
  return sitePage(page) || isGuidePath(page) ? pathInLanguage(to, language.value) : to
})
</script>

<template>
  <NuxtLink :href="href" :target="target"><slot /></NuxtLink>
</template>
