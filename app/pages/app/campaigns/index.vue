<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Campaigns — PostingExpress.ai'), robots: 'noindex' })

// The campaigns of the account, and the form that starts one: which brand, photos of a product or words, or both.
// Everything else is done on the campaign's own page (campaigns/[id].vue).
const { can } = useCan()
const mayPost = computed(() => can('social.post'))
const [{ data, error: loadError, refresh }, { data: brandData, error: brandError }, { data: templates, error: templateError, refresh: refreshTemplates }] = await Promise.all([useFetch<CampaignSummary[]>('/api/campaigns'), useBrandList(), useFetch<CampaignTemplate[]>('/api/campaigns/templates')])
const brands = computed(() => brandData.value?.brands.filter(b => !b.archivedAt) ?? [])

const adding = ref(false)
const busy = ref(false)
const error = ref('')
const form = reactive({ brandId: '', brief: '', link: '' })
const photos = ref<{ file: File; url: string; sent: boolean }[]>([])
/** The campaign is there, but not all its photos: the next press sends only the rest. */
const made = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
function clearPhotos() {
  for (const p of photos.value) URL.revokeObjectURL(p.url)
  photos.value = []
}
onBeforeUnmount(clearPhotos)
function open() {
  Object.assign(form, { brandId: brands.value[0]?.id ?? '', brief: '', link: '' })
  clearPhotos()
  made.value = ''
  adding.value = true
  error.value = ''
}
function pick(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...input.files ?? []]
  input.value = ''
  error.value = ''
  if (photos.value.length + files.length > MAX_CAMPAIGN_PHOTOS) { error.value = tx('A campaign can have up to {limit} photos. Please choose fewer.', { limit: MAX_CAMPAIGN_PHOTOS }); return }
  photos.value.push(...files.map(file => ({ file, url: URL.createObjectURL(file), sent: false })))
}
function drop(i: number) {
  URL.revokeObjectURL(photos.value[i]!.url)
  photos.value.splice(i, 1)
}
async function cancel() {
  adding.value = false
  if (made.value) await refresh()
}
async function save() {
  const body = { ...form, photos: photos.value.length > 0 }
  const parsed = campaignSchema.safeParse(body)
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  busy.value = true
  error.value = ''
  try {
    if (!made.value) made.value = (await $fetch<{ id: string }>('/api/campaigns', { method: 'POST', body })).id
    const base = `/api/campaigns/${made.value}`
    for (const p of photos.value) if (!p.sent) {
      await sendCampaignPhoto(base, p.file)
      p.sent = true
    }
    // The report is started at once. When that is not possible, the campaign's page has the button for it.
    if (photos.value.length) await $fetch(`${base}/product`, { method: 'POST' }).catch((err) => { console.warn('[campaigns] no report:', apiErrorMessage(err)) })
    await navigateTo(`/app/campaigns/${made.value}`)
  } catch (err) {
    error.value = uploadProblemText(err)
  } finally {
    busy.value = false
  }
}

const day = (iso: string) => new Date(iso).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
const field = 'mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary'
const label = 'text-xs font-bold text-muted-foreground'
</script>

