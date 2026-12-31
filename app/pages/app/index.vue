<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Home — PostingExpress.ai'), robots: 'noindex' })
</script>

<template>
  <!-- One box around both, so the page always has a single root for the change between pages. -->
  <div>
    <DashSeoHome v-if="SEO_FEATURES_LIVE" />
    <DashSocialHome v-else />
  </div>
</template>
