<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Broadcasts — PostingExpress.ai Admin', robots: 'noindex, nofollow' })
</script>

<template>
  <div>
    <AdminPageHeader title="Inbox" description="Broadcasts: one email to every registered user, such as a seasonal greeting. Each person gets it in the language they use the website in. Suspended accounts and people who unsubscribed are left out." />
    <AdminInboxTabs />
    <AdminBroadcastList />
  </div>
</template>
