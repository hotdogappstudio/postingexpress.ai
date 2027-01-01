<script setup lang="ts">
// The picture of a campaign (pages/app/campaigns/[id].vue): a photo from the person, one of the brand's own pictures,
// or one made by the AI. A picture made by the AI is used only once the person chooses it. With `network`: the same for
// one network of the campaign (CampaignPosts.vue), which uses the campaign's picture until it gets one of its own.
const props = defineProps<{
  campaign: Campaign
  base: string
  mayPost: boolean
  busy: string
  network?: PostNetwork
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const job = computed(() => props.campaign.ai.jobs.picture)
const making = computed(() => job.value?.status === 'running')
const name = computed(() => props.network ? postNetworkName(props.network) : '')
const own = computed(() => props.network ? props.campaign.networkPictures[props.network] : undefined)
const picture = computed(() => props.network ? pictureFor(props.campaign, props.network) : props.campaign.picture)
const others = computed(() => props.campaign.pictures.filter(p => p.id !== picture.value?.id))
/** For one network the pictures to choose from stay closed until somebody asks for them. */
const choosing = ref(!props.network)
const title = computed(() => props.network ? tx('Picture for {network}', { network: name.value }) : tx('3. The picture'))
const subtitle = computed(() => {
  if (!props.network) return tx('For all posts of this campaign. You can give a network its own picture in part 6. Instagram and Pinterest need one.')
  return own.value ? tx('Only {network} uses this picture.', { network: name.value }) : tx('The same as the campaign, until you choose another one for {network}.', { network: name.value })
})

const fileInput = ref<HTMLInputElement | null>(null)
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  await props.run('upload', async () => {
    const body = new FormData()
    body.append('file', await prepareBrandPicture(file), 'photo.jpg')
    await $fetch(`${props.base}/picture`, { method: 'POST', body, query: { network: props.network } })
  }, tx('The picture was added.'))
  // The same file can be chosen again after a problem.
  input.value = ''
}
const choose = (pictureId: string | null) => props.run('choose', () => props.network
  ? $fetch(`${props.base}/network-picture`, { method: 'PUT', body: { network: props.network, pictureId } })
  : $fetch(props.base, { method: 'PATCH', body: { pictureId } }), '')
const remove = (p: BrandPicture) => {
  if (confirm(tx('Delete this picture? This cannot be undone.'))) return props.run('choose', () => $fetch(`${props.base}/pictures/${p.id}`, { method: 'DELETE' }), tx('The picture was deleted.'))
}

const wish = reactive({ open: false, text: '', shape: (props.network ? NETWORK_SHAPE[props.network] : 'square') as PictureShape, fromPicture: true })
const fromPicture = computed(() => wish.fromPicture && !!picture.value)
async function make() {
  if (await props.run('make', () => $fetch(`${props.base}/picture/make`, { method: 'POST', body: { wish: wish.text, shape: wish.shape, fromPicture: fromPicture.value, network: props.network } }), '')) Object.assign(wish, { open: false, text: '' })
}

const label = 'text-xs font-bold text-muted-foreground'
const second = 'inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-60'
const plain = 'inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted disabled:opacity-60'
const pill = 'inline-flex min-h-10 cursor-pointer items-center rounded-full border bg-white px-4 py-2 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-primary/40'
</script>

