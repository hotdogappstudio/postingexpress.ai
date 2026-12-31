<script setup lang="ts">
// One finished post outside its campaign's page: everything a person needs to read it, approve it, and post it by
// hand (copy the text, save the picture). The text is changed on the campaign's page.
const props = defineProps<{
  post: PlannedPost
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
  /** Leaves out the campaign's name, where it stands above already. */
  bare?: boolean
}>()
const stops = computed(() => approvalStops(props.post.network, props.post.checks, !!props.post.picture, tx))
/** What was only something to look at is settled by the OK. */
const checks = computed(() => props.post.checks.filter(c => c.stop || !props.post.approvedAt))
/** A picture is missing: the only reason that is not in the list of checks. */
const more = computed(() => stops.value.filter(s => !props.post.checks.some(c => c.text === s)))
/** The same picture, but the browser saves it instead of showing it. */
const pictureFile = computed(() => props.post.picture ? `${props.post.picture.url}&download=${encodeURIComponent(`${props.post.network}.jpg`)}` : '')

const copied = ref(false)
const copyFailed = ref(false)
async function copy() {
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(props.post.text)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch { copyFailed.value = true }
}
const small = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
</script>

<template>
  <article class="flex flex-col rounded-2xl border border-border bg-white p-4">
    <header class="flex items-start gap-3">
      <img v-if="post.picture" :src="post.picture.url" alt="" loading="lazy" class="h-14 w-14 shrink-0 rounded-xl bg-muted object-cover">
      <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <h3 class="text-sm font-bold">{{ postNetworkName(post.network) }}</h3>
        <p class="mt-0.5 text-xs text-muted-foreground">{{ countryLabel(post.country) }} · {{ marketLanguageName(post.language) }}</p>
        <NuxtLink v-if="!bare" :to="`/app/campaigns/${post.campaignId}`" class="mt-0.5 block text-xs font-semibold text-primary hover:underline">{{ post.brand }} · {{ post.campaign }}</NuxtLink>
      </div>
    </header>

    <p :lang="post.language" class="mt-3 flex-1 whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">{{ post.text }}</p>

    <ul v-if="!post.postedAt && (checks.length || more.length || (post.doubt && !post.approvedAt))" class="mt-3 space-y-1 text-xs [overflow-wrap:anywhere]">
      <li v-for="c in checks" :key="c.text" :class="c.stop ? 'font-semibold text-rose-600' : 'text-amber-800'">{{ c.text }}</li>
      <li v-for="m in more" :key="m" class="text-amber-800">{{ m }}</li>
      <li v-if="post.doubt && !post.approvedAt" class="text-amber-800">{{ tx('The AI asks you to check: {text}', { text: post.doubt }) }}</li>
    </ul>
    <p v-if="copyFailed" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ tx('Your browser did not allow copying. Select the text and copy it yourself.') }}</p>

    <div class="my-3 flex flex-wrap items-center gap-1">
      <button type="button" :class="small" @click="copy"><AppIcon :name="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied ? tx('Copied') : tx('Copy the text') }}</button>
      <a v-if="pictureFile" :href="pictureFile" :class="small"><AppIcon name="download" class="h-3.5 w-3.5" />{{ tx('Save the picture') }}</a>
      <NuxtLink :to="`/app/campaigns/${post.campaignId}`" :class="small"><AppIcon name="pen" class="h-3.5 w-3.5" />{{ tx('Change') }}</NuxtLink>
    </div>
    <DashPostPlan :post="post" :stops="stops" :busy="busy" :run="run" />
  </article>
</template>
