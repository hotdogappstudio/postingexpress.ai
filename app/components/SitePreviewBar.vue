<script setup lang="ts">
/**
 * A bar at the bottom of a public page while a member of staff is looking at a draft of its text (the Preview
 * button in the admin area, Website → Pages → Text). Visitors never see it: the draft is only handed to a staff login
 * (see the `site-content` route middleware).
 */
const route = useRoute()
const pages = useSitePages()
const path = computed(() => cleanPagePath(route.path))
const preview = computed(() => !!pages.value[path.value]?.preview)

useHead(() => (preview.value ? { meta: [{ name: 'robots', content: 'noindex, nofollow' }] } : {}))
</script>

<template>
  <aside v-if="preview" class="fixed inset-x-0 bottom-0 z-[70] border-t-2 border-amber-400 bg-amber-100 px-4 py-2.5 text-sm text-zinc-900 shadow-pop" aria-label="Preview">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <p><b>Preview.</b> This is the page with your draft. Visitors still see the published text.</p>
      <p class="flex gap-4 font-bold">
        <a :href="`/admin/website/text?path=${encodeURIComponent(pathWithoutLanguage(path))}`" class="underline underline-offset-2 hover:text-primary">Back to the text form</a>
        <a :href="path" class="underline underline-offset-2 hover:text-primary">See the published page</a>
      </p>
    </div>
  </aside>
</template>
