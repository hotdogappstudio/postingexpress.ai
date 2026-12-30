<script setup lang="ts">
/** The frame every admin table shares: scrolls sideways on small screens, and says so when it is loading or empty. */
defineProps<{ loading?: boolean; empty?: boolean; emptyText?: string; error?: string | null }>()
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-border bg-white">
    <div class="overflow-x-auto">
      <table class="admin-table w-full text-left text-sm" :class="loading && !empty ? 'opacity-60' : ''">
        <thead><slot name="head" /></thead>
        <tbody v-if="!error"><slot /></tbody>
      </table>
    </div>
    <p v-if="error" role="alert" class="px-4 py-10 text-center text-sm font-semibold text-rose-700">{{ error }}</p>
    <p v-else-if="empty" class="px-4 py-10 text-center text-sm text-muted-foreground">{{ loading ? 'Loading…' : emptyText ?? 'Nothing to show.' }}</p>
  </div>
</template>

<style>
.admin-table th { padding: .65rem 1rem; white-space: nowrap; font-size: .7rem; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: hsl(var(--muted-foreground)); background: hsl(var(--muted) / .45); border-bottom: 1px solid hsl(var(--border)); }
.admin-table td { padding: .7rem 1rem; vertical-align: middle; }
.admin-table tbody tr + tr td { border-top: 1px solid hsl(var(--border)); }
.admin-table tbody tr:hover td { background: hsl(var(--muted) / .25); }
.admin-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
