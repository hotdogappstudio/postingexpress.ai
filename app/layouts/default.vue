<script setup lang="ts">
const { account } = useAuth()
const route = useRoute()
// A visitor who did a free check and has not started a trial: the trial button follows them from page to page.
const trialBar = useTrialBar()
// Signing up, logging in and paying: no links to other pages are offered there.
const busyPage = computed(() => isSignupPath(route.path))
// The home page ends with its own dark box, so the four cards are left out there.
const homePage = computed(() => cleanPagePath(pathWithoutLanguage(route.path)) === '/')
</script>

<template>
  <div class="site-shell font-sans antialiased">
    <LazyBillingBanner v-if="account?.access === 'grace'" />
    <AppHeader />
    <slot />
    <NextPages v-if="!busyPage && !homePage" />
    <AppFooter />
    <TrialBar v-if="trialBar.show.value" :to="trialBar.link.value" />
    <!-- Only shown to a member of staff who is looking at a draft of the page's text. -->
    <SitePreviewBar />
    <!-- Snow, while the Christmas promotion is on (shared/utils/xmas.ts). It draws nothing after that. -->
    <SnowFall />
  </div>
</template>

<style>
/* Room under the footer for the trial bar (TrialBar.vue) wherever one is on the page, so it never covers the last
   lines of the footer. A bar that is for phones only needs no room on wider screens. */
.site-shell:has(.trial-bar) { padding-bottom: 6rem; }
@media (min-width: 640px) {
  .site-shell:has(.trial-bar-phone) { padding-bottom: 0; }
}
</style>
