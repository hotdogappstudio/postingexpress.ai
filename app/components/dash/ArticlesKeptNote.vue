<script setup lang="ts">
/**
 * An article that exists stays readable, and can be copied, after AI Content is removed, and on a website AI
 * Content does not work on (decided by the owner on 29 December 2026). This line tells the customer where they
 * stand. It is a heads-up, not a failure: amber, never red.
 *
 * Only an account sold in separate plans can meet it (see usePlanCover): the pages show it where `useTabLock`
 * answers for the Content tab and the reason is not the person's seat.
 *
 * - `offer`: also the way to get the writer back, in the words of the lock card (ModuleOffer.vue). Left out where
 *   the lock card itself stands above the line.
 * - `jump`: the id of the part of the page where the article is copied or downloaded, for a link to it.
 */
defineProps<{ offer?: boolean; jump?: string }>()
const planCover = usePlanCover()
const name = computed(() => MODULES.content.name)
/** The account holds AI Content, and it does not work on the website being looked at. */
const onSite = computed(() => planCover.whyNot('content') === 'site')
const domain = computed(() => planCover.site.value?.domain ?? '')
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-articles-kept>
    <p class="flex min-w-0 flex-1 basis-64 items-start gap-2">
      <AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0" />
      <span v-if="onSite">{{ tx('Your articles for {domain} are still here to read and copy. To write, edit or publish articles for this website, choose it for {module} in Plan & billing, or move up a size.', { domain, module: name }) }}</span>
      <span v-else>{{ tx('Your articles are still here to read and copy. To write, edit or publish articles, add {module} to your plan.', { module: name }) }}</span>
    </p>
    <div v-if="jump || offer" class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
      <a v-if="jump" :href="`#${jump}`" class="font-bold underline">{{ tx('Copy or download') }}</a>
      <DashModuleOffer v-if="offer" module="content" class="font-bold underline" />
    </div>
  </div>
</template>
