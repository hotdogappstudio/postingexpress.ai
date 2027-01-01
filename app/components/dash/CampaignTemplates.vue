<script setup lang="ts">
// The templates on the Campaigns page (pages/app/campaigns/index.vue): start a new campaign from one, or delete it.
const props = defineProps<{ templates: CampaignTemplate[]; mayPost: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const open = ref('')
const busy = ref(false)
const error = ref('')
const form = reactive({ brief: '', link: '', posts: false })
function start(t: CampaignTemplate) {
  Object.assign(form, { brief: t.brief, link: t.link ?? '', posts: false })
  error.value = ''
  open.value = t.id
}
async function attempt(fn: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try { await fn() } catch (err) { error.value = uploadProblemText(err) } finally { busy.value = false }
}
async function use(t: CampaignTemplate) {
  const parsed = useTemplateSchema.safeParse(form)
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  await attempt(async () => {
    const { id } = await $fetch<{ id: string }>(`/api/campaigns/templates/${t.id}/use`, { method: 'POST', body: form })
    await navigateTo(`/app/campaigns/${id}`)
  })
}
async function remove(t: CampaignTemplate) {
  if (!confirm(tx('Delete this template? Campaigns you made from it stay.'))) return
  await attempt(async () => { await $fetch(`/api/campaigns/templates/${t.id}`, { method: 'DELETE' }); open.value = ''; emit('changed') })
}
const details = (t: CampaignTemplate) => [t.brandName, t.networks.map(postNetworkName).join(', ')].filter(Boolean).join(' · ')

const field = 'mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 text-sm outline-none focus:border-primary'
const label = 'text-xs font-bold text-muted-foreground'
</script>

<template>
  <DashCard :title="tx('Your templates')" :subtitle="tx('Campaigns you want to use again.')">
    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>
    <ul class="divide-y divide-border">
      <li v-for="t in props.templates" :key="t.id" class="py-3 first:pt-0 last:pb-0">
        <div class="flex flex-wrap items-center gap-3">
          <img v-if="t.pictureUrl" :src="t.pictureUrl" alt="" loading="lazy" class="h-14 w-14 shrink-0 rounded-xl bg-muted object-cover">
          <span v-else class="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><AppIcon name="image" class="h-5 w-5" /></span>
          <div class="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
            <h3 class="text-sm font-bold">{{ t.title }}</h3>
            <p class="mt-0.5 text-xs text-muted-foreground">{{ details(t) }}</p>
          </div>
          <div v-if="mayPost && open !== t.id" class="flex gap-1">
            <button type="button" :disabled="busy" class="inline-flex h-9 items-center rounded-full border border-border bg-white px-4 text-xs font-bold hover:border-primary hover:text-primary disabled:opacity-60" @click="start(t)">{{ tx('Use it') }}</button>
            <button type="button" :disabled="busy" class="inline-flex h-9 items-center rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted disabled:opacity-60" @click="remove(t)">{{ tx('Delete') }}</button>
          </div>
        </div>
        <form v-if="open === t.id" class="mt-3 max-w-xl space-y-4 rounded-2xl bg-muted/40 p-4" novalidate @submit.prevent="use(t)">
          <label class="block"><span :class="label">{{ tx('What do you want to post about this time?') }}</span>
            <textarea v-model="form.brief" rows="4" :maxlength="MAX_CAMPAIGN_BRIEF" :disabled="busy" :class="field" class="py-2.5" /></label>
          <label class="block"><span :class="label">{{ tx('Link to put in the posts') }} {{ tx('(optional)') }}</span>
            <input v-model="form.link" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" :disabled="busy" placeholder="yourshop.com/product" :class="field" class="h-11"></label>
          <label v-if="t.posts" class="flex items-start gap-2.5 text-sm"><input v-model="form.posts" type="checkbox" :disabled="busy" class="mt-0.5 h-4 w-4 shrink-0 accent-primary"><span><span class="font-semibold">{{ t.posts === 1 ? tx('Copy the post too') : tx('Copy the {count} posts too', { count: t.posts }) }}</span><span class="block text-xs text-muted-foreground">{{ tx('Without this, new posts are written. Copied posts need a new OK.') }}</span></span></label>
          <p class="text-xs text-muted-foreground">{{ tx('The pictures, the product report and the idea come along. The days do not.') }}</p>
          <p v-if="t.promotional" class="text-xs text-amber-800">{{ tx('This one is promotional. Confirm the offer again for the new campaign.') }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="submit" :disabled="busy" class="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">{{ busy ? tx('Saving…') : tx('Start the campaign') }}</button>
            <button type="button" :disabled="busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="open = ''">{{ tx('Cancel') }}</button>
          </div>
        </form>
      </li>
    </ul>
  </DashCard>
</template>
