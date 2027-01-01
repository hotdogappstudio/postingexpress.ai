<script setup lang="ts">
// What came of pressing a button, shown in the same box as the button: on a long page nobody sees a message at the top.
defineProps<{ notice: string; error: string }>()
</script>

<template>
  <p v-if="error" role="alert" class="mt-3 max-w-md rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>
  <p v-else-if="notice" role="status" class="mt-3 max-w-md rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{{ notice }}</p>
</template>