<template>
  <div>
    <DashPageHeader hub="campaigns" :description="tx('One thing you want to post about, written for each of your markets and networks.')">
      <template v-if="mayPost && brands.length && !adding" #actions>
        <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="open()"><AppIcon name="plus" class="h-4 w-4" />{{ tx('New campaign') }}</button>
      </template>
    </DashPageHeader>

    <DashCard v-if="loadError || brandError || !data">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your campaigns. Please refresh the page.') }}</p>
    </DashCard>

    <div v-else class="space-y-6">
      <DashCard v-if="adding" :title="tx('New campaign')">
        <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>
        <form class="max-w-xl space-y-4" novalidate @submit.prevent="save">
          <label v-if="brands.length > 1" class="block"><span :class="label">{{ tx('Brand') }}</span>
            <select v-model="form.brandId" :disabled="busy || !!made" :class="field" class="h-11"><option v-for="b in brands" :key="b.id" :value="b.id">{{ b.name }}</option></select></label>
          <div role="group" :aria-label="tx('Photos of your product')">
            <span :class="label">{{ tx('Photos of your product') }} {{ tx('(optional)') }}</span>
            <p class="mt-1 text-xs text-muted-foreground">{{ tx('Up to {limit} photos of one product. The AI tells you what it sees, and what it knows from your own facts.', { limit: MAX_CAMPAIGN_PHOTOS }) }}</p>
            <div class="mt-2 flex flex-wrap gap-3">
              <div v-for="(p, i) in photos" :key="p.url" class="relative">
                <img :src="p.url" :alt="tx('Product photo {n}', { n: i + 1 })" class="h-24 w-24 rounded-xl border border-border bg-muted object-cover" :class="p.sent ? 'opacity-60' : ''">
                <button v-if="!p.sent" type="button" :disabled="busy" class="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-muted-foreground hover:text-rose-600 disabled:opacity-60" :aria-label="tx('Take photo {n} out', { n: i + 1 })" @click="drop(i)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
              </div>
              <button v-if="photos.length < MAX_CAMPAIGN_PHOTOS" type="button" :disabled="busy" class="grid h-24 w-24 place-items-center rounded-xl border border-dashed border-border bg-white p-2 text-center text-xs font-bold text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-60" @click="fileInput?.click()"><span><AppIcon name="upload" class="mx-auto mb-1 h-5 w-5" />{{ tx('Add photos') }}</span></button>
            </div>
            <input ref="fileInput" type="file" multiple :accept="BRAND_PICTURE_ACCEPT" class="sr-only" tabindex="-1" aria-hidden="true" @change="pick">
          </div>
          <label class="block"><span :class="label">{{ tx('What do you want to post about?') }} <template v-if="photos.length">{{ tx('(optional)') }}</template></span>
            <textarea v-model="form.brief" rows="4" :maxlength="MAX_CAMPAIGN_BRIEF" :disabled="busy || !!made" :placeholder="tx('e.g. Our new gift set with three small candles. It costs $280 and is in the shop from Friday.')" :class="field" class="py-2.5" /></label>
          <label class="block"><span :class="label">{{ tx('Link to put in the posts') }} {{ tx('(optional)') }}</span>
            <input v-model="form.link" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" :disabled="busy || !!made" placeholder="yourshop.com/product" :class="field" class="h-11"></label>
          <div class="flex flex-wrap items-center gap-2">
            <button type="submit" :disabled="busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">{{ busy ? (photos.length ? tx('Uploading…') : tx('Saving…')) : tx('Continue') }}</button>
            <button type="button" :disabled="busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
          </div>
        </form>
      </DashCard>

      <p v-if="templateError" role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your templates. Please refresh the page.') }}</p>
      <DashCampaignTemplates v-else-if="templates?.length" :templates="templates" :may-post="mayPost" @changed="refreshTemplates()" />

      <DashCard :title="tx('Your campaigns')">
        <ul v-if="data.length" class="divide-y divide-border">
          <li v-for="c in data" :key="c.id" class="py-3 first:pt-0 last:pb-0">
            <NuxtLink :to="`/app/campaigns/${c.id}`" class="group flex items-center gap-3">
              <img v-if="c.pictureUrl" :src="c.pictureUrl" alt="" loading="lazy" class="h-14 w-14 shrink-0 rounded-xl bg-muted object-cover">
              <span v-else class="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><AppIcon name="image" class="h-5 w-5" /></span>
              <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span class="block text-sm font-bold group-hover:text-primary">{{ c.title }}</span>
                <span class="mt-0.5 block text-xs text-muted-foreground">{{ c.brandName }} · {{ c.posts === 1 ? tx('{count} post', { count: c.posts }) : tx('{count} posts', { count: c.posts }) }} · {{ day(c.createdAt) }}</span>
              </span>
              <AppIcon name="arrow" class="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </NuxtLink>
          </li>
        </ul>
        <div v-else class="rounded-2xl border border-dashed border-border p-6 text-center">
          <p class="text-sm font-bold">{{ tx('No campaigns yet.') }}</p>
          <p v-if="!mayPost" class="mt-1 text-sm text-muted-foreground">{{ tx('You can look at campaigns. Ask the account owner if you need to make them.') }}</p>
          <p v-else-if="brands.length" class="mt-1 text-sm text-muted-foreground">{{ tx('Start with photos of one product, or with one offer or piece of news.') }}</p>
          <PageText v-else tag="p" class="mt-1 text-sm text-muted-foreground" :text="tx('A campaign belongs to a brand. [Add your brand](/app/brands) first.')" />
        </div>
      </DashCard>
    </div>
  </div>
</template>
