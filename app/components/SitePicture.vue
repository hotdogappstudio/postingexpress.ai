<script setup lang="ts">
/**
 * One picture spot on a public page (see shared/utils/siteSlots.ts). It shows the picture staff chose for the spot
 * in the admin area (Website → Pages → Pictures), with the alt text it has in the library and smaller copies for
 * phones. When nothing was chosen it shows the original from the site's code, as WebP copies sized for the screen.
 *
 * Classes, `style` and `loading` given to this component end up on the picture itself. That only works while the
 * template below is nothing but the picture: no comment and no wrapper next to it.
 *
 * The fallback `src` is always the narrowest copy (or the original's phone WebP), so a slow phone does not start
 * downloading a 1280px or full-size file before `srcset` can choose.
 */
const props = withDefaults(defineProps<{
  /** The spot's id. */
  spot: string
  /** For an original that is a stock photo: how many pixels wide to ask for, and how tall compared to that. */
  width?: number
  ratio?: number
  /** Override the slot's alt text for the original. A library picture brings its own; if that is empty, the slot's alt is used. */
  alt?: string
  /** How wide the picture is on screen, for example "40px" or "(min-width: 640px) 50vw, 100vw". Helps pick the right copy. */
  sizes?: string
  /** Defaults to lazy: section photos sit below the first screen. */
  loading?: 'lazy' | 'eager'
}>(), { width: 600, ratio: 1, alt: '', sizes: '100vw', loading: 'lazy' })

const slot = siteSlot(props.spot)
const route = useRoute()
const pages = useSitePages()
const el = ref<HTMLImageElement>()
/** The library picture could not be loaded (it was renamed or removed a moment ago): the original is shown instead. */
const failed = ref(false)

const chosen = computed(() => (failed.value ? undefined : pages.value[cleanPagePath(route.path)]?.pictures?.[props.spot]))
const original = computed(() => (slot ? slotOriginalDisplayUrl(slot, props.width, props.ratio) : ''))
const srcset = computed(() => {
  if (chosen.value) return pictureSrcset(chosen.value) || undefined
  return (slot && slotOriginalSrcset(slot)) || undefined
})
/** Narrowest copy first for the fallback `src`; full URL only when there are no copies. */
const src = computed(() => {
  if (chosen.value?.copies.length) return chosen.value.copies[0]!.url
  if (chosen.value) return chosen.value.url
  return original.value
})
/** Library alt first, then a prop override, then the slot's description so originals are never blank. */
const shownAlt = computed(() => chosen.value?.alt || props.alt || slot?.alt || '')
const intrinsicWidth = computed(() => chosen.value?.copies[0]?.width ?? chosen.value?.width ?? undefined)
const intrinsicHeight = computed(() => {
  const w = intrinsicWidth.value
  const fullW = chosen.value?.width
  const fullH = chosen.value?.height
  if (w && fullW && fullH) return Math.round(fullH * (w / fullW))
  return undefined
})

// A picture that failed before the page became interactive did not tell us: look once.
onMounted(() => {
  if (chosen.value && el.value?.complete && !el.value.naturalWidth) failed.value = true
})
</script>

<template>
  <img
    ref="el"
    :src="src"
    :srcset="srcset"
    :sizes="srcset ? sizes : undefined"
    :width="intrinsicWidth"
    :height="intrinsicHeight"
    :alt="shownAlt"
    :loading="loading"
    decoding="async"
    @error="failed = true"
  />
</template>
