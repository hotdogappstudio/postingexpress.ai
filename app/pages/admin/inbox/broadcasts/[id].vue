<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Broadcast — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const id = computed(() => String(route.params.id))
</script>

<template>
  <div>
    <NuxtLink to="/admin/inbox/broadcasts" class="mb-3 inline-flex items-center gap-1 text-sm font-bold text-muted-foreground hover:text-primary">
      <AppIcon name="chevron" class="h-4 w-4 rotate-90" />Broadcasts
    </NuxtLink>
    <AdminBroadcastEditor :id="id" :key="id" />
  </div>
</template>
