<script setup lang="ts">
/** The parts of the Subscriptions section, shown at the top of each of them. */
const tabs = [
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: 'card' },
  { to: '/admin/subscriptions/analysis', label: 'Analysis', icon: 'chart' },
  // The move from the plans sold before the modules to the modules: the notice email and the switches.
  { to: '/admin/subscriptions/switch', label: 'Switch offer', icon: 'refresh' },
  // "Help me choose my plan": what the survey suggested, against what the customer took.
  { to: '/admin/subscriptions/survey', label: 'Plan survey', icon: 'help' },
  // The data of accounts whose plan ended 90 days ago: a list to read. Nothing on it removes anything.
  { to: '/admin/subscriptions/removal', label: 'Data removal', icon: 'trash' }
]
</script>

<template>
  <nav class="mb-6 flex gap-1 border-b border-border" aria-label="Subscriptions">
    <!-- Exact: the list's address is also the start of the Analysis address. -->
    <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to" class="-mb-px inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground"
      exact-active-class="!border-primary !text-primary">
      <AppIcon :name="t.icon" class="h-4 w-4" />{{ t.label }}
    </NuxtLink>
  </nav>
</template>
