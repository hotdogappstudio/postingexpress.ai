<script setup lang="ts">
/**
 * The three parts of the Website section, shown at the top of each of them.
 * `active`: for a screen that belongs to one of the parts but has an address of its own (the text of one page
 * belongs to Pages), the address of the tab to show as the open one.
 */
defineProps<{ active?: string }>()
const tabs: { to: string; label: string; icon: string; part: keyof AdminWebsiteWaiting }[] = [
  { to: '/admin/website/files', label: 'Files', icon: 'image', part: 'files' },
  { to: '/admin/website/pages', label: 'Pages', icon: 'file', part: 'pages' },
  { to: '/admin/website/reviews', label: 'Reviews', icon: 'star', part: 'reviews' }
]
// A number bubble on each tab that has work waiting: pictures without alt text, drafts that are not published,
// reviews to approve. Together they are the bubble next to "Website" in the menu (see useWebsiteWaiting).
const { waiting } = useWebsiteWaiting()
</script>

<template>
  <nav class="mb-6 flex gap-1 border-b border-border" aria-label="Website">
    <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to" class="-mb-px inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground"
      :class="active === t.to ? '!border-primary !text-primary' : ''" active-class="!border-primary !text-primary">
      <AppIcon :name="t.icon" class="h-4 w-4" />{{ t.label }}
      <span v-if="waiting[t.part] > 0" class="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-extrabold tabular-nums text-white" :title="websiteWaitingText(t.part, waiting[t.part])">
        <span aria-hidden="true">{{ waiting[t.part] > 99 ? '99+' : waiting[t.part] }}</span>
        <span class="sr-only">, {{ websiteWaitingText(t.part, waiting[t.part]) }}</span>
      </span>
    </NuxtLink>
  </nav>
</template>
