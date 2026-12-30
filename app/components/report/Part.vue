<script setup lang="ts">
/**
 * One of the five parts of the report (REPORT_PARTS): its heading (ReportPartHeading), and under it the boxes of
 * that part. A link to #its-id opens every folded box inside it (see DashCard).
 */
defineProps<{ id: ReportPartId; title: string }>()
</script>

<template>
  <section :id="id" class="mt-8 scroll-mt-28">
    <ReportPartHeading :id="id" :title="title" class="px-1">
      <template #badge><slot name="badge" /></template>
      <template #action><slot name="action" /></template>
    </ReportPartHeading>
    <slot />
  </section>
</template>
