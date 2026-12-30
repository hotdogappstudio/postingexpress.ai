<script setup lang="ts">
/**
 * The two parts of the Inbox, shown at the top of each of them: the questions customers send, and the broadcast
 * emails staff send to every registered user. Each part has its own permission, so a person only sees the tabs
 * they may open, and no tabs at all when they have just one.
 */
const { can } = useStaff()
const tabs = computed(() => [
  { to: '/admin/inbox', label: 'Questions', icon: 'chat', need: 'inbox.view' as const, exact: true },
  { to: '/admin/inbox/broadcasts', label: 'Broadcasts', icon: 'megaphone', need: 'broadcast.send' as const, exact: false }
].filter(t => can(t.need)))
</script>

<template>
  <nav v-if="tabs.length > 1" class="mb-6 flex gap-1 border-b border-border" aria-label="Inbox">
    <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to" class="-mb-px inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground"
      :active-class="t.exact ? '' : '!border-primary !text-primary'" :exact-active-class="t.exact ? '!border-primary !text-primary' : ''">
      <AppIcon :name="t.icon" class="h-4 w-4" />{{ t.label }}
    </NuxtLink>
  </nav>
</template>
