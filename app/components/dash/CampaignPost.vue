<script setup lang="ts">
// One post of a campaign: its text, what is wrong with it, what can be done with it, and its OK and its day
// (PostPlan.vue). Nothing is sent from here.
const props = defineProps<{
  post: CampaignPost
  /** The market it is for: the network stands on the tab. */
  title: string
  campaign: Campaign
  base: string
  mayPost: boolean
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const emit = defineEmits<{ typed: [is: boolean] }>()
const at = computed(() => `${props.base}/posts/${props.post.id}`)
const name = computed(() => postNetworkName(props.post.network))
const limit = computed(() => socialNetwork(props.post.network).limit)

const text = ref(props.post.text)
const dirty = computed(() => text.value !== props.post.text)
watch(dirty, is => emit('typed', is))
onBeforeUnmount(() => emit('typed', false))
// A new version from the server is shown, unless the person is typing.
watch(() => props.post.text, (now, before) => { if (text.value === before) text.value = now })

const length = computed(() => socialLength(props.post.network, text.value))
const now = useNow()
const checks = computed(() => [...offerChecks(props.post, props.campaign.offer, now.value, tx), ...checkPost(props.post.network, text.value, props.campaign.rules, tx)])
const picture = computed(() => pictureFor(props.campaign, props.post.network))
const noPicture = computed(() => props.post.network === 'instagram' && !picture.value)
const stops = computed(() => approvalStops(props.post.network, checks.value, !!picture.value, tx))
/** What was only something to look at is settled by the OK, until the text changes. */
const shownChecks = computed(() => checks.value.filter(c => c.stop || dirty.value || !props.post.approvedAt))
/** A post that is out stays as it was. */
const mayChange = computed(() => props.mayPost && !props.post.postedAt)

const job = computed(() => props.campaign.ai.jobs.posts)
const rewriting = computed(() => job.value?.status === 'running' && job.value.post === props.post.id)

async function save() {
  const parsed = postTextSchema.safeParse({ text: text.value })
  if (!parsed.success) return props.run(props.post.id, () => Promise.reject(new UploadProblem(tx(parsed.error.issues[0]!.message))), '')
  if (await props.run(props.post.id, () => $fetch(at.value, { method: 'PATCH', body: parsed.data }), tx('The post was saved.'))) text.value = props.post.text
}
const remove = () => { if (confirm(tx('Delete this post? This cannot be undone.'))) return props.run(props.post.id, () => $fetch(at.value, { method: 'DELETE' }), tx('The post was deleted.')) }

const wish = reactive({ open: false, text: '' })
async function rewrite(tweak: PostTweak | null = null) {
  if (await props.run(props.post.id, () => $fetch(`${at.value}/rewrite`, { method: 'POST', body: { wish: wish.text, tweak } }), '')) Object.assign(wish, { open: false, text: '' })
}

const copied = ref(false)
const copyFailed = ref(false)
async function copy() {
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(text.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch { copyFailed.value = true }
}
const quick = 'inline-flex h-8 items-center rounded-full border border-border bg-white px-3 text-xs font-semibold hover:border-primary hover:text-primary disabled:opacity-60'
const small = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
</script>

<template>
  <article class="flex flex-col rounded-2xl border border-border bg-white p-4">
    <header class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-bold">{{ title }} <span v-if="post.promotes" class="ml-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[11px] font-bold text-amber-900">{{ tx('Promotional') }}</span></h3>
      <span class="text-xs tabular-nums" :class="length > limit ? 'font-bold text-rose-600' : 'text-muted-foreground'">{{ length.toLocaleString(uiTag()) }} / {{ limit.toLocaleString(uiTag()) }}</span>
    </header>

    <p v-if="rewriting" class="my-6 flex items-center gap-3 text-sm text-muted-foreground"><span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />{{ tx('Writing this post again…') }}</p>
    <textarea v-else-if="mayChange" v-model="text" rows="8" maxlength="5000" :lang="post.language" :aria-label="tx('Post for {network}', { network: name })" :disabled="!!busy" class="mt-2 w-full flex-1 rounded-xl border border-border bg-cream/50 px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-primary disabled:opacity-70" />
    <p v-else :lang="post.language" class="mt-2 flex-1 whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">{{ post.text }}</p>

    <ul v-if="!post.postedAt && (shownChecks.length || (post.doubt && !dirty && !post.approvedAt) || noPicture || (dirty && post.approvedAt))" class="mt-2 space-y-1 text-xs [overflow-wrap:anywhere]">
      <li v-for="c in shownChecks" :key="c.text" :class="c.stop ? 'font-semibold text-rose-600' : 'text-amber-800'">{{ c.text }}</li>
      <li v-if="noPicture" class="text-amber-800">{{ tx('Instagram needs a picture. Add one in part 3.') }}</li>
      <li v-if="dirty && post.approvedAt" class="text-amber-800">{{ tx('A changed post needs an OK again.') }}</li>
      <li v-if="post.doubt && !dirty && !post.approvedAt" class="text-amber-800">{{ doubtText(post.doubt, tx) }}</li>
    </ul>
    <p v-if="copyFailed" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ tx('Your browser did not allow copying. Select the text and copy it yourself.') }}</p>

    <form v-if="wish.open" class="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 p-3" novalidate @submit.prevent="rewrite()">
      <div role="group" :aria-label="tx('Tone')" class="flex w-full flex-wrap items-center gap-1.5"><span class="mr-1 text-xs font-bold text-muted-foreground">{{ tx('Tone') }}</span>
        <button v-for="t in POST_TONES" :key="t.id" type="button" :disabled="!!busy" :class="quick" @click="rewrite(t.id)">{{ tx(t.label) }}</button></div>
      <div role="group" :aria-label="tx('Hashtags')" class="flex w-full flex-wrap items-center gap-1.5"><span class="mr-1 text-xs font-bold text-muted-foreground">{{ tx('Hashtags') }}</span>
        <button type="button" :disabled="!!busy" :class="quick" @click="rewrite('hashtags')">{{ tx('Other hashtags, same text') }}</button></div>
      <input v-model="wish.text" type="text" maxlength="300" :disabled="!!busy" :placeholder="tx('Or say what should change')" :aria-label="tx('What should change?')" class="h-10 min-w-0 flex-1 basis-48 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary">
      <button type="submit" :disabled="!!busy" class="inline-flex h-10 items-center rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60">{{ tx('Write again') }}</button>
      <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="wish.open = false">{{ tx('Cancel') }}</button>
      <p class="w-full text-xs text-muted-foreground">{{ tx('Each change counts as one post. {left} left this month.', { left: campaign.ai.left.posts }) }}</p>
    </form>

    <footer v-if="!rewriting" class="my-3 flex flex-wrap items-center gap-1">
      <template v-if="mayChange && dirty">
        <button type="button" :disabled="!!busy" class="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60" @click="save">{{ busy === post.id ? tx('Saving…') : tx('Save') }}</button>
        <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="text = post.text">{{ tx('Undo') }}</button>
      </template>
      <template v-else>
        <button type="button" :class="small" @click="copy"><AppIcon :name="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied ? tx('Copied') : tx('Copy') }}</button>
        <button v-if="mayChange && campaign.ai.ready && !wish.open" type="button" :disabled="!!busy || job?.status === 'running' || !campaign.ai.left.posts" :class="small" @click="wish.open = true"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Write again') }}</button>
        <button v-if="mayPost" type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="remove">{{ tx('Delete') }}</button>
      </template>
    </footer>
    <DashPostPlan v-if="!rewriting && !dirty && !campaign.brand.archived" :post="post" :stops="stops" :busy="busy" :run="run" />
  </article>
</template>
