<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Campaigns — PostingExpress.ai'), robots: 'noindex' })

// The campaigns of the account, and the form that starts one: which brand, and what to post about. Everything else
// is done on the campaign's own page (campaigns/[id].vue).
const { can } = useCan()
const mayPost = computed(() => can('social.post'))
const [{ data, error: loadError }, { data: brandData, error: brandError }] = await Promise.all([useFetch<CampaignSummary[]>('/api/campaigns'), useBrandList()])
const brands = computed(() => brandData.value?.brands.filter(b => !b.archivedAt) ?? [])

const adding = ref(false)
const busy = ref(false)
const error = ref('')
const form = reactive({ brandId: '', brief: '', link: '' })
const briefInput = ref<HTMLTextAreaElement | null>(null)
function open() {
  Object.assign(form, { brandId: brands.value[0]?.id ?? '', brief: '', link: '' })
  adding.value = true
  error.value = ''
  nextTick(() => briefInput.value?.focus())
}
async function save() {
  const parsed = campaignSchema.safeParse(form)
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  busy.value = true
  error.value = ''
  try {
    const { id } = await $fetch<{ id: string }>('/api/campaigns', { method: 'POST', body: form })
    await navigateTo(`/app/campaigns/${id}`)
  } catch (err) {
    error.value = apiErrorMessage(err)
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
            <select v-model="form.brandId" :disabled="busy" :class="field" class="h-11"><option v-for="b in brands" :key="b.id" :value="b.id">{{ b.name }}</option></select></label>
          <label class="block"><span :class="label">{{ tx('What do you want to post about?') }}</span>
            <textarea ref="briefInput" v-model="form.brief" rows="4" :maxlength="MAX_CAMPAIGN_BRIEF" :disabled="busy" :placeholder="tx('e.g. Our new gift set with three small candles. It costs $280 and is in the shop from Friday.')" :class="field" class="py-2.5" /></label>
          <label class="block"><span :class="label">{{ tx('Link to put in the posts') }} {{ tx('(optional)') }}</span>
            <input v-model="form.link" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" :disabled="busy" placeholder="yourshop.com/product" :class="field" class="h-11"></label>
          <div class="flex flex-wrap items-center gap-2">
            <button type="submit" :disabled="busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">{{ busy ? tx('Saving…') : tx('Continue') }}</button>
            <button type="button" :disabled="busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="adding = false">{{ tx('Cancel') }}</button>
          </div>
        </form>
      </DashCard>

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
          <p v-else-if="brands.length" class="mt-1 text-sm text-muted-foreground">{{ tx('Start with one product, one offer or one piece of news.') }}</p>
          <PageText v-else tag="p" class="mt-1 text-sm text-muted-foreground" :text="tx('A campaign belongs to a brand. [Add your brand](/app/brands) first.')" />
        </div>
      </DashCard>
    </div>
  </div>
</template>
