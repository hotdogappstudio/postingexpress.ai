<script setup lang="ts">
// Shown at the top of Home, and above the setup guide, while the account is on the 7-day trial.
const { account } = useAuth()
const show = computed(() => account.value?.status === 'trialing' && account.value.access === 'full')
// A trial of one module is told what that module's trial holds: the scans are SEO & GEO Scan's, the articles are
// AI Content's. A trial that holds both (every plan sold before the modules does) reads what it always read.
const noScan = computed(() => account.value?.modules.scan === null)
const noContent = computed(() => account.value?.modules.content === null)
</script>

<template>
  <div v-if="show" class="mb-6 rounded-2xl border border-primary/20 bg-secondary px-4 py-3.5 text-sm leading-relaxed text-foreground">
    <TextParts v-if="noScan" :text="tx('Welcome to your 7-day PostingExpress.ai trial. During the trial you get 3 AI articles. We are not charging you yet. Your monthly articles start with your first payment, when the trial ends. If you need more information, {contact}.')">
      <template #contact><NuxtLinkLocale to="/contact" class="font-bold text-primary underline">{{ tx('contact us') }}</NuxtLinkLocale></template>
    </TextParts>
    <TextParts v-else :text="noContent
      ? tx('Welcome to your 7-day PostingExpress.ai trial. During the trial you get 1 full scan and 1 quick refresh. We are not charging you yet, so each report shows about half of every section. The full report opens with your first payment, when the trial ends. {subscribe} If you need more information, {contact}.')
      : tx('Welcome to your 7-day PostingExpress.ai trial. During the trial you get 1 full scan, 1 quick refresh, and 3 AI articles. We are not charging you yet, so each report shows about half of every section. The full report opens with your first payment, when the trial ends. {subscribe} If you need more information, {contact}.')">
      <template #subscribe><NuxtLink to="/app/billing" class="font-bold text-primary underline">{{ tx('You can also pay now to open it today.') }}</NuxtLink></template>
      <template #contact><NuxtLinkLocale to="/contact" class="font-bold text-primary underline">{{ tx('contact us') }}</NuxtLinkLocale></template>
    </TextParts>
  </div>
</template>
