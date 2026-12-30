<script setup lang="ts">
/**
 * The video of a review. Until the visitor presses play only a still picture is on the page: the video file is not
 * fetched at all, and for a YouTube or Vimeo video their player is not loaded. So a page full of video reviews is
 * as light as a page of pictures.
 */
const props = defineProps<{ video: ReviewVideo; name: string }>()
const playing = ref(false)
// Another video (the form shows the one just chosen) starts as a still picture again.
watch(() => [props.video.url, props.video.embed], () => { playing.value = false })
</script>

<template>
  <div class="relative aspect-video overflow-hidden rounded-2xl bg-zinc-900">
    <template v-if="playing">
      <video v-if="video.url" :src="video.url" :poster="video.poster ?? undefined" controls autoplay playsinline preload="none" class="h-full w-full bg-black object-contain"></video>
      <iframe v-else-if="video.embed" :src="video.embed" :title="name ? tx('Video review by {name}', { name }) : tx('Video review')" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" class="h-full w-full border-0"></iframe>
    </template>
    <button v-else type="button" class="group absolute inset-0 h-full w-full" :aria-label="name ? tx('Play the video review by {name}', { name }) : tx('Play the video review')" @click="playing = true">
      <img v-if="video.poster" :src="video.poster" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="absolute inset-0 h-full w-full object-contain" />
      <span class="absolute inset-0 bg-black/15 transition group-hover:bg-black/5"></span>
      <span class="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-primary shadow-lg transition group-hover:scale-110">
        <AppIcon name="play" class="ml-0.5 h-6 w-6" filled />
      </span>
      <span v-if="video.seconds" class="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">{{ videoLengthText(video.seconds) }}</span>
      <span v-else-if="video.site" class="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">{{ video.site === 'youtube' ? 'YouTube' : 'Vimeo' }}</span>
    </button>
  </div>
</template>