<template>
  <DashCard :title="title" :subtitle="subtitle">
    <div class="flex flex-wrap items-start gap-5">
      <figure v-if="picture" class="shrink-0" :class="network ? 'w-28' : 'w-44'">
        <img :src="picture.url" :width="picture.width" :height="picture.height" :alt="network ? title : tx('The picture of this campaign')" class="h-auto w-full rounded-2xl bg-muted">
        <figcaption v-if="picture.source === 'ai'" class="mt-1.5 text-xs text-amber-800">{{ tx('Made with AI. Check that your product looks right.') }}</figcaption>
      </figure>
      <div class="min-w-0 flex-1 basis-64">
        <p v-if="!picture" class="mb-3 text-sm text-muted-foreground">{{ tx('No picture yet.') }}</p>
        <button v-if="mayPost && !choosing" type="button" :disabled="!!busy" :class="second" @click="choosing = true">{{ tx('Use another picture for {network}', { network: name }) }}</button>
        <template v-if="mayPost && choosing">
          <div class="flex flex-wrap items-center gap-2">
            <input ref="fileInput" type="file" :accept="BRAND_PICTURE_ACCEPT" class="sr-only" tabindex="-1" aria-hidden="true" @change="upload">
            <button type="button" :disabled="!!busy" :class="second" @click="fileInput?.click()"><AppIcon name="upload" class="h-4 w-4" />{{ busy === 'upload' ? tx('Uploading…') : tx('Upload a photo') }}</button>
            <button v-if="campaign.ai.ready && !wish.open && !making" type="button" :disabled="!!busy || !campaign.ai.left.picture" :class="second" @click="wish.open = true"><AppIcon name="sparkle" class="h-4 w-4" />{{ tx('Make one with AI') }}</button>
            <button v-if="network ? own : picture" type="button" :disabled="!!busy" :class="plain" @click="choose(null)">{{ network ? tx('Use the campaign picture') : tx('Use no picture') }}</button>
          </div>
          <p v-if="job?.status === 'failed'" role="alert" class="mt-3 text-sm font-semibold text-rose-600">{{ tx(job.error ?? 'Something went wrong while the AI was working. Please try again.') }}</p>
          <p v-if="making" class="mt-3 flex items-center gap-3 text-sm text-muted-foreground"><span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />{{ tx('Making your picture… It will appear below, and you choose if you use it.') }}</p>
          <form v-if="wish.open" class="mt-4 max-w-xl space-y-4 rounded-2xl bg-muted/40 p-4" novalidate @submit.prevent="make">
            <label class="block"><span :class="label">{{ tx('What should the picture show?') }}</span>
              <textarea v-model="wish.text" rows="3" maxlength="600" :disabled="!!busy" :placeholder="tx('e.g. The candle on a wooden table by a window, in soft morning light')" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" /></label>
            <label v-if="picture" class="flex items-start gap-2.5 text-sm"><input v-model="wish.fromPicture" type="checkbox" class="mt-0.5 h-4 w-4 accent-primary"><span class="font-semibold">{{ tx('Keep the product from my picture and change only what is around it') }}</span></label>
            <p v-if="!fromPicture" class="text-xs text-muted-foreground">{{ tx('Without a photo of yours, the AI does not know your product and shows only a scene.') }}</p>
            <fieldset><legend :class="label">{{ tx('Shape') }}</legend>
              <div class="mt-2 flex flex-wrap gap-2"><label v-for="s in PICTURE_SHAPES" :key="s.id" :class="[pill, wish.shape === s.id ? 'border-primary !bg-secondary text-primary' : 'border-border hover:border-primary']"><input v-model="wish.shape" type="radio" name="shape" :value="s.id" class="sr-only">{{ tx(s.label) }}</label></div>
            </fieldset>
            <div class="flex flex-wrap items-center gap-2">
              <button type="submit" :disabled="!!busy || !wish.text.trim()" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-50">{{ tx('Make the picture') }}</button>
              <button type="button" :disabled="!!busy" :class="plain" @click="wish.open = false">{{ tx('Cancel') }}</button>
              <span class="text-xs text-muted-foreground">{{ tx('{left} pictures left this month.', { left: campaign.ai.left.picture }) }}</span>
            </div>
          </form>
        </template>
      </div>
    </div>

    <div v-if="mayPost && choosing && others.length" class="mt-5 border-t border-border pt-4">
      <h3 :class="label">{{ tx('Other pictures of this brand') }}</h3>
      <ul class="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
        <li v-for="p in others" :key="p.id" class="group relative">
          <button type="button" :disabled="!!busy" class="block aspect-square w-full overflow-hidden rounded-xl border border-border bg-muted hover:border-primary disabled:opacity-60" :aria-label="tx('Use this picture')" @click="choose(p.id)"><img :src="p.url" alt="" loading="lazy" class="h-full w-full object-cover"></button>
          <span v-if="p.source === 'ai'" class="pointer-events-none absolute left-1 top-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold">{{ tx('AI') }}</span>
          <button type="button" :disabled="!!busy" class="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-muted-foreground hover:text-rose-600 disabled:opacity-60" :aria-label="tx('Delete this picture')" @click="remove(p)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
        </li>
      </ul>
    </div>
  </DashCard>
</template>
