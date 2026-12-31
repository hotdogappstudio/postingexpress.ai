<script setup lang="ts">
// The product of a campaign (pages/app/campaigns/[id].vue): up to five photos, and the AI's report on them. What can be
// seen stands beside what the brand's own facts say, so the two are never taken for each other. Only the facts, and
// what the owner confirms in the last box, are used as true in a post.
const props = defineProps<{
  campaign: Campaign
  base: string
  mayPost: boolean
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const emit = defineEmits<{ typed: [is: boolean] }>()
const job = computed(() => props.campaign.ai.jobs.product)
const looking = computed(() => job.value?.status === 'running')
const report = computed(() => props.campaign.product)
const photos = computed(() => props.campaign.photos)
const room = computed(() => MAX_CAMPAIGN_PHOTOS - photos.value.length)
/** The photos are not the ones the report was made from. */
const outdated = computed(() => !!report.value && [...report.value.photos].sort().join() !== photos.value.map(p => p.id).sort().join())

const fileInput = ref<HTMLInputElement | null>(null)
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...input.files ?? []]
  // The same file can be chosen again after a problem.
  input.value = ''
  if (!files.length) return
  await props.run('photos', async () => {
    if (files.length > room.value) throw new UploadProblem(tx('A campaign can have up to {limit} photos. Please choose fewer.', { limit: MAX_CAMPAIGN_PHOTOS }))
    for (const file of files) await sendCampaignPhoto(props.base, file)
  }, files.length === 1 ? tx('The photo was added.') : tx('The photos were added.'))
}
const takeOff = (p: BrandPicture) => props.run('photos', () => $fetch(`${props.base}/photos/${p.id}`, { method: 'DELETE' }), '')
const look = () => {
  if (report.value && !confirm(tx('A new report takes the place of this one, also of what you changed in it. Continue?'))) return
  return props.run('product', () => $fetch(`${props.base}/product`, { method: 'POST' }), '')
}

// ---------- Correcting the report ----------
const editing = ref(false)
const form = reactive({ what: '', packaging: '', label: '', features: '', style: '', points: '', audience: '' })
function open() {
  const r = report.value!
  Object.assign(form, { what: r.what, packaging: r.packaging, label: r.label, features: r.features.join('\n'), style: r.style, points: r.points.map(p => p.text).join('\n'), audience: r.audience })
  editing.value = true
}
async function save() {
  const product = { ...form, features: form.features.split('\n'), points: form.points.split('\n') }
  if (await props.run('report', async () => {
    const parsed = campaignChangeSchema.safeParse({ product })
    if (!parsed.success) throw new UploadProblem(tx(parsed.error.issues[0]!.message))
    await $fetch(props.base, { method: 'PATCH', body: { product } })
  }, tx('Saved.'))) editing.value = false
}

// ---------- What the owner confirms ----------
const confirmed = ref(props.campaign.confirmed)
watch(() => props.campaign.confirmed, (now, was) => { if (confirmed.value === was) confirmed.value = now })
const changed = computed(() => confirmed.value.trim() !== props.campaign.confirmed)
const saveConfirmed = () => props.run('confirmed', () => $fetch(props.base, { method: 'PATCH', body: { confirmed: confirmed.value } }), tx('Saved.'))
watch(() => editing.value || changed.value, is => emit('typed', is))

const seen = computed(() => {
  const r = report.value
  return r ? [[tx('What it is'), r.what], [tx('Packaging'), r.packaging], [tx('Printed on it'), r.label], [tx('Colours and style'), r.style]].filter(x => x[1]) : []
})
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

const label = 'text-xs font-bold text-muted-foreground'
const field = 'mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-70'
const primary = 'inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-50'
const second = 'inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-60'
const plain = 'inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted disabled:opacity-60'
</script>

