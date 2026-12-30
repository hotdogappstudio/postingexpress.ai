<script setup lang="ts">
// The red note next to every button that connects Search Console or Analytics, while Google is still reviewing the
// app for those permissions. Once Google approves it, set this to false: the note then disappears everywhere.
const WAITING_FOR_GOOGLE = true
</script>

<template>
  <p v-if="WAITING_FOR_GOOGLE" role="note" class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold leading-relaxed text-rose-600">
    {{ tx('We\'re waiting for Google to approve our app under its updated policy. We\'ll email you as soon as it\'s approved.') }}
  </p>
</template>
