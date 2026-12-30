<script setup lang="ts">
/**
 * The small round picture of the person who wrote a review. Someone without a picture gets a coloured bubble with
 * their initials; the same name always gets the same colour.
 */
const props = withDefaults(defineProps<{ name: string; src?: string | null; size?: 'sm' | 'md' | 'lg' }>(), { src: null, size: 'md' })

const COLORS = ['bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-800', 'bg-sky-100 text-sky-700', 'bg-violet-100 text-violet-700', 'bg-emerald-100 text-emerald-700', 'bg-pink-100 text-pink-700']
const SIZES = { sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-20 w-20 text-2xl' }
/** Intrinsic pixel size shown to the browser (matches the CSS box; files are encoded at REVIEW_LIMITS.avatarSide). */
const DIMS = { sm: 36, md: 44, lg: 80 } as const

// A picture that cannot be loaded gives way to the initials instead of a broken-image sign.
const broken = ref(false)
watch(() => props.src, () => { broken.value = false })
</script>

<template>
  <img v-if="src && !broken" :src="src" alt="" :width="DIMS[size]" :height="DIMS[size]" loading="lazy" decoding="async" class="shrink-0 rounded-full object-cover" :class="SIZES[size]" @error="broken = true" />
  <span v-else class="grid shrink-0 select-none place-items-center rounded-full font-extrabold" :class="[SIZES[size], COLORS[reviewColorIndex(name, COLORS.length)]]" aria-hidden="true">{{ reviewInitials(name) }}</span>
</template>
