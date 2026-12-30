<script setup lang="ts">
/**
 * One customer review in a box: the stars, what they wrote, and at the bottom right their small round picture with
 * their name and job title. The home page shows it like this, with long reviews cut short (`clamp`). The Reviews
 * page puts the review's photos or video in the slot, between the words and the name.
 */
defineProps<{
  review: Pick<PublicReview, 'name' | 'role' | 'rating' | 'text' | 'translation' | 'avatar'>
  clamp?: boolean
}>()
</script>

<template>
  <figure class="flex flex-col rounded-3xl border border-border bg-cream p-6">
    <ReviewStars :rating="review.rating" />
    <blockquote class="mt-3 whitespace-pre-line break-words leading-relaxed" :class="clamp ? 'line-clamp-6' : ''">{{ review.text }}</blockquote>
    <p v-if="review.translation" class="mt-2 whitespace-pre-line break-words text-sm italic text-muted-foreground" :class="clamp ? 'line-clamp-3' : ''">“{{ review.translation }}”</p>
    <slot />
    <figcaption class="mt-auto flex items-center justify-end gap-3 pt-5 text-right">
      <div class="min-w-0">
        <p class="truncate text-sm font-bold">{{ review.name || tx('Your name') }}</p>
        <p v-if="review.role" class="truncate text-xs text-muted-foreground">{{ review.role }}</p>
      </div>
      <ReviewAvatar :name="review.name" :src="review.avatar" />
    </figcaption>
  </figure>
</template>
