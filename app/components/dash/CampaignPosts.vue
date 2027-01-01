<script setup lang="ts">
// The finished posts of a campaign (pages/app/campaigns/[id].vue), one tab for each network: its picture, and its
// posts for every market. A tab that is not open stays alive, so nothing typed in it is lost.
const props = defineProps<{
  campaign: Campaign
  base: string
  mayPost: boolean
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const emit = defineEmits<{ typed: [is: boolean]; fail: [text: string] }>()
const { can } = useCan()
const now = useNow()

/** Posts that are being typed in, by their id. */
const typed = reactive(new Set<string>())
function onTyped(post: string, is: boolean) {
  if (is) typed.add(post)
  else typed.delete(post)
  emit('typed', typed.size > 0)
}

const marketName = (m: { country: string; language: string }) => `${countryLabel(m.country)} · ${marketLanguageName(m.language)}`
const isClean = (p: CampaignPost) => !p.approvedAt && !typed.has(p.id)
  && cleanPost(p.network, [...offerChecks(p, props.campaign.offer, now.value), ...checkPost(p.network, p.text, props.campaign.rules)], p.doubt, !!pictureFor(props.campaign, p.network))
const open = computed(() => props.campaign.posts.filter(p => !p.postedAt))
const waiting = computed(() => open.value.filter(p => !p.approvedAt))
const clean = computed(() => open.value.filter(isClean))

const tabs = computed(() => POST_NETWORK_IDS.flatMap((id) => {
  const posts = props.campaign.posts.filter(p => p.network === id)
  return posts.length ? [{ id, name: postNetworkName(id), posts, open: posts.filter(p => !p.postedAt), clean: posts.filter(p => !p.postedAt && isClean(p)), waiting: posts.filter(p => !p.postedAt && !p.approvedAt).length, typed: posts.some(p => typed.has(p.id)) }] : []
}))
const chosen = ref<PostNetwork>('instagram')
/** The chosen tab, or the first one when that network has no posts (any more). */
const tab = computed(() => tabs.value.find(t => t.id === chosen.value)?.id ?? tabs.value[0]?.id)
function step(by: number) {
  const list = tabs.value.map(t => t.id)
  chosen.value = list[(list.indexOf(tab.value!) + by + list.length) % list.length]!
  nextTick(() => document.getElementById(`tab-${chosen.value}`)?.focus())
}
</script>

<template>
  <section class="space-y-4" :aria-label="tx('6. Your posts')">
    <div>
      <h2 class="text-lg font-extrabold tracking-tight">{{ tx('6. Your posts') }}</h2>
      <p class="mt-0.5 text-sm text-muted-foreground">{{ tx('Read every post before you approve it. The AI can be wrong.') }}</p>
      <DashPostsToolbar v-if="!campaign.brand.archived && open.length > 1" class="mt-3" :posts="open" :clean="clean" :approve-text="tx('Approve all {count}', { count: clean.length })" :plan-text="tx('One day and time for all')" :may-post="mayPost" :busy="busy" :run="run" @fail="emit('fail', $event)" />
      <p v-if="can('posts.approve') && clean.length > 1 && clean.length < waiting.length" class="mt-2 text-xs text-amber-800">{{ tx('Posts with something to check are left out: approve those one by one.') }}</p>
    </div>

    <div role="tablist" :aria-label="tx('Networks')" class="flex flex-wrap gap-2" @keydown.right.prevent="step(1)" @keydown.left.prevent="step(-1)">
      <button
        v-for="t in tabs" :id="`tab-${t.id}`" :key="t.id" type="button" role="tab" :aria-selected="tab === t.id" :aria-controls="`panel-${t.id}`" :tabindex="tab === t.id ? 0 : -1"
        class="inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition"
        :class="tab === t.id ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground hover:border-primary hover:text-primary'" @click="chosen = t.id"
      >
        {{ t.name }}
        <span v-if="t.waiting" class="grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] tabular-nums" :class="tab === t.id ? 'bg-white/25' : 'bg-amber-100 text-amber-900'"><span aria-hidden="true">{{ t.waiting }}</span><span class="sr-only">{{ t.waiting === 1 ? tx('{count} post needs your OK', { count: t.waiting }) : tx('{count} posts need your OK', { count: t.waiting }) }}</span></span>
        <AppIcon v-else name="check" class="h-3.5 w-3.5" :class="tab === t.id ? '' : 'text-emerald-600'" />
        <span v-if="t.typed" class="text-xs font-semibold">{{ tx('Not saved') }}</span>
      </button>
    </div>

    <div v-for="t in tabs" v-show="tab === t.id" :id="`panel-${t.id}`" :key="t.id" role="tabpanel" :aria-labelledby="`tab-${t.id}`" class="space-y-4">
      <DashCampaignPicture :campaign="campaign" :base="base" :may-post="mayPost" :busy="busy" :run="run" :network="t.id" />
      <DashCard :title="tx('Posts for {network}', { network: t.name })">
        <DashPostsToolbar v-if="tabs.length > 1 && !campaign.brand.archived && t.open.length > 1" small class="mb-4" :posts="t.open" :clean="t.clean" :approve-text="tx('Approve {count} for {network}', { count: t.clean.length, network: t.name })" :plan-text="tx('One day and time for {network}', { network: t.name })" :may-post="mayPost" :busy="busy" :run="run" @fail="emit('fail', $event)" />
        <div class="grid gap-4 xl:grid-cols-2">
          <DashCampaignPost v-for="p in t.posts" :key="p.id" :post="p" :title="marketName(p)" :campaign="campaign" :base="base" :may-post="mayPost" :busy="busy" :run="run" @typed="onTyped(p.id, $event)" />
        </div>
      </DashCard>
    </div>
  </section>
</template>