<template>
  <DashCard :title="tx('2. Your product')" :subtitle="tx('Optional. Add up to {limit} photos of one product, and the AI tells you what it sees.', { limit: MAX_CAMPAIGN_PHOTOS })">
    <template v-if="mayPost && report && !editing && !looking" #action>
      <button type="button" :disabled="!!busy" class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="open">{{ tx('Correct the report') }}</button>
    </template>

    <ul v-if="photos.length" class="mb-4 flex flex-wrap gap-3">
      <li v-for="(p, i) in photos" :key="p.id" class="relative">
        <img :src="p.url" :alt="tx('Product photo {n}', { n: i + 1 })" class="h-24 w-24 rounded-xl border border-border bg-muted object-cover sm:h-28 sm:w-28">
        <button v-if="mayPost" type="button" :disabled="!!busy || looking" class="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-muted-foreground hover:text-rose-600 disabled:opacity-60" :aria-label="tx('Take photo {n} off this campaign', { n: i + 1 })" @click="takeOff(p)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
      </li>
    </ul>
    <p v-else class="mb-3 text-sm text-muted-foreground">{{ tx('No product photos yet.') }}</p>

    <div v-if="mayPost" class="flex flex-wrap items-center gap-2">
      <input ref="fileInput" type="file" multiple :accept="BRAND_PICTURE_ACCEPT" class="sr-only" tabindex="-1" aria-hidden="true" @change="upload">
      <button v-if="room > 0" type="button" :disabled="!!busy || looking" :class="second" @click="fileInput?.click()"><AppIcon name="upload" class="h-4 w-4" />{{ busy === 'photos' ? tx('Uploading…') : tx('Add photos') }}</button>
      <button v-if="campaign.ai.ready && photos.length && !looking" type="button" :disabled="!!busy || editing || !campaign.ai.left.product" :class="report ? second : primary" @click="look"><AppIcon name="sparkle" class="h-4 w-4" />{{ report ? tx('Look at the photos again') : tx('Look at my photos') }}</button>
      <span class="text-xs text-muted-foreground">{{ tx('{count} of {limit} photos', { count: photos.length, limit: MAX_CAMPAIGN_PHOTOS }) }}</span>
    </div>
    <p v-if="job?.status === 'failed'" role="alert" class="mt-3 text-sm font-semibold text-rose-600">{{ tx(job.error ?? 'Something went wrong while the AI was working. Please try again.') }}</p>
    <p v-if="looking" class="mt-4 flex items-center gap-3 text-sm text-muted-foreground"><span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />{{ tx('Looking at your photos… This takes about half a minute.') }}</p>

    <form v-else-if="editing" class="mt-5 max-w-2xl space-y-4 rounded-2xl bg-muted/40 p-4" novalidate @submit.prevent="save">
      <label class="block"><span :class="label">{{ tx('What it is') }}</span><textarea v-model="form.what" rows="2" maxlength="400" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <label class="block"><span :class="label">{{ tx('Packaging') }}</span><textarea v-model="form.packaging" rows="2" maxlength="400" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <label class="block"><span :class="label">{{ tx('Printed on it') }}</span><textarea v-model="form.label" rows="2" maxlength="400" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <label class="block"><span :class="label">{{ tx('Features you can see, one on each line') }}</span><textarea v-model="form.features" rows="4" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <label class="block"><span :class="label">{{ tx('Colours and style') }}</span><textarea v-model="form.style" rows="2" maxlength="400" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <label class="block"><span :class="label">{{ tx('Possible selling points, one on each line') }}</span><textarea v-model="form.points" rows="4" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <label class="block"><span :class="label">{{ tx('Who it may suit') }}</span><textarea v-model="form.audience" rows="2" maxlength="400" :disabled="!!busy" :class="field" class="!bg-white" /></label>
      <div class="flex flex-wrap gap-2">
        <button type="submit" :disabled="!!busy" :class="primary">{{ busy === 'report' ? tx('Saving…') : tx('Save') }}</button>
        <button type="button" :disabled="!!busy" :class="plain" @click="editing = false">{{ tx('Cancel') }}</button>
      </div>
    </form>

    <div v-else-if="report" class="mt-5 space-y-4 text-sm [overflow-wrap:anywhere]">
      <p v-if="outdated" class="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">{{ tx('The photos have changed since this report was made.') }}</p>
      <div class="grid gap-4 lg:grid-cols-2">
        <section class="rounded-2xl border border-border p-4">
          <h3 class="flex items-center gap-2 font-bold"><AppIcon name="image" class="h-4 w-4 text-primary" />{{ tx('Seen in your photos') }}</h3>
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('A description only. It is not used as a fact.') }}</p>
          <dl class="mt-3 space-y-2.5">
            <div v-for="[name, text] in seen" :key="name"><dt :class="label">{{ name }}</dt><dd class="mt-0.5">{{ text }}</dd></div>
            <div v-if="report.features.length"><dt :class="label">{{ tx('Features you can see') }}</dt><dd><ul class="mt-0.5 list-disc space-y-0.5 pl-5"><li v-for="f in report.features" :key="f">{{ f }}</li></ul></dd></div>
          </dl>
        </section>
        <section class="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <h3 class="flex items-center gap-2 font-bold"><AppIcon name="check" class="h-4 w-4 text-emerald-700" />{{ tx('Known from your facts') }}</h3>
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('Word for word from your Brand Brain. Posts may say this.') }}</p>
          <ul v-if="report.known.length" class="mt-3 space-y-2.5">
            <li v-for="k in report.known" :key="k.text">{{ k.text }}
              <span class="mt-0.5 block text-xs text-muted-foreground"><a v-if="k.source" :href="k.source" target="_blank" rel="noopener noreferrer nofollow" class="font-semibold text-primary hover:underline">{{ tx('From {website}', { website: hostOf(k.source) }) }}</a><template v-else>{{ tx('You told us') }}</template></span></li>
          </ul>
          <PageText v-else tag="p" class="mt-3" :text="tx('Nothing about this product yet. [Add it to the Brand Brain](/app/brands/{id}?part=facts), or write it in the box below.', { id: campaign.brand.id })" />
        </section>
      </div>

      <section v-if="report.points.length || report.audience" class="rounded-2xl border border-border p-4">
        <h3 class="flex items-center gap-2 font-bold"><AppIcon name="sparkle" class="h-4 w-4 text-primary" />{{ tx('Suggestions') }}</h3>
        <template v-if="report.points.length">
          <p class="mt-3" :class="label">{{ tx('Possible selling points') }}</p>
          <ul class="mt-1.5 space-y-2">
            <li v-for="p in report.points" :key="p.text" class="flex flex-wrap items-baseline gap-x-2 gap-y-1">{{ p.text }}
              <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" :class="p.known ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'">{{ p.known ? tx('In your facts') : tx('Not confirmed') }}</span></li>
          </ul>
        </template>
        <template v-if="report.audience"><p class="mt-3" :class="label">{{ tx('Who it may suit') }}</p><p class="mt-0.5">{{ report.audience }}</p></template>
      </section>
    </div>

    <form v-if="!looking && !editing && (report || campaign.confirmed) && (mayPost || campaign.confirmed)" class="mt-4 rounded-2xl border border-border p-4 text-sm" novalidate @submit.prevent="saveConfirmed">
      <h3 class="font-bold">{{ tx('What you confirm') }}</h3>
      <template v-if="mayPost">
        <template v-if="report?.check.length">
          <p class="mt-1 text-muted-foreground">{{ tx('Buyers may ask this, and nobody has written it down yet:') }}</p>
          <ul class="mt-1.5 list-disc space-y-0.5 pl-5"><li v-for="q in report.check" :key="q">{{ q }}</li></ul>
        </template>
        <label class="mt-3 block"><span :class="label">{{ tx('Write only what is true. Posts may say this.') }}</span>
          <textarea v-model="confirmed" rows="3" :maxlength="MAX_CONFIRMED" :disabled="!!busy" :placeholder="tx('e.g. Made of soy wax. 180 g. It costs $280.')" :class="field" /></label>
        <button v-if="changed" type="submit" :disabled="!!busy" class="mt-3" :class="primary">{{ busy === 'confirmed' ? tx('Saving…') : tx('Save') }}</button>
      </template>
      <p v-else class="mt-2 whitespace-pre-line">{{ campaign.confirmed }}</p>
    </form>
  </DashCard>
</template>
